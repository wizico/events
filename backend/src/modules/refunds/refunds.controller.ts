import {
    Controller,
    Post,
    Param,
    Body,
    ParseUUIDPipe,
    HttpCode,
    HttpStatus,
    Inject,
    UseGuards,
} from '@nestjs/common';
import { RefundsService } from './refunds.service';
import { RefundOrderDto } from './dto/refund-order.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';

@Controller()
export class RefundsController {
    constructor(
        @Inject(RefundsService) private readonly refundsService: RefundsService,
    ) { }

    /**
     * POST /orders/:orderId/refund
     * Buyer endpoint — enforces 72h refund window.
     * No JWT required (buyer uses direct order link with UUID as access token).
     */
    @Post('orders/:orderId/refund')
    @HttpCode(HttpStatus.OK)
    async refundOrder(
        @Param('orderId', ParseUUIDPipe) orderId: string,
        @Body() dto: RefundOrderDto,
    ) {
        return this.refundsService.refundOrder(orderId, dto.reason, false);
    }

    /**
     * POST /admin/orders/:orderId/refund
     * Admin/Organizer endpoint — no time restrictions.
     */
    @Post('admin/orders/:orderId/refund')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin', 'organizer')
    @HttpCode(HttpStatus.OK)
    async adminRefundOrder(
        @Param('orderId', ParseUUIDPipe) orderId: string,
        @Body() dto: RefundOrderDto,
    ) {
        return this.refundsService.refundOrder(orderId, dto.reason, true);
    }
}

