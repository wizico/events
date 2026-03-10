import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { RefundsService } from './refunds.service';
import type { RefundJobData } from './refund-queue.service';

/** Backoff delays for retries: attempt 1 → 2s, attempt 2 → 10s, attempt 3 → 60s */
const BACKOFF_DELAYS = [2000, 10000, 60000];

@Processor('refund', {
    concurrency: Number.parseInt(process.env.REFUND_QUEUE_CONCURRENCY || '5', 10),
    settings: {
        backoffStrategy: (attemptsMade: number) => {
            return BACKOFF_DELAYS[attemptsMade - 1] ?? 60000;
        },
    },
})
export class RefundProcessor extends WorkerHost {
    private readonly logger = new Logger(RefundProcessor.name);

    constructor(
        @Inject(RefundsService) private readonly refundsService: RefundsService,
    ) {
        super();
    }

    async process(
        job: Job<RefundJobData>,
    ): Promise<{ orderId: string; status: string }> {
        const { orderId, reason } = job.data;
        this.logger.log(
            `Processing refund job: orderId=${orderId}, attempt=${job.attemptsMade + 1}`,
        );

        const result = await this.refundsService.refundOrder(
            orderId,
            reason,
            true, // isAdmin=true for batch refunds (event cancellation bypasses 72h window)
        );

        return { orderId, status: result.status };
    }

    @OnWorkerEvent('completed')
    onCompleted(job: Job<RefundJobData>) {
        this.logger.log(
            `Refund job completed: orderId=${job.data.orderId}, jobId=${job.id}`,
        );
    }

    @OnWorkerEvent('failed')
    onFailed(job: Job<RefundJobData>, error: Error) {
        this.logger.error(
            `Refund job failed: orderId=${job.data.orderId}, attempt=${job.attemptsMade}/${job.opts.attempts}, error=${error.message}`,
        );
    }
}
