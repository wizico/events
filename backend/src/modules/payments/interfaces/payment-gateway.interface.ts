/**
 * Strategy interface for payment gateways.
 * Each gateway (Kaspi, Stripe, CloudPayments, SOL) implements this.
 */

export interface PaymentData {
    /** External payment ID (from gateway) */
    externalId?: string;
    /** Gateway-specific fields returned to the buyer */
    [key: string]: unknown;
}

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
    verifyWebhook(payload: unknown, signature: string): boolean;

    /**
     * Extract the order ID from a webhook payload.
     */
    parseWebhookOrderId(payload: Record<string, unknown>): string;
}
