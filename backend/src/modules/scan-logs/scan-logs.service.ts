import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { QueryScanLogsDto } from './dto/query-scan-logs.dto';

@Injectable()
export class ScanLogsService {
    private readonly logger = new Logger(ScanLogsService.name);

    constructor(private readonly prisma: PrismaService) { }

    // ─── Verify Event Ownership ──────────────────────────────

    private async verifyOwnership(eventId: string, organizerId: string): Promise<void> {
        const event = await (this.prisma as any).event.findUnique({
            where: { id: eventId },
            select: { organizerId: true },
        });

        if (!event || event.organizerId !== organizerId) {
            throw new NotFoundException('Event not found');
        }
    }

    // ─── GET /events/:id/scan-logs ───────────────────────────

    async findByEvent(eventId: string, organizerId: string, query: QueryScanLogsDto) {
        await this.verifyOwnership(eventId, organizerId);

        const page = Math.max(1, parseInt(query.page ?? '1', 10));
        const limit = Math.min(100, Math.max(1, parseInt(query.limit ?? '50', 10)));
        const skip = (page - 1) * limit;

        // Build where clause
        const where: Record<string, unknown> = { eventId };

        if (query.result) {
            where.result = query.result;
        }
        if (query.gateId) {
            where.gateId = query.gateId;
        }
        if (query.from || query.to) {
            const scannedAt: Record<string, Date> = {};
            if (query.from) scannedAt.gte = new Date(query.from);
            if (query.to) scannedAt.lte = new Date(query.to);
            where.scannedAt = scannedAt;
        }

        // Parallel queries: data + total + counts by result
        const [data, total, validCount, usedCount, invalidCount] = await Promise.all([
            (this.prisma as any).scanLog.findMany({
                where,
                orderBy: { scannedAt: 'desc' },
                skip,
                take: limit,
                select: {
                    id: true,
                    ticketId: true,
                    result: true,
                    gateId: true,
                    scannerWallet: true,
                    reason: true,
                    scannedAt: true,
                },
            }),
            (this.prisma as any).scanLog.count({ where }),
            (this.prisma as any).scanLog.count({ where: { ...where, result: 'valid' } }),
            (this.prisma as any).scanLog.count({ where: { ...where, result: 'used' } }),
            (this.prisma as any).scanLog.count({ where: { ...where, result: 'invalid' } }),
        ]);

        return {
            data,
            meta: {
                total,
                validCount,
                usedCount,
                invalidCount,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
            },
        };
    }

    // ─── GET /events/:id/stats ───────────────────────────────

    async getStats(eventId: string, organizerId: string) {
        await this.verifyOwnership(eventId, organizerId);

        // Run all independent queries in parallel
        const [totalTickets, totalEntered, byGateRaw, byTypeRaw, flowPerMinute] = await Promise.all([
            // Total tickets for this event
            (this.prisma as any).ticket.count({ where: { eventId } }),

            // Total entered (valid scans)
            (this.prisma as any).scanLog.count({ where: { eventId, result: 'valid' } }),

            // By gate — group by gateId
            (this.prisma as any).scanLog.groupBy({
                by: ['gateId'],
                where: { eventId, result: 'valid' },
                _count: true,
            }),

            // By ticket type — join through tickets
            (this.prisma as any).$queryRaw`
                SELECT t.type_id AS "typeId", COUNT(sl.id)::int AS "_count"
                FROM scan_logs sl
                JOIN tickets t ON sl.ticket_id = t.id
                WHERE sl.event_id = ${eventId} AND sl.result = 'valid'
                GROUP BY t.type_id
            `,

            // Flow per minute (scans in last 60 seconds)
            (this.prisma as any).scanLog.count({
                where: {
                    eventId,
                    result: 'valid',
                    scannedAt: { gte: new Date(Date.now() - 60_000) },
                },
            }),
        ]);

        const byGate: Record<string, number> = {};
        for (const row of byGateRaw) {
            const key = row.gateId ?? 'unknown';
            byGate[key] = row._count;
        }

        // Resolve type names
        const typedByTypeRaw = byTypeRaw as { typeId: string; _count: number }[];
        const typeIds = typedByTypeRaw.map((r) => r.typeId);
        const types: { id: string; name: string }[] = typeIds.length
            ? await (this.prisma as any).ticketType.findMany({
                where: { id: { in: typeIds } },
                select: { id: true, name: true },
            })
            : [];

        const typeNameMap = new Map(types.map((tt) => [tt.id, tt.name]));
        const byTicketType: Record<string, number> = {};
        for (const row of typedByTypeRaw) {
            const name = typeNameMap.get(row.typeId) ?? row.typeId;
            byTicketType[name] = row._count;
        }

        return {
            totalEntered,
            totalTickets,
            flowPerMinute,
            byGate,
            byTicketType,
        };
    }

    // ─── Live Stats (lightweight, for WS broadcast) ──────────

    async getLiveStats(eventId: string) {
        const [totalEntered, totalTickets, byGateRaw, flowPerMinute] = await Promise.all([
            (this.prisma as any).scanLog.count({
                where: { eventId, result: 'valid' },
            }),
            (this.prisma as any).ticket.count({
                where: { eventId },
            }),
            (this.prisma as any).scanLog.groupBy({
                by: ['gateId'],
                where: { eventId, result: 'valid' },
                _count: true,
            }),
            (this.prisma as any).scanLog.count({
                where: {
                    eventId,
                    result: 'valid',
                    scannedAt: { gte: new Date(Date.now() - 60_000) },
                },
            }),
        ]);

        const byGate: Record<string, number> = {};
        for (const row of byGateRaw) {
            byGate[row.gateId ?? 'unknown'] = row._count;
        }

        return { totalEntered, totalTickets, flowPerMinute, byGate };
    }
}
