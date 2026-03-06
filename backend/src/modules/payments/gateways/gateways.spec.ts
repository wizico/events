import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'crypto';
import { SolPayGateway } from './sol.gateway';
import { KaspiGateway } from './kaspi.gateway';
import { StripeGateway } from './stripe.gateway';
import { CloudPaymentsGateway } from './cloudpayments.gateway';
import type { SolPaymentData, KaspiPaymentData, StripePaymentData, CloudPaymentData } from '../interfaces/payment-gateway.interface';

// ─── Helpers ──────────────────────────────────────────────

const ORDER_ID = 'order-123';
const EVENT_ID = 'event-456';

const baseOrder = {
    id: ORDER_ID,
    eventId: EVENT_ID,
    priceFiat: 5000,
    priceSol: 0.5,
    currency: 'KZT',
    buyerEmail: 'buyer@example.com',
};

const mockConfigService = (overrides: Record<string, string> = {}) => {
    const defaults: Record<string, string> = {
        SOL_TREASURY_ADDRESS: 'So11111111111111111111111111111111111111112',
        KASPI_MERCHANT_ID: 'test-merchant',
        KASPI_API_KEY: 'test-api-key',
        KASPI_WEBHOOK_SECRET: 'kaspi-secret-123',
        STRIPE_SECRET_KEY: 'sk_test_fake',
        STRIPE_PUBLISHABLE_KEY: 'pk_test_fake',
        STRIPE_WEBHOOK_SECRET: 'whsec_test_fake',
        CP_PUBLIC_ID: 'cp_public_id',
        CP_API_SECRET: 'cp-api-secret-123',
        FRONTEND_URL: 'http://localhost:5173',
        API_URL: 'http://localhost:9000/api/v1',
        ...overrides,
    };
    return {
        get: jest.fn((key: string, defaultValue?: string) =>
            defaults[key] ?? defaultValue ?? '',
        ),
    };
};

// ─── SolPayGateway ────────────────────────────────────────

describe('SolPayGateway', () => {
    let gateway: SolPayGateway;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                SolPayGateway,
                { provide: ConfigService, useValue: mockConfigService() },
            ],
        }).compile();
        gateway = module.get(SolPayGateway);
    });

    describe('createPayment', () => {
        it('should return treasury address and amount', async () => {
            const result = await gateway.createPayment(baseOrder) as SolPaymentData;

            expect(result.method).toBe('sol');
            expect(result.recipientWallet).toBe('So11111111111111111111111111111111111111112');
            expect(result.amountSol).toBe(0.5);
            expect(result.memo).toBe(ORDER_ID);
        });

        it('should handle null priceSol gracefully', async () => {
            const result = await gateway.createPayment({
                ...baseOrder,
                priceSol: null,
            }) as SolPaymentData;
            expect(result.amountSol).toBe(0);
        });
    });

    describe('verifyWebhook', () => {
        it('should always return false (SOL uses confirm-sol endpoint)', () => {
            expect(gateway.verifyWebhook({}, 'any-sig')).toBe(false);
        });
    });

    describe('parseWebhookOrderId', () => {
        it('should return empty string', () => {
            expect(gateway.parseWebhookOrderId({})).toBe('');
        });
    });
});

// ─── KaspiGateway ─────────────────────────────────────────

describe('KaspiGateway', () => {
    let gateway: KaspiGateway;
    const webhookSecret = 'kaspi-secret-123';

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                KaspiGateway,
                { provide: ConfigService, useValue: mockConfigService() },
            ],
        }).compile();
        gateway = module.get(KaspiGateway);
    });

    describe('createPayment', () => {
        it('should call Kaspi API and return QR data', async () => {
            const mockResponse = {
                qrUrl: 'https://kaspi.kz/pay/qr123',
                qrImageBase64: 'data:image/png;base64,QR_DATA',
                paymentId: 'kaspi-pay-123',
            };

            global.fetch = jest.fn().mockResolvedValue({
                ok: true,
                json: () => Promise.resolve(mockResponse),
            }) as jest.Mock;

            const result = await gateway.createPayment(baseOrder) as KaspiPaymentData;

            expect(result.method).toBe('kaspi');
            expect(result.kaspiQrUrl).toBe(mockResponse.qrUrl);
            expect(result.kaspiQrImage).toBe(mockResponse.qrImageBase64);
            expect(result.externalId).toBe(mockResponse.paymentId);
            expect(result.amount).toBe(5000);
            expect(result.currency).toBe('KZT');

            // Verify fetch was called correctly
            expect(global.fetch).toHaveBeenCalledWith(
                'https://kaspi.kz/api/payment/create',
                expect.objectContaining({
                    method: 'POST',
                    headers: expect.objectContaining({
                        'Content-Type': 'application/json',
                        'Authorization': 'Bearer test-api-key',
                    }),
                }),
            );
        });

        it('should throw on Kaspi API error', async () => {
            global.fetch = jest.fn().mockResolvedValue({
                ok: false,
                status: 500,
                text: () => Promise.resolve('Internal Server Error'),
            }) as jest.Mock;

            await expect(gateway.createPayment(baseOrder)).rejects.toThrow(
                'Kaspi API error 500',
            );
        });
    });

    describe('verifyWebhook', () => {
        it('should return true for valid HMAC signature', () => {
            const payload = { orderId: ORDER_ID, status: 'paid' };
            const body = JSON.stringify(payload);
            const validSig = createHmac('sha256', webhookSecret)
                .update(body)
                .digest('hex');

            expect(gateway.verifyWebhook(payload, validSig)).toBe(true);
        });

        it('should return false for invalid signature', () => {
            const payload = { orderId: ORDER_ID, status: 'paid' };
            expect(gateway.verifyWebhook(payload, 'invalid-signature')).toBe(false);
        });

        it('should return false when secret is empty', async () => {
            const module: TestingModule = await Test.createTestingModule({
                providers: [
                    KaspiGateway,
                    {
                        provide: ConfigService,
                        useValue: mockConfigService({ KASPI_WEBHOOK_SECRET: '' }),
                    },
                ],
            }).compile();
            const gw = module.get(KaspiGateway);
            expect(gw.verifyWebhook({ orderId: ORDER_ID }, 'any-sig')).toBe(false);
        });
    });

    describe('parseWebhookOrderId', () => {
        it('should extract orderId from payload', () => {
            expect(gateway.parseWebhookOrderId({ orderId: ORDER_ID })).toBe(ORDER_ID);
        });

        it('should return empty string when orderId is missing', () => {
            expect(gateway.parseWebhookOrderId({})).toBe('');
        });
    });
});

// ─── StripeGateway ────────────────────────────────────────

describe('StripeGateway', () => {
    let gateway: StripeGateway;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                StripeGateway,
                { provide: ConfigService, useValue: mockConfigService() },
            ],
        }).compile();
        gateway = module.get(StripeGateway);
    });

    describe('createPayment', () => {
        it('should create a PaymentIntent and return clientSecret', async () => {
            const mockIntent = {
                id: 'pi_test_123',
                client_secret: 'pi_test_123_secret_abc',
            };

            // Mock the Stripe instance's paymentIntents.create
            (gateway as any).stripe = {
                paymentIntents: {
                    create: jest.fn().mockResolvedValue(mockIntent),
                },
                webhooks: {
                    constructEvent: jest.fn(),
                },
            };

            const result = await gateway.createPayment(baseOrder) as StripePaymentData;

            expect(result.method).toBe('stripe');
            expect(result.clientSecret).toBe('pi_test_123_secret_abc');
            expect(result.publishableKey).toBe('pk_test_fake');
            expect(result.externalId).toBe('pi_test_123');

            // Verify PaymentIntent creation
            expect((gateway as any).stripe.paymentIntents.create).toHaveBeenCalledWith({
                amount: 500000, // 5000 * 100 = 500000 cents
                currency: 'kzt',
                metadata: { orderId: ORDER_ID, eventId: EVENT_ID },
                receipt_email: 'buyer@example.com',
                automatic_payment_methods: { enabled: true },
            });
        });
    });

    describe('verifyWebhook', () => {
        it('should return true when constructEvent succeeds', () => {
            (gateway as any).stripe = {
                webhooks: {
                    constructEvent: jest.fn().mockReturnValue({
                        id: 'evt_test',
                        type: 'payment_intent.succeeded',
                    }),
                },
            };

            const rawBody = Buffer.from('{"test": true}');
            const result = gateway.verifyWebhook({}, 'valid-sig', rawBody);
            expect(result).toBe(true);
        });

        it('should return false when constructEvent throws', () => {
            (gateway as any).stripe = {
                webhooks: {
                    constructEvent: jest.fn().mockImplementation(() => {
                        throw new Error('Invalid signature');
                    }),
                },
            };

            const rawBody = Buffer.from('{"test": true}');
            const result = gateway.verifyWebhook({}, 'invalid-sig', rawBody);
            expect(result).toBe(false);
        });

        it('should return false when signature is empty', () => {
            const result = gateway.verifyWebhook({}, '');
            expect(result).toBe(false);
        });

        it('should return false when rawBody is missing', () => {
            const result = gateway.verifyWebhook({}, 'valid-sig');
            expect(result).toBe(false);
        });
    });

    describe('parseWebhookOrderId', () => {
        it('should extract orderId from Stripe event payload', () => {
            const payload = {
                type: 'payment_intent.succeeded',
                data: {
                    object: {
                        id: 'pi_test_123',
                        metadata: { orderId: ORDER_ID },
                    },
                },
            };
            expect(gateway.parseWebhookOrderId(payload)).toBe(ORDER_ID);
        });

        it('should return empty string when metadata is missing', () => {
            expect(gateway.parseWebhookOrderId({})).toBe('');
            expect(gateway.parseWebhookOrderId({ data: {} })).toBe('');
        });
    });
});

// ─── CloudPaymentsGateway ─────────────────────────────────

describe('CloudPaymentsGateway', () => {
    let gateway: CloudPaymentsGateway;
    const apiSecret = 'cp-api-secret-123';

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                CloudPaymentsGateway,
                { provide: ConfigService, useValue: mockConfigService() },
            ],
        }).compile();
        gateway = module.get(CloudPaymentsGateway);
    });

    describe('createPayment', () => {
        it('should return widget config (no API call)', async () => {
            const result = await gateway.createPayment(baseOrder) as CloudPaymentData;

            expect(result.method).toBe('cloudpayments');
            expect(result.publicId).toBe('cp_public_id');
            expect(result.amount).toBe(5000);
            expect(result.currency).toBe('KZT');
            expect(result.invoiceId).toBe(ORDER_ID);
            expect(result.accountId).toBe('buyer@example.com');
        });
    });

    describe('verifyWebhook', () => {
        it('should return true for valid HMAC signature (base64)', () => {
            const payload = { InvoiceId: ORDER_ID, Status: 'Completed' };
            const body = JSON.stringify(payload);
            const validSig = createHmac('sha256', apiSecret)
                .update(body)
                .digest('base64');

            expect(gateway.verifyWebhook(payload, validSig)).toBe(true);
        });

        it('should return false for invalid signature', () => {
            const payload = { InvoiceId: ORDER_ID };
            expect(gateway.verifyWebhook(payload, 'wrong-signature')).toBe(false);
        });

        it('should return false when apiSecret is empty', async () => {
            const module: TestingModule = await Test.createTestingModule({
                providers: [
                    CloudPaymentsGateway,
                    {
                        provide: ConfigService,
                        useValue: mockConfigService({ CP_API_SECRET: '' }),
                    },
                ],
            }).compile();
            const gw = module.get(CloudPaymentsGateway);
            expect(gw.verifyWebhook({ InvoiceId: ORDER_ID }, 'any-sig')).toBe(false);
        });
    });

    describe('parseWebhookOrderId', () => {
        it('should extract InvoiceId from payload', () => {
            expect(gateway.parseWebhookOrderId({ InvoiceId: ORDER_ID })).toBe(ORDER_ID);
        });

        it('should return empty string when InvoiceId is missing', () => {
            expect(gateway.parseWebhookOrderId({})).toBe('');
        });
    });
});
