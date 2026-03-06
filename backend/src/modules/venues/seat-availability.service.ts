import {
    Injectable,
    Inject,
    Logger,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import Redis from 'ioredis';

const AVAILABILITY_TTL = 3600; // 1 hour

@Injectable()
export class SeatAvailabilityService {
    private readonly logger = new Logger(SeatAvailabilityService.name);

    constructor(
        @Inject(PrismaService) private readonly prisma: PrismaService,
        @Inject('REDIS_CLIENT') private readonly redis: Redis,
    ) { }

    /**
     * Redis key for the availability hash of an event.
     * Hash fields: venueSeatId → status (available|locked|sold)
     */
    private cacheKey(eventId: string): string {
        return `event:${eventId}:seats`;
    }

    /**
     * Build summary from a seats map.
     */
    private buildSummary(seats: Record<string, string>) {
        const summary = { total: 0, available: 0, locked: 0, sold: 0 };
        for (const status of Object.values(seats)) {
            summary.total++;
            if (status === 'available') summary.available++;
            else if (status === 'locked') summary.locked++;
            else if (status === 'sold') summary.sold++;
        }
        return { seats, summary };
    }

    /**
     * Get seat availability — Redis-first (SSOT).
     * Falls back to Postgres on cache miss, then warms Redis.
     *
     * ~1ms from Redis vs ~10-50ms from Postgres for 10K seats.
     */
    async getAvailability(venueId: string, eventId: string) {
        const key = this.cacheKey(eventId);

        // Try Redis first (SSOT)
        const cached = await this.redis.hgetall(key);

        if (Object.keys(cached).length > 0) {
            return this.buildSummary(cached);
        }

        // Cache miss — warm from Postgres
        this.logger.debug(`Cache miss for event:${eventId}, warming from DB`);
        const eventSeats = await this.prisma.eventSeat.findMany({
            where: {
                eventId,
                venueSeat: { venueId },
            },
            select: {
                venueSeatId: true,
                status: true,
            },
        });

        if (eventSeats.length === 0) {
            return this.buildSummary({});
        }

        // Warm Redis via pipeline
        const pipe = this.redis.pipeline();
        const seats: Record<string, string> = {};
        for (const s of eventSeats) {
            pipe.hset(key, s.venueSeatId, s.status);
            seats[s.venueSeatId] = s.status;
        }
        pipe.expire(key, AVAILABILITY_TTL);
        await pipe.exec();

        this.logger.debug(`Warmed ${eventSeats.length} seats into Redis for event:${eventId}`);

        return this.buildSummary(seats);
    }

    /**
     * Update a single seat status in the Redis availability hash.
     * Called by SeatLockService after lock/unlock/sold.
     */
    async updateSeatStatus(eventId: string, seatId: string, status: string): Promise<void> {
        const key = this.cacheKey(eventId);
        await this.redis.hset(key, seatId, status);
    }

    /**
     * Batch update seat statuses in Redis (for cron unlock).
     */
    async batchUpdateSeatStatus(eventId: string, seats: Record<string, string>): Promise<void> {
        const key = this.cacheKey(eventId);
        const pipe = this.redis.pipeline();
        for (const [seatId, status] of Object.entries(seats)) {
            pipe.hset(key, seatId, status);
        }
        await pipe.exec();
    }

    /**
     * Invalidate the availability cache for an event.
     * Used when event-seats are re-initialized.
     */
    async invalidateCache(eventId: string): Promise<void> {
        await this.redis.del(this.cacheKey(eventId));
    }
}
