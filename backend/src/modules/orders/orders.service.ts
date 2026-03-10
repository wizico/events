import {
    Injectable,
    Inject,
    Logger,
    BadRequestException,
    ConflictException,
    NotFoundException,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import Redis from 'ioredis';
import { PrismaService } from '../../prisma/prisma.service';
import { PricingService } from '../pricing/pricing.service';
import { SeatsGateway } from '../venues/seats.gateway';
import { CreateOrderDto } from './dto/create-order.dto';
import { AdminOrderQueryDto } from './dto/admin-order-query.dto';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';

/** Shape returned by formatOrderResponse */
/** Build a human-readable seat label from VenueSeat fields (max 50 chars for DB) */
function buildSeatLabel(vs: { sectionId: string; rowLabel: string | null; seatLabel: string }): string {
    const parts = [vs.sectionId];
    if (vs.rowLabel) parts.push(`Ряд ${vs.rowLabel}`);
    parts.push(`Место ${vs.seatLabel}`);
    return parts.join(' / ').slice(0, 50);
}

export interface FormattedOrderItem {
    id: string;
    ticketTypeId: string;
    ticketTypeName: string | null;
    seat: string | null;
    seatId: string | null;
    ticketId: string | null;
    priceFiat: number | null;
}

/** Normalized item from DTO (before DB operations) */
interface ResolvedItem {
    ticketTypeId: string;
    seatId?: string;       // venueSeatId from frontend
}

@Injectable()
export class OrdersService {
    private readonly logger = new Logger(OrdersService.name);

    constructor(
        @Inject(PrismaService) private readonly prisma: PrismaService,
        @Inject(PricingService) private readonly pricingService: PricingService,
        @Inject('REDIS_CLIENT') private readonly redis: Redis,
        @Inject(SeatsGateway) private readonly seatsGateway: SeatsGateway,
    ) { }

    // ─── CREATE ORDER ─────────────────────────────────────────

    async createOrder(
        eventId: string,
        dto: CreateOrderDto,
        idempotencyKey: string | undefined,
        sessionId: string | undefined,
    ) {
        // 1. Idempotency check
        if (idempotencyKey) {
            const existing = await this.prisma.order.findUnique({
                where: { idempotencyKey },
                include: { event: true, ticketType: true, items: { include: { ticketType: true } } },
            });
            if (existing) {
                this.logger.log(`Idempotency hit for key=${idempotencyKey}, orderId=${existing.id}`);
                return this.formatOrderResponse(existing);
            }
        }

        // 2. Load event with organizer (for fee resolution)
        const event = await this.prisma.event.findUnique({
            where: { id: eventId },
            include: { organizer: true },
        });
        if (!event) throw new NotFoundException('Event not found');
        if (event.status !== 'active') {
            throw new ConflictException('Event is not active');
        }

        // 3. Normalize items from DTO
        //    If items[] provided → use them (multi-seat flow)
        //    Else → wrap {ticketTypeId, quantity} into N identical items (legacy flow)
        let resolvedItems: ResolvedItem[];
        if (dto.items?.length) {
            resolvedItems = dto.items.map(i => ({
                ticketTypeId: i.ticketTypeId,
                seatId: i.seatId,
            }));
        } else if (dto.ticketTypeId) {
            const qty = dto.quantity ?? 1;
            resolvedItems = Array.from({ length: qty }, () => ({
                ticketTypeId: dto.ticketTypeId!,
                seatId: dto.seatId,
            }));
        } else {
            throw new BadRequestException('Either items[] or ticketTypeId is required');
        }

        if (resolvedItems.length === 0 || resolvedItems.length > 10) {
            throw new BadRequestException('Order must have 1–10 items');
        }

        // 4. Venue guard: event with venue requires seatId on every item
        if (event.venueId) {
            const missingSeat = resolvedItems.find(i => !i.seatId);
            if (missingSeat) {
                throw new BadRequestException('seatId is required for every item in events with a venue/seatmap');
            }
        }

        // 5. Load + validate all ticket types
        const uniqueTtIds = [...new Set(resolvedItems.map(i => i.ticketTypeId))];
        const ticketTypes = await this.prisma.ticketType.findMany({
            where: { id: { in: uniqueTtIds } },
        });
        const ttMap = new Map(ticketTypes.map(tt => [tt.id, tt]));

        for (const ttId of uniqueTtIds) {
            const tt = ttMap.get(ttId);
            if (!tt) throw new NotFoundException(`TicketType ${ttId} not found`);
            if (tt.eventId !== eventId) {
                throw new BadRequestException(`TicketType ${ttId} does not belong to this event`);
            }
        }

        // 6. Seat lock verification (bulk)
        const seatVenueSeatIds = resolvedItems
            .map(i => i.seatId)
            .filter((s): s is string => !!s);
        // Map venueSeatId → EventSeat row
        const eventSeatMap = new Map<string, { id: string; venueSeatId: string; lockedBy: string | null; sectionId: string; rowLabel: string | null; seatLabel: string }>();

        if (seatVenueSeatIds.length > 0) {
            const eventSeats = await this.prisma.eventSeat.findMany({
                where: {
                    eventId,
                    venueSeatId: { in: seatVenueSeatIds },
                },
                include: {
                    venueSeat: {
                        select: { sectionId: true, rowLabel: true, seatLabel: true },
                    },
                },
            });

            for (const es of eventSeats) {
                eventSeatMap.set(es.venueSeatId, {
                    id: es.id,
                    venueSeatId: es.venueSeatId,
                    lockedBy: es.lockedBy,
                    sectionId: es.venueSeat.sectionId,
                    rowLabel: es.venueSeat.rowLabel,
                    seatLabel: es.venueSeat.seatLabel,
                });
            }

            // Verify all seats found + locked by this session
            for (const vSeatId of seatVenueSeatIds) {
                const es = eventSeatMap.get(vSeatId);
                if (!es) throw new NotFoundException(`EventSeat not found for venueSeat=${vSeatId}`);
                // Note: We check lockedBy but the actual status check is done in the
                // transaction to prevent TOCTOU races
            }
        }

        // 7. Calculate aggregate pricing
        const serviceFeePercent = event.serviceFeePercent
            ?? event.organizer?.serviceFeePercent
            ?? null;

        let totalTicketPrice = 0;
        const itemPrices: number[] = [];
        for (const item of resolvedItems) {
            const tt = ttMap.get(item.ticketTypeId)!;
            const price = tt.priceFiat ? Number(tt.priceFiat) : 0;
            itemPrices.push(price);
            totalTicketPrice += price;
        }

        const priceBreakdown = this.pricingService.calculatePrice(
            totalTicketPrice,
            dto.paymentMethod,
            serviceFeePercent !== null ? Number(serviceFeePercent) : null,
        );

        // 8. Transaction: reserve + create
        const orderExpiresAt = new Date(Date.now() + 15 * 60 * 1000);

        try {
            const order = await this.prisma.$transaction(async (tx) => {
                // 8a. Group items by ticketTypeId → reserve minted_count per group
                const ttGroups = new Map<string, number>();
                for (const item of resolvedItems) {
                    ttGroups.set(item.ticketTypeId, (ttGroups.get(item.ticketTypeId) ?? 0) + 1);
                }
                for (const [ttId, count] of ttGroups) {
                    const reserved = await tx.$executeRawUnsafe(
                        `UPDATE ticket_types
                         SET minted_count = minted_count + $1
                         WHERE id = $2
                           AND (max_supply IS NULL OR minted_count + $1 <= max_supply)`,
                        count,
                        ttId,
                    );
                    if (reserved === 0) {
                        const tt = ttMap.get(ttId);
                        throw new ConflictException(`Sold out: ${tt?.name ?? ttId}`);
                    }
                }

                // 8b. Verify + extend all seat locks
                if (seatVenueSeatIds.length > 0) {
                    // Verify locks are still valid inside transaction
                    const lockedSeats = await tx.eventSeat.findMany({
                        where: {
                            eventId,
                            venueSeatId: { in: seatVenueSeatIds },
                            status: 'locked',
                            lockedBy: sessionId ?? '__nobody__',
                        },
                    });
                    if (lockedSeats.length !== seatVenueSeatIds.length) {
                        const lockedIds = new Set(lockedSeats.map(s => s.venueSeatId));
                        const missing = seatVenueSeatIds.filter(id => !lockedIds.has(id));
                        throw new ConflictException(`Seats not locked by your session: ${missing.join(', ')}`);
                    }

                    // Extend all locks to match order TTL
                    await tx.eventSeat.updateMany({
                        where: {
                            eventId,
                            venueSeatId: { in: seatVenueSeatIds },
                        },
                        data: { lockedUntil: orderExpiresAt },
                    });
                }

                // 8c. Create Order
                const firstTt = ttMap.get(resolvedItems[0].ticketTypeId)!;
                const firstEventSeat = eventSeatMap.get(resolvedItems[0].seatId ?? '');

                const newOrder = await tx.order.create({
                    data: {
                        eventId,
                        ticketTypeId: firstTt.id,            // backward compat
                        quantity: resolvedItems.length,
                        seat: dto.seat,                       // backward compat
                        seatId: firstEventSeat?.id ?? null,   // backward compat
                        idempotencyKey: idempotencyKey || null,
                        buyerWallet: dto.buyerWallet,
                        buyerEmail: dto.buyerEmail,
                        buyerPhone: dto.buyerPhone,
                        paymentMethod: dto.paymentMethod,
                        priceSol: firstTt.priceSol,           // backward compat
                        priceFiat: firstTt.priceFiat,         // backward compat (first item)
                        currency: firstTt.currency,
                        serviceFee: priceBreakdown.serviceFee,
                        paymentFee: priceBreakdown.paymentFee,
                        totalAmount: priceBreakdown.total,
                        expiresAt: orderExpiresAt,
                        status: 'pending',
                    },
                });

                // 8d. Create OrderItems
                const orderItemsData = resolvedItems.map((item, idx) => {
                    const es = eventSeatMap.get(item.seatId ?? '');
                    return {
                        orderId: newOrder.id,
                        ticketTypeId: item.ticketTypeId,
                        seatId: es?.id ?? null,
                        venueSeatId: es?.venueSeatId ?? null,
                        seat: es ? buildSeatLabel(es) : (dto.seat ?? null),
                        priceFiat: itemPrices[idx],
                    };
                });

                await tx.orderItem.createMany({ data: orderItemsData });

                // Return order with includes
                return tx.order.findUnique({
                    where: { id: newOrder.id },
                    include: { event: true, ticketType: true, items: { include: { ticketType: true } } },
                });
            });

            if (!order) throw new Error('Order creation failed unexpectedly');

            this.logger.log(`Order created: ${order.id}, event=${eventId}, items=${resolvedItems.length}`);
            return this.formatOrderResponse(order);
        } catch (err) {
            // Concurrent idempotency — unique constraint on idempotency_key
            if (
                err instanceof Prisma.PrismaClientKnownRequestError &&
                err.code === 'P2002' &&
                idempotencyKey
            ) {
                const existing = await this.prisma.order.findUnique({
                    where: { idempotencyKey },
                    include: { event: true, ticketType: true, items: { include: { ticketType: true } } },
                });
                if (existing) return this.formatOrderResponse(existing);
            }
            throw err;
        }
    }

    // ─── FIND ONE ─────────────────────────────────────────────

    private readonly ORDER_INCLUDE = {
        event: true,
        ticketType: true,
        items: { include: { ticketType: true } },
    } as const;

    async findOne(orderId: string) {
        const order = await this.prisma.order.findUnique({
            where: { id: orderId },
            include: this.ORDER_INCLUDE,
        });
        if (!order) throw new NotFoundException('Order not found');
        return order;
    }

    /**
     * Lookup custodial wallet authToken by buyer email.
     */
    private async getAuthTokenForBuyer(buyerEmail: string | null): Promise<string | null> {
        if (!buyerEmail) return null;
        try {
            const wallet = await this.prisma.custodialWallet.findUnique({
                where: { buyerEmail },
                select: { authToken: true },
            });
            return wallet?.authToken ?? null;
        } catch {
            return null;
        }
    }

    /** Public-facing formatted order for buyer polling / status page. */
    async findOneFormatted(orderId: string) {
        const order = await this.findOne(orderId);
        return this.formatOrderResponse(order);
    }

    /**
     * Order response WITH auth token — only for server-side success page.
     */
    async findOneWithAuthToken(orderId: string) {
        const order = await this.findOne(orderId);
        let walletAuthToken: string | null = null;
        if (order.status === 'completed' && order.buyerEmail) {
            walletAuthToken = await this.getAuthTokenForBuyer(order.buyerEmail);
        }
        return { ...this.formatOrderResponse(order), walletAuthToken };
    }

    // ─── CANCEL ORDER ─────────────────────────────────────────

    async cancelOrder(orderId: string) {
        const result = await this.prisma.$transaction(async (tx) => {
            const order = await tx.order.findUnique({
                where: { id: orderId },
                include: { items: true },
            });
            if (!order) throw new NotFoundException('Order not found');
            if (order.status !== 'pending') {
                throw new ConflictException('Only pending orders can be cancelled');
            }

            // Group items by ticketTypeId → restore minted_count per group
            const ttGroups = new Map<string, number>();
            if (order.items.length > 0) {
                for (const item of order.items) {
                    ttGroups.set(item.ticketTypeId, (ttGroups.get(item.ticketTypeId) ?? 0) + 1);
                }
            } else if (order.ticketTypeId) {
                // Legacy orders without items
                ttGroups.set(order.ticketTypeId, order.quantity);
            }

            for (const [ttId, count] of ttGroups) {
                await tx.$executeRawUnsafe(
                    `UPDATE ticket_types
                     SET minted_count = minted_count - $1
                     WHERE id = $2
                       AND minted_count >= $1`,
                    count,
                    ttId,
                );
            }

            // Unlock seats — collect venueSeatIds for Redis cleanup
            const unlockedVenueSeatIds: string[] = [];

            if (order.items.length > 0) {
                // New multi-item path
                for (const item of order.items) {
                    if (item.seatId) {
                        const es = await tx.eventSeat.update({
                            where: { id: item.seatId },
                            data: { status: 'available', lockedBy: null, lockedUntil: null },
                        });
                        unlockedVenueSeatIds.push(es.venueSeatId);
                    }
                }
            } else if (order.seatId) {
                // Legacy single-seat path
                const es = await tx.eventSeat.update({
                    where: { id: order.seatId },
                    data: { status: 'available', lockedBy: null, lockedUntil: null },
                });
                unlockedVenueSeatIds.push(es.venueSeatId);
            }

            // Mark cancelled
            await tx.order.update({
                where: { id: orderId },
                data: { status: 'cancelled' },
            });

            return { eventId: order.eventId, unlockedVenueSeatIds };
        });

        // Redis DEL after successful Postgres commit
        for (const vSeatId of result.unlockedVenueSeatIds) {
            await this.redis.del(`seat:${result.eventId}:${vSeatId}`);
        }

        this.logger.log(`Order cancelled: ${orderId}`);
        return { orderId, status: 'cancelled' };
    }

    // ─── EXPIRE ORDERS (CRON) ────────────────────────────────

    private static readonly EXPIRE_BATCH_SIZE = 100;

    @Cron('0 */1 * * * *')
    async expireOrders(): Promise<void> {
        let processed = 0;

        // eslint-disable-next-line no-constant-condition
        while (true) {
            const batch = await this.prisma.order.findMany({
                where: {
                    status: 'pending',
                    paymentStatus: { not: 'paid' },
                    expiresAt: { lt: new Date() },
                },
                include: { event: true, items: true },
                take: OrdersService.EXPIRE_BATCH_SIZE,
            });

            if (batch.length === 0) break;

            this.logger.log(`Expiring batch of ${batch.length} order(s)...`);

            for (const order of batch) {
                try {
                    const unlockedSeats = await this.prisma.$transaction(async (tx) => {
                        // Guard: re-check status inside transaction
                        const current = await tx.order.findUnique({
                            where: { id: order.id },
                        });
                        if (!current?.status || current.status !== 'pending') return [];

                        // 1. Group items by ticketTypeId → restore minted_count
                        const ttGroups = new Map<string, number>();
                        if (order.items.length > 0) {
                            for (const item of order.items) {
                                ttGroups.set(item.ticketTypeId, (ttGroups.get(item.ticketTypeId) ?? 0) + 1);
                            }
                        } else if (order.ticketTypeId) {
                            ttGroups.set(order.ticketTypeId, order.quantity);
                        }

                        for (const [ttId, count] of ttGroups) {
                            await tx.$executeRawUnsafe(
                                `UPDATE ticket_types
                                 SET minted_count = minted_count - $1
                                 WHERE id = $2
                                   AND minted_count >= $1`,
                                count,
                                ttId,
                            );
                        }

                        // 2. Unlock seats
                        const venueSeatIds: string[] = [];
                        if (order.items.length > 0) {
                            for (const item of order.items) {
                                if (item.seatId) {
                                    const es = await tx.eventSeat.update({
                                        where: { id: item.seatId },
                                        data: { status: 'available', lockedBy: null, lockedUntil: null },
                                    });
                                    venueSeatIds.push(es.venueSeatId);
                                }
                            }
                        } else if (order.seatId) {
                            const es = await tx.eventSeat.update({
                                where: { id: order.seatId },
                                data: { status: 'available', lockedBy: null, lockedUntil: null },
                            });
                            venueSeatIds.push(es.venueSeatId);
                        }

                        // 3. Mark expired
                        await tx.order.update({
                            where: { id: order.id },
                            data: { status: 'expired' },
                        });

                        return venueSeatIds;
                    });

                    // Redis + WebSocket after commit
                    for (const vSeatId of unlockedSeats) {
                        await this.redis.del(`seat:${order.eventId}:${vSeatId}`);

                        if (order.event?.venueId) {
                            this.seatsGateway.emitToRoom(
                                order.event.venueId,
                                order.eventId,
                                'seat_unlocked',
                                { seatId: vSeatId },
                            );
                        }
                    }

                    processed++;
                } catch (err: unknown) {
                    this.logger.error(`Failed to expire order ${order.id}: ${err instanceof Error ? err.message : String(err)}`);
                }
            }

            if (batch.length < OrdersService.EXPIRE_BATCH_SIZE) break;
        }

        if (processed > 0) {
            this.logger.log(`Expired ${processed} order(s) total`);
        }
    }

    // ─── HELPERS ──────────────────────────────────────────────

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    formatOrderResponse(order: any) {
        // Build items array
        const orderItems = (order.items ?? []) as any[];
        const items: FormattedOrderItem[] = orderItems.map((item: any) => ({
            id: item.id,
            ticketTypeId: item.ticketTypeId,
            ticketTypeName: item.ticketType?.name ?? null,
            seat: item.seat,
            seatId: item.seatId,
            ticketId: item.ticketId,
            priceFiat: item.priceFiat !== null && item.priceFiat !== undefined ? Number(item.priceFiat) : null,
        }));

        // Compute ticketPrice: sum of item prices or legacy
        const ticketPriceFromItems = items.reduce((sum, i) => sum + (i.priceFiat ?? 0), 0);
        let ticketPrice: number;
        if (items.length > 0) {
            ticketPrice = ticketPriceFromItems;
        } else if (order.priceFiat !== null && order.priceFiat !== undefined) {
            ticketPrice = Number(order.priceFiat) * (order.quantity ?? 1);
        } else {
            ticketPrice = 0;
        }

        // Backward compat: ticketType from first item or legacy field
        const firstItem = orderItems[0];
        const firstItemType = firstItem?.ticketType
            ? { id: firstItem.ticketType.id, name: firstItem.ticketType.name }
            : null;
        const legacyType = order.ticketType
            ? { id: order.ticketType.id, name: order.ticketType.name }
            : null;
        const ticketType = firstItemType ?? legacyType;

        return {
            orderId: order.id,
            status: order.status,
            paymentStatus: order.paymentStatus,
            mintStatus: order.mintStatus,
            expiresAt: order.expiresAt,
            paidAt: order.paidAt,
            refundReason: order.refundReason ?? null,
            refundedAt: order.refundedAt ?? null,
            ticketTypeId: order.ticketTypeId,
            ticketId: order.ticketId,
            quantity: order.quantity,
            seat: order.seat,
            seatId: order.seatId,
            paymentMethod: order.paymentMethod,
            priceSol: order.priceSol,
            priceFiat: order.priceFiat,
            currency: order.currency,
            priceBreakdown: {
                ticketPrice,
                serviceFee: order.serviceFee !== null && order.serviceFee !== undefined ? Number(order.serviceFee) : 0,
                paymentFee: order.paymentFee !== null && order.paymentFee !== undefined ? Number(order.paymentFee) : 0,
                total: order.totalAmount !== null && order.totalAmount !== undefined ? Number(order.totalAmount) : 0,
            },
            event: order.event ? {
                id: order.event.id,
                title: order.event.title,
                slug: order.event.slug,
                imageUrl: order.event.imageUrl,
                startAt: order.event.startAt,
                venueName: order.event.venue,
            } : null,
            ticketType,
            items,
        };
    }

    // ─── ADMIN: LIST ORDERS ───────────────────────────────────

    async findAllByAdmin(query: AdminOrderQueryDto, user: JwtPayload) {
        const page = Math.max(1, Number.parseInt(query.page ?? '1', 10) || 1);
        const limit = Math.min(
            100,
            Math.max(1, Number.parseInt(query.limit ?? '20', 10) || 20),
        );
        const skip = (page - 1) * limit;

        const where: Record<string, unknown> = {};

        // Organizer scoping: admins see all, organizers see only their events
        if (user.organizerId) {
            where.event = { organizerId: user.organizerId };
        }

        if (query.status) where.status = query.status;
        if (query.paymentStatus) where.paymentStatus = query.paymentStatus;
        if (query.eventId) where.eventId = query.eventId;
        if (query.paymentMethod) where.paymentMethod = query.paymentMethod;

        // Search by email or order ID
        if (query.search) {
            const search = query.search.trim();
            where.OR = [
                { buyerEmail: { contains: search, mode: 'insensitive' } },
                { id: { contains: search, mode: 'insensitive' } },
            ];
        }

        const [orders, total] = await Promise.all([
            this.prisma.order.findMany({
                where,
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' },
                include: {
                    event: {
                        select: { id: true, title: true, slug: true, venue: true, address: true },
                    },
                    items: {
                        select: { id: true },
                    },
                    payments: {
                        orderBy: { createdAt: 'desc' },
                        take: 1,
                        select: {
                            id: true,
                            status: true,
                            method: true,
                            externalId: true,
                        },
                    },
                },
            }),
            this.prisma.order.count({ where }),
        ]);

        return {
            data: orders.map((o) => ({
                id: o.id,
                eventId: o.eventId,
                event: o.event,
                buyerEmail: o.buyerEmail,
                buyerPhone: o.buyerPhone,
                quantity: o.quantity,
                itemsCount: o.items.length,
                totalAmount: o.totalAmount ? Number(o.totalAmount) : null,
                currency: o.currency,
                paymentMethod: o.paymentMethod,
                status: o.status,
                paymentStatus: o.paymentStatus,
                lastPayment: o.payments[0] ?? null,
                createdAt: o.createdAt,
            })),
            total,
            page,
            limit,
        };
    }

    // ─── ADMIN: ORDER DETAIL ─────────────────────────────────

    async findOneByAdmin(orderId: string, user: JwtPayload) {
        const order = await this.prisma.order.findUnique({
            where: { id: orderId },
            include: {
                event: {
                    select: {
                        id: true,
                        title: true,
                        slug: true,
                        startAt: true,
                        venue: true,
                        address: true,
                        organizerId: true,
                    },
                },
                items: {
                    include: {
                        ticketType: {
                            select: { id: true, name: true },
                        },
                        ticket: {
                            select: { id: true, mintAddress: true, status: true },
                        },
                    },
                },
                payments: {
                    orderBy: { createdAt: 'desc' },
                    select: {
                        id: true,
                        method: true,
                        externalId: true,
                        amount: true,
                        currency: true,
                        txSignature: true,
                        amountSol: true,
                        status: true,
                        createdAt: true,
                    },
                },
                ticketType: {
                    select: { id: true, name: true },
                },
            },
        });

        if (!order) {
            throw new NotFoundException('Order not found');
        }

        // Anti-IDOR: organizer can only view orders for their events
        if (user.organizerId && order.event?.organizerId !== user.organizerId) {
            throw new NotFoundException('Order not found');
        }

        return {
            id: order.id,
            eventId: order.eventId,
            event: order.event ? {
                id: order.event.id,
                title: order.event.title,
                slug: order.event.slug,
                startAt: order.event.startAt,
                venue: order.event.venue,
                address: order.event.address,
            } : null,
            buyerEmail: order.buyerEmail,
            buyerPhone: order.buyerPhone,
            buyerWallet: order.buyerWallet,
            quantity: order.quantity,
            priceFiat: order.priceFiat ? Number(order.priceFiat) : null,
            priceSol: order.priceSol ? Number(order.priceSol) : null,
            currency: order.currency,
            serviceFee: order.serviceFee ? Number(order.serviceFee) : null,
            paymentFee: order.paymentFee ? Number(order.paymentFee) : null,
            totalAmount: order.totalAmount ? Number(order.totalAmount) : null,
            paymentMethod: order.paymentMethod,
            status: order.status,
            paymentStatus: order.paymentStatus,
            mintStatus: order.mintStatus,
            refundReason: order.refundReason,
            refundedAt: order.refundedAt,
            createdAt: order.createdAt,
            expiresAt: order.expiresAt,
            items: order.items.map((item) => ({
                id: item.id,
                ticketTypeName: item.ticketType?.name ?? null,
                seat: item.seat,
                priceFiat: item.priceFiat ? Number(item.priceFiat) : null,
                ticketId: item.ticketId,
                ticket: item.ticket,
            })),
            payments: order.payments.map((p) => ({
                id: p.id,
                method: p.method,
                externalId: p.externalId,
                amount: p.amount ? Number(p.amount) : null,
                currency: p.currency,
                txSignature: p.txSignature,
                amountSol: p.amountSol ? Number(p.amountSol) : null,
                status: p.status,
                createdAt: p.createdAt,
            })),
            ticketType: order.ticketType,
        };
    }

    // ─── ADMIN: SUMMARY ──────────────────────────────────────

    async getAdminSummary(user: JwtPayload) {
        const where: Record<string, unknown> = {};
        if (user.organizerId) {
            where.event = { organizerId: user.organizerId };
        }

        const [total, byStatus, revenue] = await Promise.all([
            this.prisma.order.count({ where }),
            this.prisma.order.groupBy({
                by: ['status'],
                where,
                _count: { id: true },
            }),
            this.prisma.order.aggregate({
                where: { ...where, paymentStatus: 'paid' },
                _sum: { totalAmount: true },
            }),
        ]);

        const statusMap: Record<string, number> = {};
        for (const row of byStatus) {
            statusMap[row.status] = row._count.id;
        }

        return {
            total,
            completed: statusMap['completed'] ?? 0,
            pending: statusMap['pending'] ?? 0,
            cancelled: statusMap['cancelled'] ?? 0,
            expired: statusMap['expired'] ?? 0,
            totalRevenue: revenue._sum.totalAmount ? Number(revenue._sum.totalAmount) : 0,
        };
    }

    // ─── ADMIN: MINT RECOVERY ────────────────────────────────

    async resetMintStatus(orderId: string) {
        return this.prisma.order.update({
            where: { id: orderId },
            data: { mintStatus: 'pending' },
        });
    }

    async getFailedMintOrders() {
        return this.prisma.order.findMany({
            where: {
                mintStatus: 'failed',
                paymentStatus: 'paid',
            },
            select: { id: true },
            take: 10,
        });
    }
}
