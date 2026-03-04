import { Injectable, Inject, Logger, OnModuleDestroy } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export interface ScanLogData {
    id: string;
    ticketId: string | null;
    eventId: string;
    gateId: string | null;
    result: string;
    reason: string | null;
    payloadRaw: Record<string, unknown> | null;
    ipAddress: string | null;
    scannedAt: Date;
}

@Injectable()
export class ScanLogBufferService implements OnModuleDestroy {
    private readonly logger = new Logger(ScanLogBufferService.name);
    private buffer: ScanLogData[] = [];
    private readonly FLUSH_SIZE = 100;
    private readonly FLUSH_INTERVAL_MS = 100;
    private flushTimer: ReturnType<typeof setInterval>;
    private flushing = false;

    constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
        this.flushTimer = setInterval(() => this.flush(), this.FLUSH_INTERVAL_MS);
    }

    push(data: ScanLogData): void {
        this.buffer.push(data);
        if (this.buffer.length >= this.FLUSH_SIZE) {
            this.flush();
        }
    }

    async flush(): Promise<void> {
        if (this.buffer.length === 0 || this.flushing) return;

        this.flushing = true;
        const batch = this.buffer.splice(0, this.buffer.length);

        try {
            await (this.prisma as any).scanLog.createMany({ data: batch });
            this.logger.debug(`Flushed ${batch.length} scan log(s)`);
        } catch (error) {
            this.logger.error(`Failed to flush scan logs: ${error}`, (error as Error).stack);
            // Put back failed items at the beginning for retry
            this.buffer.unshift(...batch);
        } finally {
            this.flushing = false;
        }
    }

    async onModuleDestroy(): Promise<void> {
        clearInterval(this.flushTimer);
        await this.flush();
    }
}
