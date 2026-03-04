import {
    Controller,
    Get,
    Param,
    Query,
    UseGuards,
    ParseUUIDPipe,
} from '@nestjs/common';
import { ScanLogsService } from './scan-logs.service';
import { QueryScanLogsDto } from './dto/query-scan-logs.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';

@Controller('events')
@UseGuards(JwtAuthGuard)
export class ScanLogsController {
    constructor(private readonly scanLogsService: ScanLogsService) { }

    @Get(':id/scan-logs')
    findScanLogs(
        @CurrentUser() user: JwtPayload,
        @Param('id', ParseUUIDPipe) id: string,
        @Query() query: QueryScanLogsDto,
    ) {
        return this.scanLogsService.findByEvent(id, user.organizerId, query);
    }

    @Get(':id/stats')
    getStats(
        @CurrentUser() user: JwtPayload,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.scanLogsService.getStats(id, user.organizerId);
    }
}
