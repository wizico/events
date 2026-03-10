import {
    Injectable,
    Inject,
    Logger,
    NotFoundException,
    ConflictException,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SettlementStatus } from '@prisma/client';
import Redis from 'ioredis';
import { PrismaService } from '../../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { SettlementQueryDto } from './dto/settlement-query.dto';
import { MarkPaidDto } from './dto/mark-paid.dto';
import { MarkFailedDto } from './dto/mark-failed.dto';

/** Maximum number of audit entries kept in the `note` field (B2). */
const MAX_NOTE_ENTRIES = 10;

/** Maximum orders returned in detail endpoint (B1). */
const MAX_ORDERS_IN_DETAIL = 100;

@Injectable()
export class SettlementsService {
    private readonly logger = new Logger(SettlementsService.name);

    constructor(
        @Inject(PrismaService) private readonly prisma: PrismaService,
        @Inject(MailService) private readonly mailService: MailService,
        @Inject('REDIS_CLIENT') private readonly redis: Redis,
    ) { }

    // ─── CALCULATE SETTLEMENT ──────────────────────────────────

    /**
     * Aggregate completed+paid fiat orders for an event and create
     * a pending settlement record.
     *
     * - Excludes refunded orders (C1)
     * - Excludes SOL orders (C3) — KZT-only settlement (B4)
     * - Skips if 0 eligible orders (Q3)
     * - Idempotent via unique eventId constraint (catches P2002)
     */
    async calculateSettlement(eventId: string) {
        const event = await this.prisma.event.findUnique({
            where: { id: eventId },
            select: {
                id: true,
                organizerId: true,
                startAt: true,
                endAt: true,
                title: true,
            },
        });

        if (!event?.organizerId) {
            this.logger.warn(`calculateSettlement: event ${eventId} not found or no organizer`);
            return null;
        }

        // Aggregate completed+paid fiat orders
        const agg = await this.prisma.order.aggregate({
            where: {
                eventId,
                status: 'completed',
                paymentStatus: 'paid',
                paymentMethod: { not: 'sol' },
            },
            _sum: {
                totalAmount: true,
                serviceFee: true,
            },
            _count: true,
        });

        // Check if SOL orders exist (for note)
        const solCount = await this.prisma.order.count({
            where: {
                eventId,
                status: 'completed',
                paymentStatus: 'paid',
                paymentMethod: 'sol',
            },
        });

        if (agg._count === 0) {
            this.logger.log(`calculateSettlement: no eligible fiat orders for event ${eventId}`);
            return null;
        }

        const gross = Math.round(Number(agg._sum.totalAmount ?? 0));
        const fee = Math.round(Number(agg._sum.serviceFee ?? 0));
        const net = gross - fee;

        // B4: Note documents KZT-only scope and SOL exclusion
        const note = solCount > 0
            ? `SOL orders excluded (${solCount} шт.). Fiat orders: ${agg._count}. Currency: KZT only.`
            : `Fiat orders: ${agg._count}. Currency: KZT only.`;

        try {
            const settlement = await this.prisma.settlement.create({
                data: {
                    organizerId: event.organizerId,
                    eventId,
                    grossAmount: gross,
                    platformFee: fee,
                    netAmount: net,
                    currency: 'KZT',
                    status: 'pending',
                    periodStart: event.startAt,
                    periodEnd: event.endAt ?? event.startAt,
                    note,
                },
            });

            this.logger.log(
                `Settlement created: ${settlement.id} for event ${eventId} | gross=${gross} fee=${fee} net=${net}`,
            );
            return settlement;
        } catch (error: unknown) {
            // P2002 = unique constraint violation (idempotency guard)
            if (
                error instanceof Error &&
                'code' in error &&
                (error as any).code === 'P2002'
            ) {
                this.logger.log(`Settlement already exists for event ${eventId} — skipping`);
                return null;
            }
            throw error;
        }
    }

    // ─── LIST / DETAIL ─────────────────────────────────────────

    async findAll(query: SettlementQueryDto) {
        const page = Number(query.page) || 1;
        const limit = Math.min(100, Number(query.limit) || 20);
        const skip = (page - 1) * limit;

        const where: Record<string, unknown> = {};
        if (query.status) where.status = query.status;
        if (query.organizerId) where.organizerId = query.organizerId;
        if (query.eventId) where.eventId = query.eventId;

        const [data, total] = await Promise.all([
            this.prisma.settlement.findMany({
                where,
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' },
                include: {
                    organizer: { select: { displayName: true, email: true } },
                    event: { select: { id: true, title: true } },
                },
            }),
            this.prisma.settlement.count({ where }),
        ]);

        return {
            data: data.map((s) => ({
                id: s.id,
                organizerId: s.organizerId,
                organizerName: s.organizer?.displayName ?? '—',
                eventId: s.eventId,
                eventTitle: s.event?.title ?? null,
                grossAmount: Number(s.grossAmount),
                platformFee: Number(s.platformFee),
                netAmount: Number(s.netAmount),
                currency: s.currency,
                status: s.status,
                payoutMethod: s.payoutMethod,
                payoutReference: s.payoutReference,
                note: s.note,
                periodStart: s.periodStart?.toISOString() ?? null,
                periodEnd: s.periodEnd?.toISOString() ?? null,
                paidAt: s.paidAt?.toISOString() ?? null,
                createdAt: s.createdAt.toISOString(),
            })),
            total,
            page,
            limit,
        };
    }

    async findOne(id: string) {
        const settlement = await this.prisma.settlement.findUnique({
            where: { id },
            include: {
                organizer: { select: { displayName: true, email: true } },
                event: { select: { id: true, title: true, startAt: true, venue: true } },
            },
        });

        if (!settlement) {
            throw new NotFoundException('Settlement not found');
        }

        // B1: Limit orders to MAX_ORDERS_IN_DETAIL to prevent OOM on large events
        const orders = settlement.eventId
            ? await this.prisma.order.findMany({
                where: {
                    eventId: settlement.eventId,
                    status: 'completed',
                    paymentStatus: 'paid',
                    paymentMethod: { not: 'sol' },
                },
                select: {
                    id: true,
                    buyerEmail: true,
                    quantity: true,
                    totalAmount: true,
                    serviceFee: true,
                    status: true,
                    createdAt: true,
                },
                orderBy: { createdAt: 'desc' },
                take: MAX_ORDERS_IN_DETAIL,
            })
            : [];

        // Count total for the frontend to show "N more…"
        const ordersTotal = settlement.eventId
            ? await this.prisma.order.count({
                where: {
                    eventId: settlement.eventId,
                    status: 'completed',
                    paymentStatus: 'paid',
                    paymentMethod: { not: 'sol' },
                },
            })
            : 0;

        return {
            id: settlement.id,
            organizerId: settlement.organizerId,
            organizerName: settlement.organizer?.displayName ?? '—',
            eventId: settlement.eventId,
            eventTitle: settlement.event?.title ?? null,
            eventStartAt: settlement.event?.startAt?.toISOString() ?? null,
            eventVenue: settlement.event?.venue ?? null,
            grossAmount: Number(settlement.grossAmount),
            platformFee: Number(settlement.platformFee),
            netAmount: Number(settlement.netAmount),
            currency: settlement.currency,
            status: settlement.status,
            payoutMethod: settlement.payoutMethod,
            payoutReference: settlement.payoutReference,
            note: settlement.note,
            periodStart: settlement.periodStart?.toISOString() ?? null,
            periodEnd: settlement.periodEnd?.toISOString() ?? null,
            paidAt: settlement.paidAt?.toISOString() ?? null,
            createdAt: settlement.createdAt.toISOString(),
            updatedAt: settlement.updatedAt.toISOString(),
            ordersTotal,
            orders: orders.map((o) => ({
                id: o.id,
                buyerEmail: o.buyerEmail,
                quantity: o.quantity,
                totalAmount: o.totalAmount === null ? null : Number(o.totalAmount),
                serviceFee: o.serviceFee === null ? null : Number(o.serviceFee),
                status: o.status,
                createdAt: o.createdAt.toISOString(),
            })),
        };
    }

    // ─── STATUS TRANSITIONS (C1: atomic via updateMany) ───────

    /**
     * Atomically transition settlement status using updateMany with
     * a status guard in the WHERE clause. This prevents TOCTOU race
     * conditions when two admins or admin+cron act simultaneously.
     */
    private async atomicTransition(
        id: string,
        fromStatus: SettlementStatus | SettlementStatus[],
        toStatus: SettlementStatus,
        extraData?: Record<string, unknown>,
    ): Promise<{ id: string; status: SettlementStatus }> {
        const statusGuard = Array.isArray(fromStatus)
            ? { in: fromStatus }
            : fromStatus;

        const result = await this.prisma.settlement.updateMany({
            where: { id, status: statusGuard },
            data: { status: toStatus, ...extraData },
        });

        if (result.count === 0) {
            // Distinguish "not found" from "wrong status"
            const existing = await this.prisma.settlement.findUnique({
                where: { id },
                select: { status: true },
            });
            if (!existing) throw new NotFoundException('Settlement not found');
            throw new ConflictException(
                `Cannot transition to "${toStatus}": current status is "${existing.status}".`,
            );
        }

        return { id, status: toStatus };
    }

    async approveSettlement(id: string) {
        const result = await this.atomicTransition(id, SettlementStatus.pending, SettlementStatus.approved);
        await this.appendNote(id, `Approved at ${new Date().toISOString()}`);
        this.logger.log(`Settlement ${id} approved`);
        return result;
    }

    async markAsPaid(id: string, dto: MarkPaidDto) {
        // B2: Pre-fetch for email + atomic transition + note in fewer roundtrips
        const settlement = await this.prisma.settlement.findUnique({
            where: { id },
            include: {
                organizer: { select: { id: true, email: true } },
                event: { select: { title: true } },
            },
        });
        if (!settlement) throw new NotFoundException('Settlement not found');

        const paidAt = dto.paidAt ? new Date(dto.paidAt) : new Date();
        const now = new Date().toISOString();

        // Atomic transition with payout data
        await this.atomicTransition(id, SettlementStatus.approved, SettlementStatus.paid, {
            payoutReference: dto.payoutReference,
            paidAt,
        });

        // Append note (B1: uses $transaction internally)
        await this.appendNote(id, `Paid at ${now}, ref: ${dto.payoutReference}`);

        // Fire-and-forget email to organizer
        const email = await this.resolveOrganizerEmail(settlement.organizerId);
        if (email) {
            this.mailService
                .sendSettlementPaid({
                    to: email,
                    eventTitle: settlement.event?.title ?? 'Мероприятие',
                    amount: String(Number(settlement.netAmount)),
                    currency: settlement.currency,
                    txRef: dto.payoutReference,
                })
                .catch((err: unknown) =>
                    this.logger.error(`Failed to send settlement-paid email: ${err}`),
                );
        }

        this.logger.log(`Settlement ${id} marked as paid, ref=${dto.payoutReference}`);
        return { id, status: SettlementStatus.paid };
    }

    async markAsFailed(id: string, dto: MarkFailedDto) {
        const result = await this.atomicTransition(
            id,
            [SettlementStatus.pending, SettlementStatus.approved],
            SettlementStatus.failed,
        );
        await this.appendNote(id, `Failed at ${new Date().toISOString()}: ${dto.reason}`);
        this.logger.log(`Settlement ${id} marked as failed: ${dto.reason}`);
        return result;
    }

    async retrySettlement(id: string) {
        const result = await this.atomicTransition(id, SettlementStatus.failed, SettlementStatus.pending);
        await this.appendNote(id, `Retried at ${new Date().toISOString()}`);
        this.logger.log(`Settlement ${id} retried → pending`);
        return result;
    }

    // ─── EVENT CANCELLATION HOOK (A3) ──────────────────────────

    /**
     * Called from EventsService.cancel() to auto-fail any
     * pending or approved settlement for a cancelled event.
     * Uses atomic updateMany — no TOCTOU race (C1 fix).
     */
    async failOnEventCancel(eventId: string) {
        const now = new Date().toISOString();

        const result = await this.prisma.settlement.updateMany({
            where: {
                eventId,
                status: { in: [SettlementStatus.pending, SettlementStatus.approved] },
            },
            data: { status: SettlementStatus.failed },
        });

        if (result.count > 0) {
            // Append note to the failed settlement
            const settlement = await this.prisma.settlement.findUnique({
                where: { eventId },
                select: { id: true },
            });
            if (settlement) {
                await this.appendNote(settlement.id, `Auto-failed at ${now}: event cancelled`);
            }
            this.logger.log(`Settlement for event ${eventId} auto-failed (count: ${result.count})`);
        }
    }

    // ─── CRON: AUTO-CREATE SETTLEMENTS ─────────────────────────

    /**
     * Run daily at 02:00 — find events that ended 3+ days ago
     * and have no settlement yet. Create pending settlement for each.
     *
     * Uses Redis SETNX for cluster-safe distributed lock (B3).
     * B3 fix: uses NOT + relation filter for efficient left-join query.
     */
    @Cron('0 2 * * *')
    async autoCreateSettlements() {
        const lockKey = 'settlement:cron:lock';
        const locked = await this.redis.set(lockKey, '1', 'EX', 300, 'NX');
        if (!locked) {
            this.logger.log('autoCreateSettlements: another instance is already running — skipping');
            return;
        }

        try {
            this.logger.log('autoCreateSettlements: starting...');

            const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);

            // B3: Use NOT relation filter for efficient join
            const events = await this.prisma.event.findMany({
                where: {
                    status: { in: ['active', 'completed'] },
                    settlement: { is: null },
                    OR: [
                        { endAt: { not: null, lt: threeDaysAgo } },
                        {
                            endAt: null,
                            startAt: {
                                lt: new Date(threeDaysAgo.getTime() - 24 * 60 * 60 * 1000),
                            },
                        },
                    ],
                },
                select: { id: true, title: true },
            });

            this.logger.log(`autoCreateSettlements: found ${events.length} eligible event(s)`);

            let created = 0;
            for (const event of events) {
                const result = await this.calculateSettlement(event.id);
                if (result) created++;
            }

            this.logger.log(`autoCreateSettlements: created ${created} settlement(s)`);
        } catch (err: unknown) {
            this.logger.error(
                `autoCreateSettlements failed: ${err instanceof Error ? err.message : String(err)}`,
            );
        } finally {
            await this.redis.del(lockKey);
        }
    }

    // ─── HELPERS ───────────────────────────────────────────────

    /**
     * Append an audit line to the settlement's note field.
     * B2: Keeps only the last MAX_NOTE_ENTRIES to prevent unbounded growth.
     */
    private async appendNote(id: string, line: string): Promise<void> {
        // B1: Use $transaction to prevent lost-update race on concurrent note appends
        await this.prisma.$transaction(async (tx) => {
            const settlement = await tx.settlement.findUnique({
                where: { id },
                select: { note: true },
            });

            const existingLines = settlement?.note?.split('\n') ?? [];
            existingLines.push(line);

            // B2: Trim to last N entries
            const trimmed = existingLines.slice(-MAX_NOTE_ENTRIES);

            await tx.settlement.update({
                where: { id },
                data: { note: trimmed.join('\n') },
            });
        });
    }

    /**
     * Resolve the organizer's email address (C4).
     * Chain: Organizer.email → first User with organizerId + role organizer.
     */
    private async resolveOrganizerEmail(organizerId: string): Promise<string | null> {
        // 1. Try organizer direct email
        const org = await this.prisma.organizer.findUnique({
            where: { id: organizerId },
            select: { email: true },
        });
        if (org?.email) return org.email;

        // 2. Fallback: first user linked to this organizer
        const user = await this.prisma.user.findFirst({
            where: { organizerId, role: 'organizer' },
            orderBy: { createdAt: 'asc' },
            select: { email: true },
        });
        if (user?.email) return user.email;

        this.logger.warn(`resolveOrganizerEmail: no email found for organizer ${organizerId}`);
        return null;
    }
}
