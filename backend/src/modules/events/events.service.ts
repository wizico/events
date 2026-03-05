import {
    Injectable,
    Inject,
    Logger,
    NotFoundException,
    ConflictException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { QueryEventsDto } from './dto/query-events.dto';
import { EventStatus, EDITABLE_STATUSES } from './enums';
import nacl from 'tweetnacl';
import bs58 from 'bs58';

@Injectable()
export class EventsService {
    private readonly logger = new Logger(EventsService.name);

    constructor(
        @Inject(PrismaService) private readonly prisma: PrismaService,
        @Inject(ConfigService) private readonly configService: ConfigService,
    ) { }

    /**
     * Create a new event.
     * Derives gatePubkey from GATE_AUTHORITY_PRIVATE_KEY so that
     * QR signing (TicketsService) and verification (VerifyService)
     * use the same keypair.
     */
    async create(organizerId: string, dto: CreateEventDto) {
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

        const event = await this.prisma.event.create({
            data: {
                title: dto.title,
                description: dto.description,
                venue: dto.venue,
                startAt: new Date(dto.startAt),
                endAt: dto.endAt ? new Date(dto.endAt) : undefined,
                imageUrl: dto.imageUrl,
                thumbnailUrl: dto.thumbnailUrl,
                ogImageUrl: dto.ogImageUrl,
                network: dto.network ?? 'devnet',
                organizerId,
                gatePubkey,
                status: EventStatus.DRAFT,
            },
        });

        this.logger.log(
            `Event created: ${event.id} by organizer ${organizerId}`,
        );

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
        const page = Math.max(1, parseInt(query.page ?? '1', 10) || 1);
        const limit = Math.min(
            100,
            Math.max(1, parseInt(query.limit ?? '20', 10) || 20),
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
            events: events.map((e) => ({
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
        if (dto.title !== undefined) data.title = dto.title;
        if (dto.description !== undefined) data.description = dto.description;
        if (dto.venue !== undefined) data.venue = dto.venue;
        if (dto.startAt !== undefined) data.startAt = new Date(dto.startAt);
        if (dto.endAt !== undefined) data.endAt = new Date(dto.endAt);
        if (dto.imageUrl !== undefined) data.imageUrl = dto.imageUrl;
        if (dto.thumbnailUrl !== undefined) data.thumbnailUrl = dto.thumbnailUrl;
        if (dto.ogImageUrl !== undefined) data.ogImageUrl = dto.ogImageUrl;
        if (dto.network !== undefined) data.network = dto.network;

        const updated = await this.prisma.event.update({
            where: { id },
            data,
        });

        this.logger.log(`Event updated: ${id}`);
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
        return this.prisma.$transaction(async (tx) => {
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

            const updated = await tx.event.update({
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
            return updated;
        });
    }
}
