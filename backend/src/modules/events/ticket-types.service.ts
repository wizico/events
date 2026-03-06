import {
    Injectable,
    Inject,
    Logger,
    NotFoundException,
    ConflictException,
    BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EventsService } from './events.service';
import { CreateTicketTypeDto } from './dto/create-ticket-type.dto';
import { UpdateTicketTypeDto } from './dto/update-ticket-type.dto';
import { EventStatus, EDITABLE_STATUSES } from './enums';

interface LayoutSection {
    id: string;
    name: string;
    type?: string;
    color?: string;
    capacity?: number;
}

@Injectable()
export class TicketTypesService {
    private readonly logger = new Logger(TicketTypesService.name);

    constructor(
        @Inject(PrismaService) private readonly prisma: PrismaService,
        @Inject(EventsService) private readonly eventsService: EventsService,
    ) { }

    // ──────────────────────────────────────────────────────────
    // HELPERS
    // ──────────────────────────────────────────────────────────

    /**
     * Extract sections from venue layout JSON.
     * Returns empty array if event has no venue.
     */
    private async getVenueSections(eventId: string): Promise<{ venueId: string; sections: LayoutSection[] } | null> {
        const event = await this.prisma.event.findUnique({
            where: { id: eventId },
            select: { venueId: true },
        });

        if (!event?.venueId) return null;

        const venue = await this.prisma.venue.findUnique({
            where: { id: event.venueId },
            select: { id: true, layout: true },
        });

        if (!venue) return null;

        const layout = venue.layout as { sections?: LayoutSection[] } | null;
        return {
            venueId: venue.id,
            sections: layout?.sections ?? [],
        };
    }

    /**
     * Validate sectionIds against venue layout (fix C3).
     * Throws BadRequestException if any sectionId doesn't exist in the venue.
     */
    private validateSectionIds(sectionIds: string[], layoutSections: LayoutSection[]): void {
        const validIds = new Set(layoutSections.map(s => s.id));
        const invalid = sectionIds.filter(id => !validIds.has(id));
        if (invalid.length > 0) {
            throw new BadRequestException(
                `Invalid section IDs: ${invalid.join(', ')}. ` +
                `Valid sections: ${[...validIds].join(', ')}`,
            );
        }
    }

    /**
     * Replace section mappings for a ticket type (delete old + insert new).
     */
    private async replaceSectionMappings(
        ticketTypeId: string,
        venueId: string,
        sectionIds: string[],
    ): Promise<void> {
        await this.prisma.$transaction([
            this.prisma.ticketTypeSectionMap.deleteMany({
                where: { ticketTypeId },
            }),
            ...sectionIds.map(sectionId =>
                this.prisma.ticketTypeSectionMap.create({
                    data: { ticketTypeId, sectionId, venueId },
                }),
            ),
        ]);
    }

    // ──────────────────────────────────────────────────────────
    // VENUE SECTIONS (for admin UI)
    // ──────────────────────────────────────────────────────────

    /**
     * Get sections from the event's linked venue, enriched with
     * already-mapped ticket type info.
     */
    async getVenueSectionsForEvent(eventId: string) {
        const venueInfo = await this.getVenueSections(eventId);
        if (!venueInfo) {
            return { venueId: null, sections: [] };
        }

        // Get existing mappings for this event's ticket types
        const mappings = await this.prisma.ticketTypeSectionMap.findMany({
            where: { venueId: venueInfo.venueId },
            include: {
                ticketType: {
                    select: { id: true, name: true, eventId: true },
                },
            },
        });

        // Filter to only this event's mappings
        const eventMappings = mappings.filter(m => m.ticketType.eventId === eventId);
        const sectionToTicketTypes = new Map<string, { id: string; name: string }[]>();
        for (const m of eventMappings) {
            const arr = sectionToTicketTypes.get(m.sectionId) ?? [];
            arr.push({ id: m.ticketType.id, name: m.ticketType.name });
            sectionToTicketTypes.set(m.sectionId, arr);
        }

        return {
            venueId: venueInfo.venueId,
            sections: venueInfo.sections.map(s => ({
                id: s.id,
                name: s.name,
                type: s.type,
                color: s.color,
                capacity: s.capacity,
                mappedTicketTypes: sectionToTicketTypes.get(s.id) ?? [],
            })),
        };
    }

    // ──────────────────────────────────────────────────────────
    // CRUD
    // ──────────────────────────────────────────────────────────

    /**
     * Create a ticket type for an event.
     * Optionally maps to venue sections via sectionIds[].
     */
    async create(
        eventId: string,
        organizerId: string,
        dto: CreateTicketTypeDto,
    ) {
        const event = await this.eventsService.findOne(eventId, organizerId);

        if (!EDITABLE_STATUSES.includes(event.status as EventStatus)) {
            throw new ConflictException(
                `Cannot modify ticket types for event with status "${event.status}"`,
            );
        }

        // Validate sectionIds if provided
        let venueId: string | null = null;
        if (dto.sectionIds?.length) {
            const venueInfo = await this.getVenueSections(eventId);
            if (!venueInfo) {
                throw new BadRequestException(
                    'Cannot map sections: event has no linked venue',
                );
            }
            this.validateSectionIds(dto.sectionIds, venueInfo.sections);
            venueId = venueInfo.venueId;
        }

        // Create ticket type + section mappings in transaction
        const ticketType = await this.prisma.$transaction(async (tx) => {
            const tt = await tx.ticketType.create({
                data: {
                    eventId,
                    name: dto.name,
                    description: dto.description,
                    priceSol: dto.priceSol,
                    priceFiat: dto.priceFiat,
                    currency: dto.currency ?? 'KZT',
                    maxSupply: dto.maxSupply,
                    maxEntries: dto.maxEntries ?? 1,
                    transferable: dto.transferable ?? false,
                    metadataUri: dto.metadataUri,
                },
            });

            if (dto.sectionIds?.length && venueId) {
                await Promise.all(
                    dto.sectionIds.map(sectionId =>
                        tx.ticketTypeSectionMap.create({
                            data: {
                                ticketTypeId: tt.id,
                                sectionId,
                                venueId: venueId!,
                            },
                        }),
                    ),
                );
            }

            return tt;
        });

        this.logger.log(
            `Ticket type created: ${ticketType.id} for event ${eventId}` +
            (dto.sectionIds?.length ? ` (sections: ${dto.sectionIds.join(', ')})` : ''),
        );

        return {
            id: ticketType.id,
            eventId: ticketType.eventId,
            name: ticketType.name,
            priceSol: ticketType.priceSol,
            priceFiat: ticketType.priceFiat,
            maxSupply: ticketType.maxSupply,
            mintedCount: ticketType.mintedCount,
            createdAt: ticketType.createdAt,
            sectionIds: dto.sectionIds ?? [],
        };
    }

    /**
     * List all ticket types for an event, including section mappings.
     */
    async findAll(eventId: string, organizerId: string) {
        await this.eventsService.findOne(eventId, organizerId);

        const ticketTypes = await this.prisma.ticketType.findMany({
            where: { eventId },
            orderBy: { createdAt: 'asc' },
            include: {
                sectionMappings: {
                    select: { sectionId: true },
                },
            },
        });

        return ticketTypes.map(tt => ({
            ...tt,
            sectionIds: tt.sectionMappings.map(m => m.sectionId),
            sectionMappings: undefined,
        }));
    }

    /**
     * Get a single ticket type with section mappings.
     */
    async findOne(id: string, eventId: string, organizerId: string) {
        await this.eventsService.findOne(eventId, organizerId);

        const ticketType = await this.prisma.ticketType.findFirst({
            where: { id, eventId },
            include: {
                sectionMappings: {
                    select: { sectionId: true },
                },
            },
        });

        if (!ticketType) {
            throw new NotFoundException('Ticket type not found');
        }

        return {
            ...ticketType,
            sectionIds: ticketType.sectionMappings.map(m => m.sectionId),
            sectionMappings: undefined,
        };
    }

    /**
     * Update a ticket type. Replaces section mappings if sectionIds provided.
     */
    async update(
        id: string,
        eventId: string,
        organizerId: string,
        dto: UpdateTicketTypeDto,
    ) {
        const event = await this.eventsService.findOne(eventId, organizerId);

        if (!EDITABLE_STATUSES.includes(event.status as EventStatus)) {
            throw new ConflictException(
                `Cannot modify ticket types for event with status "${event.status}"`,
            );
        }

        const ticketType = await this.prisma.ticketType.findFirst({
            where: { id, eventId },
        });

        if (!ticketType) {
            throw new NotFoundException('Ticket type not found');
        }

        // Validate + replace section mappings if provided
        if (dto.sectionIds !== undefined) {
            const venueInfo = await this.getVenueSections(eventId);
            if (dto.sectionIds.length > 0) {
                if (!venueInfo) {
                    throw new BadRequestException(
                        'Cannot map sections: event has no linked venue',
                    );
                }
                this.validateSectionIds(dto.sectionIds, venueInfo.sections);
                await this.replaceSectionMappings(id, venueInfo.venueId, dto.sectionIds);
            } else {
                // Empty array = clear all mappings
                await this.prisma.ticketTypeSectionMap.deleteMany({
                    where: { ticketTypeId: id },
                });
            }
        }

        const data: Record<string, unknown> = {};
        if (dto.name !== undefined) data.name = dto.name;
        if (dto.description !== undefined) data.description = dto.description;
        if (dto.priceSol !== undefined) data.priceSol = dto.priceSol;
        if (dto.priceFiat !== undefined) data.priceFiat = dto.priceFiat;
        if (dto.currency !== undefined) data.currency = dto.currency;
        if (dto.maxSupply !== undefined) data.maxSupply = dto.maxSupply;
        if (dto.maxEntries !== undefined) data.maxEntries = dto.maxEntries;
        if (dto.transferable !== undefined) data.transferable = dto.transferable;
        if (dto.metadataUri !== undefined) data.metadataUri = dto.metadataUri;

        const updated = await this.prisma.ticketType.update({
            where: { id },
            data,
            include: {
                sectionMappings: { select: { sectionId: true } },
            },
        });

        this.logger.log(`Ticket type updated: ${id}`);

        return {
            ...updated,
            sectionIds: updated.sectionMappings.map(m => m.sectionId),
            sectionMappings: undefined,
        };
    }

    /**
     * Delete a ticket type. Only for draft events and if no tickets minted.
     * Section mappings cascade-deleted via Prisma.
     */
    async remove(id: string, eventId: string, organizerId: string) {
        const event = await this.eventsService.findOne(eventId, organizerId);

        if (event.status !== EventStatus.DRAFT) {
            throw new ConflictException(
                'Can only delete ticket types for draft events',
            );
        }

        const ticketType = await this.prisma.ticketType.findFirst({
            where: { id, eventId },
        });

        if (!ticketType) {
            throw new NotFoundException('Ticket type not found');
        }

        if (ticketType.mintedCount > 0) {
            throw new ConflictException(
                'Cannot delete ticket type with minted tickets',
            );
        }

        await this.prisma.ticketType.delete({ where: { id } });

        this.logger.log(`Ticket type deleted: ${id}`);
        return { deleted: true };
    }
}
