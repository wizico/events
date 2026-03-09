import {
    Controller,
    Post,
    Param,
    Body,
    ParseUUIDPipe,
    HttpCode,
    HttpStatus,
    Inject,
} from '@nestjs/common';
import { RefundsService } from './refunds.service';
import { RefundOrderDto } from './dto/refund-order.dto';

@Controller()
export class RefundsController {
    constructor(
        @Inject(RefundsService) private readonly refundsService: RefundsService,
    ) { }

    /**
     * POST /orders/:orderId/refund
     * Buyer endpoint — enforces 72h refund window.
     * No JWT required (buyer uses order link).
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
     * Admin endpoint — no time restrictions.
     * TODO: Add JWT guard with admin/organizer role when auth guards are implemented.
     */
    @Post('admin/orders/:orderId/refund')
    @HttpCode(HttpStatus.OK)
    async adminRefundOrder(
        @Param('orderId', ParseUUIDPipe) orderId: string,
        @Body() dto: RefundOrderDto,
    ) {
        return this.refundsService.refundOrder(orderId, dto.reason, true);
    }
}
