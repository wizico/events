import {
    Injectable,
    Inject,
    Logger,
    NotFoundException,
    BadRequestException,
    ConflictException,
    OnModuleInit,
    OnModuleDestroy,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { SeatsGateway } from './seats.gateway';
import { SeatAvailabilityService } from './seat-availability.service';
import { CreateVenueDto } from './dto/create-venue.dto';
import { UpdateVenueDto } from './dto/update-venue.dto';
import Redis from 'ioredis';
import type { Prisma } from '@prisma/client';

const LOCK_TTL_SECONDS = 300; // 5 minutes (fix m1)

/**
 * Lua script: atomically check that the lock is owned by `sessionId`,
 * then delete it. Returns 1 if deleted, 0 if not owned / missing.
 */
const UNLOCK_LUA = `
  local current = redis.call('GET', KEYS[1])
  if current == ARGV[1] then
    redis.call('DEL', KEYS[1])
    return 1
  end
  return 0
`;

interface LayoutSection {
    id: string;
    name: string;
    type?: 'seated' | 'standing';
    capacity?: number;
    rows: LayoutRow[];
}

interface LayoutRow {
    label: string;
    seats: LayoutSeat[];
}

interface LayoutSeat {
    label: string;
    x: number;
    y: number;
    priceOverride?: number;
    isDisabled?: boolean;
}

@Injectable()
export class VenuesService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(VenuesService.name);

    constructor(
        @Inject(PrismaService) private readonly prisma: PrismaService,
        @Inject('REDIS_CLIENT') private readonly redis: Redis,
        @Inject(SeatsGateway) private readonly seatsGateway: SeatsGateway,
        @Inject(SeatAvailabilityService) private readonly seatAvailability: SeatAvailabilityService,
    ) { }

    async onModuleInit() {
        try {
            await this.redis.connect();
            this.logger.log('Redis connected (venues)');
        } catch (err) {
            this.logger.error('Redis connection failed (venues)', err);
        }
    }

    async onModuleDestroy() {
        await this.redis.quit();
        this.logger.log('Redis disconnected (venues)');
    }

    /**
     * Create a venue with denormalized seats from the layout JSON.
     */
    async create(organizerId: string | undefined, dto: CreateVenueDto) {
        const owner = organizerId || undefined;

        const layout = dto.layout as { sections?: LayoutSection[] };
        const seatRows = this.flattenLayout(layout);

        const venue = await this.prisma.$transaction(async (tx) => {
            const created = await tx.venue.create({
                data: {
                    organizerId: owner as string,
                    name: dto.name,
                    layout: dto.layout as unknown as Prisma.InputJsonValue,
                    width: dto.width ?? 1000,
                    height: dto.height ?? 600,
                    backgroundUrl: dto.backgroundUrl,
                    isTemplate: dto.isTemplate ?? false,
                    totalSeats: this.countTotalSeats(layout, seatRows.length),
                },
            });

            if (seatRows.length > 0) {
                await tx.venueSeat.createMany({
                    data: seatRows.map((s) => ({
                        venueId: created.id,
                        sectionId: s.sectionId,
                        rowLabel: s.rowLabel,
                        seatLabel: s.seatLabel,
                        seatIndex: s.seatIndex,
                        x: s.x,
                        y: s.y,
                        priceOverride: s.priceOverride,
                        isDisabled: s.isDisabled ?? false,
                    })),
                });
            }

            return created;
        });

        this.logger.log(
            `Venue created: ${venue.id} with ${seatRows.length} seats by organizer ${organizerId}`,
        );

        return {
            id: venue.id,
            name: venue.name,
            totalSeats: venue.totalSeats,
            createdAt: venue.createdAt,
        };
    }

    /**
     * Update a venue. Only if no events reference it (active, draft, or with event_seats).
     */
    async update(id: string, dto: UpdateVenueDto) {
        const venue = await this.prisma.venue.findUnique({
            where: { id },
            include: {
                events: {
                    select: { id: true, status: true },
                },
            },
        });

        if (!venue) {
            throw new NotFoundException('Venue not found');
        }
        if (venue.events.length > 0) {
            throw new ConflictException(
                'Cannot update venue while events reference it. Remove event associations first.',
            );
        }

        const layout = (dto.layout ?? venue.layout) as { sections?: LayoutSection[] };
        const seatRows = this.flattenLayout(layout);

        const updated = await this.prisma.$transaction(async (tx) => {
            // Delete existing seats and re-insert
            await tx.venueSeat.deleteMany({ where: { venueId: id } });

            if (seatRows.length > 0) {
                await tx.venueSeat.createMany({
                    data: seatRows.map((s) => ({
                        venueId: id,
                        sectionId: s.sectionId,
                        rowLabel: s.rowLabel,
                        seatLabel: s.seatLabel,
                        seatIndex: s.seatIndex,
                        x: s.x,
                        y: s.y,
                        priceOverride: s.priceOverride,
                        isDisabled: s.isDisabled ?? false,
                    })),
                });
            }

            return tx.venue.update({
                where: { id },
                data: {
                    name: dto.name ?? venue.name,
                    layout: (dto.layout ?? venue.layout) as unknown as Prisma.InputJsonValue,
                    width: dto.width ?? venue.width,
                    height: dto.height ?? venue.height,
                    backgroundUrl: dto.backgroundUrl ?? venue.backgroundUrl,
                    isTemplate: dto.isTemplate ?? venue.isTemplate,
                    totalSeats: this.countTotalSeats(layout, seatRows.length),
                },
            });
        });

        this.logger.log(`Venue updated: ${id}`);
        return updated;
    }

    /**
     * Get venue layout (public).
     */
    async getLayout(id: string) {
        const venue = await this.prisma.venue.findUnique({
            where: { id },
            include: {
                venueSeats: {
                    orderBy: { seatIndex: 'asc' },
                },
            },
        });

        if (!venue) {
            throw new NotFoundException('Venue not found');
        }

        // Group seats by section → row for the response
        const sectionMap = new Map<string, Map<string, unknown[]>>();
        for (const seat of venue.venueSeats) {
            if (!sectionMap.has(seat.sectionId)) {
                sectionMap.set(seat.sectionId, new Map());
            }
            const rowMap = sectionMap.get(seat.sectionId)!;
            const rowLabel = seat.rowLabel ?? '';
            if (!rowMap.has(rowLabel)) {
                rowMap.set(rowLabel, []);
            }
            rowMap.get(rowLabel)!.push({
                id: seat.id,
                label: seat.seatLabel,
                x: seat.x,
                y: seat.y,
                priceOverride: seat.priceOverride,
                isDisabled: seat.isDisabled,
            });
        }

        const layoutData = venue.layout as { sections?: (LayoutSection & { type?: string; color?: string; capacity?: number })[] };
        const sections = (layoutData?.sections ?? []).map((section) => {
            const isStanding = (section.type ?? 'seated') === 'standing';
            const rowMap = sectionMap.get(section.id) ?? new Map();
            return {
                id: section.id,
                name: section.name,
                type: section.type ?? 'seated',
                color: section.color ?? '#6366f1',
                capacity: section.capacity,
                rows: isStanding
                    ? // Standing sections: keep original layout coordinates for bounding box
                    section.rows.map((row) => ({
                        label: row.label,
                        seats: (row.seats ?? []).map((s) => ({
                            id: `${section.id}-${row.label}-${s.label}`,
                            label: s.label,
                            x: s.x,
                            y: s.y,
                        })),
                    }))
                    : // Seated sections: use VenueSeat records from DB
                    section.rows.map((row) => ({
                        label: row.label,
                        seats: rowMap.get(row.label) ?? [],
                    })),
            };
        });

        return {
            id: venue.id,
            name: venue.name,
            width: venue.width,
            height: venue.height,
            totalSeats: venue.totalSeats,
            backgroundUrl: venue.backgroundUrl,
            sections,
        };
    }

    /**
     * Get seat availability for a specific event.
     * Delegates to SeatAvailabilityService (Redis-first SSOT).
     */
    async getAvailability(venueId: string, eventId: string) {
        return this.seatAvailability.getAvailability(venueId, eventId);
    }

    /**
     * Lock a seat for a session. Uses Redis SET NX EX for atomicity.
     * FIX C2: rate-limited via ThrottlerGuard at controller.
     * FIX C3: verifies venue-event relationship before locking.
     */
    async lockSeat(
        venueId: string,
        eventId: string,
        seatId: string,
        sessionId: string,
    ) {
        // FIX C3: Verify the event actually uses this venue
        await this.verifyVenueEvent(venueId, eventId);

        const redisKey = `seat:${eventId}:${seatId}`;

        // Atomic Redis lock
        const result = await this.redis.set(
            redisKey,
            sessionId,
            'EX',
            LOCK_TTL_SECONDS,
            'NX',
        );

        if (!result) {
            throw new ConflictException('Seat is temporarily held by another user');
        }

        const lockedUntil = new Date(Date.now() + LOCK_TTL_SECONDS * 1000);

        // FIX C1: if DB update fails, rollback the Redis lock
        try {
            await this.prisma.eventSeat.update({
                where: {
                    eventId_venueSeatId: { eventId, venueSeatId: seatId },
                },
                data: {
                    status: 'locked',
                    lockedBy: sessionId,
                    lockedUntil,
                },
            });
        } catch (error: unknown) {
            // Rollback Redis lock on any DB failure
            await this.redis.del(redisKey);

            if (
                error instanceof Error &&
                'code' in error &&
                (error as any).code === 'P2025'
            ) {
                throw new NotFoundException(
                    `EventSeat not found for event ${eventId} and seat ${seatId}. ` +
                    'Ensure event_seats have been initialized for this event.',
                );
            }

            throw error;
        }

        // WS broadcast
        this.seatsGateway.emitToRoom(
            venueId,
            eventId,
            'seat_locked',
            { v: 1, seatId, lockedUntil: lockedUntil.toISOString() },
        );

        // Sync Redis availability hash
        await this.seatAvailability.updateSeatStatus(eventId, seatId, 'locked');

        return {
            locked: true,
            seatId,
            lockedUntil: lockedUntil.toISOString(),
        };
    }

    /**
     * Unlock a seat. Only the session that locked it can unlock.
     * FIX C2: rate-limited via ThrottlerGuard at controller.
     * FIX C3: verifies venue-event relationship.
     */
    async unlockSeat(
        venueId: string,
        eventId: string,
        seatId: string,
        sessionId: string,
    ) {
        // FIX C3: Verify the event actually uses this venue
        await this.verifyVenueEvent(venueId, eventId);

        const redisKey = `seat:${eventId}:${seatId}`;

        // Atomic check-and-delete via Lua
        const deleted = await this.redis.eval(
            UNLOCK_LUA,
            1,
            redisKey,
            sessionId,
        );

        if (deleted === 0) {
            const currentHolder = await this.redis.get(redisKey);
            if (currentHolder && currentHolder !== sessionId) {
                throw new ConflictException('Only the lock owner can unlock the seat');
            }
        }

        try {
            await this.prisma.eventSeat.update({
                where: {
                    eventId_venueSeatId: { eventId, venueSeatId: seatId },
                },
                data: {
                    status: 'available',
                    lockedBy: null,
                    lockedUntil: null,
                },
            });
        } catch (error: unknown) {
            if (
                error instanceof Error &&
                'code' in error &&
                (error as any).code === 'P2025'
            ) {
                throw new NotFoundException(
                    `EventSeat not found for event ${eventId} and seat ${seatId}.`,
                );
            }
            throw error;
        }

        // WS broadcast
        this.seatsGateway.emitToRoom(
            venueId,
            eventId,
            'seat_unlocked',
            { v: 1, seatId },
        );

        // Sync Redis availability hash
        await this.seatAvailability.updateSeatStatus(eventId, seatId, 'available');

        return { unlocked: true, seatId };
    }

    /**
     * Cron: unlock expired seat locks every 10 seconds (fix m3: was 30s).
     * Batch limit 500 to prevent heavy queries.
     */
    @Cron('*/10 * * * * *')
    async unlockExpiredSeats() {
        const now = new Date();
        const expired = await this.prisma.eventSeat.findMany({
            where: {
                status: 'locked',
                lockedUntil: { lt: now },
            },
            take: 500, // batch limit (fix m3)
            include: {
                venueSeat: {
                    select: { venueId: true },
                },
            },
        });

        if (expired.length === 0) return;

        // Batch update DB
        await this.prisma.eventSeat.updateMany({
            where: {
                id: { in: expired.map((e) => e.id) },
            },
            data: {
                status: 'available',
                lockedBy: null,
                lockedUntil: null,
            },
        });

        // Batch delete Redis keys
        const pipeline = this.redis.pipeline();
        for (const seat of expired) {
            pipeline.del(`seat:${seat.eventId}:${seat.venueSeatId}`);
        }
        await pipeline.exec();

        // Group by venue+event for WS broadcast (FIX M4: use | delimiter)
        const roomMap = new Map<string, { venueId: string; eventId: string; seatIds: string[] }>();
        for (const seat of expired) {
            const key = `${seat.venueSeat.venueId}|${seat.eventId}`;
            if (!roomMap.has(key)) {
                roomMap.set(key, {
                    venueId: seat.venueSeat.venueId,
                    eventId: seat.eventId,
                    seatIds: [],
                });
            }
            roomMap.get(key)!.seatIds.push(seat.venueSeatId);
        }

        for (const [, room] of roomMap) {
            const seatStatuses: Record<string, string> = {};
            for (const sid of room.seatIds) {
                seatStatuses[sid] = 'available';
            }
            this.seatsGateway.emitToRoom(
                room.venueId,
                room.eventId,
                'batch_update',
                { v: 1, seats: seatStatuses },
            );

            // Sync Redis availability hash
            await this.seatAvailability.batchUpdateSeatStatus(
                room.eventId,
                seatStatuses,
            );
        }

        this.logger.log(`Unlocked ${expired.length} expired seat locks`);
    }

    // ──────────────────────────────────────────────────────────
    // ADMIN: LIST / DETAIL
    // ──────────────────────────────────────────────────────────

    /**
     * List all venues (admin-only).
     */
    async findAll() {
        const venues = await this.prisma.venue.findMany({
            orderBy: { createdAt: 'desc' },
            select: {
                id: true,
                name: true,
                totalSeats: true,
                width: true,
                height: true,
                isTemplate: true,
                createdAt: true,
                updatedAt: true,
            },
        });
        return venues;
    }

    /**
     * Get a single venue with full layout (admin-only).
     */
    async findOne(id: string) {
        const venue = await this.prisma.venue.findUnique({
            where: { id },
        });

        if (!venue) {
            throw new NotFoundException('Venue not found');
        }

        return venue;
    }

    /**
     * Initialize event_seats rows for every venue_seat when linking an event to a venue.
     * Uses createMany with skipDuplicates to be idempotent.
     */
    async initializeEventSeats(eventId: string, venueId: string) {
        const venueSeats = await this.prisma.venueSeat.findMany({
            where: { venueId, isDisabled: false },
            select: { id: true },
        });

        if (venueSeats.length === 0) return { created: 0 };

        const result = await this.prisma.eventSeat.createMany({
            data: venueSeats.map((vs) => ({
                eventId,
                venueSeatId: vs.id,
                status: 'available',
            })),
            skipDuplicates: true,
        });

        this.logger.log(
            `Initialized ${result.count} event_seats for event ${eventId} / venue ${venueId}`,
        );

        return { created: result.count };
    }

    // ──────────────────────────────────────────────────────────
    // PRIVATE HELPERS
    // ──────────────────────────────────────────────────────────

    /**
     * FIX C3: Verify that the event actually references this venue.
     * Prevents cross-venue seat manipulation attacks.
     */
    private async verifyVenueEvent(venueId: string, eventId: string): Promise<void> {
        const event = await this.prisma.event.findFirst({
            where: { id: eventId, venueId },
            select: { id: true },
        });
        if (!event) {
            throw new BadRequestException(
                `Event ${eventId} does not belong to venue ${venueId}`,
            );
        }
    }

    /**
     * Count total capacity: seated rows (from flattenLayout) + standing section capacities.
     */
    private countTotalSeats(
        layout: { sections?: LayoutSection[] },
        seatedCount: number,
    ): number {
        const standingCapacity = (layout.sections ?? [])
            .filter((s) => s.type === 'standing')
            .reduce((sum, s) => sum + (s.capacity ?? 0), 0);
        return seatedCount + standingCapacity;
    }

    private flattenLayout(layout: { sections?: LayoutSection[] }) {
        const seats: {
            sectionId: string;
            rowLabel: string;
            seatLabel: string;
            seatIndex: number;
            x: number;
            y: number;
            priceOverride?: number;
            isDisabled?: boolean;
        }[] = [];

        let seatIndex = 0;
        for (const section of layout.sections ?? []) {
            // Skip standing sections — they don't have individual seats
            if (section.type === 'standing') continue;
            for (const row of section.rows ?? []) {
                for (const seat of row.seats ?? []) {
                    seats.push({
                        sectionId: section.id,
                        rowLabel: row.label,
                        seatLabel: seat.label,
                        seatIndex: seatIndex++,
                        x: seat.x,
                        y: seat.y,
                        priceOverride: seat.priceOverride,
                        isDisabled: seat.isDisabled,
                    });
                }
            }
        }

        return seats;
    }
}
