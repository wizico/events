import {
    Controller,
    Get,
    Post,
    Param,
    Body,
    Headers,
    Req,
    ParseUUIDPipe,
    HttpCode,
    HttpStatus,
    Logger,
    Inject,
} from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { OrdersService } from '../orders/orders.service';
import { CreateOrderDto } from '../orders/dto/create-order.dto';
import { ConfirmSolDto } from './dto/confirm-sol.dto';

interface RawBodyRequest {
    rawBody?: Buffer;
}

@Controller()
export class PaymentsController {
    private readonly logger = new Logger(PaymentsController.name);

    constructor(
        @Inject(PaymentsService) private readonly paymentsService: PaymentsService,
        @Inject(OrdersService) private readonly ordersService: OrdersService,
    ) { }

    // ─── PURCHASE (primary endpoint) ──────────────────────────

    /**
     * POST /events/:eventId/purchase
     * Public endpoint — no JWT required.
     * Creates an order + initiates payment → returns { orderId, paymentData }.
     */
    @Post('events/:eventId/purchase')
    async purchase(
        @Param('eventId', ParseUUIDPipe) eventId: string,
        @Body() dto: CreateOrderDto,
        @Headers('idempotency-key') idempotencyKey?: string,
        @Headers('x-session-id') sessionId?: string,
    ) {
        // 1. Create order (atomic slot reservation)
        const orderResult = await this.ordersService.createOrder(
            eventId,
            dto,
            idempotencyKey,
            sessionId,
        );

        // FIX C3: If idempotency returned an already-processing order,
        // return existing order data. paymentStatus tells us if payment was already initiated.
        // A fresh order has paymentStatus='pending'; after processPayment it becomes 'processing'.
        if (orderResult.paymentStatus && orderResult.paymentStatus !== 'pending') {
            return {
                orderId: orderResult.orderId,
                status: orderResult.status,
                expiresAt: orderResult.expiresAt,
                priceBreakdown: orderResult.priceBreakdown,
                paymentData: null, // buyer already has payment data from first request
            };
        }

        // 2. Initiate payment via gateway.
        // FIX C1: If processPayment fails, cancel the order to release the reserved slot.
        let paymentData;
        try {
            paymentData = await this.paymentsService.processPayment(
                orderResult.orderId,
                dto.paymentMethod,
            );
        } catch (err: unknown) {
            this.logger.error(
                `Payment initiation failed for order ${orderResult.orderId}, cancelling: ${err instanceof Error ? err.message : String(err)}`,
            );
            await this.ordersService.cancelOrder(orderResult.orderId).catch((cancelErr: unknown) => {
                this.logger.error(`Failed to cancel order ${orderResult.orderId}: ${cancelErr instanceof Error ? cancelErr.message : String(cancelErr)}`);
            });
            throw err;
        }

        return {
            orderId: orderResult.orderId,
            status: orderResult.status,
            expiresAt: orderResult.expiresAt,
            priceBreakdown: orderResult.priceBreakdown,
            paymentData,
        };
    }

    // ─── ORDER OPERATIONS ─────────────────────────────────────

    /**
     * GET /orders/:orderId
     * Public endpoint — buyer polls every 3 sec.
     */
    @Get('orders/:orderId')
    async getOrder(@Param('orderId', ParseUUIDPipe) orderId: string) {
        return this.paymentsService.getOrder(orderId);
    }

    /**
     * GET /orders/:orderId/success
     * C2 FIX: Server-side only — includes walletAuthToken for the success page.
     * Separated from getOrder to avoid leaking authToken during public polling.
     */
    @Get('orders/:orderId/success')
    async getOrderSuccess(@Param('orderId', ParseUUIDPipe) orderId: string) {
        return this.ordersService.findOneWithAuthToken(orderId);
    }

    /**
     * POST /orders/:orderId/confirm-sol
     * Confirm a SOL payment by providing the TX signature.
     * Marks order as paid and triggers mint.
     * TODO: Add on-chain TX verification via Solana RPC.
     */
    @Post('orders/:orderId/confirm-sol')
    @HttpCode(HttpStatus.OK)
    async confirmSol(
        @Param('orderId', ParseUUIDPipe) orderId: string,
        @Body() dto: ConfirmSolDto,
    ) {
        this.logger.log(`SOL confirm requested: order=${orderId}, tx=${dto.txSignature}`);
        return this.paymentsService.confirmSolPayment(orderId, dto.txSignature);
    }

    // ─── WEBHOOKS ─────────────────────────────────────────────
    // No JWT — signature verification handled by each gateway.

    /**
     * POST /webhooks/kaspi
     * Kaspi payment webhook.
     */
    @Post('webhooks/kaspi')
    @HttpCode(HttpStatus.OK)
    async kaspiWebhook(
        @Body() body: Record<string, unknown>,
        @Headers('x-kaspi-signature') signature?: string,
    ) {
        return this.paymentsService.handleWebhook('kaspi', body, signature || '');
    }

    /**
     * POST /webhooks/stripe
     * Stripe payment webhook — uses raw body for signature verification.
     */
    @Post('webhooks/stripe')
    @HttpCode(HttpStatus.OK)
    async stripeWebhook(
        @Req() req: RawBodyRequest,
        @Body() body: Record<string, unknown>,
        @Headers('stripe-signature') signature?: string,
    ) {
        // C2: Pass raw body separately — don't mix into the parsed payload
        return this.paymentsService.handleWebhook('stripe', body, signature || '', req.rawBody);
    }

    /**
     * POST /webhooks/cloudpayments
     * CloudPayments callback.
     */
    @Post('webhooks/cloudpayments')
    @HttpCode(HttpStatus.OK)
    async cloudpaymentsWebhook(
        @Body() body: Record<string, unknown>,
        @Headers('x-content-hmac') signature?: string,
    ) {
        return this.paymentsService.handleWebhook('cloudpayments', body, signature || '');
    }
}
