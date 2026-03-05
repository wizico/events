import {
    Controller,
    Post,
    Get,
    Param,
    Body,
    Headers,
    ParseUUIDPipe,
} from '@nestjs/common';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';

@Controller()
export class OrdersController {
    constructor(private readonly ordersService: OrdersService) { }

    /**
     * POST /events/:eventId/purchase
     * Public endpoint — no JWT required.
     * Reads Idempotency-Key and x-session-id from headers.
     */
    @Post('events/:eventId/purchase')
    async createOrder(
        @Param('eventId', ParseUUIDPipe) eventId: string,
        @Body() dto: CreateOrderDto,
        @Headers('idempotency-key') idempotencyKey?: string,
        @Headers('x-session-id') sessionId?: string,
    ) {
        return this.ordersService.createOrder(eventId, dto, idempotencyKey, sessionId);
    }

    /**
     * GET /orders/:orderId
     * Public endpoint — buyer polls every 3 sec.
     */
    @Get('orders/:orderId')
    async findOne(@Param('orderId', ParseUUIDPipe) orderId: string) {
        return this.ordersService.findOne(orderId);
    }

    /**
     * POST /orders/:orderId/cancel
     * Public endpoint — only pending orders.
     */
    @Post('orders/:orderId/cancel')
    async cancelOrder(@Param('orderId', ParseUUIDPipe) orderId: string) {
        return this.ordersService.cancelOrder(orderId);
    }
}
