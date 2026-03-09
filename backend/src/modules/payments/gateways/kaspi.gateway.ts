import { Injectable, Inject, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';
import { PaymentGateway, PaymentData } from '../interfaces/payment-gateway.interface';

/**
 * Kaspi QR payment gateway (Kazakhstan).
 *
 * createPayment → POST Kaspi API → QR URL + QR image.
 * Webhook → SHA256 HMAC verification.
 */
@Injectable()
export class KaspiGateway implements PaymentGateway {
    readonly name = 'kaspi';
    private readonly logger = new Logger(KaspiGateway.name);
    private readonly apiUrl: string;
    private readonly merchantId: string;
    private readonly apiKey: string;
    private readonly webhookSecret: string;

    constructor(@Inject(ConfigService) private readonly config: ConfigService) {
        this.apiUrl = this.config.get<string>('KASPI_API_URL', 'https://kaspi.kz/api/payment');
        this.merchantId = this.config.get<string>('KASPI_MERCHANT_ID', '');
        this.apiKey = this.config.get<string>('KASPI_API_KEY', '');
        this.webhookSecret = this.config.get<string>('KASPI_WEBHOOK_SECRET', '');

        if (!this.merchantId || !this.apiKey) {
            this.logger.warn('KASPI_MERCHANT_ID or KASPI_API_KEY is not set — Kaspi payments will fail');
        }
    }

    async createPayment(order: {
        id: string;
        eventId: string;
        priceFiat?: number | null;
        currency: string;
    }): Promise<PaymentData> {
        const amount = Number(order.priceFiat) || 0;
        const frontendUrl = this.config.get<string>('FRONTEND_URL', 'http://localhost:5173');
        const apiUrl = this.config.get<string>('API_URL', 'http://localhost:9000/api/v1');

        const body = {
            merchantId: this.merchantId,
            amount,
            currency: order.currency || 'KZT',
            orderId: order.id,
            description: `Ticket purchase: ${order.id}`,
            returnUrl: `${frontendUrl}/orders/${order.id}/success`,
            callbackUrl: `${apiUrl}/webhooks/kaspi`,
        };

        this.logger.log(`Creating Kaspi payment: order=${order.id}, amount=${amount}`);

        try {
            const response = await fetch(`${this.apiUrl}/create`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.apiKey}`,
                },
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(10_000),
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`Kaspi API error ${response.status}: ${errorText}`);
            }

            const data = await response.json() as {
                qrUrl: string;
                qrImageBase64: string;
                paymentId: string;
            };

            return {
                method: 'kaspi',
                amount,
                currency: order.currency || 'KZT',
                kaspiQrUrl: data.qrUrl,
                kaspiQrImage: data.qrImageBase64,
                externalId: data.paymentId,
            };
        } catch (error) {
            this.logger.error(`Kaspi payment creation failed: ${(error as Error).message}`);
            throw error;
        }
    }

    /**
     * Verify Kaspi webhook HMAC signature.
     * Kaspi sends: header x-kaspi-signature = HMAC-SHA256(body, secret)
     */
    verifyWebhook(payload: unknown, signature: string): boolean {
        if (!this.webhookSecret || !signature) return false;

        try {
            const body = typeof payload === 'string'
                ? payload
                : JSON.stringify(payload);

            const expectedBuf = createHmac('sha256', this.webhookSecret)
                .update(body)
                .digest();
            const signatureBuf = Buffer.from(signature, 'hex');

            return expectedBuf.length === signatureBuf.length
                && timingSafeEqual(expectedBuf, signatureBuf);
        } catch {
            return false;
        }
    }

    parseWebhookOrderId(payload: Record<string, unknown>): string {
        return (payload.orderId as string) || '';
    }

    async refundPayment(order: {
        id: string;
        externalPaymentId: string;
        amount: number;
        currency: string;
    }): Promise<{ refundId: string }> {
        this.logger.log(
            `Refunding Kaspi payment: order=${order.id}, txId=${order.externalPaymentId}`,
        );

        try {
            const response = await fetch(`${this.apiUrl}/refund`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.apiKey}`,
                },
                body: JSON.stringify({
                    transactionId: order.externalPaymentId,
                    amount: order.amount,
                }),
                signal: AbortSignal.timeout(10_000),
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`Kaspi refund API error ${response.status}: ${errorText}`);
            }

            const data = await response.json() as { refundId: string };
            return { refundId: data.refundId };
        } catch (error) {
            this.logger.error(`Kaspi refund failed: ${(error as Error).message}`);
            throw error;
        }
    }
}
