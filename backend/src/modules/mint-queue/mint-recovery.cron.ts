import { Injectable, Logger, Inject } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { OrdersService } from '../orders/orders.service';
import { MintQueueService } from './mint-queue.service';

/**
 * Cron job: automatically retries failed mints every 5 minutes.
 * Finds orders with mintStatus=failed + paymentStatus=paid,
 * resets mintStatus → pending, and re-queues the mint job.
 */
@Injectable()
export class MintRecoveryCron {
    private readonly logger = new Logger(MintRecoveryCron.name);

    constructor(
        @Inject(OrdersService) private readonly ordersService: OrdersService,
        @Inject(MintQueueService) private readonly mintQueueService: MintQueueService,
    ) { }

    @Cron(CronExpression.EVERY_5_MINUTES)
    async handleFailedMints() {
        const failed = await this.ordersService.getFailedMintOrders();
        if (failed.length === 0) return;

        this.logger.log(`Found ${failed.length} failed mint(s), re-queuing...`);

        for (const order of failed) {
            try {
                await this.ordersService.resetMintStatus(order.id);
                await this.mintQueueService.retryMintJob(order.id);
                this.logger.log(`Re-queued mint: orderId=${order.id}`);
            } catch (err) {
                this.logger.error(`Failed to re-queue mint for ${order.id}: ${err}`);
            }
        }
    }
}
