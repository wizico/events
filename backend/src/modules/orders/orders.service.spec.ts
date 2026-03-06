import { Test, TestingModule } from '@nestjs/testing';
import {
    BadRequestException,
    ConflictException,
    NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { OrdersService } from './orders.service';
import { PrismaService } from '../../prisma/prisma.service';
import { PricingService } from '../pricing/pricing.service';
import { SeatsGateway } from '../venues/seats.gateway';

// ─── Mocks ────────────────────────────────────────────────────

const mockPrisma = {
    order: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
    },
    event: {
        findUnique: jest.fn(),
    },
    eventSeat: {
        findUnique: jest.fn(),
        update: jest.fn(),
    },
    ticketType: {
        findUnique: jest.fn(),
    },
    $executeRawUnsafe: jest.fn(),
    $transaction: jest.fn(),
};

const mockRedis = {
    del: jest.fn(),
    connect: jest.fn().mockResolvedValue(undefined),
    quit: jest.fn().mockResolvedValue(undefined),
};

const mockSeatsGateway = {
    emitToRoom: jest.fn(),
};

const mockPricingService = {
    calculatePrice: jest.fn().mockReturnValue({
        ticketPrice: 5000,
        serviceFee: 250,
        paymentFee: 75,
        total: 5325,
    }),
};

const EVENT_ID = 'event-uuid-1';
const TICKET_TYPE_ID = 'tt-uuid-1';
const ORDER_ID = 'order-uuid-1';
const SEAT_ID = 'seat-uuid-1';
const SESSION_ID = 'session-abc';
const IDEMP_KEY = 'idemp-key-1';
const VENUE_ID = 'venue-uuid-1';

const mockTicketType = {
    id: TICKET_TYPE_ID,
    eventId: EVENT_ID,
    priceSol: null,
    priceFiat: 5000,
    currency: 'KZT',
    maxSupply: 200,
    mintedCount: 10,
};

const mockEvent = (overrides: Record<string, unknown> = {}) => ({
    id: EVENT_ID,
    title: 'DevConf 2026',
    status: 'active',
    venueId: null,
    serviceFeePercent: null,
    organizer: { serviceFeePercent: null },
    ...overrides,
});

const mockOrder = (overrides: Record<string, unknown> = {}) => ({
    id: ORDER_ID,
    eventId: EVENT_ID,
    ticketTypeId: TICKET_TYPE_ID,
    quantity: 1,
    seat: null,
    seatId: null,
    idempotencyKey: null,
    paymentMethod: 'kaspi',
    priceSol: null,
    priceFiat: 5000,
    currency: 'KZT',
    serviceFee: 250,
    paymentFee: 75,
    totalAmount: 5325,
    status: 'pending',
    expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    createdAt: new Date(),
    updatedAt: new Date(),
    event: mockEvent(),
    ticketType: mockTicketType,
    ...overrides,
});

describe('OrdersService', () => {
    let service: OrdersService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                OrdersService,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: PricingService, useValue: mockPricingService },
                { provide: 'REDIS_CLIENT', useValue: mockRedis },
                { provide: SeatsGateway, useValue: mockSeatsGateway },
            ],
        }).compile();

        service = module.get<OrdersService>(OrdersService);
        jest.resetAllMocks();
        // Restore PricingService mock after resetAllMocks clears it
        mockPricingService.calculatePrice.mockReturnValue({
            ticketPrice: 5000,
            serviceFee: 250,
            paymentFee: 75,
            total: 5325,
        });
    });

    // ──────────────────────────────────────────────────────────
    // IDEMPOTENCY
    // ──────────────────────────────────────────────────────────

    describe('createOrder — idempotency', () => {
        it('should return existing order when idempotencyKey matches', async () => {
            const existing = mockOrder({ idempotencyKey: IDEMP_KEY });
            mockPrisma.order.findUnique.mockResolvedValue(existing);

            const result = await service.createOrder(
                EVENT_ID,
                {
                    ticketTypeId: TICKET_TYPE_ID,
                    quantity: 1,
                    paymentMethod: 'kaspi',
                },
                IDEMP_KEY,
                undefined,
            );

            expect(mockPrisma.event.findUnique).not.toHaveBeenCalled();
            expect(mockPrisma.$transaction).not.toHaveBeenCalled();
            expect(result.orderId).toBe(ORDER_ID);
        });

        it('should create a new order when idempotencyKey is new', async () => {
            mockPrisma.order.findUnique.mockResolvedValue(null);
            mockPrisma.event.findUnique.mockResolvedValue(mockEvent());
            mockPrisma.ticketType.findUnique.mockResolvedValue(mockTicketType);

            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                const txClient = {
                    $executeRawUnsafe: jest.fn().mockResolvedValue(1),
                    order: {
                        create: jest.fn().mockResolvedValue(
                            mockOrder({ idempotencyKey: 'new-key' }),
                        ),
                    },
                };
                return fn(txClient);
            });

            const result = await service.createOrder(
                EVENT_ID,
                {
                    ticketTypeId: TICKET_TYPE_ID,
                    quantity: 1,
                    paymentMethod: 'kaspi',
                },
                'new-key',
                undefined,
            );

            expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
            expect(result.orderId).toBe(ORDER_ID);
            // M4: Verify priceBreakdown is included in response
            expect(result.priceBreakdown).toBeDefined();
            expect(result.priceBreakdown.serviceFee).toBe(250);
            expect(result.priceBreakdown.paymentFee).toBe(75);
            expect(result.priceBreakdown.total).toBe(5325);
        });

        // M1: concurrent idempotency race — P2002 catch + retry
        it('should handle P2002 unique violation and return existing order (M1)', async () => {
            // First findUnique → null (idempotency check)
            mockPrisma.order.findUnique
                .mockResolvedValueOnce(null) // initial idempotency check
                .mockResolvedValueOnce(mockOrder({ idempotencyKey: IDEMP_KEY })); // retry after P2002
            mockPrisma.event.findUnique.mockResolvedValue(mockEvent());
            mockPrisma.ticketType.findUnique.mockResolvedValue(mockTicketType);

            // Transaction throws P2002
            const p2002 = new Prisma.PrismaClientKnownRequestError(
                'Unique constraint failed',
                { code: 'P2002', clientVersion: '5.0.0' },
            );
            mockPrisma.$transaction.mockRejectedValue(p2002);

            const result = await service.createOrder(
                EVENT_ID,
                {
                    ticketTypeId: TICKET_TYPE_ID,
                    quantity: 1,
                    paymentMethod: 'kaspi',
                },
                IDEMP_KEY,
                undefined,
            );

            expect(result.orderId).toBe(ORDER_ID);
            // findUnique called twice: initial + retry
            expect(mockPrisma.order.findUnique).toHaveBeenCalledTimes(2);
        });

        it('should re-throw non-P2002 errors', async () => {
            mockPrisma.order.findUnique.mockResolvedValue(null);
            mockPrisma.event.findUnique.mockResolvedValue(mockEvent());
            mockPrisma.ticketType.findUnique.mockResolvedValue(mockTicketType);

            mockPrisma.$transaction.mockRejectedValue(new Error('DB down'));

            await expect(
                service.createOrder(
                    EVENT_ID,
                    {
                        ticketTypeId: TICKET_TYPE_ID,
                        quantity: 1,
                        paymentMethod: 'kaspi',
                    },
                    'key-1',
                    undefined,
                ),
            ).rejects.toThrow('DB down');
        });
    });

    // ──────────────────────────────────────────────────────────
    // SEAT LOCK CHECK
    // ──────────────────────────────────────────────────────────

    describe('createOrder — seat lock', () => {
        it('should create order when seat is locked by the correct session', async () => {
            mockPrisma.order.findUnique.mockResolvedValue(null);
            mockPrisma.event.findUnique.mockResolvedValue(
                mockEvent({ venueId: VENUE_ID }),
            );
            mockPrisma.eventSeat.findUnique.mockResolvedValue({
                id: SEAT_ID,
                eventId: EVENT_ID,
                status: 'locked',
                lockedBy: SESSION_ID,
            });
            mockPrisma.ticketType.findUnique.mockResolvedValue(mockTicketType);

            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                const txClient = {
                    $executeRawUnsafe: jest.fn().mockResolvedValue(1),
                    order: {
                        create: jest.fn().mockResolvedValue(
                            mockOrder({ seatId: SEAT_ID }),
                        ),
                    },
                };
                return fn(txClient);
            });

            const result = await service.createOrder(
                EVENT_ID,
                {
                    ticketTypeId: TICKET_TYPE_ID,
                    quantity: 1,
                    paymentMethod: 'kaspi',
                    seatId: SEAT_ID,
                },
                undefined,
                SESSION_ID,
            );

            expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
            expect(result.orderId).toBe(ORDER_ID);
        });

        it('should throw ConflictException when seat is locked by another session', async () => {
            mockPrisma.order.findUnique.mockResolvedValue(null);
            mockPrisma.event.findUnique.mockResolvedValue(
                mockEvent({ venueId: VENUE_ID }),
            );
            mockPrisma.eventSeat.findUnique.mockResolvedValue({
                id: SEAT_ID,
                eventId: EVENT_ID,
                status: 'locked',
                lockedBy: 'other-session',
            });

            await expect(
                service.createOrder(
                    EVENT_ID,
                    {
                        ticketTypeId: TICKET_TYPE_ID,
                        quantity: 1,
                        paymentMethod: 'kaspi',
                        seatId: SEAT_ID,
                    },
                    undefined,
                    SESSION_ID,
                ),
            ).rejects.toThrow(ConflictException);
        });

        it('should throw ConflictException when seat is not locked', async () => {
            mockPrisma.order.findUnique.mockResolvedValue(null);
            mockPrisma.event.findUnique.mockResolvedValue(
                mockEvent({ venueId: VENUE_ID }),
            );
            mockPrisma.eventSeat.findUnique.mockResolvedValue({
                id: SEAT_ID,
                eventId: EVENT_ID,
                status: 'available',
                lockedBy: null,
            });

            await expect(
                service.createOrder(
                    EVENT_ID,
                    {
                        ticketTypeId: TICKET_TYPE_ID,
                        quantity: 1,
                        paymentMethod: 'kaspi',
                        seatId: SEAT_ID,
                    },
                    undefined,
                    SESSION_ID,
                ),
            ).rejects.toThrow(ConflictException);
        });
    });

    // ──────────────────────────────────────────────────────────
    // VENUE GUARD
    // ──────────────────────────────────────────────────────────

    describe('createOrder — venue guard', () => {
        it('should throw BadRequestException when event has venueId but no seatId', async () => {
            mockPrisma.order.findUnique.mockResolvedValue(null);
            mockPrisma.event.findUnique.mockResolvedValue(
                mockEvent({ venueId: VENUE_ID }),
            );

            await expect(
                service.createOrder(
                    EVENT_ID,
                    {
                        ticketTypeId: TICKET_TYPE_ID,
                        quantity: 1,
                        paymentMethod: 'kaspi',
                    },
                    undefined,
                    SESSION_ID,
                ),
            ).rejects.toThrow(BadRequestException);
        });

        it('should NOT throw when event has no venueId (GA event)', async () => {
            mockPrisma.order.findUnique.mockResolvedValue(null);
            mockPrisma.event.findUnique.mockResolvedValue(
                mockEvent({ venueId: null }),
            );
            mockPrisma.ticketType.findUnique.mockResolvedValue(mockTicketType);

            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                const txClient = {
                    $executeRawUnsafe: jest.fn().mockResolvedValue(1),
                    order: {
                        create: jest.fn().mockResolvedValue(mockOrder()),
                    },
                };
                return fn(txClient);
            });

            const result = await service.createOrder(
                EVENT_ID,
                {
                    ticketTypeId: TICKET_TYPE_ID,
                    quantity: 1,
                    paymentMethod: 'kaspi',
                },
                undefined,
                undefined,
            );

            expect(result.orderId).toBe(ORDER_ID);
        });
    });

    // ──────────────────────────────────────────────────────────
    // CANCEL ORDER
    // ──────────────────────────────────────────────────────────

    describe('cancelOrder', () => {
        it('should cancel a pending order and restore minted_count with underflow guard', async () => {
            const order = mockOrder({ status: 'pending' });
            const txExecRaw = jest.fn().mockResolvedValue(1);

            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                const txClient = {
                    order: {
                        findUnique: jest.fn().mockResolvedValue(order),
                        update: jest.fn().mockResolvedValue({ status: 'cancelled' }),
                    },
                    $executeRawUnsafe: txExecRaw,
                };
                return fn(txClient);
            });

            const result = await service.cancelOrder(ORDER_ID);

            expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
            expect(result.status).toBe('cancelled');
            // M2: verify underflow guard in SQL
            expect(txExecRaw).toHaveBeenCalledWith(
                expect.stringContaining('AND minted_count >= $1'),
                order.quantity,
                order.ticketTypeId,
            );
        });

        it('should unlock seat on cancel and Redis DEL after commit', async () => {
            const order = mockOrder({ status: 'pending', seatId: SEAT_ID });
            const txEventSeatUpdate = jest.fn().mockResolvedValue({});

            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                const txClient = {
                    order: {
                        findUnique: jest.fn().mockResolvedValue(order),
                        update: jest.fn().mockResolvedValue({ status: 'cancelled' }),
                    },
                    $executeRawUnsafe: jest.fn().mockResolvedValue(1),
                    eventSeat: { update: txEventSeatUpdate },
                };
                return fn(txClient);
            });

            await service.cancelOrder(ORDER_ID);

            expect(txEventSeatUpdate).toHaveBeenCalledWith({
                where: { id: SEAT_ID },
                data: { status: 'available', lockedBy: null, lockedUntil: null },
            });
            expect(mockRedis.del).toHaveBeenCalledWith(`seat:${EVENT_ID}:${SEAT_ID}`);
        });

        it('should reject cancelling a non-pending order', async () => {
            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                const txClient = {
                    order: {
                        findUnique: jest.fn().mockResolvedValue(
                            mockOrder({ status: 'completed' }),
                        ),
                    },
                };
                return fn(txClient);
            });

            await expect(service.cancelOrder(ORDER_ID)).rejects.toThrow(
                ConflictException,
            );
        });

        it('should throw NotFoundException when order does not exist', async () => {
            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                const txClient = {
                    order: {
                        findUnique: jest.fn().mockResolvedValue(null),
                    },
                };
                return fn(txClient);
            });

            await expect(service.cancelOrder('nonexistent')).rejects.toThrow(
                NotFoundException,
            );
        });
    });

    // ──────────────────────────────────────────────────────────
    // EXPIRE ORDERS (CRON)
    // ──────────────────────────────────────────────────────────

    describe('expireOrders', () => {
        it('should expire orders in batches, restore minted_count, and unlock seats', async () => {
            const expiredOrder = mockOrder({
                status: 'pending',
                seatId: SEAT_ID,
                expiresAt: new Date(Date.now() - 60000),
                event: mockEvent({ venueId: VENUE_ID }),
            });
            // First batch returns 1 order, second batch returns empty (stops loop)
            mockPrisma.order.findMany
                .mockResolvedValueOnce([expiredOrder])
                .mockResolvedValueOnce([]);

            const txExecRaw = jest.fn().mockResolvedValue(1);
            const txEventSeatUpdate = jest.fn().mockResolvedValue({});
            const txOrderUpdate = jest.fn().mockResolvedValue({});

            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                const txClient = {
                    order: {
                        findUnique: jest.fn().mockResolvedValue(expiredOrder),
                        update: txOrderUpdate,
                    },
                    $executeRawUnsafe: txExecRaw,
                    eventSeat: { update: txEventSeatUpdate },
                };
                return fn(txClient);
            });

            await service.expireOrders();

            expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);

            // M2: verify underflow guard in SQL
            expect(txExecRaw).toHaveBeenCalledWith(
                expect.stringContaining('AND minted_count >= $1'),
                expiredOrder.quantity,
                expiredOrder.ticketTypeId,
            );

            expect(txEventSeatUpdate).toHaveBeenCalledWith({
                where: { id: SEAT_ID },
                data: { status: 'available', lockedBy: null, lockedUntil: null },
            });

            expect(txOrderUpdate).toHaveBeenCalledWith({
                where: { id: ORDER_ID },
                data: { status: 'expired' },
            });

            expect(mockRedis.del).toHaveBeenCalledWith(`seat:${EVENT_ID}:${SEAT_ID}`);
            expect(mockSeatsGateway.emitToRoom).toHaveBeenCalledWith(
                VENUE_ID, EVENT_ID, 'seat_unlocked', { seatId: SEAT_ID },
            );

            // M3: verify batching — findMany called with take
            expect(mockPrisma.order.findMany).toHaveBeenCalledWith(
                expect.objectContaining({ take: 100 }),
            );
        });

        it('should skip already-processed orders (re-check guard)', async () => {
            const expiredOrder = mockOrder({
                status: 'pending',
                expiresAt: new Date(Date.now() - 60000),
            });
            // First call returns 1 order, batch < 100 so loop ends after first iteration
            mockPrisma.order.findMany.mockResolvedValueOnce([expiredOrder]);

            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                const txClient = {
                    order: {
                        findUnique: jest.fn().mockResolvedValue(
                            { ...expiredOrder, status: 'cancelled' },
                        ),
                    },
                };
                return fn(txClient);
            });

            await service.expireOrders();

            expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
            expect(mockRedis.del).not.toHaveBeenCalled();
        });

        it('should skip when no expired orders found', async () => {
            mockPrisma.order.findMany.mockResolvedValueOnce([]);

            await service.expireOrders();

            expect(mockPrisma.$transaction).not.toHaveBeenCalled();
        });
    });

    // ──────────────────────────────────────────────────────────
    // FIND ONE
    // ──────────────────────────────────────────────────────────

    describe('findOne', () => {
        it('should return order by ID', async () => {
            mockPrisma.order.findUnique.mockResolvedValue(mockOrder());

            const result = await service.findOne(ORDER_ID);
            expect(result.id).toBe(ORDER_ID);
        });

        it('should throw NotFoundException when order not found', async () => {
            mockPrisma.order.findUnique.mockResolvedValue(null);

            await expect(service.findOne('nonexistent')).rejects.toThrow(
                NotFoundException,
            );
        });
    });
});
