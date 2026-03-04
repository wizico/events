import {
    Controller,
    Post,
    Body,
    Req,
    Inject,
    UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard, Throttle } from '@nestjs/throttler';

import { VerifyService } from './verify.service';
import { VerifyDto } from './dto/verify.dto';

/**
 * Custom throttler guard that keys rate limiting by gateId (from body)
 * instead of the default IP-based tracking.
 */
class VerifyThrottlerGuard extends ThrottlerGuard {
    protected async getTracker(req: Record<string, any>): Promise<string> {
        // Use gateId if present, otherwise fall back to IP
        const gateId = req.body?.gateId;
        if (gateId) {
            return `gate:${gateId}`;
        }
        return req.ip ?? req.connection?.remoteAddress ?? 'unknown';
    }
}

@Controller('verify')
export class VerifyController {
    constructor(@Inject(VerifyService) private readonly verifyService: VerifyService) { }

    /**
     * POST /verify — Atomic verify + mark-used
     * Rate limit: 120 req/min per gateId
     */
    @Post()
    @UseGuards(VerifyThrottlerGuard)
    @Throttle({ default: { ttl: 60000, limit: 120 } })
    async verify(@Body() dto: VerifyDto, @Req() req: any) {
        const ip = req.ip ?? req.socket?.remoteAddress ?? null;
        return this.verifyService.verify(dto.payload, dto.gateId ?? null, ip);
    }

    /**
     * POST /verify/dry-run — Verify without state change
     * Rate limit: 120 req/min per gateId
     */
    @Post('dry-run')
    @UseGuards(VerifyThrottlerGuard)
    @Throttle({ default: { ttl: 60000, limit: 120 } })
    async dryRun(@Body() dto: VerifyDto, @Req() req: any) {
        const ip = req.ip ?? req.socket?.remoteAddress ?? null;
        return this.verifyService.dryRun(dto.payload, dto.gateId ?? null, ip);
    }
}
