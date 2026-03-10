import {
    Controller,
    Get,
    Post,
    Param,
    Query,
    ParseUUIDPipe,
    Inject,
    UseGuards,
} from '@nestjs/common';
import { OrdersService } from './orders.service';
import { MintQueueService } from '../mint-queue/mint-queue.service';
import { AdminOrderQueryDto } from './dto/admin-order-query.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';

@Controller()
export class OrdersController {
    constructor(
        @Inject(OrdersService) private readonly ordersService: OrdersService,
        @Inject(MintQueueService) private readonly mintQueueService: MintQueueService,
    ) { }

    /**
     * POST /orders/:orderId/cancel
     * Public endpoint — only pending orders.
     */
    @Post('orders/:orderId/cancel')
    async cancelOrder(@Param('orderId', ParseUUIDPipe) orderId: string) {
        return this.ordersService.cancelOrder(orderId);
    }

    // ─── ADMIN ENDPOINTS ─────────────────────────────────────

    /**
     * GET /order/admin
     * Paginated list of all orders (organizer-scoped).
     */
    @Get('order/admin')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin', 'organizer')
    async findAllAdmin(
        @Query() query: AdminOrderQueryDto,
        @CurrentUser() user: JwtPayload,
    ) {
        return this.ordersService.findAllByAdmin(query, user);
    }

    /**
     * GET /order/admin/summary
     * Aggregate stats for summary cards (organizer-scoped).
     * Must be declared BEFORE :id to prevent NestJS treating "summary" as UUID.
     */
    @Get('order/admin/summary')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin', 'organizer')
    async getAdminSummary(@CurrentUser() user: JwtPayload) {
        return this.ordersService.getAdminSummary(user);
    }

    /**
     * GET /order/admin/:id
     * Full order detail (organizer-scoped).
     */
    @Get('order/admin/:id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin', 'organizer')
    async findOneAdmin(
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentUser() user: JwtPayload,
    ) {
        return this.ordersService.findOneByAdmin(id, user);
    }

    /**
     * POST /order/admin/:id/retry-mint
     * Retry failed mint for a stuck order.
     */
    @Post('order/admin/:id/retry-mint')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin')
    async retryMint(
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentUser() user: JwtPayload,
    ) {
        // Verify order exists and user has access
        const order = await this.ordersService.findOneByAdmin(id, user);
        if (order.mintStatus !== 'failed' && order.mintStatus !== 'pending') {
            return { message: `Cannot retry: mintStatus is '${order.mintStatus}'` };
        }
        // Reset mintStatus and re-queue
        await this.ordersService.resetMintStatus(id);
        await this.mintQueueService.retryMintJob(id);
        return { message: 'Mint job re-queued', orderId: id };
    }
}
