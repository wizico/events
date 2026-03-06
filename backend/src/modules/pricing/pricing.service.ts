import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface PriceBreakdown {
    ticketPrice: number;
    serviceFee: number;
    paymentFee: number;
    total: number;
}

/** Payment-processing fee rates (provider-fixed, not admin-configurable). */
const PAYMENT_FEE_RATES: Record<string, { percent: number; fixed: number }> = {
    sol: { percent: 0, fixed: 0 },
    kaspi: { percent: 0.015, fixed: 0 },
    stripe: { percent: 0.029, fixed: 30 }, // 2.9% + 30¢ (in tenge-minor / cents)
    cloudpayments: { percent: 0.025, fixed: 0 },
};

@Injectable()
export class PricingService {
    /** Default service-fee rate when neither Event nor Organizer override is set. */
    private readonly defaultServiceFeePercent: number;

    constructor(@Inject(ConfigService) private readonly config: ConfigService) {
        this.defaultServiceFeePercent = this.config.get<number>(
            'SERVICE_FEE_PERCENT',
            5,
        );
    }

    /**
     * Calculate the full price breakdown for a ticket purchase.
     *
     * @param ticketPrice - base fiat ticket price (e.g. 5000)
     * @param paymentMethod - 'sol' | 'kaspi' | 'stripe' | 'cloudpayments'
     * @param serviceFeePercent - override from Event / Organizer (nullable → uses ENV default)
     */
    calculatePrice(
        ticketPrice: number,
        paymentMethod: string,
        serviceFeePercent?: number | null,
    ): PriceBreakdown {
        // Free ticket shortcut
        if (ticketPrice <= 0) {
            return { ticketPrice: 0, serviceFee: 0, paymentFee: 0, total: 0 };
        }

        const feeRate =
            (serviceFeePercent ?? this.defaultServiceFeePercent) / 100;
        const serviceFee = Math.ceil(ticketPrice * feeRate);

        const pf = PAYMENT_FEE_RATES[paymentMethod];
        const paymentFee = pf
            ? Math.ceil(ticketPrice * pf.percent + pf.fixed)
            : 0;

        const total = ticketPrice + serviceFee + paymentFee;

        return { ticketPrice, serviceFee, paymentFee, total };
    }
}
