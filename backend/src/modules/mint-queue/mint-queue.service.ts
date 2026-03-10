import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class MintQueueService {
    private readonly logger = new Logger(MintQueueService.name);

    constructor(@InjectQueue('mint') private readonly mintQueue: Queue) { }

    /**
     * Add a mint job to the queue.
     * Retry strategy: 3 attempts with backoff 1s → 5s → 30s, timeout 60s.
     */
    async addMintJob(orderId: string): Promise<void> {
        await this.mintQueue.add(
            'mint-tickets',
            { orderId },
            {
                attempts: 3,
                backoff: {
                    type: 'custom',
                },
                // Custom delays: 1s, 5s, 30s (handled via backoffStrategy in worker)
                jobId: `mint-${orderId}`, // idempotent: same orderId = same job
                removeOnComplete: 100,
                removeOnFail: 200,
            },
        );

        this.logger.log(`Mint job queued: orderId=${orderId}`);
    }

    /**
     * Remove old failed job and re-queue mint.
     * BullMQ silently ignores add() if a job with the same jobId exists,
     * so we must remove the old one first.
     */
    async retryMintJob(orderId: string): Promise<void> {
        const jobId = `mint-${orderId}`;
        const existingJob = await this.mintQueue.getJob(jobId);
        if (existingJob) {
            await existingJob.remove();
            this.logger.log(`Removed old job: ${jobId}`);
        }
        await this.addMintJob(orderId);
    }
}
