import { Injectable, Inject, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';
import { SalesQueryDto } from './dto/sales-query.dto';

/** Max days for date range filter */
const MAX_RANGE_DAYS = 365;

/** TTL for organizer summary cache (ms) */
const SUMMARY_CACHE_TTL = 60_000;

interface DailyRow { date: string; orders: number; revenue: number }
interface HeatmapRow { bucket: number; time_label: string; count: number }
interface InvalidRow { reason: string; count: number }

@Injectable()
export class AnalyticsService {
    private readonly logger = new Logger(AnalyticsService.name);

    /** Simple in-memory TTL cache for organizer summary */
    private readonly summaryCache = new Map<string, { data: unknown; expiresAt: number }>();

    constructor(@Inject(PrismaService) private readonly prisma: PrismaService) { }

    // ─── Ownership Guard ─────────────────────────────────────────

    /**
     * Verifies event belongs to the organizer.
     * Skipped for admin role (C1 fix: check role, not organizerId truthiness).
     */
    private async verifyEventAccess(eventId: string, user: JwtPayload): Promise<void> {
        if (user.role === 'admin') return;  // C1 fix

        const event = await this.prisma.event.findUnique({
            where: { id: eventId },
            select: { organizerId: true },
        });
        if (!event || event.organizerId !== user.organizerId) {
            throw new NotFoundException('Event not found');
        }
    }

    // ─── SALES ANALYTICS ─────────────────────────────────────────

    async getSalesAnalytics(eventId: string, user: JwtPayload, query: SalesQueryDto) {
        await this.verifyEventAccess(eventId, user);  // C1 fix

        const dateFilter = this.buildDateFilter(query.from, query.to);
        const orderWhere = { eventId, ...dateFilter };

        const [
            statusGroups,
            dailySalesRaw,
            totalsAgg,
            byTypeSoldRaw,
            byPaymentMethodRaw,
        ] = await Promise.all([
            this.prisma.order.groupBy({
                by: ['status'],
                where: orderWhere,
                _count: { id: true },
            }),
            this.queryDailySales(eventId, dateFilter.createdAt),
            this.prisma.order.aggregate({
                where: { eventId, status: 'completed', paymentStatus: 'paid', ...dateFilter },
                _sum: { totalAmount: true },
                _count: true,
            }),
            this.prisma.orderItem.groupBy({
                by: ['ticketTypeId'],
                where: {
                    order: { eventId, status: 'completed', paymentStatus: 'paid', ...dateFilter },
                },
                _count: { id: true },
                _sum: { priceFiat: true },
            }),
            this.prisma.order.groupBy({
                by: ['paymentMethod'],
                where: { eventId, status: 'completed', paymentStatus: 'paid', ...dateFilter },
                _count: { id: true },
                _sum: { totalAmount: true },
            }),
        ]);

        // Build funnel
        const statusMap: Record<string, number> = {};
        for (const row of statusGroups) {
            statusMap[row.status] = row._count.id;
        }
        const funnel = {
            pending: statusMap['pending'] ?? 0,
            completed: statusMap['completed'] ?? 0,
            cancelled: statusMap['cancelled'] ?? 0,
            expired: statusMap['expired'] ?? 0,
        };

        const totalOrders = funnel.pending + funnel.completed + funnel.cancelled + funnel.expired;
        const completedOrders = totalsAgg._count;
        const revenue = Math.round(Number(totalsAgg._sum.totalAmount ?? 0));

        // Zero-safe derived metrics
        const conversion = totalOrders > 0 ? completedOrders / totalOrders : 0;
        const avgTicket = completedOrders > 0 ? revenue / completedOrders : 0;

        // Resolve ticket type names
        const typeIds = byTypeSoldRaw.map((r) => r.ticketTypeId);
        const ticketTypes = typeIds.length > 0
            ? await this.prisma.ticketType.findMany({
                where: { id: { in: typeIds } },
                select: { id: true, name: true },
            })
            : [];
        const typeNameMap = new Map(ticketTypes.map((tt) => [tt.id, tt.name]));

        const byTicketType = byTypeSoldRaw.map((r) => ({
            id: r.ticketTypeId,
            name: typeNameMap.get(r.ticketTypeId) ?? r.ticketTypeId,
            sold: r._count.id,
            revenue: Math.round(Number(r._sum.priceFiat ?? 0)),
        }));

        const byPaymentMethod = byPaymentMethodRaw.map((r) => ({
            method: r.paymentMethod,
            count: r._count.id,
            revenue: Math.round(Number(r._sum.totalAmount ?? 0)),
        }));

        const dailySales = dailySalesRaw.map((r: DailyRow) => ({
            date: String(r.date).slice(0, 10),
            orders: Number(r.orders),
            revenue: Math.round(Number(r.revenue)),
        }));

        return {
            funnel,
            dailySales,
            totals: {
                orders: completedOrders,
                revenue,
                ticketsSold: byTicketType.reduce((sum: number, t: { sold: number }) => sum + t.sold, 0),
            },
            conversion: Math.round(conversion * 10000) / 10000,
            avgTicket: Math.round(avgTicket),
            byTicketType,
            byPaymentMethod,
        };
    }

    // ─── ATTENDANCE ANALYTICS ────────────────────────────────────

    async getAttendanceAnalytics(eventId: string, user: JwtPayload) {
        await this.verifyEventAccess(eventId, user);  // C1 fix

        const [heatmapRaw, byGateRaw, totalEntered, totalTickets, invalidGroupsRaw] = await Promise.all([
            this.prisma.$queryRaw<HeatmapRow[]>`
                SELECT
                    bucket,
                    to_char(to_timestamp(bucket * 900), 'HH24:MI') AS time_label,
                    count
                FROM (
                    SELECT
                        floor(extract(epoch from scanned_at) / 900)::int AS bucket,
                        count(*)::int AS count
                    FROM scan_logs
                    WHERE event_id = ${eventId} AND result = 'valid'
                    GROUP BY floor(extract(epoch from scanned_at) / 900)::int
                ) sub
                ORDER BY bucket
            `,
            this.prisma.scanLog.groupBy({
                by: ['gateId'],
                where: { eventId, result: 'valid' },
                _count: { id: true },
            }),
            this.prisma.scanLog.count({
                where: { eventId, result: 'valid' },
            }),
            this.prisma.ticket.count({
                where: { eventId },
            }),
            this.prisma.$queryRaw<InvalidRow[]>`
                SELECT
                    COALESCE(reason, result) AS reason,
                    count(*)::int AS count
                FROM scan_logs
                WHERE event_id = ${eventId} AND result != 'valid'
                GROUP BY COALESCE(reason, result)
                ORDER BY count DESC
                LIMIT 20
            `,
        ]);

        const heatmap = (heatmapRaw ?? []).map((r: HeatmapRow) => ({
            bucket: Number(r.bucket),
            timeLabel: r.time_label,
            count: Number(r.count),
        }));

        const byGate = (byGateRaw ?? []).map((r) => ({
            gateId: r.gateId ?? 'unknown',
            count: r._count.id,
        }));

        const invalidScans = (invalidGroupsRaw ?? []).map((r: InvalidRow) => ({
            reason: r.reason ?? 'unknown',
            count: Number(r.count),
        }));

        return {
            heatmap,
            byGate,
            totalEntered,
            totalTickets,
            invalidScans,
        };
    }

    // ─── ORGANIZER SUMMARY (H2: cached) ─────────────────────────

    async getOrganizerSummary(user: JwtPayload) {
        const cacheKey = user.role === 'admin' ? '__admin__' : user.organizerId;  // C1 fix

        // H2: Check TTL cache
        const cached = this.summaryCache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
            return cached.data;
        }

        const eventWhere: Record<string, unknown> = {};
        if (user.role !== 'admin') {  // C1 fix
            eventWhere.organizerId = user.organizerId;
        }

        const now = new Date();
        const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        const sixtyDaysAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);

        const orderWhere: Record<string, unknown> = {};
        if (user.role !== 'admin') {  // C1 fix
            orderWhere.event = { organizerId: user.organizerId };
        }

        const [
            totalEvents,
            ticketsSoldAgg,
            revenueAgg,
            totalAttendees,
            recentOrders,
            prevOrders,
            recentRevenue,
            prevRevenue,
        ] = await Promise.all([
            this.prisma.event.count({ where: eventWhere }),
            this.prisma.ticketType.aggregate({
                where: { event: eventWhere },
                _sum: { mintedCount: true },
            }),
            this.prisma.order.aggregate({
                where: { ...orderWhere, status: 'completed', paymentStatus: 'paid' },
                _sum: { totalAmount: true },
            }),
            this.prisma.scanLog.count({
                where: { event: eventWhere, result: 'valid' },
            }),
            this.prisma.order.count({
                where: {
                    ...orderWhere, status: 'completed', paymentStatus: 'paid',
                    createdAt: { gte: thirtyDaysAgo },
                },
            }),
            this.prisma.order.count({
                where: {
                    ...orderWhere, status: 'completed', paymentStatus: 'paid',
                    createdAt: { gte: sixtyDaysAgo, lt: thirtyDaysAgo },
                },
            }),
            this.prisma.order.aggregate({
                where: {
                    ...orderWhere, status: 'completed', paymentStatus: 'paid',
                    createdAt: { gte: thirtyDaysAgo },
                },
                _sum: { totalAmount: true },
            }),
            this.prisma.order.aggregate({
                where: {
                    ...orderWhere, status: 'completed', paymentStatus: 'paid',
                    createdAt: { gte: sixtyDaysAgo, lt: thirtyDaysAgo },
                },
                _sum: { totalAmount: true },
            }),
        ]);

        const recentRev = Math.round(Number(recentRevenue._sum.totalAmount ?? 0));
        const prevRev = Math.round(Number(prevRevenue._sum.totalAmount ?? 0));

        const result = {
            totalEvents,
            totalTicketsSold: ticketsSoldAgg._sum.mintedCount ?? 0,
            totalRevenue: Math.round(Number(revenueAgg._sum.totalAmount ?? 0)),
            totalAttendees,
            trending: {
                ordersChange: this.percentChange(recentOrders, prevOrders),
                revenueChange: this.percentChange(recentRev, prevRev),
            },
        };

        // H2: Store in cache
        this.summaryCache.set(cacheKey, {
            data: result,
            expiresAt: Date.now() + SUMMARY_CACHE_TTL,
        });

        return result;
    }

    // ─── HELPERS ─────────────────────────────────────────────────

    /**
     * H1 fix: Single SQL template with conditional Prisma.sql fragments.
     */
    private async queryDailySales(
        eventId: string,
        range?: { gte?: Date; lte?: Date },
    ): Promise<DailyRow[]> {
        try {
            const conditions = [
                Prisma.sql`event_id = ${eventId}`,
                Prisma.sql`status = 'completed'`,
                Prisma.sql`payment_status = 'paid'`,
            ];
            if (range?.gte) conditions.push(Prisma.sql`created_at >= ${range.gte}`);
            if (range?.lte) conditions.push(Prisma.sql`created_at <= ${range.lte}`);

            const where = Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`;

            return await this.prisma.$queryRaw<DailyRow[]>`
                SELECT DATE(created_at) AS date, COUNT(*)::int AS orders,
                       COALESCE(SUM(total_amount), 0)::float AS revenue
                FROM orders ${where}
                GROUP BY DATE(created_at) ORDER BY date
            `;
        } catch (err: unknown) {
            this.logger.error(`queryDailySales failed: ${err instanceof Error ? err.message : String(err)}`);
            return [];
        }
    }

    /**
     * M2 fix: Throws BadRequestException if date range exceeds MAX_RANGE_DAYS.
     */
    private buildDateFilter(from?: string, to?: string): { createdAt?: { gte?: Date; lte?: Date } } {
        if (!from && !to) return {};

        const filter: { gte?: Date; lte?: Date } = {};
        if (from) filter.gte = new Date(from);
        if (to) filter.lte = new Date(to);

        // M2: Reject (not silently cap) ranges exceeding limit
        if (filter.gte && filter.lte) {
            const diffMs = filter.lte.getTime() - filter.gte.getTime();
            const maxMs = MAX_RANGE_DAYS * 24 * 60 * 60 * 1000;
            if (diffMs > maxMs) {
                throw new BadRequestException(`Date range exceeds ${MAX_RANGE_DAYS} days`);
            }
            if (diffMs < 0) {
                throw new BadRequestException('"from" must be before "to"');
            }
        }

        return { createdAt: filter };
    }

    private percentChange(current: number, previous: number): number {
        if (previous === 0) return current > 0 ? 100 : 0;
        return Math.round(((current - previous) / previous) * 100);
    }
}
