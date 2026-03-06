import { Test, TestingModule } from '@nestjs/testing';
import {
    BadRequestException,
    NotFoundException,
    UnauthorizedException,
} from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { PrismaService } from '../../prisma/prisma.service';
import { OrdersService } from '../orders/orders.service';
import { TicketsService } from '../tickets/tickets.service';
import { MintQueueService } from '../mint-queue/mint-queue.service';
import { PaymentGateway } from './interfaces/payment-gateway.interface';

// ─── Mock Payment Gateway ─────────────────────────────────

const mockGateway: PaymentGateway = {
    name: 'kaspi',
    createPayment: jest.fn().mockResolvedValue({
        method: 'kaspi',
        amount: 5000,
        currency: 'KZT',
        kaspiQrUrl: 'https://kaspi.kz/pay/stub?orderId=order-1',
        externalId: 'kaspi-stub-order-1',
    }),
    verifyWebhook: jest.fn().mockReturnValue(true),
    parseWebhookOrderId: jest.fn().mockReturnValue('order-1'),
};

// ─── Mock Dependencies ────────────────────────────────────

const mockPrisma = {
    order: {
        findUnique: jest.fn(),
        update: jest.fn(),
    },
    payment: {
        create: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    $transaction: jest.fn(),
};

const mockRedis = {
    set: jest.fn(),
    connect: jest.fn().mockResolvedValue(undefined),
    quit: jest.fn().mockResolvedValue(undefined),
};

const mockOrdersService = {
    findOne: jest.fn(),
    createOrder: jest.fn(),
};

const mockTicketsService = {
    mint: jest.fn(),
    mintForPaidOrder: jest.fn(),
};

const mockMintQueueService = {
    addMintJob: jest.fn().mockResolvedValue(undefined),
};

// ─── Test Constants ───────────────────────────────────────

const ORDER_ID = 'order-1';
const EVENT_ID = 'event-1';
const TT_ID = 'tt-1';
const ORG_ID = 'org-1';

const mockOrder = (overrides: Record<string, unknown> = {}) => ({
    id: ORDER_ID,
    eventId: EVENT_ID,
    ticketTypeId: TT_ID,
    quantity: 1,
    seat: null,
    seatId: null,
    buyerWallet: null,
    buyerEmail: 'test@example.com',
    buyerPhone: null,
    paymentMethod: 'kaspi',
    paymentStatus: 'pending',
    priceSol: null,
    priceFiat: 5000,
    currency: 'KZT',
    status: 'pending',
    expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    createdAt: new Date(),
    updatedAt: new Date(),
    event: { id: EVENT_ID, organizerId: ORG_ID },
    ticketType: { id: TT_ID, name: 'Standard' },
    ...overrides,
});

// ─── Test Suite ───────────────────────────────────────────

describe('PaymentsService', () => {
    let service: PaymentsService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                PaymentsService,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: OrdersService, useValue: mockOrdersService },
                { provide: TicketsService, useValue: mockTicketsService },
                { provide: MintQueueService, useValue: mockMintQueueService },
                { provide: 'REDIS_CLIENT', useValue: mockRedis },
                { provide: 'PAYMENT_GATEWAYS', useValue: [mockGateway] },
            ],
        }).compile();

        service = module.get<PaymentsService>(PaymentsService);
        jest.clearAllMocks();

        // Re-apply default mocks after reset
        mockGateway.createPayment = jest.fn().mockResolvedValue({
            method: 'kaspi',
            amount: 5000,
            currency: 'KZT',
            kaspiQrUrl: 'https://kaspi.kz/pay/stub',
            externalId: 'kaspi-stub-order-1',
        });
        mockGateway.verifyWebhook = jest.fn().mockReturnValue(true);
        mockGateway.parseWebhookOrderId = jest.fn().mockReturnValue(ORDER_ID);
        mockPrisma.payment.create.mockResolvedValue({});
    });

    // ─────────────────────────────────────────────────────────
    // processPayment
    // ─────────────────────────────────────────────────────────

    describe('processPayment', () => {
        it('should resolve gateway, create Payment record, and return paymentData', async () => {
            // Re-register gateway (jest.resetAllMocks clears the Map)
            (service as any).gatewayMap.set('kaspi', mockGateway);
            mockPrisma.order.findUnique.mockResolvedValue(mockOrder());
            mockPrisma.order.update.mockResolvedValue({});

            const result = await service.processPayment(ORDER_ID, 'kaspi');

            expect(result.method).toBe('kaspi');
            expect(result.kaspiQrUrl).toBeDefined();
            expect(mockGateway.createPayment).toHaveBeenCalledTimes(1);
            expect(mockPrisma.payment.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: expect.objectContaining({
                        orderId: ORDER_ID,
                        method: 'kaspi',
                        status: 'pending',
                    }),
                }),
            );
            // Order status updated to processing
            expect(mockPrisma.order.update).toHaveBeenCalledWith({
                where: { id: ORDER_ID },
                data: { paymentStatus: 'processing' },
            });
        });

        it('should throw NotFoundException when order does not exist', async () => {
            (service as any).gatewayMap.set('kaspi', mockGateway);
            mockPrisma.order.findUnique.mockResolvedValue(null);

            await expect(
                service.processPayment(ORDER_ID, 'kaspi'),
            ).rejects.toThrow(NotFoundException);
        });

        it('should throw BadRequestException for unsupported method', async () => {
            await expect(
                service.processPayment(ORDER_ID, 'bitcoin'),
            ).rejects.toThrow(BadRequestException);
        });
    });

    // ─────────────────────────────────────────────────────────
    // handleWebhook — idempotency
    // ─────────────────────────────────────────────────────────

    describe('handleWebhook — idempotency', () => {
        it('should process webhook first time and skip duplicate', async () => {
            (service as any).gatewayMap.set('kaspi', mockGateway);
            const order = mockOrder({ paymentStatus: 'processing' });
            mockPrisma.order.findUnique.mockResolvedValue(order);
            mockPrisma.$transaction.mockImplementation(async (fn: Function) => fn({
                order: { update: jest.fn().mockResolvedValue({}) },
                payment: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
            }));
            mockPrisma.order.update.mockResolvedValue({
                ...order,
                mintStatus: 'minting',
                event: order.event,
                ticketType: order.ticketType,
            });
            mockTicketsService.mintForPaidOrder.mockResolvedValue({ id: 'ticket-1' });

            // First call — should process
            mockRedis.set.mockResolvedValue('OK');
            const result1 = await service.handleWebhook(
                'kaspi',
                { orderId: ORDER_ID },
                'valid-sig',
            );
            expect(result1.processed).toBe(true);
            expect(mockRedis.set).toHaveBeenCalledWith(
                `webhook:kaspi:${ORDER_ID}:payment`, '1', 'EX', 86400, 'NX',
            );

            // Second call — should be idempotent (Redis SET NX returns null)
            mockRedis.set.mockResolvedValue(null);
            const result2 = await service.handleWebhook(
                'kaspi',
                { orderId: ORDER_ID },
                'valid-sig',
            );
            expect(result2.processed).toBe(false);
        });
    });

    // ─────────────────────────────────────────────────────────
    // handleWebhook — signature verification
    // ─────────────────────────────────────────────────────────

    describe('handleWebhook — signature', () => {
        it('should throw UnauthorizedException on invalid signature', async () => {
            (service as any).gatewayMap.set('kaspi', mockGateway);
            (mockGateway.verifyWebhook as jest.Mock).mockReturnValue(false);

            await expect(
                service.handleWebhook('kaspi', { orderId: ORDER_ID }, 'bad-sig'),
            ).rejects.toThrow(UnauthorizedException);
        });
    });

    // ─────────────────────────────────────────────────────────
    // handleWebhook — updates order to paid
    // ─────────────────────────────────────────────────────────

    describe('handleWebhook — order update', () => {
        it('should update order to paid and trigger mint', async () => {
            (service as any).gatewayMap.set('kaspi', mockGateway);
            const order = mockOrder({ paymentStatus: 'processing' });
            mockPrisma.order.findUnique.mockResolvedValue(order);
            mockRedis.set.mockResolvedValue('OK');

            const txOrderUpdate = jest.fn().mockResolvedValue({});
            const txPaymentUpdateMany = jest.fn().mockResolvedValue({ count: 1 });
            mockPrisma.$transaction.mockImplementation(async (fn: Function) => fn({
                order: { update: txOrderUpdate },
                payment: { updateMany: txPaymentUpdateMany },
            }));

            mockPrisma.order.update.mockResolvedValue({
                ...order,
                mintStatus: 'minting',
                event: order.event,
                ticketType: order.ticketType,
            });
            mockTicketsService.mintForPaidOrder.mockResolvedValue({ id: 'ticket-1' });

            const result = await service.handleWebhook(
                'kaspi',
                { orderId: ORDER_ID },
                'valid-sig',
            );

            expect(result.processed).toBe(true);

            // Verify transaction updates
            expect(txOrderUpdate).toHaveBeenCalledWith({
                where: { id: ORDER_ID },
                data: expect.objectContaining({
                    paymentStatus: 'paid',
                    status: 'processing',
                }),
            });
        });

        it('should skip if order is already paid', async () => {
            (service as any).gatewayMap.set('kaspi', mockGateway);
            mockRedis.set.mockResolvedValue('OK');
            mockPrisma.order.findUnique.mockResolvedValue(
                mockOrder({ paymentStatus: 'paid' }),
            );

            const result = await service.handleWebhook(
                'kaspi',
                { orderId: ORDER_ID },
                'valid-sig',
            );

            expect(result.processed).toBe(false);
            expect(mockPrisma.$transaction).not.toHaveBeenCalled();
        });
    });

    // ─────────────────────────────────────────────────────────
    // getOrder
    // ─────────────────────────────────────────────────────────

    describe('getOrder', () => {
        it('should delegate to OrdersService.findOne', async () => {
            const order = mockOrder();
            mockOrdersService.findOne.mockResolvedValue(order);

            const result = await service.getOrder(ORDER_ID);

            expect(mockOrdersService.findOne).toHaveBeenCalledWith(ORDER_ID);
            expect(result.id).toBe(ORDER_ID);
        });
    });
});
