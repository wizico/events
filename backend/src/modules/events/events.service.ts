import {
    Injectable,
    Inject,
    Logger,
    NotFoundException,
    ConflictException,
    ForbiddenException,
} from '@nestjs/common';
import { MailService } from '../mail/mail.service';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { VenuesService } from '../venues/venues.service';
import { RefundsService } from '../refunds/refunds.service';
import { SettlementsService } from '../settlements/settlements.service';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { QueryEventsDto } from './dto/query-events.dto';
import { QueryPublicEventsDto } from './dto/query-public-events.dto';
import { toPublicEventDto, toPublicEventDetailDto } from './dto/public-event.dto';
import { EventStatus, EDITABLE_STATUSES } from './enums';
import { generateSlug } from '../../common/utils/slug.util';
import nacl from 'tweetnacl';
import bs58 from 'bs58';

/** Shared select projection for public event list queries (DRY). */
const PUBLIC_EVENT_SELECT = {
    id: true,
    title: true,
    titleKz: true,
    titleEn: true,
    slug: true,
    category: true,
    city: true,
    thumbnailUrl: true,
    imageUrl: true,
    venue: true,
    address: true,
    venueId: true,
    startAt: true,
    endAt: true,
    ticketTypes: {
        select: {
            id: true,
            name: true,
            description: true,
            priceFiat: true,
            priceSol: true,
            currency: true,
            maxSupply: true,
            mintedCount: true,
            transferable: true,
            sectionMappings: {
                select: {
                    sectionId: true,
                    rowFrom: true,
                    rowTo: true,
                    seatFrom: true,
                    seatTo: true,
                },
            },
        },
    },
} as const;

@Injectable()
export class EventsService {
    private readonly logger = new Logger(EventsService.name);

    constructor(
        @Inject(PrismaService) private readonly prisma: PrismaService,
        @Inject(ConfigService) private readonly configService: ConfigService,
        @Inject(VenuesService) private readonly venuesService: VenuesService,
        @Inject(RefundsService) private readonly refundsService: RefundsService,
        @Inject(SettlementsService) private readonly settlementsService: SettlementsService,
        @Inject(MailService) private readonly mailService: MailService,
    ) { }

    /**
     * Create a new event.
     * Derives gatePubkey from GATE_AUTHORITY_PRIVATE_KEY so that
     * QR signing (TicketsService) and verification (VerifyService)
     * use the same keypair.
     */
    async create(organizerId: string | undefined, dto: CreateEventDto, userId?: string) {
        // Email verification guard: unverified organizers cannot create events
        if (userId) {
            const user = await this.prisma.user.findUnique({
                where: { id: userId },
                select: { emailVerified: true },
            });
            if (user && !user.emailVerified) {
                throw new ForbiddenException(
                    'Email not verified. Please verify your email before creating events.',
                );
            }
        }

        // Derive gate pubkey from the global gate authority key
        // so it matches the key used for QR signing in TicketsService
        const gateKey = this.configService.get<string>('GATE_AUTHORITY_PRIVATE_KEY', '');
        let gatePubkey: string;

        if (gateKey) {
            const gateKeypair = nacl.sign.keyPair.fromSecretKey(bs58.decode(gateKey));
            gatePubkey = bs58.encode(gateKeypair.publicKey);
        } else {
            // Fallback: generate random keypair (QR verify will fail without matching key)
            const gateKeypair = nacl.sign.keyPair();
            gatePubkey = bs58.encode(gateKeypair.publicKey);
            this.logger.warn(
                'GATE_AUTHORITY_PRIVATE_KEY not set — generated random gatePubkey. QR verification will fail!',
            );
        }

        // Retry loop for slug uniqueness collisions (P2002)
        const MAX_SLUG_RETRIES = 3;
        let event;
        for (let attempt = 0; attempt <= MAX_SLUG_RETRIES; attempt++) {
            try {
                const createData: Record<string, unknown> = {
                    title: dto.title,
                    slug: generateSlug(dto.title),
                    description: dto.description,
                    venue: dto.venue,
                    category: dto.category,
                    city: dto.city,
                    address: dto.address,
                    startAt: new Date(dto.startAt),
                    endAt: dto.endAt ? new Date(dto.endAt) : undefined,
                    imageUrl: dto.imageUrl,
                    thumbnailUrl: dto.thumbnailUrl,
                    ogImageUrl: dto.ogImageUrl,
                    titleKz: dto.titleKz,
                    titleEn: dto.titleEn,
                    descriptionKz: dto.descriptionKz,
                    descriptionEn: dto.descriptionEn,
                    network: dto.network ?? 'devnet',
                    isFeatured: dto.isFeatured ?? false,
                    gatePubkey,
                    status: EventStatus.DRAFT,
                };
                if (dto.venueId) createData.venueId = dto.venueId;
                if (organizerId) createData.organizerId = organizerId;

                event = await this.prisma.event.create({
                    data: createData as any,
                });
                break; // success
            } catch (error: unknown) {
                const isSlugCollision =
                    error instanceof Error &&
                    'code' in error &&
                    (error as any).code === 'P2002' &&
                    (error as any).meta?.target?.includes('slug');

                if (isSlugCollision && attempt < MAX_SLUG_RETRIES) {
                    this.logger.warn(
                        `Slug collision on attempt ${attempt + 1}, retrying…`,
                    );
                    continue;
                }
                throw error;
            }
        }

        if (!event) {
            throw new Error('Failed to create event after slug retries');
        }

        this.logger.log(
            `Event created: ${event.id} by organizer ${organizerId}`,
        );

        // Initialize event_seats if venue is linked
        if (dto.venueId) {
            await this.venuesService.initializeEventSeats(event.id, dto.venueId);
        }

        return {
            id: event.id,
            title: event.title,
            status: event.status,
            gatePubkey: event.gatePubkey,
            createdAt: event.createdAt,
        };
    }

    /**
     * List events for an organizer with optional status filter and pagination.
     */
    async findAll(organizerId: string, query: QueryEventsDto) {
        const page = Math.max(1, Number.parseInt(query.page ?? '1', 10) || 1);
        const limit = Math.min(
            100,
            Math.max(1, Number.parseInt(query.limit ?? '20', 10) || 20),
        );
        const skip = (page - 1) * limit;

        const where: Record<string, unknown> = {};
        // Admins see all events; organizers/scanners scoped by organizerId
        if (organizerId) {
            where.organizerId = organizerId;
        }
        if (query.status) {
            where.status = query.status;
        }

        const [events, total] = await Promise.all([
            this.prisma.event.findMany({
                where,
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' },
                include: {
                    _count: {
                        select: { tickets: true },
                    },
                },
            }),
            this.prisma.event.count({ where }),
        ]);

        return {
            data: events.map((e) => ({
                id: e.id,
                title: e.title,
                venue: e.venue,
                startAt: e.startAt,
                status: e.status,
                ticketsSold: e._count.tickets,
                ticketsUsed: 0, // Will be computed when scan_logs are implemented
            })),
            meta: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
            },
        };
    }

    /**
     * Get event details. Verifies ownership.
     *
     * Security note: returns NotFoundException for BOTH missing events
     * and ownership mismatches to prevent IDOR enumeration attacks.
     */
    async findOne(id: string, organizerId: string) {
        const event = await this.prisma.event.findUnique({
            where: { id },
            include: {
                ticketTypes: true,
                _count: {
                    select: { tickets: true, scanLogs: true },
                },
            },
        });

        if (!event) {
            throw new NotFoundException('Event not found');
        }

        // Admins can access any event; organizers/scanners must own it
        if (organizerId && event.organizerId !== organizerId) {
            throw new NotFoundException('Event not found');
        }

        return event;
    }

    /**
     * Update an event. Only draft/active events can be updated.
     */
    async update(id: string, organizerId: string, dto: UpdateEventDto) {
        const event = await this.findOne(id, organizerId);

        if (!EDITABLE_STATUSES.includes(event.status as EventStatus)) {
            throw new ConflictException(
                `Cannot update event with status "${event.status}"`,
            );
        }

        // Build update data — only include fields explicitly sent
        const data: Record<string, unknown> = {};
        if (dto.title !== undefined) {
            data.title = dto.title;
            data.slug = generateSlug(dto.title);
        }
        if (dto.description !== undefined) data.description = dto.description;
        if (dto.venue !== undefined) data.venue = dto.venue;
        if (dto.category !== undefined) data.category = dto.category;
        if (dto.city !== undefined) data.city = dto.city;
        if (dto.address !== undefined) data.address = dto.address;
        if (dto.startAt !== undefined) data.startAt = new Date(dto.startAt);
        if (dto.endAt !== undefined) data.endAt = new Date(dto.endAt);
        if (dto.imageUrl !== undefined) data.imageUrl = dto.imageUrl;
        if (dto.thumbnailUrl !== undefined) data.thumbnailUrl = dto.thumbnailUrl;
        if (dto.ogImageUrl !== undefined) data.ogImageUrl = dto.ogImageUrl;
        if (dto.network !== undefined) data.network = dto.network;
        if (dto.isFeatured !== undefined) data.isFeatured = dto.isFeatured;
        if (dto.venueId !== undefined) data.venueId = dto.venueId;
        if (dto.titleKz !== undefined) data.titleKz = dto.titleKz;
        if (dto.titleEn !== undefined) data.titleEn = dto.titleEn;
        if (dto.descriptionKz !== undefined) data.descriptionKz = dto.descriptionKz;
        if (dto.descriptionEn !== undefined) data.descriptionEn = dto.descriptionEn;

        const updated = await this.prisma.event.update({
            where: { id },
            data,
        });

        // Initialize event_seats if venue was just linked
        if (dto.venueId) {
            await this.venuesService.initializeEventSeats(id, dto.venueId);
        }

        this.logger.log(`Event updated: ${id}`);

        // Notify buyers if date or venue changed (best-effort)
        const dateChanged = dto.startAt !== undefined;
        const venueChanged = dto.venue !== undefined;
        if (dateChanged || venueChanged) {
            this.notifyBuyersOfChange(id, event, dto).catch((err: unknown) =>
                this.logger.error(`Failed to send event-changed emails: ${err}`),
            );
        }

        return updated;
    }

    /**
     * Activate an event (draft → active).
     */
    async activate(id: string, organizerId: string) {
        const event = await this.findOne(id, organizerId);

        if (event.status !== EventStatus.DRAFT) {
            throw new ConflictException(
                `Cannot activate event with status "${event.status}". Only draft events can be activated.`,
            );
        }

        const updated = await this.prisma.event.update({
            where: { id },
            data: { status: EventStatus.ACTIVE },
        });

        this.logger.log(`Event activated: ${id}`);
        return updated;
    }

    /**
     * Complete an event (active → completed).
     */
    async complete(id: string, organizerId: string) {
        const event = await this.findOne(id, organizerId);

        if (event.status !== EventStatus.ACTIVE) {
            throw new ConflictException(
                `Cannot complete event with status "${event.status}". Only active events can be completed.`,
            );
        }

        const updated = await this.prisma.event.update({
            where: { id },
            data: { status: EventStatus.COMPLETED },
        });

        this.logger.log(`Event completed: ${id}`);
        return updated;
    }

    /**
     * Cancel an event (draft/active → cancelled).
     * Uses interactive transaction for atomicity: status check + update + ticket revocation.
     */
    async cancel(id: string, organizerId: string) {
        const updated = await this.prisma.$transaction(async (tx) => {
            const event = await tx.event.findUnique({
                where: { id },
                include: {
                    ticketTypes: true,
                    _count: {
                        select: { tickets: true, scanLogs: true },
                    },
                },
            });

            if (!event || (organizerId && event.organizerId !== organizerId)) {
                throw new NotFoundException('Event not found');
            }

            if (!EDITABLE_STATUSES.includes(event.status as EventStatus)) {
                throw new ConflictException(
                    `Cannot cancel event with status "${event.status}". Only draft/active events can be cancelled.`,
                );
            }

            const result = await tx.event.update({
                where: { id },
                data: { status: EventStatus.CANCELLED },
            });

            await tx.ticket.updateMany({
                where: { eventId: id, status: 'active' },
                data: { status: 'revoked' },
            });

            this.logger.log(
                `Event cancelled: ${id}. Active tickets revoked.`,
            );
            return result;
        });

        // Post-transaction: batch refund all completed orders
        try {
            const refundResult = await this.refundsService.batchRefundByEvent(id);
            this.logger.log(
                `Event ${id} batch refund: refunded=${refundResult.refunded}, failed=${refundResult.failed}, queued=${refundResult.queued}`,
            );
        } catch (err: unknown) {
            this.logger.error(
                `Batch refund failed for event ${id}: ${err instanceof Error ? err.message : String(err)}`,
            );
        }

        // Auto-fail any pending/approved settlement (A3)
        try {
            await this.settlementsService.failOnEventCancel(id);
        } catch (err: unknown) {
            this.logger.error(
                `Settlement auto-fail failed for event ${id}: ${err instanceof Error ? err.message : String(err)}`,
            );
        }

        // Notify all buyers about cancellation (best-effort)
        this.notifyBuyersOfCancellation(id, updated).catch((err: unknown) =>
            this.logger.error(`Failed to send event-cancelled emails: ${err}`),
        );

        return updated;
    }

    // ──────────────────────────────────────────────────────────
    // PUBLIC ENDPOINTS (no auth)
    // ──────────────────────────────────────────────────────────

    /**
     * Public catalog: active events with startAt in the future.
     * Supports category, city, search, and sorting.
     */
    async findAllPublic(query: QueryPublicEventsDto, lang?: string) {
        const page = Math.max(1, Number.parseInt(query.page ?? '1', 10) || 1);
        const limit = Math.min(
            50,
            Math.max(1, Number.parseInt(query.limit ?? '12', 10) || 12),
        );
        const skip = (page - 1) * limit;

        const where: Record<string, unknown> = {
            status: EventStatus.ACTIVE,
            startAt: { gt: new Date() },
        };

        if (query.category) {
            where.category = query.category;
        }
        if (query.city) {
            where.city = query.city;
        }
        if (query.search) {
            where.title = { contains: query.search, mode: 'insensitive' };
        }

        const orderBy =
            query.sort === 'title'
                ? { title: 'asc' as const }
                : { startAt: 'asc' as const };

        const [events, total] = await Promise.all([
            this.prisma.event.findMany({
                where,
                skip,
                take: limit,
                orderBy,
                select: PUBLIC_EVENT_SELECT,
            }),
            this.prisma.event.count({ where }),
        ]);

        return {
            items: events.map(e => toPublicEventDto(e, lang)),
            total,
            page,
            totalPages: Math.ceil(total / limit),
        };
    }

    /**
     * Featured events: active, future, isFeatured=true, max 5.
     */
    async findFeatured(lang?: string) {
        const events = await this.prisma.event.findMany({
            where: {
                status: EventStatus.ACTIVE,
                startAt: { gt: new Date() },
                isFeatured: true,
            },
            take: 5,
            orderBy: { startAt: 'asc' },
            select: PUBLIC_EVENT_SELECT,
        });

        return events.map(e => toPublicEventDto(e, lang));
    }

    /**
     * Get event by slug: full detail with ticketTypes + organizer display name.
     * Throws 404 if not found or not active.
     */
    async findBySlug(slug: string, lang?: string) {
        const event = await this.prisma.event.findUnique({
            where: { slug },
            select: {
                ...PUBLIC_EVENT_SELECT,
                description: true,
                descriptionKz: true,
                descriptionEn: true,
                ogImageUrl: true,
                status: true,
                organizer: {
                    select: { displayName: true },
                },
            },
        });

        if (!event) {
            throw new NotFoundException('Event not found');
        }

        if (event.status !== EventStatus.ACTIVE) {
            throw new NotFoundException('Event is not currently available');
        }

        return toPublicEventDetailDto({
            ...event,
            organizer: event.organizer ?? { displayName: null },
        }, lang);
    }

    // ──────────────────────────────────────────────────────────
    // PRIVATE: Email Notifications
    // ──────────────────────────────────────────────────────────

    /**
     * Notify all buyers about event changes (date/venue).
     * Best-effort: errors are logged, never thrown.
     */
    private async notifyBuyersOfChange(
        eventId: string,
        oldEvent: Record<string, unknown>,
        dto: UpdateEventDto,
    ) {
        const orders = await this.prisma.order.findMany({
            where: { eventId, status: 'completed', buyerEmail: { not: null } },
            select: { buyerEmail: true },
            distinct: ['buyerEmail'],
        });

        const asStr = (v: unknown): string =>
            typeof v === 'string' ? v : '';

        const formatDate = (d: unknown) =>
            d ? new Date(d as string).toLocaleDateString('ru-RU', {
                day: 'numeric', month: 'long', year: 'numeric',
            }) : undefined;

        // C2 fix: parallel send via Promise.allSettled
        const results = await Promise.allSettled(
            orders
                .filter(o => o.buyerEmail)
                .map(o => this.mailService.sendEventChanged({
                    to: o.buyerEmail!,
                    eventTitle: asStr(oldEvent.title),
                    oldDate: dto.startAt === undefined ? undefined : formatDate(oldEvent.startAt),
                    newDate: dto.startAt === undefined ? undefined : formatDate(dto.startAt),
                    oldVenue: dto.venue === undefined ? undefined : asStr(oldEvent.venue),
                    newVenue: dto.venue,
                })),
        );

        const sent = results.filter(r => r.status === 'fulfilled').length;
        this.logger.log(`Event ${eventId}: sent ${sent}/${orders.length} event-changed email(s)`);
    }

    /**
     * Notify all buyers about event cancellation.
     * Best-effort: errors are logged, never thrown.
     */
    private async notifyBuyersOfCancellation(
        eventId: string,
        event: Record<string, unknown>,
    ) {
        const orders = await this.prisma.order.findMany({
            where: { eventId, buyerEmail: { not: null } },
            select: { buyerEmail: true },
            distinct: ['buyerEmail'],
        });

        const asStr = (v: unknown): string =>
            typeof v === 'string' ? v : '';

        const eventDate = event.startAt
            ? new Date(event.startAt as string).toLocaleDateString('ru-RU', {
                  day: 'numeric', month: 'long', year: 'numeric',
              })
            : 'Дата уточняется';

        // C2 fix: parallel send via Promise.allSettled
        const results = await Promise.allSettled(
            orders
                .filter(o => o.buyerEmail)
                .map(o => this.mailService.sendEventCancelled({
                    to: o.buyerEmail!,
                    eventTitle: asStr(event.title),
                    eventDate,
                    venue: asStr(event.venue) || 'Площадка уточняется',
                })),
        );

        const sent = results.filter(r => r.status === 'fulfilled').length;
        this.logger.log(`Event ${eventId}: sent ${sent}/${orders.length} event-cancelled email(s)`);
    }
}
