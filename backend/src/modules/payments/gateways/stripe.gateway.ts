import { Injectable, Inject, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import { PaymentGateway, PaymentData } from '../interfaces/payment-gateway.interface';

/**
 * Stripe payment gateway.
 *
 * createPayment → stripe.paymentIntents.create() → clientSecret.
 * Webhook → stripe.webhooks.constructEvent() for signature verification.
 */
@Injectable()
export class StripeGateway implements PaymentGateway {
    readonly name = 'stripe';
    private readonly logger = new Logger(StripeGateway.name);
    private readonly stripe: Stripe | null;
    private readonly webhookSecret: string;
    private readonly publishableKey: string;

    constructor(@Inject(ConfigService) private readonly config: ConfigService) {
        const secretKey = this.config.get<string>('STRIPE_SECRET_KEY', '');
        this.webhookSecret = this.config.get<string>('STRIPE_WEBHOOK_SECRET', '');
        this.publishableKey = this.config.get<string>('STRIPE_PUBLISHABLE_KEY', '');

        if (!secretKey) {
            this.logger.warn('STRIPE_SECRET_KEY is not set — Stripe payments will fail');
            this.stripe = null;
        } else {
            this.stripe = new Stripe(secretKey);
        }
    }

    async createPayment(order: {
        id: string;
        eventId: string;
        priceFiat?: number | null;
        currency: string;
        buyerEmail?: string | null;
    }): Promise<PaymentData> {
        const amountCents = Math.round((Number(order.priceFiat) || 0) * 100);

        this.logger.log(
            `Creating Stripe PaymentIntent: order=${order.id}, amount=${amountCents} cents`,
        );

        if (!this.stripe) {
            throw new Error('Stripe is not configured — STRIPE_SECRET_KEY is missing');
        }

        const intent = await this.stripe.paymentIntents.create({
            amount: amountCents,
            currency: (order.currency || 'USD').toLowerCase(),
            metadata: {
                orderId: order.id,
                eventId: order.eventId,
            },
            receipt_email: order.buyerEmail || undefined,
            automatic_payment_methods: { enabled: true },
        });

        return {
            method: 'stripe',
            clientSecret: intent.client_secret!,
            publishableKey: this.publishableKey,
            externalId: intent.id,
        };
    }

    /**
     * Verify Stripe webhook signature using constructEvent().
     * Requires the raw request body (Buffer) for HMAC verification.
     */
    verifyWebhook(_payload: unknown, signature: string, rawBody?: Buffer): boolean {
        if (!this.webhookSecret || !signature || !rawBody) return false;

        try {
            if (!this.stripe) return false;
            this.stripe.webhooks.constructEvent(
                rawBody,
                signature,
                this.webhookSecret,
            );
            return true;
        } catch (err) {
            this.logger.warn(`Stripe webhook verification failed: ${(err as Error).message}`);
            return false;
        }
    }

    /**
     * Extract orderId from Stripe webhook event payload.
     * Stripe sends: { type: 'payment_intent.succeeded', data: { object: { metadata: { orderId } } } }
     */
    parseWebhookOrderId(payload: Record<string, unknown>): string {
        const data = payload.data as Record<string, unknown> | undefined;
        const object = data?.object as Record<string, unknown> | undefined;
        const metadata = object?.metadata as Record<string, unknown> | undefined;
        return (metadata?.orderId as string) || '';
    }

    async refundPayment(order: {
        id: string;
        externalPaymentId: string;
        amount: number;
        currency: string;
    }): Promise<{ refundId: string }> {
        this.logger.log(
            `Refunding Stripe PaymentIntent: order=${order.id}, pi=${order.externalPaymentId}`,
        );

        if (!this.stripe) {
            throw new Error('Stripe is not configured — STRIPE_SECRET_KEY is missing');
        }

        const refund = await this.stripe.refunds.create({
            payment_intent: order.externalPaymentId,
        });

        return { refundId: refund.id };
    }
}
