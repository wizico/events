import {
    Controller,
    Get,
    Post,
    Param,
    Body,
    Query,
    ParseUUIDPipe,
    HttpCode,
    HttpStatus,
    Inject,
    UseGuards,
} from '@nestjs/common';
import { SettlementsService } from './settlements.service';
import { SettlementQueryDto } from './dto/settlement-query.dto';
import { MarkPaidDto } from './dto/mark-paid.dto';
import { MarkFailedDto } from './dto/mark-failed.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';

@Controller('admin/settlements')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class SettlementsController {
    constructor(
        @Inject(SettlementsService)
        private readonly settlementsService: SettlementsService,
    ) { }

    /**
     * GET /admin/settlements
     * Paginated list of all settlements with filters.
     */
    @Get()
    async findAll(@Query() query: SettlementQueryDto) {
        return this.settlementsService.findAll(query);
    }

    /**
     * GET /admin/settlements/:id
     * Full settlement detail with order breakdown.
     */
    @Get(':id')
    async findOne(@Param('id', ParseUUIDPipe) id: string) {
        return this.settlementsService.findOne(id);
    }

    /**
     * POST /admin/settlements/:id/approve
     * Transition: pending → approved
     */
    @Post(':id/approve')
    @HttpCode(HttpStatus.OK)
    async approve(@Param('id', ParseUUIDPipe) id: string) {
        return this.settlementsService.approveSettlement(id);
    }

    /**
     * POST /admin/settlements/:id/pay
     * Transition: approved → paid (requires payoutReference)
     */
    @Post(':id/pay')
    @HttpCode(HttpStatus.OK)
    async pay(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: MarkPaidDto,
    ) {
        return this.settlementsService.markAsPaid(id, dto);
    }

    /**
     * POST /admin/settlements/:id/fail
     * Transition: any (except paid) → failed
     */
    @Post(':id/fail')
    @HttpCode(HttpStatus.OK)
    async fail(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: MarkFailedDto,
    ) {
        return this.settlementsService.markAsFailed(id, dto);
    }

    /**
     * POST /admin/settlements/:id/retry
     * Transition: failed → pending
     */
    @Post(':id/retry')
    @HttpCode(HttpStatus.OK)
    async retry(@Param('id', ParseUUIDPipe) id: string) {
        return this.settlementsService.retrySettlement(id);
    }
}
