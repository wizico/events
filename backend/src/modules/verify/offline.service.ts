import { Injectable, Inject, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Offline ticket record sent to scanner for local cache
 */
export interface OfflineTicketDto {
    ticketId: string;
    mintAddress: string;
    ownerWallet: string;
    ticketType: string;
    maxEntries: number;
    entryCount: number;
    status: string;
}

/**
 * Offline scan log received from scanner after reconnect
 */
interface OfflineScanLogDto {
    ticketId: string;
    gateId: string;
    result: string;        // 'offline_valid' | 'used' | 'invalid'
    scannedAt: string;     // ISO string
}

export interface ConflictEntry {
    ticketId: string;
    reason: string;
}

@Injectable()
export class OfflineService {
    private readonly logger = new Logger(OfflineService.name);

    constructor(
        @Inject(PrismaService) private readonly prisma: PrismaService,
    ) { }

    /**
     * GET /verify/tickets-cache/:eventId
     * Full ticket dump for initial sync.
     * Returns all active/used tickets for the event with their type info.
     */
    async getTicketsCache(eventId: string) {
        const event = await this.prisma.event.findUnique({
            where: { id: eventId },
            select: {
                id: true,
                title: true,
                status: true,
                gatePubkey: true,
                offlinePolicy: true,
                updatedAt: true,
            },
        });

        if (!event) {
            throw new NotFoundException('Event not found');
        }

        const tickets = await this.prisma.ticket.findMany({
            where: {
                eventId,
                status: { in: ['active', 'used'] },
            },
            select: {
                id: true,
                mintAddress: true,
                ownerWallet: true,
                status: true,
                entryCount: true,
                updatedAt: true,
                ticketType: {
                    select: {
                        name: true,
                        maxEntries: true,
                    },
                },
            },
        });

        const ticketDtos: OfflineTicketDto[] = tickets.map((t) => ({
            ticketId: t.id,
            mintAddress: t.mintAddress,
            ownerWallet: t.ownerWallet,
            ticketType: t.ticketType.name,
            maxEntries: t.ticketType.maxEntries,
            entryCount: t.entryCount,
            status: t.status,
        }));

        // Use the latest ticket updatedAt as sync version
        const syncVersion = tickets.length > 0
            ? Math.max(...tickets.map((t) => t.updatedAt.getTime()))
            : Date.now();

        this.logger.log(`Ticket cache for event ${eventId}: ${ticketDtos.length} tickets`);

        return {
            eventId: event.id,
            gatePubkey: event.gatePubkey,
            offlinePolicy: event.offlinePolicy,
            syncVersion,
            validUntil: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(), // +2h
            tickets: ticketDtos,
        };
    }

    /**
     * GET /verify/tickets-delta/:eventId?since=<timestamp>
     * Incremental ticket updates since a given sync version (timestamp ms).
     */
    async getTicketsDelta(eventId: string, since: number) {
        const sinceDate = new Date(since);

        const tickets = await this.prisma.ticket.findMany({
            where: {
                eventId,
                updatedAt: { gt: sinceDate },
            },
            select: {
                id: true,
                mintAddress: true,
                ownerWallet: true,
                status: true,
                entryCount: true,
                updatedAt: true,
                ticketType: {
                    select: {
                        name: true,
                        maxEntries: true,
                    },
                },
            },
        });

        const ticketDtos: OfflineTicketDto[] = tickets.map((t) => ({
            ticketId: t.id,
            mintAddress: t.mintAddress,
            ownerWallet: t.ownerWallet,
            ticketType: t.ticketType.name,
            maxEntries: t.ticketType.maxEntries,
            entryCount: t.entryCount,
            status: t.status,
        }));

        const newVersion = tickets.length > 0
            ? Math.max(...tickets.map((t) => t.updatedAt.getTime()))
            : since;

        this.logger.log(`Delta sync for event ${eventId}: ${ticketDtos.length} updated tickets since ${sinceDate.toISOString()}`);

        return {
            syncVersion: newVersion,
            tickets: ticketDtos,
        };
    }

    /**
     * POST /verify/offline-scans
     * Bulk insert offline scan logs.
     * Detects conflicts: if a ticket was already marked 'used' by another gate online.
     */
    async processOfflineScans(
        eventId: string,
        logs: OfflineScanLogDto[],
    ): Promise<{ synced: number; conflicts: ConflictEntry[] }> {
        const conflicts: ConflictEntry[] = [];
        let synced = 0;

        for (const log of logs) {
            try {
                // Check current ticket status
                const ticket = log.ticketId
                    ? await this.prisma.ticket.findUnique({
                        where: { id: log.ticketId },
                        select: {
                            id: true,
                            status: true,
                            entryCount: true,
                            ticketType: { select: { maxEntries: true } },
                        },
                    })
                    : null;

                const isConflict = ticket && log.result === 'offline_valid' && ticket.status === 'used';

                // Insert scan log
                await this.prisma.scanLog.create({
                    data: {
                        eventId,
                        ticketId: log.ticketId || null,
                        gateId: log.gateId,
                        result: isConflict ? 'conflict' : log.result,
                        reason: isConflict
                            ? `Conflict: ticket already used when scanned offline at ${log.scannedAt}`
                            : null,
                        isOffline: true,
                        scannedAt: new Date(log.scannedAt),
                    },
                });

                if (isConflict) {
                    conflicts.push({
                        ticketId: log.ticketId,
                        reason: `Already used at another gate (status: ${ticket.status})`,
                    });
                } else if (ticket && log.result === 'offline_valid' && ticket.status === 'active') {
                    // Mark ticket as used atomically
                    const newEntryCount = ticket.entryCount + 1;
                    const shouldMarkUsed = ticket.ticketType.maxEntries > 0
                        && newEntryCount >= ticket.ticketType.maxEntries;

                    await this.prisma.ticket.update({
                        where: { id: log.ticketId },
                        data: {
                            entryCount: { increment: 1 },
                            ...(shouldMarkUsed ? { status: 'used', usedAt: new Date(log.scannedAt) } : {}),
                        },
                    });
                }

                synced++;
            } catch (err) {
                this.logger.warn(`Failed to process offline scan log for ticket ${log.ticketId}: ${err.message}`);
            }
        }

        this.logger.log(`Processed ${synced} offline scans for event ${eventId}, ${conflicts.length} conflicts`);

        return { synced, conflicts };
    }
}
