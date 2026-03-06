import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { TicketsService } from '../tickets/tickets.service';
import { MailService } from '../mail/mail.service';

export interface MintJobData {
    orderId: string;
}

/** Backoff delays for retries: attempt 1 → 1s, attempt 2 → 5s, attempt 3 → 30s */
const BACKOFF_DELAYS = [1000, 5000, 30000];

@Processor('mint', {
    concurrency: parseInt(process.env.MINT_QUEUE_CONCURRENCY || '3', 10),
    settings: {
        backoffStrategy: (attemptsMade: number) => {
            return BACKOFF_DELAYS[attemptsMade - 1] ?? 30000;
        },
    },
})
export class MintProcessor extends WorkerHost {
    private readonly logger = new Logger(MintProcessor.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly ticketsService: TicketsService,
        private readonly mailService: MailService,
    ) {
        super();
    }

    /**
     * Process a mint job: mint NFT tickets for a paid order.
     */
    async process(job: Job<MintJobData>): Promise<{ orderId: string; ticketId: string }> {
        const { orderId } = job.data;
        this.logger.log(`Processing mint job: orderId=${orderId}, attempt=${job.attemptsMade + 1}`);

        // 1. Atomic CAS guard: pending|minting → minting
        //    Accepts 'minting' so retries after partial failure can resume
        const order = await this.prisma.order.update({
            where: { id: orderId, mintStatus: { in: ['pending', 'minting'] } },
            data: { mintStatus: 'minting' },
            include: { event: true, ticketType: true },
        }).catch((err) => {
            // Prisma P2025: WHERE didn't match (already minted/failed/completed)
            if (err?.code === 'P2025') {
                return null;
            }
            throw err;
        });

        if (!order) {
            this.logger.warn(`Skipping mint: order=${orderId} — not in pending/minting state`);
            return { orderId, ticketId: '' };
        }

        // 2. Idempotent mint loop — count already-created tickets to avoid duplicates on retry
        //    Note: Order.ticketId only links the FIRST ticket, so we can't use the relation.
        //    Instead, count tickets matching this order's parameters created after order creation.
        const ownerWallet = order.buyerWallet || '';
        const existingTickets = ownerWallet
            ? await this.prisma.ticket.count({
                where: {
                    eventId: order.eventId,
                    typeId: order.ticketTypeId,
                    ownerWallet,
                    createdAt: { gte: order.createdAt },
                },
            })
            : 0;
        const remaining = Math.max(0, order.quantity - existingTickets);

        this.logger.log(`Mint: order=${orderId}, quantity=${order.quantity}, existing=${existingTickets}, remaining=${remaining}`);

        let firstTicketId = order.ticketId || '';
        try {
            for (let i = 0; i < remaining; i++) {
                const mintResult = await this.ticketsService.mintForPaidOrder({
                    eventId: order.eventId,
                    ticketTypeId: order.ticketTypeId,
                    ownerWallet: order.buyerWallet || undefined,
                    buyerEmail: order.buyerEmail || undefined,
                    seat: order.seat || undefined,
                });

                if (!firstTicketId) {
                    firstTicketId = mintResult.id;
                    await this.prisma.order.update({
                        where: { id: orderId },
                        data: { ticketId: mintResult.id },
                    });
                }
            }
        } catch (mintError) {
            this.logger.error(`Mint error for order=${orderId}: ${mintError}`);
            throw mintError; // BullMQ will retry; onFailed marks 'failed' after max attempts
        }

        // 3. Mark completed
        await this.prisma.order.update({
            where: { id: orderId },
            data: {
                mintStatus: 'minted',
                status: 'completed',
            },
        });

        this.logger.log(`Mint completed: orderId=${orderId}, ticketId=${firstTicketId}`);

        // 5. Send confirmation email (fire-and-forget)
        if (order.buyerEmail) {
            this.mailService.sendTicketEmail({
                to: order.buyerEmail,
                eventTitle: order.event.title,
                eventDate: order.event.startAt
                    ? new Date(order.event.startAt).toLocaleDateString('ru-RU', {
                        day: 'numeric', month: 'long', year: 'numeric',
                    })
                    : 'Дата уточняется',
                venue: order.event.venue || 'Площадка уточняется',
                ticketType: order.ticketType.name,
                seat: order.seat || undefined,
                authToken: '', // buyer retrieves via order status
                mintAddress: firstTicketId,
            }).catch(() => { /* logged inside MailService */ });
        }

        return { orderId, ticketId: firstTicketId };
    }

    @OnWorkerEvent('completed')
    onCompleted(job: Job<MintJobData>) {
        this.logger.log(`Mint job completed: orderId=${job.data.orderId}, jobId=${job.id}`);
    }

    @OnWorkerEvent('failed')
    async onFailed(job: Job<MintJobData>, error: Error) {
        this.logger.error(
            `Mint job failed: orderId=${job.data.orderId}, attempt=${job.attemptsMade}/${job.opts.attempts}, error=${error.message}`,
        );

        // After exhausting all retries, mark order as failed
        if (job.attemptsMade >= (job.opts.attempts ?? 3)) {
            this.logger.error(`Mint permanently failed: orderId=${job.data.orderId}`);
            try {
                await this.prisma.order.update({
                    where: { id: job.data.orderId },
                    data: { mintStatus: 'failed' },
                });
            } catch (updateErr) {
                this.logger.error(`Failed to update order mintStatus: ${updateErr}`);
            }
        }
    }
}
