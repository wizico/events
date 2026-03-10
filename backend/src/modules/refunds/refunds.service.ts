import {
    Injectable,
    Inject,
    Logger,
    BadRequestException,
    NotFoundException,
    InternalServerErrorException,
} from '@nestjs/common';
import Redis from 'ioredis';
import { PrismaService } from '../../prisma/prisma.service';
import { PaymentGateway } from '../payments/interfaces/payment-gateway.interface';
import { SeatsGateway } from '../venues/seats.gateway';
import { RefundQueueService } from './refund-queue.service';
import { MailService } from '../mail/mail.service';

/** 72 hours in milliseconds */
const REFUND_WINDOW_MS = 72 * 60 * 60 * 1000;

/** Threshold above which batch refunds are delegated to BullMQ queue */
const BATCH_QUEUE_THRESHOLD = 50;

@Injectable()
export class RefundsService {
    private readonly logger = new Logger(RefundsService.name);
    private readonly gatewayMap = new Map<string, PaymentGateway>();

    constructor(
        @Inject(PrismaService) private readonly prisma: PrismaService,
        @Inject('REDIS_CLIENT') private readonly redis: Redis,
        @Inject(SeatsGateway) private readonly seatsGateway: SeatsGateway,
        @Inject('PAYMENT_GATEWAYS') gateways: PaymentGateway[],
        @Inject(RefundQueueService) private readonly refundQueue: RefundQueueService,
        @Inject(MailService) private readonly mailService: MailService,
    ) {
        for (const gw of gateways) {
            this.gatewayMap.set(gw.name, gw);
        }
    }

    // ─── REFUND ORDER ─────────────────────────────────────────

    /**
     * Refund a single order.
     *
     * Steps:
     * 1. Validate order is completed, event hasn't started (unless admin).
     * 2. Buyer: enforce 72h refund window from paidAt.
     * 3. Call gateway refundPayment().
     * 4. Transaction: mark order refunded/cancelled, revoke tickets,
     *    restore minted_count, unlock seats.
     * 5. Post-commit: Redis DEL + WebSocket seat_unlocked.
     */
    async refundOrder(
        orderId: string,
        reason: string | undefined,
        isAdmin: boolean,
    ) {
        // 0. Distributed lock to prevent double refund
        const lockKey = `refund:lock:${orderId}`;
        const locked = await this.redis.set(lockKey, '1', 'EX', 30, 'NX');
        if (!locked) {
            throw new BadRequestException('Refund already in progress for this order');
        }

        try {
            return await this._doRefund(orderId, reason, isAdmin);
        } finally {
            await this.redis.del(lockKey);
        }
    }

    /** Internal: performs the actual refund logic (called under lock) */
    private async _doRefund(
        orderId: string,
        reason: string | undefined,
        isAdmin: boolean,
    ) {
        // 1. Load order with all relations
        const order = await this.prisma.order.findUnique({
            where: { id: orderId },
            include: {
                event: true,
                items: true,
                payments: { where: { status: 'confirmed' }, take: 1 },
            },
        });

        if (!order) throw new NotFoundException('Order not found');

        if (order.status !== 'completed') {
            throw new BadRequestException(
                `Cannot refund order with status "${order.status}". Only completed orders can be refunded.`,
            );
        }

        if (order.paymentStatus === 'refunded') {
            throw new BadRequestException('Order is already refunded');
        }

        // 2. Event check: event must not have started (unless admin)
        if (!isAdmin && order.event) {
            const now = new Date();
            if (order.event.startAt <= now) {
                throw new BadRequestException(
                    'Cannot refund after the event has started. Contact support for assistance.',
                );
            }
        }

        // 3. Buyer: 72h refund window
        if (!isAdmin && order.paidAt) {
            const windowEnd = new Date(order.paidAt.getTime() + REFUND_WINDOW_MS);
            if (new Date() > windowEnd) {
                throw new BadRequestException(
                    'Refund window (72 hours) has expired. Contact support for assistance.',
                );
            }
        }

        // 4. Call gateway refundPayment
        const payment = order.payments[0];
        const gateway = this.gatewayMap.get(order.paymentMethod);
        if (!gateway?.refundPayment) {
            throw new InternalServerErrorException(
                `Refund not supported for payment method: ${order.paymentMethod}`,
            );
        }

        const externalId = payment?.externalId || '';
        const totalFiat = order.totalAmount !== null && order.totalAmount !== undefined ? Number(order.totalAmount) : null;
        const legacyFiat = order.priceFiat !== null && order.priceFiat !== undefined ? Number(order.priceFiat) : 0;
        const refundAmount = totalFiat ?? legacyFiat;

        let refundId: string;
        try {
            const result = await gateway.refundPayment({
                id: order.id,
                externalPaymentId: externalId,
                amount: refundAmount,
                currency: order.currency,
            });
            refundId = result.refundId;
        } catch (err: unknown) {
            this.logger.error(
                `Gateway refund failed for order ${orderId}: ${err instanceof Error ? err.message : String(err)}`,
            );
            throw new InternalServerErrorException(
                'Payment gateway refund failed. Please try again later.',
            );
        }

        this.logger.log(`Gateway refund successful: order=${orderId}, refundId=${refundId}`);

        // 5. Transaction: update order + revoke tickets + restore counts + unlock seats
        const result = await this.prisma.$transaction(async (tx) => {
            // 5a. Mark order as refunded/cancelled
            await tx.order.update({
                where: { id: orderId },
                data: {
                    paymentStatus: 'refunded',
                    status: 'cancelled',
                    refundReason: reason ?? 'Buyer requested refund',
                    refundedAt: new Date(),
                },
            });

            // 5b. Update payment record
            if (payment) {
                await tx.payment.update({
                    where: { id: payment.id },
                    data: { status: 'refunded' },
                });
            }

            // 5c. Revoke all tickets linked to this order
            const ticketIds: string[] = [];
            if (order.items.length > 0) {
                for (const item of order.items) {
                    if (item.ticketId) ticketIds.push(item.ticketId);
                }
            } else if (order.ticketId) {
                ticketIds.push(order.ticketId);
            }

            if (ticketIds.length > 0) {
                await tx.ticket.updateMany({
                    where: { id: { in: ticketIds } },
                    data: { status: 'revoked' },
                });
            }

            // 5d. Group items by ticketTypeId → restore minted_count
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

            // 5e. Unlock seats
            const unlockedVenueSeatIds: string[] = [];

            if (order.items.length > 0) {
                for (const item of order.items) {
                    if (item.seatId) {
                        const es = await tx.eventSeat.update({
                            where: { id: item.seatId },
                            data: { status: 'available', lockedBy: null, lockedUntil: null, ticketId: null },
                        });
                        unlockedVenueSeatIds.push(es.venueSeatId);
                    }
                }
            } else if (order.seatId) {
                const es = await tx.eventSeat.update({
                    where: { id: order.seatId },
                    data: { status: 'available', lockedBy: null, lockedUntil: null, ticketId: null },
                });
                unlockedVenueSeatIds.push(es.venueSeatId);
            }

            return { eventId: order.eventId, unlockedVenueSeatIds, venueId: order.event?.venueId };
        });

        // 6. Post-commit: Redis DEL + WebSocket
        for (const vSeatId of result.unlockedVenueSeatIds) {
            await this.redis.del(`seat:${result.eventId}:${vSeatId}`);

            if (result.venueId) {
                this.seatsGateway.emitToRoom(
                    result.venueId,
                    result.eventId,
                    'seat_unlocked',
                    { seatId: vSeatId },
                );
            }
        }

        this.logger.log(`Order refunded: ${orderId}, reason="${reason ?? 'N/A'}"`);

        // Send refund email to buyer (best-effort)
        // A1 fix: skip if refund is part of event cancellation (buyer gets event-cancelled email instead)
        const isEventCancellation = reason?.toLowerCase().includes('отмен') ||
                                    reason?.toLowerCase().includes('cancel');
        if (order.buyerEmail && !isEventCancellation) {
            const totalFiatStr = refundAmount !== null && refundAmount !== undefined
                ? String(refundAmount) : '0';
            this.mailService.sendRefundProcessed({
                to: order.buyerEmail,
                eventTitle: order.event?.title || '',
                amount: totalFiatStr,
                currency: order.currency || 'KZT',
                orderId: order.id,
            }).catch((err: unknown) =>
                this.logger.error(`Failed to send refund email for ${orderId}: ${err}`),
            );
        }

        return { orderId, status: 'refunded', refundId };
    }

    /**
     * Refund all completed orders for a cancelled event.
     * Processes inline for ≤ BATCH_QUEUE_THRESHOLD orders,
     * delegates to BullMQ queue for larger batches.
     */
    async batchRefundByEvent(eventId: string) {
        const orders = await this.prisma.order.findMany({
            where: {
                eventId,
                status: 'completed',
                paymentStatus: { not: 'refunded' },
            },
            select: { id: true },
        });

        if (orders.length === 0) {
            this.logger.log(`No refundable orders found for event ${eventId}`);
            return { refunded: 0, failed: 0, queued: 0 };
        }

        this.logger.log(`Batch refund: ${orders.length} order(s) for event ${eventId}`);

        // Large batch → delegate to BullMQ queue
        if (orders.length > BATCH_QUEUE_THRESHOLD) {
            const orderIds = orders.map((o) => o.id);
            await this.refundQueue.addBatchRefundJobs(
                orderIds,
                `Event cancelled: ${eventId}`,
            );
            this.logger.log(
                `Batch refund queued: event=${eventId}, orders=${orders.length}`,
            );
            return { refunded: 0, failed: 0, queued: orders.length };
        }

        // Small batch → process inline
        let refunded = 0;
        let failed = 0;

        for (const { id } of orders) {
            try {
                await this.refundOrder(id, `Event cancelled: ${eventId}`, true);
                refunded++;
            } catch (err: unknown) {
                failed++;
                this.logger.error(
                    `Batch refund failed for order ${id}: ${err instanceof Error ? err.message : String(err)}`,
                );
            }
        }

        this.logger.log(`Batch refund complete: event=${eventId}, refunded=${refunded}, failed=${failed}`);
        return { refunded, failed, queued: 0 };
    }
}

