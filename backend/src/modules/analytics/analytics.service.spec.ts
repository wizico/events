import { Test, TestingModule } from '@nestjs/testing';
import { AnalyticsService } from './analytics.service';
import { PrismaService } from '../../prisma/prisma.service';
import { NotFoundException, BadRequestException } from '@nestjs/common';

// ─── Mocks ─────────────────────────────────────────────────────

const mockPrisma = {
    event: { findUnique: jest.fn(), count: jest.fn() },
    order: { groupBy: jest.fn(), aggregate: jest.fn(), count: jest.fn() },
    orderItem: { groupBy: jest.fn() },
    ticketType: { findMany: jest.fn(), aggregate: jest.fn() },
    scanLog: { groupBy: jest.fn(), count: jest.fn() },
    ticket: { count: jest.fn() },
    $queryRaw: jest.fn(),
};

const adminUser = { organizerId: '', wallet: 'admin-wallet', role: 'admin' as const };
const organizerUser = { organizerId: 'org-1', wallet: 'org-wallet', role: 'organizer' as const };

/** Reset all mocks + clear summary cache via new module */
function setupDefaults() {
    mockPrisma.order.groupBy.mockResolvedValue([]);
    mockPrisma.$queryRaw.mockResolvedValue([]);
    mockPrisma.order.aggregate.mockResolvedValue({ _sum: { totalAmount: null }, _count: 0 });
    mockPrisma.orderItem.groupBy.mockResolvedValue([]);
}

describe('AnalyticsService', () => {
    let service: AnalyticsService;

    beforeEach(async () => {
        jest.clearAllMocks();

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                AnalyticsService,
                { provide: PrismaService, useValue: mockPrisma },
            ],
        }).compile();

        service = module.get<AnalyticsService>(AnalyticsService);
    });

    // ─── getSalesAnalytics ──────────────────────────────────────

    describe('getSalesAnalytics', () => {
        const eventId = 'event-1';

        beforeEach(() => {
            mockPrisma.event.findUnique.mockResolvedValue({
                id: eventId,
                organizerId: 'org-1',
            });
        });

        it('should throw NotFoundException for wrong organizer (C1: role-based)', async () => {
            mockPrisma.event.findUnique.mockResolvedValue({
                id: eventId,
                organizerId: 'org-other',
            });

            await expect(
                service.getSalesAnalytics(eventId, organizerUser, {}),
            ).rejects.toThrow(NotFoundException);
        });

        it('should allow admin to access any event (C1: skips ownership)', async () => {
            setupDefaults();

            const result = await service.getSalesAnalytics(eventId, adminUser, {});

            expect(result).toBeDefined();
            // C1: admin role skips ownership check entirely
            expect(mockPrisma.event.findUnique).not.toHaveBeenCalled();
        });

        it('should return zero-safe metrics for event with no orders', async () => {
            setupDefaults();

            const result = await service.getSalesAnalytics(eventId, organizerUser, {});

            expect(result.funnel).toEqual({
                pending: 0, completed: 0, cancelled: 0, expired: 0,
            });
            expect(result.conversion).toBe(0);
            expect(result.avgTicket).toBe(0);
            expect(result.totals.revenue).toBe(0);
            expect(result.dailySales).toEqual([]);
        });

        it('should correctly compute funnel and derived metrics', async () => {
            mockPrisma.order.groupBy
                .mockResolvedValueOnce([
                    { status: 'pending', _count: { id: 2 } },
                    { status: 'completed', _count: { id: 8 } },
                    { status: 'cancelled', _count: { id: 1 } },
                ])
                .mockResolvedValueOnce([
                    { paymentMethod: 'fiat', _count: { id: 8 }, _sum: { totalAmount: 80000n } },
                ]);
            mockPrisma.$queryRaw.mockResolvedValue([
                { date: '2026-01-01', orders: 3, revenue: 30000 },
                { date: '2026-01-02', orders: 5, revenue: 50000 },
            ]);
            mockPrisma.order.aggregate.mockResolvedValue({
                _sum: { totalAmount: 80000n },
                _count: 8,
            });
            mockPrisma.orderItem.groupBy.mockResolvedValue([
                { ticketTypeId: 'tt-1', _count: { id: 8 }, _sum: { priceFiat: 80000n } },
            ]);
            mockPrisma.ticketType.findMany.mockResolvedValue([
                { id: 'tt-1', name: 'VIP' },
            ]);

            const result = await service.getSalesAnalytics(eventId, organizerUser, {});

            expect(result.funnel.completed).toBe(8);
            expect(result.funnel.pending).toBe(2);
            expect(result.totals.revenue).toBe(80000);
            expect(result.conversion).toBeCloseTo(0.7273, 3);
            expect(result.avgTicket).toBe(10000);
            expect(result.byTicketType[0].name).toBe('VIP');
            expect(result.dailySales).toHaveLength(2);
        });

        // M6: Date range filter tests
        it('should pass date range to queryDailySales', async () => {
            setupDefaults();

            await service.getSalesAnalytics(eventId, organizerUser, {
                from: '2026-01-01',
                to: '2026-03-01',
            });

            // $queryRaw should be called (for daily sales)
            expect(mockPrisma.$queryRaw).toHaveBeenCalled();
        });

        // M2: Throw on range exceeding 365 days
        it('should throw BadRequestException if date range exceeds 365 days', async () => {
            await expect(
                service.getSalesAnalytics(eventId, organizerUser, {
                    from: '2020-01-01',
                    to: '2026-03-01',
                }),
            ).rejects.toThrow(BadRequestException);
        });

        // M2: Throw on inverted range
        it('should throw BadRequestException if from > to', async () => {
            await expect(
                service.getSalesAnalytics(eventId, organizerUser, {
                    from: '2026-03-01',
                    to: '2026-01-01',
                }),
            ).rejects.toThrow(BadRequestException);
        });
    });

    // ─── getAttendanceAnalytics ─────────────────────────────────

    describe('getAttendanceAnalytics', () => {
        const eventId = 'event-1';

        beforeEach(() => {
            mockPrisma.event.findUnique.mockResolvedValue({
                id: eventId,
                organizerId: 'org-1',
            });
        });

        it('should throw NotFoundException for wrong organizer', async () => {
            mockPrisma.event.findUnique.mockResolvedValue({
                id: eventId,
                organizerId: 'org-other',
            });

            await expect(
                service.getAttendanceAnalytics(eventId, organizerUser),
            ).rejects.toThrow(NotFoundException);
        });

        it('should return empty data for event with no scan logs', async () => {
            mockPrisma.$queryRaw.mockResolvedValue([]);
            mockPrisma.scanLog.groupBy.mockResolvedValue([]);
            mockPrisma.scanLog.count.mockResolvedValue(0);
            mockPrisma.ticket.count.mockResolvedValue(100);

            const result = await service.getAttendanceAnalytics(eventId, organizerUser);

            expect(result.heatmap).toEqual([]);
            expect(result.byGate).toEqual([]);
            expect(result.totalEntered).toBe(0);
            expect(result.totalTickets).toBe(100);
            expect(result.invalidScans).toEqual([]);
        });

        it('should return heatmap and gate data', async () => {
            mockPrisma.$queryRaw
                .mockResolvedValueOnce([
                    { bucket: 100, time_label: '14:00', count: 50 },
                    { bucket: 101, time_label: '14:15', count: 30 },
                ])
                .mockResolvedValueOnce([
                    { reason: 'used', count: 5 },
                ]);
            mockPrisma.scanLog.groupBy.mockResolvedValue([
                { gateId: 'gate-a', _count: { id: 60 } },
                { gateId: 'gate-b', _count: { id: 20 } },
            ]);
            mockPrisma.scanLog.count.mockResolvedValue(80);
            mockPrisma.ticket.count.mockResolvedValue(200);

            const result = await service.getAttendanceAnalytics(eventId, organizerUser);

            expect(result.heatmap).toHaveLength(2);
            expect(result.heatmap[0].timeLabel).toBe('14:00');
            expect(result.byGate).toHaveLength(2);
            expect(result.totalEntered).toBe(80);
            expect(result.invalidScans[0].reason).toBe('used');
        });
    });

    // ─── getOrganizerSummary ────────────────────────────────────

    describe('getOrganizerSummary', () => {
        function setupSummaryMocks() {
            mockPrisma.event.count.mockResolvedValue(3);
            mockPrisma.ticketType.aggregate.mockResolvedValue({
                _sum: { mintedCount: 150 },
            });
            mockPrisma.order.aggregate.mockResolvedValue({
                _sum: { totalAmount: 500000n },
            });
            mockPrisma.scanLog.count.mockResolvedValue(120);
            mockPrisma.order.count.mockResolvedValue(10);
        }

        it('should scope to organizer events (C1: role-based)', async () => {
            setupSummaryMocks();

            const result = await service.getOrganizerSummary(organizerUser);

            expect(result.totalEvents).toBe(3);
            expect(result.totalTicketsSold).toBe(150);
            expect(result.totalRevenue).toBe(500000);
            expect(result.totalAttendees).toBe(120);
            expect(result.trending).toBeDefined();
        });

        it('should return zero trending when no previous data', async () => {
            mockPrisma.event.count.mockResolvedValue(0);
            mockPrisma.ticketType.aggregate.mockResolvedValue({
                _sum: { mintedCount: null },
            });
            mockPrisma.order.aggregate.mockResolvedValue({
                _sum: { totalAmount: null },
            });
            mockPrisma.scanLog.count.mockResolvedValue(0);
            mockPrisma.order.count.mockResolvedValue(0);

            const result = await service.getOrganizerSummary(organizerUser);

            expect(result.totalTicketsSold).toBe(0);
            expect(result.totalRevenue).toBe(0);
            expect(result.trending.ordersChange).toBe(0);
            expect(result.trending.revenueChange).toBe(0);
        });

        it('admin should see all events (C1: no filter)', async () => {
            mockPrisma.event.count.mockResolvedValue(10);
            mockPrisma.ticketType.aggregate.mockResolvedValue({
                _sum: { mintedCount: 500 },
            });
            mockPrisma.order.aggregate.mockResolvedValue({
                _sum: { totalAmount: 1000000n },
            });
            mockPrisma.scanLog.count.mockResolvedValue(400);
            mockPrisma.order.count.mockResolvedValue(50);

            const result = await service.getOrganizerSummary(adminUser);

            expect(result.totalEvents).toBe(10);
            const eventCountCall = mockPrisma.event.count.mock.calls[0][0];
            expect(eventCountCall.where).toEqual({});
        });

        // H2: Cache test
        it('should return cached result on second call within TTL', async () => {
            setupSummaryMocks();

            const result1 = await service.getOrganizerSummary(organizerUser);
            jest.clearAllMocks();

            const result2 = await service.getOrganizerSummary(organizerUser);

            // Second call should not hit the database
            expect(mockPrisma.event.count).not.toHaveBeenCalled();
            expect(result2).toEqual(result1);
        });
    });
});
