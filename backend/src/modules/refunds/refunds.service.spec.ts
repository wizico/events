import { Test, TestingModule } from '@nestjs/testing';
import {
    BadRequestException,
    NotFoundException,
    InternalServerErrorException,
} from '@nestjs/common';
import { RefundsService } from './refunds.service';
import { RefundQueueService } from './refund-queue.service';
import { PrismaService } from '../../prisma/prisma.service';
import { SeatsGateway } from '../venues/seats.gateway';
import { MailService } from '../mail/mail.service';

// ─── Mocks ────────────────────────────────────────────────────

const mockPrisma = {
    order: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
    },
    payment: {
        update: jest.fn(),
    },
    ticket: {
        updateMany: jest.fn(),
    },
    eventSeat: {
        update: jest.fn(),
    },
    $executeRawUnsafe: jest.fn(),
    $transaction: jest.fn(),
};

const mockRedis = {
    del: jest.fn(),
    set: jest.fn().mockResolvedValue('OK'),
    connect: jest.fn().mockResolvedValue(undefined),
    quit: jest.fn().mockResolvedValue(undefined),
};

const mockSeatsGateway = {
    emitToRoom: jest.fn(),
};

const mockRefundGateway = {
    name: 'kaspi',
    refundPayment: jest.fn().mockResolvedValue({ refundId: 'refund-123' }),
    createPayment: jest.fn(),
    verifyWebhook: jest.fn(),
    parseWebhookOrderId: jest.fn(),
};

const mockGatewayNoRefund = {
    name: 'unknown',
    createPayment: jest.fn(),
    verifyWebhook: jest.fn(),
    parseWebhookOrderId: jest.fn(),
};

const mockRefundQueueService = {
    addRefundJob: jest.fn(),
    addBatchRefundJobs: jest.fn(),
};

const mockMailService = {
    sendRefundProcessed: jest.fn().mockResolvedValue(undefined),
};

const ORDER_ID = 'order-uuid-1';
const EVENT_ID = 'event-uuid-1';
const TICKET_TYPE_ID = 'tt-uuid-1';
const TICKET_ID = 'ticket-uuid-1';
const SEAT_ID = 'seat-uuid-1';
const VENUE_SEAT_ID = 'vseat-uuid-1';
const VENUE_ID = 'venue-uuid-1';
const PAYMENT_ID = 'payment-uuid-1';

const mockEvent = (overrides: Record<string, unknown> = {}) => ({
    id: EVENT_ID,
    title: 'DevConf 2026',
    status: 'active',
    venueId: null,
    startAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
    ...overrides,
});

const mockOrder = (overrides: Record<string, unknown> = {}) => ({
    id: ORDER_ID,
    eventId: EVENT_ID,
    ticketTypeId: TICKET_TYPE_ID,
    ticketId: TICKET_ID,
    quantity: 1,
    seatId: null,
    status: 'completed',
    paymentStatus: 'paid',
    paymentMethod: 'kaspi',
    priceFiat: 5000,
    priceSol: null,
    currency: 'KZT',
    totalAmount: 5325,
    paidAt: new Date(Date.now() - 1 * 60 * 60 * 1000), // 1 hour ago
    refundReason: null,
    refundedAt: null,
    event: mockEvent(),
    items: [],
    payments: [{ id: PAYMENT_ID, externalId: 'ext-123', status: 'confirmed' }],
    ...overrides,
});

describe('RefundsService', () => {
    let service: RefundsService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                RefundsService,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: 'REDIS_CLIENT', useValue: mockRedis },
                { provide: SeatsGateway, useValue: mockSeatsGateway },
                { provide: 'PAYMENT_GATEWAYS', useValue: [mockRefundGateway, mockGatewayNoRefund] },
                { provide: RefundQueueService, useValue: mockRefundQueueService },
                { provide: MailService, useValue: mockMailService },
            ],
        }).compile();

        service = module.get<RefundsService>(RefundsService);
        jest.resetAllMocks();

        // Restore mocks after reset
        mockRefundGateway.refundPayment = jest.fn().mockResolvedValue({ refundId: 'refund-123' });
        mockRedis.set = jest.fn().mockResolvedValue('OK');
    });

    // ──────────────────────────────────────────────────────────
    // SUCCESSFUL REFUND
    // ──────────────────────────────────────────────────────────

    describe('refundOrder — success', () => {
        it('should refund a completed order: mark refunded, revoke ticket, restore minted_count', async () => {
            const order = mockOrder();
            mockPrisma.order.findUnique.mockResolvedValue(order);

            const txOrderUpdate = jest.fn();
            const txPaymentUpdate = jest.fn();
            const txTicketUpdateMany = jest.fn();
            const txExecRaw = jest.fn().mockResolvedValue(1);

            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                const txClient = {
                    order: { update: txOrderUpdate },
                    payment: { update: txPaymentUpdate },
                    ticket: { updateMany: txTicketUpdateMany },
                    $executeRawUnsafe: txExecRaw,
                    eventSeat: { update: jest.fn() },
                };
                return fn(txClient);
            });

            const result = await service.refundOrder(ORDER_ID, 'Changed my mind', false);

            expect(result.orderId).toBe(ORDER_ID);
            expect(result.status).toBe('refunded');
            expect(result.refundId).toBe('refund-123');

            // Gateway called
            expect(mockRefundGateway.refundPayment).toHaveBeenCalledWith({
                id: ORDER_ID,
                externalPaymentId: 'ext-123',
                amount: 5325,
                currency: 'KZT',
            });

            // Transaction updates
            expect(txOrderUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: expect.objectContaining({
                        paymentStatus: 'refunded',
                        status: 'cancelled',
                        refundReason: 'Changed my mind',
                    }),
                }),
            );

            expect(txPaymentUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: { status: 'refunded' },
                }),
            );

            expect(txTicketUpdateMany).toHaveBeenCalledWith({
                where: { id: { in: [TICKET_ID] } },
                data: { status: 'revoked' },
            });

            // minted_count restored
            expect(txExecRaw).toHaveBeenCalledWith(
                expect.stringContaining('minted_count = minted_count - $1'),
                1,
                TICKET_TYPE_ID,
            );
        });

        it('should unlock seats and emit WebSocket on refund', async () => {
            const order = mockOrder({
                seatId: SEAT_ID,
                event: mockEvent({ venueId: VENUE_ID }),
            });
            mockPrisma.order.findUnique.mockResolvedValue(order);

            const txEventSeatUpdate = jest.fn().mockResolvedValue({ venueSeatId: VENUE_SEAT_ID });

            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                const txClient = {
                    order: { update: jest.fn() },
                    payment: { update: jest.fn() },
                    ticket: { updateMany: jest.fn() },
                    $executeRawUnsafe: jest.fn().mockResolvedValue(1),
                    eventSeat: { update: txEventSeatUpdate },
                };
                return fn(txClient);
            });

            await service.refundOrder(ORDER_ID, 'Want seat change', false);

            // Seat unlocked
            expect(txEventSeatUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { id: SEAT_ID },
                    data: expect.objectContaining({
                        status: 'available',
                        lockedBy: null,
                    }),
                }),
            );

            // Redis DEL
            expect(mockRedis.del).toHaveBeenCalledWith(`seat:${EVENT_ID}:${VENUE_SEAT_ID}`);

            // WebSocket
            expect(mockSeatsGateway.emitToRoom).toHaveBeenCalledWith(
                VENUE_ID, EVENT_ID, 'seat_unlocked', { seatId: VENUE_SEAT_ID },
            );
        });
    });

    // ──────────────────────────────────────────────────────────
    // VALIDATION ERRORS
    // ──────────────────────────────────────────────────────────

    describe('refundOrder — validation', () => {
        it('should throw NotFoundException if order not found', async () => {
            mockPrisma.order.findUnique.mockResolvedValue(null);

            await expect(
                service.refundOrder('nonexistent', undefined, false),
            ).rejects.toThrow(NotFoundException);
        });

        it('should throw BadRequest if order is not completed', async () => {
            mockPrisma.order.findUnique.mockResolvedValue(
                mockOrder({ status: 'pending' }),
            );

            await expect(
                service.refundOrder(ORDER_ID, undefined, false),
            ).rejects.toThrow(BadRequestException);
        });

        it('should throw BadRequest if already refunded', async () => {
            mockPrisma.order.findUnique.mockResolvedValue(
                mockOrder({ paymentStatus: 'refunded' }),
            );

            await expect(
                service.refundOrder(ORDER_ID, undefined, false),
            ).rejects.toThrow(BadRequestException);
        });

        it('should throw BadRequest for buyer after 72h window', async () => {
            mockPrisma.order.findUnique.mockResolvedValue(
                mockOrder({
                    paidAt: new Date(Date.now() - 73 * 60 * 60 * 1000), // 73 hours ago
                }),
            );

            await expect(
                service.refundOrder(ORDER_ID, undefined, false),
            ).rejects.toThrow(BadRequestException);
        });

        it('should allow admin refund after 72h window', async () => {
            const order = mockOrder({
                paidAt: new Date(Date.now() - 73 * 60 * 60 * 1000), // 73 hours ago
            });
            mockPrisma.order.findUnique.mockResolvedValue(order);

            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                const txClient = {
                    order: { update: jest.fn() },
                    payment: { update: jest.fn() },
                    ticket: { updateMany: jest.fn() },
                    $executeRawUnsafe: jest.fn().mockResolvedValue(1),
                    eventSeat: { update: jest.fn() },
                };
                return fn(txClient);
            });

            const result = await service.refundOrder(ORDER_ID, 'Admin override', true);
            expect(result.status).toBe('refunded');
        });

        it('should throw BadRequest for buyer when event has started', async () => {
            mockPrisma.order.findUnique.mockResolvedValue(
                mockOrder({
                    event: mockEvent({
                        startAt: new Date(Date.now() - 60 * 60 * 1000), // started 1h ago
                    }),
                }),
            );

            await expect(
                service.refundOrder(ORDER_ID, undefined, false),
            ).rejects.toThrow(BadRequestException);
        });

        it('should throw InternalServerError if gateway has no refundPayment', async () => {
            mockPrisma.order.findUnique.mockResolvedValue(
                mockOrder({ paymentMethod: 'unknown' }),
            );

            await expect(
                service.refundOrder(ORDER_ID, undefined, false),
            ).rejects.toThrow(InternalServerErrorException);
        });
    });

    // ──────────────────────────────────────────────────────────
    // BATCH REFUND
    // ──────────────────────────────────────────────────────────

    describe('batchRefundByEvent', () => {
        it('should return {refunded:0, failed:0, queued:0} when no orders found', async () => {
            mockPrisma.order.findMany.mockResolvedValue([]);

            const result = await service.batchRefundByEvent(EVENT_ID);
            expect(result).toEqual({ refunded: 0, failed: 0, queued: 0 });
        });

        it('should refund all orders for the event', async () => {
            mockPrisma.order.findMany.mockResolvedValue([
                { id: 'order-1' },
                { id: 'order-2' },
            ]);

            // Mock refundOrder calls — need to set up findUnique for each
            const order1 = mockOrder({ id: 'order-1' });
            const order2 = mockOrder({ id: 'order-2' });

            mockPrisma.order.findUnique
                .mockResolvedValueOnce(order1)
                .mockResolvedValueOnce(order2);

            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                const txClient = {
                    order: { update: jest.fn() },
                    payment: { update: jest.fn() },
                    ticket: { updateMany: jest.fn() },
                    $executeRawUnsafe: jest.fn().mockResolvedValue(1),
                    eventSeat: { update: jest.fn() },
                };
                return fn(txClient);
            });

            const result = await service.batchRefundByEvent(EVENT_ID);
            expect(result.refunded).toBe(2);
            expect(result.failed).toBe(0);
            expect(result.queued).toBe(0);
        });

        it('should count failures without stopping batch', async () => {
            mockPrisma.order.findMany.mockResolvedValue([
                { id: 'order-ok' },
                { id: 'order-fail' },
            ]);

            const orderOk = mockOrder({ id: 'order-ok' });
            mockPrisma.order.findUnique
                .mockResolvedValueOnce(orderOk)
                .mockResolvedValueOnce(null); // will throw NotFoundException

            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                const txClient = {
                    order: { update: jest.fn() },
                    payment: { update: jest.fn() },
                    ticket: { updateMany: jest.fn() },
                    $executeRawUnsafe: jest.fn().mockResolvedValue(1),
                    eventSeat: { update: jest.fn() },
                };
                return fn(txClient);
            });

            const result = await service.batchRefundByEvent(EVENT_ID);
            expect(result.refunded).toBe(1);
            expect(result.failed).toBe(1);
            expect(result.queued).toBe(0);
        });
    });
});
