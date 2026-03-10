import {
    Controller,
    Get,
    Post,
    Param,
    Query,
    Body,
    Inject,
    UseGuards,
    ParseUUIDPipe,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { OfflineService } from './offline.service';

/**
 * Offline endpoints for Gate Scanner.
 * JWT-protected, scanner role required.
 */
@Controller('verify')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('scanner', 'admin')
export class OfflineController {
    constructor(
        @Inject(OfflineService) private readonly offlineService: OfflineService,
    ) { }

    /**
     * GET /verify/tickets-cache/:eventId
     * Full ticket dump for initial sync.
     */
    @Get('tickets-cache/:eventId')
    async getTicketsCache(
        @Param('eventId', ParseUUIDPipe) eventId: string,
    ) {
        return this.offlineService.getTicketsCache(eventId);
    }

    /**
     * GET /verify/tickets-delta/:eventId?since=<timestamp_ms>
     * Incremental ticket updates since sync version.
     */
    @Get('tickets-delta/:eventId')
    async getTicketsDelta(
        @Param('eventId', ParseUUIDPipe) eventId: string,
        @Query('since') since: string,
    ) {
        const sinceMs = Number.parseInt(since, 10) || 0;
        return this.offlineService.getTicketsDelta(eventId, sinceMs);
    }

    /**
     * POST /verify/offline-scans
     * Bulk flush of offline scan logs + conflict detection.
     */
    @Post('offline-scans')
    async processOfflineScans(
        @Body() body: { eventId: string; logs: any[] },
    ) {
        return this.offlineService.processOfflineScans(body.eventId, body.logs);
    }
}
