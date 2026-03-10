import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { TicketsService } from '../tickets/tickets.service';

export interface MintJobData {
    orderId: string;
}

/** Backoff delays for retries: attempt 1 → 1s, attempt 2 → 5s, attempt 3 → 30s */
const BACKOFF_DELAYS = [1000, 5000, 30000];

@Processor('mint', {
    concurrency: Number.parseInt(process.env.MINT_QUEUE_CONCURRENCY || '3', 10),
    settings: {
        backoffStrategy: (attemptsMade: number) => {
            return BACKOFF_DELAYS[attemptsMade - 1] ?? 30000;
        },
    },
})
export class MintProcessor extends WorkerHost {
    private readonly logger = new Logger(MintProcessor.name);

    constructor(
        @Inject(PrismaService) private readonly prisma: PrismaService,
        @Inject(TicketsService) private readonly ticketsService: TicketsService,
    ) {
        super();
    }

    /**
     * Process a mint job: mint NFT tickets for a paid order.
     * Supports both OrderItem-based (new) and legacy single-ticket orders.
     */
    async process(job: Job<MintJobData>): Promise<{ orderId: string; ticketId: string }> {
        const { orderId } = job.data;
        this.logger.log(`Processing mint job: orderId=${orderId}, attempt=${job.attemptsMade + 1}`);

        // 1. Atomic CAS guard: pending|minting → minting
        const order = await this.prisma.order.update({
            where: { id: orderId, mintStatus: { in: ['pending', 'minting'] } },
            data: { mintStatus: 'minting' },
            include: {
                event: true,
                ticketType: true,
                items: { include: { ticketType: true } },
            },
        }).catch((err) => {
            if (err?.code === 'P2025') return null;
            throw err;
        });

        if (!order) {
            this.logger.warn(`Skipping mint: order=${orderId} — not in pending/minting state`);
            return { orderId, ticketId: '' };
        }

        let firstTicketId = order.ticketId || '';

        try {
            if (order.items && order.items.length > 0) {
                // ─── New path: item-aware minting ─────────────────
                const unminted = order.items.filter(i => !i.ticketId);
                this.logger.log(
                    `Mint: order=${orderId}, items=${order.items.length}, unminted=${unminted.length}`,
                );

                for (const item of unminted) {
                    const mintResult = await this.ticketsService.mintForPaidOrder({
                        eventId: order.eventId,
                        ticketTypeId: item.ticketTypeId,
                        ownerWallet: order.buyerWallet || undefined,
                        buyerEmail: order.buyerEmail || undefined,
                        seat: item.seat || undefined,
                    });

                    // Link ticket to OrderItem
                    await this.prisma.orderItem.update({
                        where: { id: item.id },
                        data: { ticketId: mintResult.id },
                    });

                    // Mark EventSeat as sold (if seatmap order)
                    if (item.seatId) {
                        await this.prisma.eventSeat.update({
                            where: { id: item.seatId },
                            data: { status: 'sold', ticketId: mintResult.id },
                        });
                    }

                    if (!firstTicketId) {
                        firstTicketId = mintResult.id;
                    }
                }
            } else {
                // ─── Legacy path: single ticket type × quantity ───
                const ownerWallet = order.buyerWallet || '';
                const existingTickets = ownerWallet
                    ? await this.prisma.ticket.count({
                        where: {
                            eventId: order.eventId,
                            typeId: order.ticketTypeId!,
                            ownerWallet,
                            createdAt: { gte: order.createdAt },
                        },
                    })
                    : 0;
                const remaining = Math.max(0, order.quantity - existingTickets);

                this.logger.log(
                    `Mint (legacy): order=${orderId}, quantity=${order.quantity}, existing=${existingTickets}, remaining=${remaining}`,
                );

                for (let i = 0; i < remaining; i++) {
                    const mintResult = await this.ticketsService.mintForPaidOrder({
                        eventId: order.eventId,
                        ticketTypeId: order.ticketTypeId!,
                        ownerWallet: order.buyerWallet || undefined,
                        buyerEmail: order.buyerEmail || undefined,
                        seat: order.seat || undefined,
                    });

                    if (!firstTicketId) {
                        firstTicketId = mintResult.id;
                    }
                }
            }
        } catch (mintError) {
            this.logger.error(`Mint error for order=${orderId}: ${mintError}`);
            throw mintError; // BullMQ will retry
        }

        // 3. Link first ticket to Order (backward compat) + mark completed
        await this.prisma.order.update({
            where: { id: orderId },
            data: {
                ticketId: firstTicketId || null,
                mintStatus: 'minted',
                status: 'completed',
            },
        });

        this.logger.log(`Mint completed: orderId=${orderId}, ticketId=${firstTicketId}`);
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
