import {
    Controller,
    Post,
    Param,
    ParseUUIDPipe,
    Inject,
} from '@nestjs/common';
import { OrdersService } from './orders.service';

@Controller()
export class OrdersController {
    constructor(@Inject(OrdersService) private readonly ordersService: OrdersService) { }

    /**
     * POST /orders/:orderId/cancel
     * Public endpoint — only pending orders.
     */
    @Post('orders/:orderId/cancel')
    async cancelOrder(@Param('orderId', ParseUUIDPipe) orderId: string) {
        return this.ordersService.cancelOrder(orderId);
    }
}
