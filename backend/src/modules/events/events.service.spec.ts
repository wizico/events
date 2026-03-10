import { Test, TestingModule } from '@nestjs/testing';
import {
    NotFoundException,
    ConflictException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventsService } from './events.service';
import { PrismaService } from '../../prisma/prisma.service';
import { VenuesService } from '../venues/venues.service';
import { RefundsService } from '../refunds/refunds.service';
import { MailService } from '../mail/mail.service';

// ─── Mock PrismaService ───────────────────────────────────────
const mockPrisma = {
    event: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
    },
    ticket: {
        updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
};

const mockConfigService = {
    get: jest.fn().mockReturnValue(''),
};

const mockVenuesService = {
    initializeEventSeats: jest.fn(),
};

const mockRefundsService = {
    batchRefundByEvent: jest.fn().mockResolvedValue({ refunded: 0, failed: 0, queued: 0 }),
};

const mockMailService = {
    sendEventChanged: jest.fn().mockResolvedValue(undefined),
    sendEventCancelled: jest.fn().mockResolvedValue(undefined),
};

const ORG_ID = 'org-uuid-1';
const OTHER_ORG_ID = 'org-uuid-2';
const EVENT_ID = 'event-uuid-1';

const mockEvent = (overrides: Record<string, unknown> = {}) => ({
    id: EVENT_ID,
    title: 'DevConf 2026',
    description: 'Annual dev conference',
    venue: 'Almaty Arena',
    startAt: new Date('2026-06-15T09:00:00Z'),
    endAt: new Date('2026-06-15T18:00:00Z'),
    organizerId: ORG_ID,
    gatePubkey: 'somePubkey',
    network: 'devnet',
    imageUrl: null,
    status: 'draft',
    offlinePolicy: 'pessimistic',
    createdAt: new Date('2026-05-01T10:00:00Z'),
    updatedAt: new Date('2026-05-01T10:00:00Z'),
    ...overrides,
});

describe('EventsService', () => {
    let service: EventsService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                EventsService,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: ConfigService, useValue: mockConfigService },
                { provide: VenuesService, useValue: mockVenuesService },
                { provide: RefundsService, useValue: mockRefundsService },
                { provide: MailService, useValue: mockMailService },
            ],
        }).compile();

        service = module.get<EventsService>(EventsService);

        // Reset all mocks before each test
        jest.clearAllMocks();
    });

    // ──────────────────────────────────────────────────────────
    // CREATE
    // ──────────────────────────────────────────────────────────

    describe('create', () => {
        it('should create an event with status=draft and gatePubkey', async () => {
            const created = mockEvent();
            mockPrisma.event.create.mockResolvedValue(created);

            const result = await service.create(ORG_ID, {
                title: 'DevConf 2026',
                startAt: '2026-06-15T09:00:00Z',
                description: 'Annual dev conference',
                venue: 'Almaty Arena',
            });

            expect(mockPrisma.event.create).toHaveBeenCalledTimes(1);

            // Check the data passed contains organizerId and status=draft
            const callArgs = mockPrisma.event.create.mock.calls[0][0];
            expect(callArgs.data.organizerId).toBe(ORG_ID);
            expect(callArgs.data.status).toBe('draft');
            expect(callArgs.data.gatePubkey).toBeDefined();

            expect(result).toEqual({
                id: EVENT_ID,
                title: 'DevConf 2026',
                status: 'draft',
                gatePubkey: 'somePubkey',
                createdAt: created.createdAt,
            });
        });
    });

    // ──────────────────────────────────────────────────────────
    // FIND ALL
    // ──────────────────────────────────────────────────────────

    describe('findAll', () => {
        it('should return paginated events filtered by organizer', async () => {
            const events = [
                { ...mockEvent(), _count: { tickets: 3 } },
            ];
            mockPrisma.event.findMany.mockResolvedValue(events);
            mockPrisma.event.count.mockResolvedValue(1);

            const result = await service.findAll(ORG_ID, {});

            expect(mockPrisma.event.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { organizerId: ORG_ID },
                    skip: 0,
                    take: 20,
                }),
            );
            expect(result.data).toHaveLength(1);
            expect(result.data[0].ticketsSold).toBe(3);
            expect(result.meta).toEqual({
                total: 1,
                page: 1,
                limit: 20,
                totalPages: 1,
            });
        });

        it('should filter by status when provided', async () => {
            mockPrisma.event.findMany.mockResolvedValue([]);
            mockPrisma.event.count.mockResolvedValue(0);

            await service.findAll(ORG_ID, { status: 'active' });

            expect(mockPrisma.event.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { organizerId: ORG_ID, status: 'active' },
                }),
            );
        });

        it('should handle page and limit params', async () => {
            mockPrisma.event.findMany.mockResolvedValue([]);
            mockPrisma.event.count.mockResolvedValue(50);

            const result = await service.findAll(ORG_ID, {
                page: '3',
                limit: '10',
            });

            expect(mockPrisma.event.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    skip: 20,
                    take: 10,
                }),
            );
            expect(result.meta.totalPages).toBe(5);
        });
    });

    // ──────────────────────────────────────────────────────────
    // FIND ONE
    // ──────────────────────────────────────────────────────────

    describe('findOne', () => {
        it('should return event details for the owner', async () => {
            mockPrisma.event.findUnique.mockResolvedValue({
                ...mockEvent(),
                ticketTypes: [],
                _count: { tickets: 0, scanLogs: 0 },
            });

            const result = await service.findOne(EVENT_ID, ORG_ID);

            expect(result.id).toBe(EVENT_ID);
        });

        it('should throw NotFoundException if event does not exist', async () => {
            mockPrisma.event.findUnique.mockResolvedValue(null);

            await expect(
                service.findOne('nonexistent', ORG_ID),
            ).rejects.toThrow(NotFoundException);
        });

        it('should throw NotFoundException (not Forbidden) for wrong organizer to prevent IDOR', async () => {
            mockPrisma.event.findUnique.mockResolvedValue({
                ...mockEvent(),
                ticketTypes: [],
                _count: { tickets: 0, scanLogs: 0 },
            });

            // Must throw NotFoundException, NOT ForbiddenException
            await expect(
                service.findOne(EVENT_ID, OTHER_ORG_ID),
            ).rejects.toThrow(NotFoundException);
        });
    });

    // ──────────────────────────────────────────────────────────
    // UPDATE
    // ──────────────────────────────────────────────────────────

    describe('update', () => {
        it('should update a draft event', async () => {
            mockPrisma.event.findUnique.mockResolvedValue({
                ...mockEvent({ status: 'draft' }),
                ticketTypes: [],
                _count: { tickets: 0, scanLogs: 0 },
            });
            const updatedEvent = mockEvent({ title: 'Updated Title' });
            mockPrisma.event.update.mockResolvedValue(updatedEvent);

            const result = await service.update(EVENT_ID, ORG_ID, {
                title: 'Updated Title',
            });

            expect(mockPrisma.event.update).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { id: EVENT_ID },
                    data: {
                        title: 'Updated Title',
                        slug: expect.stringMatching(/^updated-title-[0-9a-f]{6}$/),
                    },
                }),
            );
            expect(result.title).toBe('Updated Title');
        });

        it('should reject update on completed event', async () => {
            mockPrisma.event.findUnique.mockResolvedValue({
                ...mockEvent({ status: 'completed' }),
                ticketTypes: [],
                _count: { tickets: 0, scanLogs: 0 },
            });

            await expect(
                service.update(EVENT_ID, ORG_ID, { title: 'New' }),
            ).rejects.toThrow(ConflictException);
        });
    });

    // ──────────────────────────────────────────────────────────
    // ACTIVATE
    // ──────────────────────────────────────────────────────────

    describe('activate', () => {
        it('should transition draft → active', async () => {
            mockPrisma.event.findUnique.mockResolvedValue({
                ...mockEvent({ status: 'draft' }),
                ticketTypes: [],
                _count: { tickets: 0, scanLogs: 0 },
            });
            mockPrisma.event.update.mockResolvedValue(
                mockEvent({ status: 'active' }),
            );

            const result = await service.activate(EVENT_ID, ORG_ID);

            expect(mockPrisma.event.update).toHaveBeenCalledWith({
                where: { id: EVENT_ID },
                data: { status: 'active' },
            });
            expect(result.status).toBe('active');
        });

        it('should reject activating a non-draft event', async () => {
            mockPrisma.event.findUnique.mockResolvedValue({
                ...mockEvent({ status: 'active' }),
                ticketTypes: [],
                _count: { tickets: 0, scanLogs: 0 },
            });

            await expect(
                service.activate(EVENT_ID, ORG_ID),
            ).rejects.toThrow(ConflictException);
        });
    });

    // ──────────────────────────────────────────────────────────
    // COMPLETE
    // ──────────────────────────────────────────────────────────

    describe('complete', () => {
        it('should transition active → completed', async () => {
            mockPrisma.event.findUnique.mockResolvedValue({
                ...mockEvent({ status: 'active' }),
                ticketTypes: [],
                _count: { tickets: 0, scanLogs: 0 },
            });
            mockPrisma.event.update.mockResolvedValue(
                mockEvent({ status: 'completed' }),
            );

            const result = await service.complete(EVENT_ID, ORG_ID);

            expect(result.status).toBe('completed');
        });

        it('should reject completing a non-active event', async () => {
            mockPrisma.event.findUnique.mockResolvedValue({
                ...mockEvent({ status: 'draft' }),
                ticketTypes: [],
                _count: { tickets: 0, scanLogs: 0 },
            });

            await expect(
                service.complete(EVENT_ID, ORG_ID),
            ).rejects.toThrow(ConflictException);
        });
    });

    // ──────────────────────────────────────────────────────────
    // CANCEL
    // ──────────────────────────────────────────────────────────

    describe('cancel', () => {
        it('should cancel event and revoke active tickets in interactive transaction', async () => {
            const cancelledEvent = mockEvent({ status: 'cancelled' });

            // Interactive transaction: callback receives a `tx` client
            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                const txClient = {
                    event: {
                        findUnique: jest.fn().mockResolvedValue({
                            ...mockEvent({ status: 'active' }),
                            ticketTypes: [],
                            _count: { tickets: 5, scanLogs: 0 },
                        }),
                        update: jest.fn().mockResolvedValue(cancelledEvent),
                    },
                    ticket: {
                        updateMany: jest.fn().mockResolvedValue({ count: 5 }),
                    },
                };
                return fn(txClient);
            });

            const result = await service.cancel(EVENT_ID, ORG_ID);

            expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
            expect(result.status).toBe('cancelled');
        });

        it('should reject cancelling a completed event', async () => {
            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                const txClient = {
                    event: {
                        findUnique: jest.fn().mockResolvedValue({
                            ...mockEvent({ status: 'completed' }),
                            ticketTypes: [],
                            _count: { tickets: 0, scanLogs: 0 },
                        }),
                    },
                };
                return fn(txClient);
            });

            await expect(
                service.cancel(EVENT_ID, ORG_ID),
            ).rejects.toThrow(ConflictException);
        });

        it('should throw NotFoundException for wrong organizer in cancel', async () => {
            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                const txClient = {
                    event: {
                        findUnique: jest.fn().mockResolvedValue({
                            ...mockEvent({ organizerId: OTHER_ORG_ID }),
                            ticketTypes: [],
                            _count: { tickets: 0, scanLogs: 0 },
                        }),
                    },
                };
                return fn(txClient);
            });

            await expect(
                service.cancel(EVENT_ID, ORG_ID),
            ).rejects.toThrow(NotFoundException);
        });
    });
});
