import { Test, TestingModule } from '@nestjs/testing';
import {
    NotFoundException,
    ConflictException,
} from '@nestjs/common';
import { TicketTypesService } from './ticket-types.service';
import { EventsService } from './events.service';
import { PrismaService } from '../../prisma/prisma.service';

// ─── Mock PrismaService ───────────────────────────────────────
const mockPrisma = {
    ticketType: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
    },
};

// ─── Mock EventsService ──────────────────────────────────────
const mockEventsService = {
    findOne: jest.fn(),
};

const ORG_ID = 'org-uuid-1';
const OTHER_ORG_ID = 'org-uuid-2';
const EVENT_ID = 'event-uuid-1';
const TICKET_TYPE_ID = 'tt-uuid-1';

const mockEvent = (overrides: Record<string, unknown> = {}) => ({
    id: EVENT_ID,
    organizerId: ORG_ID,
    status: 'draft',
    ticketTypes: [],
    _count: { tickets: 0, scanLogs: 0 },
    ...overrides,
});

const mockTicketType = (overrides: Record<string, unknown> = {}) => ({
    id: TICKET_TYPE_ID,
    eventId: EVENT_ID,
    name: 'Standard',
    description: 'General admission',
    priceSol: 0.5,
    priceFiat: 5000,
    currency: 'KZT',
    maxSupply: 200,
    mintedCount: 0,
    maxEntries: 1,
    transferable: false,
    metadataUri: null,
    createdAt: new Date('2026-05-01T10:30:00Z'),
    updatedAt: new Date('2026-05-01T10:30:00Z'),
    ...overrides,
});

describe('TicketTypesService', () => {
    let service: TicketTypesService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                TicketTypesService,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: EventsService, useValue: mockEventsService },
            ],
        }).compile();

        service = module.get<TicketTypesService>(TicketTypesService);
        jest.clearAllMocks();
    });

    // ──────────────────────────────────────────────────────────
    // CREATE
    // ──────────────────────────────────────────────────────────

    describe('create', () => {
        it('should create a ticket type for a draft event', async () => {
            mockEventsService.findOne.mockResolvedValue(mockEvent());
            const created = mockTicketType();
            mockPrisma.ticketType.create.mockResolvedValue(created);

            const result = await service.create(EVENT_ID, ORG_ID, {
                name: 'Standard',
                priceSol: 0.5,
                maxSupply: 200,
            });

            expect(mockEventsService.findOne).toHaveBeenCalledWith(EVENT_ID, ORG_ID);
            expect(mockPrisma.ticketType.create).toHaveBeenCalledTimes(1);
            expect(result).toEqual({
                id: TICKET_TYPE_ID,
                eventId: EVENT_ID,
                name: 'Standard',
                priceSol: 0.5,
                maxSupply: 200,
                mintedCount: 0,
                createdAt: created.createdAt,
            });
        });

        it('should throw NotFoundException when event not found (via EventsService)', async () => {
            mockEventsService.findOne.mockRejectedValue(
                new NotFoundException('Event not found'),
            );

            await expect(
                service.create('nonexistent', ORG_ID, { name: 'Test' }),
            ).rejects.toThrow(NotFoundException);
        });

        it('should throw NotFoundException for wrong organizer (via EventsService)', async () => {
            mockEventsService.findOne.mockRejectedValue(
                new NotFoundException('Event not found'),
            );

            await expect(
                service.create(EVENT_ID, OTHER_ORG_ID, { name: 'Test' }),
            ).rejects.toThrow(NotFoundException);
        });

        it('should reject creating ticket type for completed event', async () => {
            mockEventsService.findOne.mockResolvedValue(
                mockEvent({ status: 'completed' }),
            );

            await expect(
                service.create(EVENT_ID, ORG_ID, { name: 'Test' }),
            ).rejects.toThrow(ConflictException);
        });
    });

    // ──────────────────────────────────────────────────────────
    // FIND ALL
    // ──────────────────────────────────────────────────────────

    describe('findAll', () => {
        it('should return ticket types for an event', async () => {
            mockEventsService.findOne.mockResolvedValue(mockEvent());
            const types = [mockTicketType(), mockTicketType({ id: 'tt-2', name: 'VIP' })];
            mockPrisma.ticketType.findMany.mockResolvedValue(types);

            const result = await service.findAll(EVENT_ID, ORG_ID);

            expect(result).toHaveLength(2);
            expect(mockPrisma.ticketType.findMany).toHaveBeenCalledWith({
                where: { eventId: EVENT_ID },
                orderBy: { createdAt: 'asc' },
            });
        });
    });

    // ──────────────────────────────────────────────────────────
    // FIND ONE
    // ──────────────────────────────────────────────────────────

    describe('findOne', () => {
        it('should return a single ticket type', async () => {
            mockEventsService.findOne.mockResolvedValue(mockEvent());
            mockPrisma.ticketType.findFirst.mockResolvedValue(mockTicketType());

            const result = await service.findOne(TICKET_TYPE_ID, EVENT_ID, ORG_ID);

            expect(result.id).toBe(TICKET_TYPE_ID);
        });

        it('should throw if ticket type not found', async () => {
            mockEventsService.findOne.mockResolvedValue(mockEvent());
            mockPrisma.ticketType.findFirst.mockResolvedValue(null);

            await expect(
                service.findOne('nonexistent', EVENT_ID, ORG_ID),
            ).rejects.toThrow(NotFoundException);
        });
    });

    // ──────────────────────────────────────────────────────────
    // UPDATE
    // ──────────────────────────────────────────────────────────

    describe('update', () => {
        it('should update a ticket type for a draft event', async () => {
            mockEventsService.findOne.mockResolvedValue(mockEvent());
            mockPrisma.ticketType.findFirst.mockResolvedValue(mockTicketType());
            const updated = mockTicketType({ name: 'Premium' });
            mockPrisma.ticketType.update.mockResolvedValue(updated);

            const result = await service.update(
                TICKET_TYPE_ID,
                EVENT_ID,
                ORG_ID,
                { name: 'Premium' },
            );

            expect(result.name).toBe('Premium');
        });

        it('should reject update for completed event', async () => {
            mockEventsService.findOne.mockResolvedValue(
                mockEvent({ status: 'completed' }),
            );

            await expect(
                service.update(TICKET_TYPE_ID, EVENT_ID, ORG_ID, { name: 'X' }),
            ).rejects.toThrow(ConflictException);
        });
    });

    // ──────────────────────────────────────────────────────────
    // REMOVE
    // ──────────────────────────────────────────────────────────

    describe('remove', () => {
        it('should delete ticket type if event is draft and no minted tickets', async () => {
            mockEventsService.findOne.mockResolvedValue(
                mockEvent({ status: 'draft' }),
            );
            mockPrisma.ticketType.findFirst.mockResolvedValue(
                mockTicketType({ mintedCount: 0 }),
            );
            mockPrisma.ticketType.delete.mockResolvedValue(mockTicketType());

            const result = await service.remove(TICKET_TYPE_ID, EVENT_ID, ORG_ID);

            expect(result).toEqual({ deleted: true });
            expect(mockPrisma.ticketType.delete).toHaveBeenCalledWith({
                where: { id: TICKET_TYPE_ID },
            });
        });

        it('should reject deletion if event is not draft', async () => {
            mockEventsService.findOne.mockResolvedValue(
                mockEvent({ status: 'active' }),
            );

            await expect(
                service.remove(TICKET_TYPE_ID, EVENT_ID, ORG_ID),
            ).rejects.toThrow(ConflictException);
        });

        it('should reject deletion if tickets already minted', async () => {
            mockEventsService.findOne.mockResolvedValue(
                mockEvent({ status: 'draft' }),
            );
            mockPrisma.ticketType.findFirst.mockResolvedValue(
                mockTicketType({ mintedCount: 5 }),
            );

            await expect(
                service.remove(TICKET_TYPE_ID, EVENT_ID, ORG_ID),
            ).rejects.toThrow(ConflictException);
        });
    });
});
