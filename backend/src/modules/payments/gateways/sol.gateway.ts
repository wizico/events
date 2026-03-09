import { Injectable, Inject, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentGateway, PaymentData } from '../interfaces/payment-gateway.interface';

/**
 * SOL payment gateway.
 *
 * createPayment → returns treasury address + amount for buyer wallet transfer.
 * Verification happens via POST /orders/:orderId/confirm-sol (not webhook).
 */
@Injectable()
export class SolPayGateway implements PaymentGateway {
    readonly name = 'sol';
    private readonly logger = new Logger(SolPayGateway.name);
    private readonly treasuryAddress: string;

    constructor(@Inject(ConfigService) private readonly config: ConfigService) {
        this.treasuryAddress = this.config.get<string>(
            'SOL_TREASURY_ADDRESS',
            '',
        );
        if (!this.treasuryAddress) {
            this.logger.warn('SOL_TREASURY_ADDRESS is not set — SOL payments will fail');
        }
    }

    async createPayment(order: {
        id: string;
        priceSol?: number | null;
        currency: string;
    }): Promise<PaymentData> {
        const amountSol = Number(order.priceSol) || 0;

        this.logger.log(
            `SOL payment request: order=${order.id}, amount=${amountSol} SOL`,
        );

        return {
            method: 'sol',
            recipientWallet: this.treasuryAddress,
            amountSol,
            memo: order.id, // buyer includes orderId as memo in TX
        };
    }

    /**
     * SOL payments are verified via confirm-sol endpoint, not webhooks.
     * Always returns false — webhook path is not used.
     */
    verifyWebhook(_payload: unknown, _signature: string): boolean {
        return false;
    }

    parseWebhookOrderId(_payload: Record<string, unknown>): string {
        return '';
    }

    /**
     * SOL refund: transfer from treasury back to buyer wallet.
     * TODO: Implement actual on-chain transfer via treasury keypair.
     */
    async refundPayment(order: {
        id: string;
        externalPaymentId: string;
        amount: number;
    }): Promise<{ refundId: string }> {
        this.logger.warn(
            `SOL refund requested but not yet implemented: order=${order.id}, amount=${order.amount} SOL`,
        );
        // TODO: Use treasury keypair to transfer SOL back to buyer wallet
        return { refundId: `sol-refund-pending-${order.id}` };
    }
}
