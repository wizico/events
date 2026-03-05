import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { ScanLogsService } from './scan-logs.service';
import { PrismaService } from '../../prisma/prisma.service';

// ─── Mock PrismaService ───────────────────────────────────────

const mockPrisma = {
    event: {
        findUnique: jest.fn(),
    },
    scanLog: {
        findMany: jest.fn(),
        count: jest.fn(),
        groupBy: jest.fn(),
    },
    ticket: {
        count: jest.fn(),
    },
    ticketType: {
        findMany: jest.fn(),
    },
    $queryRaw: jest.fn(),
};

const ORG_ID = 'org-uuid-1';
const OTHER_ORG_ID = 'org-uuid-2';
const EVENT_ID = 'event-uuid-1';

describe('ScanLogsService', () => {
    let service: ScanLogsService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ScanLogsService,
                { provide: PrismaService, useValue: mockPrisma },
            ],
        }).compile();

        service = module.get<ScanLogsService>(ScanLogsService);
        jest.clearAllMocks();
    });

    // ──────────────────────────────────────────────────────────
    // OWNERSHIP CHECK
    // ──────────────────────────────────────────────────────────

    describe('ownership check', () => {
        it('should throw NotFoundException when event not found', async () => {
            mockPrisma.event.findUnique.mockResolvedValue(null);

            await expect(
                service.findByEvent('nonexistent', ORG_ID, {}),
            ).rejects.toThrow(NotFoundException);
        });

        it('should throw NotFoundException for wrong organizer', async () => {
            mockPrisma.event.findUnique.mockResolvedValue({
                organizerId: OTHER_ORG_ID,
            });

            await expect(
                service.findByEvent(EVENT_ID, ORG_ID, {}),
            ).rejects.toThrow(NotFoundException);
        });
    });

    // ──────────────────────────────────────────────────────────
    // FIND BY EVENT (scan-logs)
    // ──────────────────────────────────────────────────────────

    describe('findByEvent', () => {
        beforeEach(() => {
            mockPrisma.event.findUnique.mockResolvedValue({
                organizerId: ORG_ID,
            });
        });

        it('should return paginated scan logs with default pagination', async () => {
            const mockLogs = [
                {
                    id: 'scan-1',
                    ticketId: 'ticket-1',
                    result: 'valid',
                    gateId: 'gate-main',
                    scannerWallet: null,
                    reason: null,
                    scannedAt: new Date('2026-06-15T09:30:00Z'),
                },
            ];

            mockPrisma.scanLog.findMany.mockResolvedValue(mockLogs);
            mockPrisma.scanLog.count
                .mockResolvedValueOnce(1)   // total
                .mockResolvedValueOnce(1)   // validCount
                .mockResolvedValueOnce(0)   // usedCount
                .mockResolvedValueOnce(0);  // invalidCount

            const result = await service.findByEvent(EVENT_ID, ORG_ID, {});

            expect(mockPrisma.scanLog.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { eventId: EVENT_ID },
                    skip: 0,
                    take: 50,
                    orderBy: { scannedAt: 'desc' },
                }),
            );

            expect(result.data).toHaveLength(1);
            expect(result.meta.total).toBe(1);
            expect(result.meta.validCount).toBe(1);
            expect(result.meta.page).toBe(1);
            expect(result.meta.limit).toBe(50);
        });

        it('should apply result filter', async () => {
            mockPrisma.scanLog.findMany.mockResolvedValue([]);
            mockPrisma.scanLog.count.mockResolvedValue(0);

            await service.findByEvent(EVENT_ID, ORG_ID, { result: 'valid' });

            expect(mockPrisma.scanLog.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { eventId: EVENT_ID, result: 'valid' },
                }),
            );
        });

        it('should apply gateId filter', async () => {
            mockPrisma.scanLog.findMany.mockResolvedValue([]);
            mockPrisma.scanLog.count.mockResolvedValue(0);

            await service.findByEvent(EVENT_ID, ORG_ID, { gateId: 'gate-main' });

            expect(mockPrisma.scanLog.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { eventId: EVENT_ID, gateId: 'gate-main' },
                }),
            );
        });

        it('should apply date range filters', async () => {
            mockPrisma.scanLog.findMany.mockResolvedValue([]);
            mockPrisma.scanLog.count.mockResolvedValue(0);

            await service.findByEvent(EVENT_ID, ORG_ID, {
                from: '2026-06-15T09:00:00Z',
                to: '2026-06-15T18:00:00Z',
            });

            expect(mockPrisma.scanLog.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: {
                        eventId: EVENT_ID,
                        scannedAt: {
                            gte: new Date('2026-06-15T09:00:00Z'),
                            lte: new Date('2026-06-15T18:00:00Z'),
                        },
                    },
                }),
            );
        });

        it('should handle custom pagination', async () => {
            mockPrisma.scanLog.findMany.mockResolvedValue([]);
            mockPrisma.scanLog.count
                .mockResolvedValueOnce(100)
                .mockResolvedValueOnce(0)
                .mockResolvedValueOnce(0)
                .mockResolvedValueOnce(0);

            const result = await service.findByEvent(EVENT_ID, ORG_ID, {
                page: '3',
                limit: '10',
            });

            expect(mockPrisma.scanLog.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    skip: 20,
                    take: 10,
                }),
            );
            expect(result.meta.totalPages).toBe(10);
        });
    });

    // ──────────────────────────────────────────────────────────
    // GET STATS
    // ──────────────────────────────────────────────────────────

    describe('getStats', () => {
        beforeEach(() => {
            mockPrisma.event.findUnique.mockResolvedValue({
                organizerId: ORG_ID,
            });
        });

        it('should return aggregate stats', async () => {
            mockPrisma.ticket.count.mockResolvedValue(250);
            mockPrisma.scanLog.count
                .mockResolvedValueOnce(142)    // totalEntered
                .mockResolvedValueOnce(8)      // rejected
                .mockResolvedValueOnce(12);    // flowPerMinute
            mockPrisma.scanLog.groupBy.mockResolvedValue([
                { gateId: 'gate-main-entrance', _count: 90 },
                { gateId: 'gate-side', _count: 52 },
            ]);
            mockPrisma.$queryRaw.mockResolvedValue([
                { typeId: 'type-1', _count: 100 },
                { typeId: 'type-2', _count: 42 },
            ]);
            mockPrisma.ticketType.findMany.mockResolvedValue([
                { id: 'type-1', name: 'Standard' },
                { id: 'type-2', name: 'VIP' },
            ]);

            const result = await service.getStats(EVENT_ID, ORG_ID);

            expect(result.totalEntered).toBe(142);
            expect(result.totalTickets).toBe(250);
            expect(result.flowPerMinute).toBe(12);
            expect(result.byGate).toEqual({
                'gate-main-entrance': 90,
                'gate-side': 52,
            });
            expect(result.byTicketType).toEqual({
                'Standard': 100,
                'VIP': 42,
            });
        });

        it('should throw NotFoundException for wrong organizer', async () => {
            mockPrisma.event.findUnique.mockResolvedValue({
                organizerId: OTHER_ORG_ID,
            });

            await expect(
                service.getStats(EVENT_ID, ORG_ID),
            ).rejects.toThrow(NotFoundException);
        });
    });

    // ──────────────────────────────────────────────────────────
    // GET LIVE STATS (for WebSocket)
    // ──────────────────────────────────────────────────────────

    describe('getLiveStats', () => {
        it('should return live stats without ownership check', async () => {
            mockPrisma.scanLog.count
                .mockResolvedValueOnce(50)   // totalEntered
                .mockResolvedValueOnce(3)    // rejected
                .mockResolvedValueOnce(5);   // flowPerMinute
            mockPrisma.ticket.count.mockResolvedValue(200);
            mockPrisma.scanLog.groupBy.mockResolvedValue([
                { gateId: 'gate-1', _count: 30 },
                { gateId: null, _count: 20 },
            ]);

            const result = await service.getLiveStats(EVENT_ID);

            expect(result.totalEntered).toBe(50);
            expect(result.totalTickets).toBe(200);
            expect(result.flowPerMinute).toBe(5);
            expect(result.byGate).toEqual({
                'gate-1': 30,
                'unknown': 20,
            });
        });
    });
});
