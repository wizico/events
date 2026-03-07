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
                include: { event: true, ticketType: true },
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

        // 3. Venue guard: event with venue requires seatId
        if (event.venueId && !dto.seatId) {
            throw new BadRequestException(
                'seatId is required for events with a venue/seatmap',
            );
        }

        // 4. Seat lock verification (if seatId provided)
        // NOTE: dto.seatId = venueSeatId (from the seatmap), not EventSeat.id
        let resolvedEventSeatId: string | null = null;
        let venueSeatId: string | null = null;
        if (dto.seatId) {
            venueSeatId = dto.seatId;
            const eventSeat = await this.prisma.eventSeat.findUnique({
                where: {
                    eventId_venueSeatId: { eventId, venueSeatId: dto.seatId },
                },
            });
            if (!eventSeat) {
                throw new NotFoundException('EventSeat not found');
            }
            if (eventSeat.status !== 'locked') {
                throw new ConflictException('Seat is not locked — lock it first');
            }
            if (eventSeat.lockedBy !== sessionId) {
                throw new ConflictException('Seat is locked by another session');
            }
            resolvedEventSeatId = eventSeat.id;
        }

        // 5. Load ticket type for pricing
        const ticketType = await this.prisma.ticketType.findUnique({
            where: { id: dto.ticketTypeId },
        });
        if (!ticketType) throw new NotFoundException('TicketType not found');
        if (ticketType.eventId !== eventId) {
            throw new BadRequestException('TicketType does not belong to this event');
        }

        // 6. Calculate price breakdown (fee resolution: event → organizer → ENV)
        const serviceFeePercent = event.serviceFeePercent
            ?? event.organizer?.serviceFeePercent
            ?? null; // null → PricingService uses ENV default
        const ticketPrice = ticketType.priceFiat
            ? Number(ticketType.priceFiat) * dto.quantity
            : 0;
        const priceBreakdown = this.pricingService.calculatePrice(
            ticketPrice,
            dto.paymentMethod,
            // FIX C1: use != null so that 0% is not treated as "no override"
            serviceFeePercent != null ? Number(serviceFeePercent) : null,
        );

        // Reserve + create in a single transaction.
        // FIX M1: catch P2002 (unique violation on idempotencyKey) for concurrent
        // requests — retry with findUnique instead of crashing.
        const orderExpiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 min TTL

        try {
            const order = await this.prisma.$transaction(async (tx) => {
                // 7. Atomic reserve: increment minted_count
                const reserved = await tx.$executeRawUnsafe(
                    `UPDATE ticket_types
                     SET minted_count = minted_count + $1
                     WHERE id = $2
                       AND (max_supply IS NULL OR minted_count + $1 <= max_supply)`,
                    dto.quantity,
                    dto.ticketTypeId,
                );
                if (reserved === 0) {
                    throw new ConflictException('Sold out');
                }

                // FIX C2: Extend seat lock to match order TTL (15 min > 5 min lock)
                if (resolvedEventSeatId) {
                    await tx.eventSeat.update({
                        where: { id: resolvedEventSeatId },
                        data: { lockedUntil: orderExpiresAt },
                    });
                }

                // 8. Create order (inside same transaction)
                return tx.order.create({
                    data: {
                        eventId,
                        ticketTypeId: dto.ticketTypeId,
                        quantity: dto.quantity,
                        seat: dto.seat,
                        seatId: resolvedEventSeatId, // FIX m4: always EventSeat.id or null
                        idempotencyKey: idempotencyKey || null,
                        buyerWallet: dto.buyerWallet,
                        buyerEmail: dto.buyerEmail,
                        buyerPhone: dto.buyerPhone,
                        paymentMethod: dto.paymentMethod,
                        priceSol: ticketType.priceSol,
                        priceFiat: ticketType.priceFiat,
                        currency: ticketType.currency,
                        serviceFee: priceBreakdown.serviceFee,
                        paymentFee: priceBreakdown.paymentFee,
                        totalAmount: priceBreakdown.total,
                        expiresAt: orderExpiresAt,
                        status: 'pending',
                    },
                    include: { event: true, ticketType: true },
                });
            });

            this.logger.log(`Order created: ${order.id}, event=${eventId}`);
            return this.formatOrderResponse(order);
        } catch (err) {
            // M1: concurrent idempotency — unique constraint on idempotency_key
            if (
                err instanceof Prisma.PrismaClientKnownRequestError &&
                err.code === 'P2002' &&
                idempotencyKey
            ) {
                const existing = await this.prisma.order.findUnique({
                    where: { idempotencyKey },
                    include: { event: true, ticketType: true },
                });
                if (existing) return this.formatOrderResponse(existing);
            }
            throw err;
        }
    }

    // ─── FIND ONE ─────────────────────────────────────────────

    async findOne(orderId: string) {
        const order = await this.prisma.order.findUnique({
            where: { id: orderId },
            include: { event: true, ticketType: true },
        });
        if (!order) throw new NotFoundException('Order not found');
        return order;
    }

    /**
     * Lookup custodial wallet authToken for a completed order's ticket.
     * C1 FIX: Use typed Prisma client instead of `as any`.
     */
    private async getAuthTokenForTicket(ticketId: string | null): Promise<string | null> {
        if (!ticketId) return null;
        try {
            const wallet = await this.prisma.custodialWallet.findFirst({
                where: { ticketId },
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
        // C2 FIX: No walletAuthToken in public response (IDOR protection)
        return this.formatOrderResponse(order);
    }

    /**
     * Order response WITH auth token — only for server-side success page.
     * C2 FIX: Separate method so public polling never leaks authToken.
     */
    async findOneWithAuthToken(orderId: string) {
        const order = await this.findOne(orderId);
        let walletAuthToken: string | null = null;
        if (order.status === 'completed' && order.ticketId) {
            walletAuthToken = await this.getAuthTokenForTicket(order.ticketId);
        }
        return { ...this.formatOrderResponse(order), walletAuthToken };
    }

    // ─── CANCEL ORDER ─────────────────────────────────────────

    async cancelOrder(orderId: string) {
        // FIX C2: Move findUnique + status check INSIDE transaction
        // to prevent TOCTOU race with concurrent cancel/expire.
        // FIX C3: Move Redis DEL OUTSIDE transaction so it only
        // executes after Postgres commit succeeds.
        const result = await this.prisma.$transaction(async (tx) => {
            const order = await tx.order.findUnique({
                where: { id: orderId },
            });
            if (!order) throw new NotFoundException('Order not found');
            if (order.status !== 'pending') {
                throw new ConflictException('Only pending orders can be cancelled');
            }

            // Restore minted_count (M2: underflow guard)
            await tx.$executeRawUnsafe(
                `UPDATE ticket_types
                 SET minted_count = minted_count - $1
                 WHERE id = $2
                   AND minted_count >= $1`,
                order.quantity,
                order.ticketTypeId,
            );

            // Unlock seat if present (DB only — Redis after commit)
            // FIX C1: look up venueSeatId for Redis key cleanup
            let venueSeatIdForRedis: string | null = null;
            if (order.seatId) {
                const eventSeat = await tx.eventSeat.update({
                    where: { id: order.seatId },
                    data: { status: 'available', lockedBy: null, lockedUntil: null },
                });
                venueSeatIdForRedis = eventSeat.venueSeatId;
            }

            // Mark cancelled
            await tx.order.update({
                where: { id: orderId },
                data: { status: 'cancelled' },
            });

            return { ...order, venueSeatIdForRedis };
        });

        // Redis DEL after successful Postgres commit (FIX C1: use venueSeatId)
        if (result.venueSeatIdForRedis) {
            await this.redis.del(`seat:${result.eventId}:${result.venueSeatIdForRedis}`);
        }

        this.logger.log(`Order cancelled: ${orderId}`);
        return { orderId, status: 'cancelled' };
    }

    // ─── EXPIRE ORDERS (CRON) ────────────────────────────────

    /** M3: batch processing — 100 orders per iteration to limit memory */
    private static readonly EXPIRE_BATCH_SIZE = 100;

    @Cron('0 */1 * * * *') // every minute
    async expireOrders(): Promise<void> {
        let processed = 0;

        // eslint-disable-next-line no-constant-condition
        while (true) {
            const batch = await this.prisma.order.findMany({
                where: {
                    status: 'pending',
                    expiresAt: { lt: new Date() },
                },
                include: { event: true },
                take: OrdersService.EXPIRE_BATCH_SIZE,
            });

            if (batch.length === 0) break;

            this.logger.log(`Expiring batch of ${batch.length} order(s)...`);

            for (const order of batch) {
                try {
                    const expVenueSeatId = await this.prisma.$transaction(async (tx) => {
                        // Guard: re-check status inside transaction to prevent double-expire
                        const current = await tx.order.findUnique({
                            where: { id: order.id },
                        });
                        if (!current || current.status !== 'pending') return null;

                        // 1. Restore reserved slot (M2: underflow guard)
                        await tx.$executeRawUnsafe(
                            `UPDATE ticket_types
                             SET minted_count = minted_count - $1
                             WHERE id = $2
                               AND minted_count >= $1`,
                            order.quantity,
                            order.ticketTypeId,
                        );

                        // 2. Unlock seat if seatmap order
                        // FIX C1: get venueSeatId for Redis key
                        let vSeatId: string | null = null;
                        if (order.seatId) {
                            const es = await tx.eventSeat.update({
                                where: { id: order.seatId },
                                data: {
                                    status: 'available',
                                    lockedBy: null,
                                    lockedUntil: null,
                                },
                            });
                            vSeatId = es.venueSeatId;
                        }

                        // 3. Mark order expired
                        await tx.order.update({
                            where: { id: order.id },
                            data: { status: 'expired' },
                        });

                        return vSeatId;
                    });

                    // Outside transaction: Redis + WS (non-critical, after commit)
                    // FIX C1: use venueSeatId returned from transaction
                    if (expVenueSeatId) {
                        await this.redis.del(`seat:${order.eventId}:${expVenueSeatId}`);

                        // WS broadcast requires venueId from event
                        if (order.event?.venueId) {
                            this.seatsGateway.emitToRoom(
                                order.event.venueId,
                                order.eventId,
                                'seat_unlocked',
                                { seatId: order.seatId },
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

    // FIX M5: Proper Prisma type instead of `any`.
    // FIX C2: Response strips buyerEmail/buyerPhone/buyerWallet (IDOR protection).
    formatOrderResponse(
        order: Prisma.OrderGetPayload<{ include: { event: true; ticketType: true } }>,
    ) {
        return {
            orderId: order.id,
            status: order.status,
            paymentStatus: order.paymentStatus,
            mintStatus: order.mintStatus,
            expiresAt: order.expiresAt,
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
                // m6: ticketPrice = per-unit price × quantity (total, not per-unit)
                ticketPrice: order.priceFiat != null ? Number(order.priceFiat) * (order.quantity ?? 1) : 0,
                serviceFee: order.serviceFee != null ? Number(order.serviceFee) : 0,
                paymentFee: order.paymentFee != null ? Number(order.paymentFee) : 0,
                total: order.totalAmount != null ? Number(order.totalAmount) : 0,
            },
            event: order.event ? {
                id: order.event.id,
                title: order.event.title,
                slug: order.event.slug,
                imageUrl: order.event.imageUrl,
                startAt: order.event.startAt,
                venueName: order.event.venue,
            } : null,
            ticketType: order.ticketType ? {
                id: order.ticketType.id,
                name: order.ticketType.name,
            } : null,
        };
    }
}

