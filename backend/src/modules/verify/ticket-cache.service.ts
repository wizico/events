import { Injectable, Inject, Logger } from '@nestjs/common';
import Redis from 'ioredis';

export interface CachedTicket {
    id: string;
    event_id: string;
    type_id: string;
    mint_address: string;
    owner_wallet: string;
    status: string;
    entry_count: number;
    used_at: Date | null;
    type_name: string;
    max_entries: number;
}

@Injectable()
export class TicketCacheService {
    private readonly logger = new Logger(TicketCacheService.name);
    private readonly KEY_PREFIX = 'ticket:';
    private readonly DEFAULT_TTL = 60; // seconds

    constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) { }

    private key(ticketId: string): string {
        return `${this.KEY_PREFIX}${ticketId}`;
    }

    /**
     * Get ticket from cache. Returns null on miss.
     */
    async getTicket(ticketId: string): Promise<CachedTicket | null> {
        try {
            const data = await this.redis.get(this.key(ticketId));
            if (!data) return null;
            return JSON.parse(data) as CachedTicket;
        } catch (err) {
            this.logger.warn(`Cache get error for ${ticketId}: ${err}`);
            return null;
        }
    }

    /**
     * Set ticket in cache with TTL.
     */
    async setTicket(ticket: CachedTicket, ttl = this.DEFAULT_TTL): Promise<void> {
        try {
            await this.redis.setex(
                this.key(ticket.id),
                ttl,
                JSON.stringify(ticket),
            );
        } catch (err) {
            this.logger.warn(`Cache set error for ${ticket.id}: ${err}`);
        }
    }

    /**
     * Invalidate ticket from cache (after verify / status change).
     */
    async invalidate(ticketId: string): Promise<void> {
        try {
            await this.redis.del(this.key(ticketId));
        } catch (err) {
            this.logger.warn(`Cache invalidate error for ${ticketId}: ${err}`);
        }
    }
}
