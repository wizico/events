/**
 * Strategy interface for payment gateways.
 * Each gateway (Kaspi, Stripe, CloudPayments, SOL) implements this.
 */

export interface SolPaymentData {
    method: 'sol';
    recipientWallet: string;
    amountSol: number;
    memo: string;
}

export interface KaspiPaymentData {
    method: 'kaspi';
    amount: number;
    currency: string;
    kaspiQrUrl: string;
    kaspiQrImage: string;
    externalId: string;
}

export interface StripePaymentData {
    method: 'stripe';
    clientSecret: string;
    publishableKey: string;
    externalId: string;
}

export interface CloudPaymentData {
    method: 'cloudpayments';
    publicId: string;
    amount: number;
    currency: string;
    invoiceId: string;
    description: string;
    accountId: string;
    data: string;
}

export type PaymentData = SolPaymentData | KaspiPaymentData | StripePaymentData | CloudPaymentData;

export interface PaymentGateway {
    /** Unique gateway name: 'kaspi' | 'stripe' | 'cloudpayments' | 'sol' */
    readonly name: string;

    /**
     * Create a payment request with the gateway.
     * Returns gateway-specific data (QR URL, clientSecret, redirect, etc.)
     */
    createPayment(order: {
        id: string;
        eventId: string;
        priceFiat?: number | null;
        priceSol?: number | null;
        currency: string;
        buyerEmail?: string | null;
    }): Promise<PaymentData>;

    /**
     * Verify a webhook signature from the gateway.
     * Returns true if signature is valid.
     */
    verifyWebhook(payload: unknown, signature: string, rawBody?: Buffer): boolean;

    /**
     * Extract the order ID from a webhook payload.
     */
    parseWebhookOrderId(payload: Record<string, unknown>): string;

    /**
     * Refund a previously confirmed payment.
     * Optional — gateways that don't support refunds should not implement this.
     */
    refundPayment?(order: {
        id: string;
        externalPaymentId: string;
        amount: number;
        currency: string;
    }): Promise<{ refundId: string }>;
}
