import {
    Controller,
    Get,
    Param,
    Query,
    Inject,
    UseGuards,
    ParseUUIDPipe,
} from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { SalesQueryDto } from './dto/sales-query.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';

@Controller('analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin', 'organizer')
export class AnalyticsController {
    constructor(@Inject(AnalyticsService) private readonly analyticsService: AnalyticsService) { }

    @Get('events/:id/sales')
    getSalesAnalytics(
        @CurrentUser() user: JwtPayload,
        @Param('id', ParseUUIDPipe) id: string,
        @Query() query: SalesQueryDto,
    ) {
        return this.analyticsService.getSalesAnalytics(id, user, query);
    }

    @Get('events/:id/attendance')
    getAttendanceAnalytics(
        @CurrentUser() user: JwtPayload,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.analyticsService.getAttendanceAnalytics(id, user);
    }

    @Get('organizer/summary')
    getOrganizerSummary(@CurrentUser() user: JwtPayload) {
        return this.analyticsService.getOrganizerSummary(user);
    }
}
