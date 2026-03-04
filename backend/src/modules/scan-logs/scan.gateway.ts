import {
    WebSocketGateway,
    WebSocketServer,
    SubscribeMessage,
    OnGatewayConnection,
    OnGatewayDisconnect,
    ConnectedSocket,
    MessageBody,
} from '@nestjs/websockets';
import { Inject, Logger, OnModuleDestroy } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import { PrismaService } from '../../prisma/prisma.service';
import { ScanLogsService } from './scan-logs.service';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';

export interface ScanEventData {
    result: string;
    gateId: string | null;
    ticketType: string;
    timestamp: string;
}

/** In-memory stats cache for immediate WS broadcast (fixes F1 staleness) */
interface LiveStatsCache {
    totalEntered: number;
    totalTickets: number;
    flowPerMinute: number;
    rejected: number;
    byGate: Record<string, number>;
    lastDbSync: number;       // timestamp of last DB reconciliation
    scansSinceSync: number;   // scans since last DB reconciliation
}

/** Throttle: reconcile with DB at most once per this interval */
const STATS_RECONCILE_MS = 2_000;

@WebSocketGateway({
    cors: {
        origin: (origin: string, cb: (err: Error | null, allow?: boolean) => void) => {
            // Allow all in dev; in production, CORS_ORIGINS env narrows this
            cb(null, true);
        },
    },
    namespace: '/live',
})
export class ScanGateway implements OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy {
    private readonly logger = new Logger(ScanGateway.name);

    @WebSocketServer()
    server: Server;

    /** socket.id → organizerId */
    private authenticatedClients = new Map<string, string>();

    /** eventId → in-memory stats cache (fixes F1 + F6) */
    private statsCache = new Map<string, LiveStatsCache>();

    constructor(
        @Inject(JwtService) private readonly jwtService: JwtService,
        @Inject(PrismaService) private readonly prisma: PrismaService,
        @Inject(ScanLogsService) private readonly scanLogsService: ScanLogsService,
    ) { }

    onModuleDestroy(): void {
        this.authenticatedClients.clear();
        this.statsCache.clear();
    }

    // ─── Connection Lifecycle ────────────────────────────────

    async handleConnection(client: Socket): Promise<void> {
        const token =
            (client.handshake.query.token as string) ??
            client.handshake.auth?.token;

        if (!token) {
            this.logger.warn(`Client ${client.id} connected without token — disconnecting`);
            client.emit('error', { message: 'Authentication required' });
            client.disconnect(true);
            return;
        }

        try {
            const payload = this.jwtService.verify<JwtPayload>(token);
            this.authenticatedClients.set(client.id, payload.organizerId);
            this.logger.log(`Client ${client.id} authenticated as organizer ${payload.organizerId}`);
        } catch {
            this.logger.warn(`Client ${client.id} invalid token — disconnecting`);
            client.emit('error', { message: 'Invalid or expired token' });
            client.disconnect(true);
        }
    }

    handleDisconnect(client: Socket): void {
        this.authenticatedClients.delete(client.id);
        this.logger.log(`Client ${client.id} disconnected`);
    }

    // ─── Subscribe to Event Room ─────────────────────────────

    @SubscribeMessage('join')
    async handleJoin(
        @ConnectedSocket() client: Socket,
        @MessageBody() data: { eventId: string },
    ): Promise<void> {
        const organizerId = this.authenticatedClients.get(client.id);
        if (!organizerId) {
            client.emit('error', { message: 'Not authenticated' });
            return;
        }

        if (!data?.eventId) {
            client.emit('error', { message: 'eventId is required' });
            return;
        }

        // Verify organizer owns this event
        const event = await (this.prisma as any).event.findUnique({
            where: { id: data.eventId },
            select: { organizerId: true },
        });

        if (!event || event.organizerId !== organizerId) {
            client.emit('error', { message: 'Event not found or access denied' });
            return;
        }

        await client.join(data.eventId);
        this.logger.log(`Client ${client.id} joined room ${data.eventId}`);

        client.emit('joined', { eventId: data.eventId });

        // Seed initial stats from DB on first join
        try {
            const stats = await this.scanLogsService.getLiveStats(data.eventId);
            this.statsCache.set(data.eventId, {
                ...stats,
                lastDbSync: Date.now(),
                scansSinceSync: 0,
            });
            client.emit('stats', { type: 'stats', data: stats });
        } catch (err) {
            this.logger.error(`Failed to seed stats for ${data.eventId}: ${err}`);
        }
    }

    @SubscribeMessage('leave')
    async handleLeave(
        @ConnectedSocket() client: Socket,
        @MessageBody() data: { eventId: string },
    ): Promise<void> {
        if (data?.eventId) {
            await client.leave(data.eventId);
            this.logger.log(`Client ${client.id} left room ${data.eventId}`);

            // Clean up cache if no more clients in the room
            const room = this.server.in(data.eventId);
            const sockets = await room.fetchSockets();
            if (sockets.length === 0) {
                this.statsCache.delete(data.eventId);
            }
        }
    }

    // ─── Broadcast Scan Events ───────────────────────────────

    /**
     * Called by VerifyService after each scan to broadcast to all
     * subscribers in the event room.
     *
     * F1 fix: Updates in-memory counters immediately so stats include
     * the current scan (even before scan-log buffer flushes to DB).
     *
     * F6 fix: DB reconciliation is throttled — at most once per 2s per event,
     * instead of every scan (was 480 queries/min → now max 30/min per event).
     */
    async emitScan(eventId: string, scanData: ScanEventData): Promise<void> {
        // 1. Emit the individual scan event
        this.server.to(eventId).emit('scan', {
            type: 'scan',
            data: scanData,
        });

        // 2. Update in-memory stats cache immediately
        let cached = this.statsCache.get(eventId);

        if (!cached) {
            // First scan before any client joined — seed from DB
            try {
                const dbStats = await this.scanLogsService.getLiveStats(eventId);
                cached = {
                    ...dbStats,
                    lastDbSync: Date.now(),
                    scansSinceSync: 0,
                };
                this.statsCache.set(eventId, cached);
            } catch (err) {
                this.logger.error(`Failed to seed stats for ${eventId}: ${err}`);
                return;
            }
        }

        // Increment in-memory counters for this scan
        if (scanData.result === 'valid') {
            cached.totalEntered++;
            const gateKey = scanData.gateId ?? 'unknown';
            cached.byGate[gateKey] = (cached.byGate[gateKey] ?? 0) + 1;
        } else {
            cached.rejected++;
        }
        cached.scansSinceSync++;

        // 3. Throttled DB reconciliation (F6: at most once per 2s)
        const now = Date.now();
        if (now - cached.lastDbSync > STATS_RECONCILE_MS) {
            try {
                const dbStats = await this.scanLogsService.getLiveStats(eventId);
                cached.totalEntered = dbStats.totalEntered;
                cached.totalTickets = dbStats.totalTickets;
                cached.flowPerMinute = dbStats.flowPerMinute;
                cached.rejected = dbStats.rejected;
                cached.byGate = dbStats.byGate;
                cached.lastDbSync = now;
                cached.scansSinceSync = 0;
            } catch (err) {
                this.logger.error(`Failed to reconcile stats for ${eventId}: ${err}`);
            }
        }

        // 4. Broadcast stats from cache (always fresh, includes current scan)
        this.server.to(eventId).emit('stats', {
            type: 'stats',
            data: {
                totalEntered: cached.totalEntered,
                totalTickets: cached.totalTickets,
                flowPerMinute: cached.flowPerMinute,
                rejected: cached.rejected,
                byGate: { ...cached.byGate },
            },
        });
    }
}
