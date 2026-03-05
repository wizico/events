import { Injectable, Logger } from '@nestjs/common';
import { PaymentGateway, PaymentData } from '../interfaces/payment-gateway.interface';

/**
 * Stub gateway for Kaspi QR payments.
 * Returns mock data; real integration will replace this.
 */
@Injectable()
export class KaspiStubGateway implements PaymentGateway {
    readonly name = 'kaspi';
    private readonly logger = new Logger(KaspiStubGateway.name);

    async createPayment(order: {
        id: string;
        priceFiat?: number | null;
        currency: string;
    }): Promise<PaymentData> {
        this.logger.log(`[STUB] Kaspi payment for order ${order.id}`);
        return {
            method: 'kaspi',
            amount: Number(order.priceFiat) || 0,
            currency: order.currency,
            kaspiQrUrl: `https://kaspi.kz/pay/stub?orderId=${order.id}`,
            kaspiQrImage: 'data:image/png;base64,STUB_QR_IMAGE',
            externalId: `kaspi-stub-${order.id}`,
        };
    }

    verifyWebhook(_payload: unknown, _signature: string): boolean {
        // Stub: always accept
        this.logger.warn('[STUB] Kaspi webhook verification — always accepting');
        return true;
    }

    parseWebhookOrderId(payload: Record<string, unknown>): string {
        return (payload.orderId as string) || '';
    }
}

/**
 * Stub gateway for Stripe payments.
 */
@Injectable()
export class StripeStubGateway implements PaymentGateway {
    readonly name = 'stripe';
    private readonly logger = new Logger(StripeStubGateway.name);

    async createPayment(order: {
        id: string;
        priceFiat?: number | null;
        currency: string;
    }): Promise<PaymentData> {
        this.logger.log(`[STUB] Stripe payment for order ${order.id}`);
        return {
            method: 'stripe',
            clientSecret: `pi_stub_secret_${order.id}`,
            publishableKey: 'pk_test_stub',
            externalId: `pi_stub_${order.id}`,
        };
    }

    verifyWebhook(_payload: unknown, _signature: string): boolean {
        this.logger.warn('[STUB] Stripe webhook verification — always accepting');
        return true;
    }

    parseWebhookOrderId(payload: Record<string, unknown>): string {
        // Stripe: metadata.orderId inside payment_intent
        const data = payload.data as Record<string, unknown> | undefined;
        const object = data?.object as Record<string, unknown> | undefined;
        const metadata = object?.metadata as Record<string, unknown> | undefined;
        return (metadata?.orderId as string) || '';
    }
}

/**
 * Stub gateway for CloudPayments.
 */
@Injectable()
export class CloudPaymentsStubGateway implements PaymentGateway {
    readonly name = 'cloudpayments';
    private readonly logger = new Logger(CloudPaymentsStubGateway.name);

    async createPayment(order: {
        id: string;
        priceFiat?: number | null;
        currency: string;
    }): Promise<PaymentData> {
        this.logger.log(`[STUB] CloudPayments payment for order ${order.id}`);
        return {
            method: 'cloudpayments',
            transactionId: `cp-stub-${order.id}`,
            redirectUrl: `https://widget.cloudpayments.ru/stub?orderId=${order.id}`,
            externalId: `cp-stub-${order.id}`,
        };
    }

    verifyWebhook(_payload: unknown, _signature: string): boolean {
        this.logger.warn('[STUB] CloudPayments webhook verification — always accepting');
        return true;
    }

    parseWebhookOrderId(payload: Record<string, unknown>): string {
        return (payload.InvoiceId as string) || '';
    }
}
