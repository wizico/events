import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

export interface RefundJobData {
    orderId: string;
    reason: string;
}

@Injectable()
export class RefundQueueService {
    private readonly logger = new Logger(RefundQueueService.name);

    constructor(@InjectQueue('refund') private readonly refundQueue: Queue) {}

    /**
     * Add a single refund job to the queue.
     */
    async addRefundJob(orderId: string, reason: string): Promise<void> {
        await this.refundQueue.add(
            'refund-order',
            { orderId, reason },
            {
                attempts: 3,
                backoff: { type: 'custom' },
                jobId: `refund-${orderId}`,
                removeOnComplete: 100,
                removeOnFail: 200,
            },
        );

        this.logger.log(`Refund job queued: orderId=${orderId}`);
    }

    /**
     * Add refund jobs in bulk (for event cancellation with > 50 orders).
     */
    async addBatchRefundJobs(
        orderIds: string[],
        reason: string,
    ): Promise<void> {
        const jobs = orderIds.map((orderId) => ({
            name: 'refund-order',
            data: { orderId, reason } as RefundJobData,
            opts: {
                attempts: 3,
                backoff: { type: 'custom' as const },
                jobId: `refund-${orderId}`,
                removeOnComplete: 100,
                removeOnFail: 200,
            },
        }));

        await this.refundQueue.addBulk(jobs);

        this.logger.log(
            `Batch refund jobs queued: ${orderIds.length} order(s), reason="${reason}"`,
        );
    }
}
