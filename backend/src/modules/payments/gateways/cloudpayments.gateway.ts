import { Injectable, Inject, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';
import { PaymentGateway, PaymentData } from '../interfaces/payment-gateway.interface';

/**
 * CloudPayments gateway (CIS cards).
 *
 * createPayment → returns widget config for frontend CP widget.
 * Webhook → HMAC verification.
 */
@Injectable()
export class CloudPaymentsGateway implements PaymentGateway {
    readonly name = 'cloudpayments';
    private readonly logger = new Logger(CloudPaymentsGateway.name);
    private readonly publicId: string;
    private readonly apiSecret: string;

    constructor(@Inject(ConfigService) private readonly config: ConfigService) {
        this.publicId = this.config.get<string>('CP_PUBLIC_ID', '');
        this.apiSecret = this.config.get<string>('CP_API_SECRET', '');

        if (!this.publicId || !this.apiSecret) {
            this.logger.warn('CP_PUBLIC_ID or CP_API_SECRET is not set — CloudPayments will fail');
        }
    }

    /**
     * CloudPayments uses a frontend widget for payment.
     * createPayment returns the widget config — the frontend opens the CP widget,
     * user enters card data there, and CP sends a webhook on success.
     */
    async createPayment(order: {
        id: string;
        eventId: string;
        priceFiat?: number | null;
        currency: string;
        buyerEmail?: string | null;
    }): Promise<PaymentData> {
        const amount = Number(order.priceFiat) || 0;

        this.logger.log(
            `Creating CloudPayments widget config: order=${order.id}, amount=${amount}`,
        );

        return {
            method: 'cloudpayments',
            publicId: this.publicId,
            amount,
            currency: order.currency || 'KZT',
            invoiceId: order.id,
            description: `Ticket purchase: ${order.id}`,
            accountId: order.buyerEmail || '',
            data: JSON.stringify({
                orderId: order.id,
                eventId: order.eventId,
            }),
        };
    }

    /**
     * Verify CloudPayments webhook HMAC signature.
     * CloudPayments sends: header x-content-hmac = HMAC-SHA256(body, apiSecret) base64.
     */
    verifyWebhook(payload: unknown, signature: string): boolean {
        if (!this.apiSecret || !signature) return false;

        try {
            const body = typeof payload === 'string'
                ? payload
                : JSON.stringify(payload);

            const expectedBuf = createHmac('sha256', this.apiSecret)
                .update(body)
                .digest();
            const signatureBuf = Buffer.from(signature, 'base64');

            return expectedBuf.length === signatureBuf.length
                && timingSafeEqual(expectedBuf, signatureBuf);
        } catch {
            return false;
        }
    }

    parseWebhookOrderId(payload: Record<string, unknown>): string {
        return (payload.InvoiceId as string) || '';
    }
}
