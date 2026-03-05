import {
    Injectable,
    Inject,
    Logger,
    BadRequestException,
    NotFoundException,
    UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import Redis from 'ioredis';
import { PrismaService } from '../../prisma/prisma.service';
import { OrdersService } from '../orders/orders.service';
import { TicketsService } from '../tickets/tickets.service';
import { PaymentGateway, PaymentData } from './interfaces/payment-gateway.interface';

@Injectable()
export class PaymentsService {
    private readonly logger = new Logger(PaymentsService.name);
    private readonly gatewayMap = new Map<string, PaymentGateway>();

    constructor(
        private readonly prisma: PrismaService,
        private readonly ordersService: OrdersService,
        private readonly ticketsService: TicketsService,
        @Inject('REDIS_CLIENT') private readonly redis: Redis,
        @Inject('PAYMENT_GATEWAYS') gateways: PaymentGateway[],
    ) {
        for (const gw of gateways) {
            this.gatewayMap.set(gw.name, gw);
        }
        this.logger.log(
            `Payment gateways registered: ${[...this.gatewayMap.keys()].join(', ')}`,
        );
    }

    // ─── PROCESS PAYMENT ──────────────────────────────────────

    /**
     * Resolve the correct gateway, create a payment record, and
     * return gateway-specific data (QR URL, clientSecret, etc.)
     */
    async processPayment(
        orderId: string,
        method: string,
    ): Promise<PaymentData> {
        const gateway = this.resolveGateway(method);

        const order = await this.prisma.order.findUnique({
            where: { id: orderId },
        });
        if (!order) throw new NotFoundException('Order not found');

        // Guard: prevent duplicate Payment records if called twice for same order
        if (order.paymentStatus !== 'pending') {
            this.logger.warn(`processPayment called on non-pending order ${orderId}, paymentStatus=${order.paymentStatus}`);
            // Return cached paymentData from existing Payment record
            const existingPayment = await this.prisma.payment.findFirst({
                where: { orderId },
                orderBy: { createdAt: 'desc' },
            });
            if (existingPayment?.rawResponse) {
                return existingPayment.rawResponse as unknown as PaymentData;
            }
        }

        // Create payment via gateway
        const paymentData = await gateway.createPayment({
            id: order.id,
            eventId: order.eventId,
            priceFiat: order.priceFiat ? Number(order.priceFiat) : null,
            priceSol: order.priceSol ? Number(order.priceSol) : null,
            currency: order.currency,
            buyerEmail: order.buyerEmail,
        });

        // Save Payment record to DB
        await this.prisma.payment.create({
            data: {
                orderId: order.id,
                method,
                externalId: (paymentData.externalId as string) || null,
                amount: order.priceFiat,
                currency: order.currency,
                status: 'pending',
                rawResponse: paymentData as unknown as Prisma.InputJsonValue,
            },
        });

        // Update order status to processing
        await this.prisma.order.update({
            where: { id: orderId },
            data: { paymentStatus: 'processing' },
        });

        this.logger.log(
            `Payment initiated: order=${orderId}, method=${method}, externalId=${paymentData.externalId}`,
        );

        return paymentData;
    }

    // ─── HANDLE WEBHOOK ───────────────────────────────────────

    /**
     * Process an incoming payment webhook.
     *
     * Idempotency: Redis SET NX EX 86400 on webhookId.
     * Flow: verify sig → idempotency → update order → trigger mint.
     */
    async handleWebhook(
        method: string,
        payload: Record<string, unknown>,
        signature: string,
    ): Promise<{ processed: boolean }> {
        const gateway = this.resolveGateway(method);

        // 1. Verify webhook signature
        if (!gateway.verifyWebhook(payload, signature)) {
            throw new UnauthorizedException('Invalid webhook signature');
        }

        // 2. Extract order ID
        const orderId = gateway.parseWebhookOrderId(payload);
        if (!orderId) {
            throw new BadRequestException('Cannot extract orderId from webhook payload');
        }

        // 3. Redis idempotency (SET NX EX 86400 = 24h)
        const webhookKey = `webhook:${method}:${orderId}`;
        const isNew = await this.redis.set(webhookKey, '1', 'EX', 86400, 'NX');
        if (!isNew) {
            this.logger.log(`Webhook already processed: ${webhookKey}`);
            return { processed: false };
        }

        // 4. Load and validate order
        const order = await this.prisma.order.findUnique({
            where: { id: orderId },
        });
        if (!order) {
            this.logger.warn(`Webhook for unknown order: ${orderId}`);
            return { processed: false };
        }
        if (order.paymentStatus === 'paid') {
            this.logger.log(`Order already paid: ${orderId}`);
            return { processed: false };
        }

        // 5. Update order → paid
        await this.prisma.$transaction(async (tx) => {
            await tx.order.update({
                where: { id: orderId },
                data: {
                    paymentStatus: 'paid',
                    paidAt: new Date(),
                    status: 'processing',
                },
            });

            // Update the Payment record
            await tx.payment.updateMany({
                where: { orderId, method },
                data: {
                    status: 'confirmed',
                    rawResponse: payload as unknown as Prisma.InputJsonValue,
                },
            });
        });

        this.logger.log(`Payment confirmed via webhook: order=${orderId}, method=${method}`);

        // 6. Trigger mint (fire-and-forget, errors caught inside)
        this.mintForOrder(orderId).catch((err) => {
            this.logger.error(`Mint failed for order ${orderId}: ${err.message}`);
        });

        return { processed: true };
    }

    // ─── MINT FOR ORDER ───────────────────────────────────────

    /**
     * Mint NFT ticket(s) for a paid order.
     *
     * Order lifecycle: paid → minting → completed (or mint_failed).
     */
    async mintForOrder(orderId: string): Promise<void> {
        // Update mint_status → minting
        const order = await this.prisma.order.update({
            where: { id: orderId },
            data: { mintStatus: 'minting' },
            include: { event: true, ticketType: true },
        });

        try {
            // Mint each ticket in the quantity
            for (let i = 0; i < order.quantity; i++) {
                // FIX C2: Use mintForPaidOrder() which does NOT re-increment minted_count.
                // The slot was already reserved during OrdersService.createOrder().
                const mintResult = await this.ticketsService.mintForPaidOrder({
                    eventId: order.eventId,
                    ticketTypeId: order.ticketTypeId,
                    ownerWallet: order.buyerWallet || undefined,
                    buyerEmail: order.buyerEmail || undefined,
                    seat: order.seat || undefined,
                });

                // Link first ticket to the order
                if (i === 0) {
                    await this.prisma.order.update({
                        where: { id: orderId },
                        data: { ticketId: mintResult.id },
                    });
                }
            }

            // Mark completed
            await this.prisma.order.update({
                where: { id: orderId },
                data: {
                    mintStatus: 'minted',
                    status: 'completed',
                },
            });

            this.logger.log(`Order completed with mint: ${orderId}`);
        } catch (err) {
            this.logger.error(`Mint failed for order ${orderId}: ${err.message}`);
            await this.prisma.order.update({
                where: { id: orderId },
                data: { mintStatus: 'failed' },
            });
        }
    }

    // ─── GET ORDER ────────────────────────────────────────────

    /**
     * Get order details (public endpoint for buyer polling).
     */
    async getOrder(orderId: string) {
        return this.ordersService.findOne(orderId);
    }

    // ─── HELPERS ──────────────────────────────────────────────

    private resolveGateway(method: string): PaymentGateway {
        const gateway = this.gatewayMap.get(method);
        if (!gateway) {
            throw new BadRequestException(
                `Unsupported payment method: ${method}. Supported: ${[...this.gatewayMap.keys()].join(', ')}`,
            );
        }
        return gateway;
    }
}
