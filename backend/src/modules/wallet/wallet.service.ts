import {
    Injectable,
    Inject,
    Logger,
    NotFoundException,
    ConflictException,
    InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import nacl from 'tweetnacl';
import bs58 from 'bs58';
import { randomBytes } from 'crypto';

/** QR payload TTL in seconds */
const QR_TTL_SECONDS = 300; // 5 minutes

@Injectable()
export class WalletService {
    private readonly logger = new Logger(WalletService.name);
    private gateKeypair?: nacl.SignKeyPair;

    constructor(
        @Inject(PrismaService) private readonly prisma: PrismaService,
        @Inject(ConfigService) private readonly configService: ConfigService,
    ) {
        const gateKey = this.configService.get<string>('GATE_AUTHORITY_PRIVATE_KEY', '');
        if (gateKey) {
            this.gateKeypair = nacl.sign.keyPair.fromSecretKey(bs58.decode(gateKey));
        }
    }

    /**
     * Get full ticket details for an attendee.
     * No organizer check — scoped to ticketId from JWT.
     */
    async getTicket(ticketId: string) {
        const ticket = await this.prisma.ticket.findUnique({
            where: { id: ticketId },
            include: {
                event: {
                    select: {
                        id: true,
                        title: true,
                        venue: true,
                        address: true,
                        startAt: true,
                        endAt: true,
                        status: true,
                        imageUrl: true,
                    },
                },
                ticketType: {
                    select: {
                        id: true,
                        name: true,
                        description: true,
                        maxEntries: true,
                        transferable: true,
                        priceSol: true,
                        priceFiat: true,
                        currency: true,
                    },
                },
            },
        });

        if (!ticket) {
            throw new NotFoundException('Ticket not found');
        }

        return ticket;
    }

    /**
     * Generate a signed QR payload for an attendee's ticket.
     * Same logic as TicketsService.generateQr but without organizer check.
     */
    async generateQr(ticketId: string) {
        const ticket = await this.prisma.ticket.findUnique({
            where: { id: ticketId },
            include: { event: true },
        });

        if (!ticket) {
            throw new NotFoundException('Ticket not found');
        }

        if (ticket.status !== 'active') {
            throw new ConflictException(
                `Cannot generate QR for ticket with status "${ticket.status}"`,
            );
        }

        if (!this.gateKeypair) {
            throw new InternalServerErrorException(
                'GATE_AUTHORITY_PRIVATE_KEY is not configured',
            );
        }

        // Build payload
        const now = Math.floor(Date.now() / 1000);
        const payload = {
            v: 1 as const,
            eid: ticket.eventId,
            tid: ticket.id,
            mint: ticket.mintAddress,
            wal: ticket.ownerWallet,
            exp: now + QR_TTL_SECONDS,
            non: randomBytes(12).toString('hex'),
        };

        // Sign with gate authority
        const message = Buffer.from(JSON.stringify(payload));
        const signature = nacl.sign.detached(message, this.gateKeypair.secretKey);

        const signedPayload = {
            ...payload,
            sig: bs58.encode(signature),
        };

        const qrPayload = Buffer.from(JSON.stringify(signedPayload)).toString('base64');

        return {
            qrPayload,
            expiresAt: new Date((now + QR_TTL_SECONDS) * 1000).toISOString(),
            refreshAfter: new Date((now + QR_TTL_SECONDS - 60) * 1000).toISOString(),
        };
    }

    // ─── Buyer Multi-Ticket / Multi-Order ─────────────────────────

    /**
     * Get all tickets for a buyer (by email through order items).
     * Path: OrderItem.ticketId → Ticket, OrderItem.orderId → Order.buyerEmail
     */
    async getTicketsByEmail(email: string) {
        const tickets = await this.prisma.ticket.findMany({
            where: {
                orderItems: {
                    some: {
                        order: { buyerEmail: email },
                    },
                },
            },
            include: {
                event: {
                    select: {
                        id: true,
                        title: true,
                        venue: true,
                        address: true,
                        startAt: true,
                        endAt: true,
                        status: true,
                        imageUrl: true,
                    },
                },
                ticketType: {
                    select: {
                        id: true,
                        name: true,
                        description: true,
                        maxEntries: true,
                        transferable: true,
                        priceSol: true,
                        priceFiat: true,
                        currency: true,
                    },
                },
            },
            orderBy: { createdAt: 'desc' },
        });

        return tickets;
    }

    /**
     * Get a specific ticket for a buyer (by ticket ID + email ownership check).
     * Verifies the ticket belongs to the buyer via order items.
     */
    async getTicketByIdForBuyer(ticketId: string, email: string) {
        const ticket = await this.prisma.ticket.findUnique({
            where: { id: ticketId },
            include: {
                event: {
                    select: {
                        id: true,
                        title: true,
                        venue: true,
                        address: true,
                        startAt: true,
                        endAt: true,
                        status: true,
                        imageUrl: true,
                    },
                },
                ticketType: {
                    select: {
                        id: true,
                        name: true,
                        description: true,
                        maxEntries: true,
                        transferable: true,
                        priceSol: true,
                        priceFiat: true,
                        currency: true,
                    },
                },
                orderItems: {
                    select: {
                        order: { select: { buyerEmail: true } },
                    },
                },
            },
        });

        if (!ticket) {
            throw new NotFoundException('Ticket not found');
        }

        // Verify ownership: at least one order item must belong to this buyer
        const isOwner = ticket.orderItems.some(
            (item) => item.order.buyerEmail === email,
        );

        if (!isOwner) {
            throw new NotFoundException('Ticket not found'); // IDOR-safe
        }

        // Strip orderItems from response
        const { orderItems: _, ...ticketData } = ticket;
        return ticketData;
    }

    /**
     * Lightweight ownership check — no full ticket data, only verifies
     * that the ticket belongs to the buyer. Used by QR endpoint to avoid
     * loading full ticket includes twice.
     */
    async verifyTicketOwnership(ticketId: string, email: string): Promise<void> {
        const count = await this.prisma.orderItem.count({
            where: {
                ticketId,
                order: { buyerEmail: email },
            },
        });

        if (count === 0) {
            throw new NotFoundException('Ticket not found');
        }
    }

    /**
     * Get all orders for a buyer (by email).
     */
    async getOrdersByEmail(email: string) {
        const orders = await this.prisma.order.findMany({
            where: { buyerEmail: email },
            include: {
                event: {
                    select: {
                        id: true,
                        title: true,
                        venue: true,
                        address: true,
                        startAt: true,
                        endAt: true,
                        imageUrl: true,
                    },
                },
                items: {
                    include: {
                        ticketType: {
                            select: { name: true },
                        },
                    },
                },
            },
            orderBy: { createdAt: 'desc' },
        });

        return orders.map((order) => ({
            id: order.id,
            status: order.status,
            paymentStatus: order.paymentStatus,
            paymentMethod: order.paymentMethod,
            quantity: order.quantity,
            totalAmount: order.totalAmount ? Number(order.totalAmount) : null,
            currency: order.currency,
            paidAt: order.paidAt,
            refundReason: order.refundReason ?? null,
            refundedAt: order.refundedAt ?? null,
            createdAt: order.createdAt,
            event: order.event,
            items: order.items.map((item) => ({
                id: item.id,
                ticketTypeName: item.ticketType?.name ?? null,
                seat: item.seat,
            })),
        }));
    }
}
