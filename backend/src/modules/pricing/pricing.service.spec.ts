import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { PricingService, PriceBreakdown } from './pricing.service';

const mockConfigService = {
    get: jest.fn().mockReturnValue(5), // SERVICE_FEE_PERCENT = 5
};

describe('PricingService', () => {
    let service: PricingService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                PricingService,
                { provide: ConfigService, useValue: mockConfigService },
            ],
        }).compile();

        service = module.get<PricingService>(PricingService);
    });

    // ── Spec test cases ──────────────────────────────────────────

    it('5000₸ + Kaspi → fee=250, pfee=75, total=5325', () => {
        const result = service.calculatePrice(5000, 'kaspi');
        expect(result).toEqual<PriceBreakdown>({
            ticketPrice: 5000,
            serviceFee: 250,
            paymentFee: 75,
            total: 5325,
        });
    });

    it('5000₸ + SOL → fee=250, pfee=0, total=5250', () => {
        const result = service.calculatePrice(5000, 'sol');
        expect(result).toEqual<PriceBreakdown>({
            ticketPrice: 5000,
            serviceFee: 250,
            paymentFee: 0,
            total: 5250,
        });
    });

    it('0₸ (free ticket) → all fees = 0', () => {
        const result = service.calculatePrice(0, 'kaspi');
        expect(result).toEqual<PriceBreakdown>({
            ticketPrice: 0,
            serviceFee: 0,
            paymentFee: 0,
            total: 0,
        });
    });

    // ── Additional payment methods ────────────────────────────────

    it('5000₸ + Stripe → fee=250, pfee=175 (ceil(5000*0.029+30)), total=5425', () => {
        const result = service.calculatePrice(5000, 'stripe');
        expect(result).toEqual<PriceBreakdown>({
            ticketPrice: 5000,
            serviceFee: 250,
            paymentFee: 175, // ceil(5000 * 0.029 + 30) = ceil(145+30) = 175
            total: 5425,
        });
    });

    it('5000₸ + CloudPayments → fee=250, pfee=125, total=5375', () => {
        const result = service.calculatePrice(5000, 'cloudpayments');
        expect(result).toEqual<PriceBreakdown>({
            ticketPrice: 5000,
            serviceFee: 250,
            paymentFee: 125, // ceil(5000 * 0.025) = 125
            total: 5375,
        });
    });

    // ── DB-configurable service fee override ──────────────────────

    it('should use custom serviceFeePercent when provided', () => {
        const result = service.calculatePrice(10000, 'kaspi', 8);
        // serviceFee = ceil(10000 * 0.08) = 800
        // paymentFee = ceil(10000 * 0.015) = 150
        expect(result).toEqual<PriceBreakdown>({
            ticketPrice: 10000,
            serviceFee: 800,
            paymentFee: 150,
            total: 10950,
        });
    });

    it('FIX C1: serviceFeePercent=0 should yield zero service fee', () => {
        const result = service.calculatePrice(5000, 'kaspi', 0);
        expect(result).toEqual<PriceBreakdown>({
            ticketPrice: 5000,
            serviceFee: 0,
            paymentFee: 75,
            total: 5075,
        });
    });

    it('should use ENV default when serviceFeePercent is null', () => {
        const result = service.calculatePrice(5000, 'kaspi', null);
        expect(result.serviceFee).toBe(250); // ENV default = 5%
    });

    // ── Edge cases ────────────────────────────────────────────────

    it('unknown payment method → paymentFee = 0', () => {
        const result = service.calculatePrice(5000, 'unknown_method');
        expect(result.paymentFee).toBe(0);
        expect(result.total).toBe(5250);
    });

    it('rounding: uses Math.ceil (never underpays)', () => {
        // 3333 * 0.05 = 166.65 → ceil = 167
        // 3333 * 0.015 = 49.995 → ceil = 50
        const result = service.calculatePrice(3333, 'kaspi');
        expect(result.serviceFee).toBe(167);
        expect(result.paymentFee).toBe(50);
        expect(result.total).toBe(3550);
    });

    it('FIX M3: multi-quantity (3 × 5000₸ = 15000₸ base)', () => {
        // Caller is responsible for ticketPrice = priceFiat * quantity
        const result = service.calculatePrice(15000, 'kaspi');
        expect(result).toEqual<PriceBreakdown>({
            ticketPrice: 15000,
            serviceFee: 750,   // ceil(15000 * 0.05)
            paymentFee: 225,   // ceil(15000 * 0.015)
            total: 15975,
        });
    });
});
