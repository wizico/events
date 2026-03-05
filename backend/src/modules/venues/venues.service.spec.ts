import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { VenuesService } from './venues.service';
import { PrismaService } from '../../prisma/prisma.service';
import { SeatsGateway } from './seats.gateway';

// ─── Mocks ────────────────────────────────────────────────────

const mockPrisma = {
    venue: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
    },
    venueSeat: {
        createMany: jest.fn(),
        deleteMany: jest.fn(),
    },
    eventSeat: {
        findMany: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
};

const mockRedis = {
    set: jest.fn(),
    get: jest.fn(),
    del: jest.fn(),
    eval: jest.fn(),
    connect: jest.fn().mockResolvedValue(undefined),
    quit: jest.fn().mockResolvedValue(undefined),
    pipeline: jest.fn().mockReturnValue({
        del: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue([]),
    }),
};

const mockSeatsGateway = {
    emitToRoom: jest.fn(),
};

const ORG_ID = 'org-uuid-1';
const VENUE_ID = 'venue-uuid-1';
const EVENT_ID = 'event-uuid-1';
const SEAT_ID = 'seat-uuid-1';
const SESSION_ID = 'session-abc';

const sampleLayout = {
    sections: [
        {
            id: 'parterre',
            name: 'Партер',
            rows: [
                {
                    label: 'A',
                    seats: [
                        { label: '1', x: 100, y: 200 },
                        { label: '2', x: 130, y: 200 },
                    ],
                },
            ],
        },
    ],
};

describe('VenuesService', () => {
    let service: VenuesService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                VenuesService,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: 'REDIS_CLIENT', useValue: mockRedis },
                { provide: SeatsGateway, useValue: mockSeatsGateway },
            ],
        }).compile();

        service = module.get<VenuesService>(VenuesService);
        jest.clearAllMocks();
    });

    // ──────────────────────────────────────────────────────────
    // CREATE
    // ──────────────────────────────────────────────────────────

    describe('create', () => {
        it('should create venue and denormalize seats from layout', async () => {
            const createdVenue = {
                id: VENUE_ID,
                name: 'Almaty Arena',
                totalSeats: 2,
                createdAt: new Date(),
            };

            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                const txClient = {
                    venue: {
                        create: jest.fn().mockResolvedValue(createdVenue),
                    },
                    venueSeat: {
                        createMany: jest.fn().mockResolvedValue({ count: 2 }),
                    },
                };
                return fn(txClient);
            });

            const result = await service.create(ORG_ID, {
                name: 'Almaty Arena',
                layout: sampleLayout,
                width: 1200,
                height: 800,
            });

            expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
            expect(result.id).toBe(VENUE_ID);
            expect(result.name).toBe('Almaty Arena');
            expect(result.totalSeats).toBe(2);

            // Verify the transaction callback created seats
            const txFn = mockPrisma.$transaction.mock.calls[0][0];
            const txClient = {
                venue: { create: jest.fn().mockResolvedValue(createdVenue) },
                venueSeat: { createMany: jest.fn().mockResolvedValue({ count: 2 }) },
            };
            await txFn(txClient);

            // Check createMany was called with 2 seats
            const createManyArgs = txClient.venueSeat.createMany.mock.calls[0][0];
            expect(createManyArgs.data).toHaveLength(2);
            expect(createManyArgs.data[0].sectionId).toBe('parterre');
            expect(createManyArgs.data[0].rowLabel).toBe('A');
            expect(createManyArgs.data[0].seatLabel).toBe('1');
            expect(createManyArgs.data[1].seatLabel).toBe('2');
        });
    });

    // ──────────────────────────────────────────────────────────
    // LOCK SEAT
    // ──────────────────────────────────────────────────────────

    describe('lockSeat', () => {
        it('should lock a seat successfully when Redis SET NX returns OK', async () => {
            mockRedis.set.mockResolvedValue('OK');
            mockPrisma.eventSeat.update.mockResolvedValue({
                id: 'es-1',
                status: 'locked',
                lockedBy: SESSION_ID,
            });

            const result = await service.lockSeat(
                VENUE_ID,
                EVENT_ID,
                SEAT_ID,
                SESSION_ID,
            );

            expect(mockRedis.set).toHaveBeenCalledWith(
                `seat:${EVENT_ID}:${SEAT_ID}`,
                SESSION_ID,
                'EX',
                600,
                'NX',
            );
            expect(result.locked).toBe(true);
            expect(result.seatId).toBe(SEAT_ID);
            expect(result.lockedUntil).toBeDefined();
            expect(mockSeatsGateway.emitToRoom).toHaveBeenCalledWith(
                VENUE_ID,
                EVENT_ID,
                'seat_locked',
                expect.objectContaining({ seatId: SEAT_ID }),
            );
        });

        it('should throw ConflictException (409) when seat is already locked', async () => {
            mockRedis.set.mockResolvedValue(null);

            await expect(
                service.lockSeat(VENUE_ID, EVENT_ID, SEAT_ID, SESSION_ID),
            ).rejects.toThrow(ConflictException);

            // DB should not be updated
            expect(mockPrisma.eventSeat.update).not.toHaveBeenCalled();
        });

        it('should handle concurrent lock — only one wins', async () => {
            // First request wins
            mockRedis.set
                .mockResolvedValueOnce('OK')
                .mockResolvedValueOnce(null);

            mockPrisma.eventSeat.update.mockResolvedValue({
                id: 'es-1',
                status: 'locked',
            });

            const [result1, result2] = await Promise.allSettled([
                service.lockSeat(VENUE_ID, EVENT_ID, SEAT_ID, 'session-1'),
                service.lockSeat(VENUE_ID, EVENT_ID, SEAT_ID, 'session-2'),
            ]);

            expect(result1.status).toBe('fulfilled');
            expect(result2.status).toBe('rejected');
            if (result2.status === 'rejected') {
                expect(result2.reason).toBeInstanceOf(ConflictException);
            }
        });

        // FIX C1: Redis rollback on DB failure
        it('should rollback Redis lock if DB update fails', async () => {
            mockRedis.set.mockResolvedValue('OK');
            mockPrisma.eventSeat.update.mockRejectedValue(
                new Error('DB connection lost'),
            );

            await expect(
                service.lockSeat(VENUE_ID, EVENT_ID, SEAT_ID, SESSION_ID),
            ).rejects.toThrow('DB connection lost');

            // Redis key should be deleted (rollback)
            expect(mockRedis.del).toHaveBeenCalledWith(
                `seat:${EVENT_ID}:${SEAT_ID}`,
            );
        });

        // FIX C3: Missing EventSeat → 404
        it('should throw NotFoundException when EventSeat does not exist', async () => {
            mockRedis.set.mockResolvedValue('OK');
            const prismaError = new Error('Record not found') as any;
            prismaError.code = 'P2025';
            mockPrisma.eventSeat.update.mockRejectedValue(prismaError);

            await expect(
                service.lockSeat(VENUE_ID, EVENT_ID, SEAT_ID, SESSION_ID),
            ).rejects.toThrow(NotFoundException);

            // Redis key should be deleted (rollback)
            expect(mockRedis.del).toHaveBeenCalledWith(
                `seat:${EVENT_ID}:${SEAT_ID}`,
            );
        });
    });

    // ──────────────────────────────────────────────────────────
    // UNLOCK SEAT (FIX C2: Lua)
    // ──────────────────────────────────────────────────────────

    describe('unlockSeat', () => {
        it('should unlock via Lua script when session matches', async () => {
            mockRedis.eval.mockResolvedValue(1);
            mockPrisma.eventSeat.update.mockResolvedValue({
                id: 'es-1',
                status: 'available',
            });

            const result = await service.unlockSeat(
                VENUE_ID,
                EVENT_ID,
                SEAT_ID,
                SESSION_ID,
            );

            expect(mockRedis.eval).toHaveBeenCalled();
            expect(result.unlocked).toBe(true);
            expect(mockSeatsGateway.emitToRoom).toHaveBeenCalledWith(
                VENUE_ID,
                EVENT_ID,
                'seat_unlocked',
                { seatId: SEAT_ID },
            );
        });

        it('should throw ConflictException when another session holds the lock', async () => {
            mockRedis.eval.mockResolvedValue(0);
            mockRedis.get.mockResolvedValue('other-session');

            await expect(
                service.unlockSeat(VENUE_ID, EVENT_ID, SEAT_ID, SESSION_ID),
            ).rejects.toThrow(ConflictException);
        });
    });

    // ──────────────────────────────────────────────────────────
    // UNLOCK EXPIRED SEATS
    // ──────────────────────────────────────────────────────────

    describe('unlockExpiredSeats', () => {
        it('should batch unlock expired seats, delete Redis keys, and broadcast', async () => {
            const expiredSeats = [
                {
                    id: 'es-1',
                    eventId: EVENT_ID,
                    venueSeatId: 'seat-1',
                    status: 'locked',
                    lockedUntil: new Date(Date.now() - 60000),
                    venueSeat: { venueId: VENUE_ID },
                },
                {
                    id: 'es-2',
                    eventId: EVENT_ID,
                    venueSeatId: 'seat-2',
                    status: 'locked',
                    lockedUntil: new Date(Date.now() - 120000),
                    venueSeat: { venueId: VENUE_ID },
                },
            ];

            mockPrisma.eventSeat.findMany.mockResolvedValue(expiredSeats);
            mockPrisma.eventSeat.updateMany.mockResolvedValue({ count: 2 });

            const pipelineMock = {
                del: jest.fn().mockReturnThis(),
                exec: jest.fn().mockResolvedValue([]),
            };
            mockRedis.pipeline.mockReturnValue(pipelineMock);

            await service.unlockExpiredSeats();

            // DB batch update
            expect(mockPrisma.eventSeat.updateMany).toHaveBeenCalledWith({
                where: { id: { in: ['es-1', 'es-2'] } },
                data: {
                    status: 'available',
                    lockedBy: null,
                    lockedUntil: null,
                },
            });

            // Redis pipeline DEL
            expect(pipelineMock.del).toHaveBeenCalledTimes(2);
            expect(pipelineMock.exec).toHaveBeenCalledTimes(1);

            // WS broadcast
            expect(mockSeatsGateway.emitToRoom).toHaveBeenCalledWith(
                VENUE_ID,
                EVENT_ID,
                'batch_update',
                {
                    seats: {
                        'seat-1': 'available',
                        'seat-2': 'available',
                    },
                },
            );
        });

        it('should skip when no expired seats found', async () => {
            mockPrisma.eventSeat.findMany.mockResolvedValue([]);

            await service.unlockExpiredSeats();

            expect(mockPrisma.eventSeat.updateMany).not.toHaveBeenCalled();
            expect(mockRedis.pipeline).not.toHaveBeenCalled();
        });
    });
});
