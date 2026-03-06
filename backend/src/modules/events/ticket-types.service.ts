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
import { CreateTicketTypeDto, PriceZoneSelectorDto } from './dto/create-ticket-type.dto';
import { UpdateTicketTypeDto } from './dto/update-ticket-type.dto';
import { EventStatus, EDITABLE_STATUSES } from './enums';

interface LayoutSection {
    id: string;
    name: string;
    type?: string;
    color?: string;
    capacity?: number;
}

/** Normalized zone selector (sectionIds converted to zones) */
interface ZoneSelector {
    sectionId: string;
    rowFrom?: string | null;
    rowTo?: string | null;
    seatFrom?: number | null;
    seatTo?: number | null;
}

/** Zone data returned to client */
export interface ZoneResponse {
    sectionId: string;
    rowFrom?: string | null;
    rowTo?: string | null;
    seatFrom?: number | null;
    seatTo?: number | null;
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
     * Normalize DTO input: accepts either `sectionIds[]` (backward compat)
     * or `zones[]` (granular selectors). Returns unified ZoneSelector[].
     */
    private normalizeZones(dto: CreateTicketTypeDto | UpdateTicketTypeDto): ZoneSelector[] | undefined {
        // Granular zones take priority over sectionIds
        if (dto.zones?.length) {
            return dto.zones.map(z => ({
                sectionId: z.sectionId,
                rowFrom: z.rowFrom ?? null,
                rowTo: z.rowTo ?? null,
                seatFrom: z.seatFrom ?? null,
                seatTo: z.seatTo ?? null,
            }));
        }

        // Backward compat: sectionIds → whole-section zones
        if (dto.sectionIds?.length) {
            return dto.sectionIds.map(sid => ({
                sectionId: sid,
                rowFrom: null,
                rowTo: null,
                seatFrom: null,
                seatTo: null,
            }));
        }

        // Explicit empty array = clear all
        if (dto.zones !== undefined || dto.sectionIds !== undefined) {
            return [];
        }

        return undefined; // not provided
    }

    /**
     * Validate that all zone sectionIds exist in the venue layout.
     */
    private validateZones(zones: ZoneSelector[], layoutSections: LayoutSection[]): void {
        const validIds = new Set(layoutSections.map(s => s.id));
        const invalid = zones
            .map(z => z.sectionId)
            .filter(id => !validIds.has(id));
        const uniqueInvalid = [...new Set(invalid)];
        if (uniqueInvalid.length > 0) {
            throw new BadRequestException(
                `Invalid section IDs: ${uniqueInvalid.join(', ')}. ` +
                `Valid sections: ${[...validIds].join(', ')}`,
            );
        }

        // Validate row/seat range logic
        for (const z of zones) {
            if (z.seatFrom != null && z.seatTo != null && z.seatFrom > z.seatTo) {
                throw new BadRequestException(
                    `Invalid seat range in section "${z.sectionId}": seatFrom (${z.seatFrom}) > seatTo (${z.seatTo})`,
                );
            }
        }
    }

    /**
     * Format zone for API response.
     */
    private formatZone(m: {
        sectionId: string;
        rowFrom: string | null;
        rowTo: string | null;
        seatFrom: number | null;
        seatTo: number | null;
    }): ZoneResponse {
        return {
            sectionId: m.sectionId,
            ...(m.rowFrom != null && { rowFrom: m.rowFrom }),
            ...(m.rowTo != null && { rowTo: m.rowTo }),
            ...(m.seatFrom != null && { seatFrom: m.seatFrom }),
            ...(m.seatTo != null && { seatTo: m.seatTo }),
        };
    }

    /**
     * Build a human-readable zone label.
     */
    private zoneLabel(z: ZoneResponse, sections: LayoutSection[]): string {
        const sec = sections.find(s => s.id === z.sectionId);
        const name = sec?.name ?? z.sectionId;
        if (z.rowFrom != null && z.seatFrom != null) {
            return `${name} ряд ${z.rowFrom} места ${z.seatFrom}-${z.seatTo}`;
        }
        if (z.rowFrom != null) {
            return z.rowFrom === z.rowTo
                ? `${name} ряд ${z.rowFrom}`
                : `${name} ряды ${z.rowFrom}-${z.rowTo}`;
        }
        return name;
    }

    // ──────────────────────────────────────────────────────────
    // VENUE SECTIONS (for admin UI)
    // ──────────────────────────────────────────────────────────

    /**
     * Get sections from the event's linked venue, enriched with
     * already-mapped ticket type info (including zone details).
     */
    async getVenueSectionsForEvent(eventId: string, organizerId?: string) {
        if (organizerId) {
            await this.eventsService.findOne(eventId, organizerId);
        }

        const venueInfo = await this.getVenueSections(eventId);
        if (!venueInfo) {
            return { venueId: null, sections: [] };
        }

        // Get existing mappings for this event's ticket types (scoped query — fix C2)
        const mappings = await this.prisma.ticketTypeSectionMap.findMany({
            where: {
                venueId: venueInfo.venueId,
                ticketType: { eventId },
            },
            include: {
                ticketType: {
                    select: { id: true, name: true },
                },
            },
        });

        const sectionToZones = new Map<string, {
            ticketTypeId: string;
            ticketTypeName: string;
            zone: ZoneResponse;
            label: string;
        }[]>();

        for (const m of mappings) {
            const zone = this.formatZone(m);
            const arr = sectionToZones.get(m.sectionId) ?? [];
            arr.push({
                ticketTypeId: m.ticketType.id,
                ticketTypeName: m.ticketType.name,
                zone,
                label: this.zoneLabel(zone, venueInfo.sections),
            });
            sectionToZones.set(m.sectionId, arr);
        }

        return {
            venueId: venueInfo.venueId,
            sections: venueInfo.sections.map(s => ({
                id: s.id,
                name: s.name,
                type: s.type,
                color: s.color,
                capacity: s.capacity,
                mappedTicketTypes: (sectionToZones.get(s.id) ?? []).map(z => ({
                    id: z.ticketTypeId,
                    name: z.ticketTypeName,
                    zone: z.zone,
                    label: z.label,
                })),
            })),
        };
    }

    // ──────────────────────────────────────────────────────────
    // CRUD
    // ──────────────────────────────────────────────────────────

    /**
     * Create a ticket type with optional price zone selectors.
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

        const zones = this.normalizeZones(dto);
        let venueId: string | null = null;

        if (zones?.length) {
            const venueInfo = await this.getVenueSections(eventId);
            if (!venueInfo) {
                throw new BadRequestException(
                    'Cannot map zones: event has no linked venue',
                );
            }
            this.validateZones(zones, venueInfo.sections);
            venueId = venueInfo.venueId;
        }

        // Single transaction: create ticket type + zone selectors (fix C1)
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

            if (zones?.length && venueId) {
                await Promise.all(
                    zones.map(z =>
                        tx.ticketTypeSectionMap.create({
                            data: {
                                ticketTypeId: tt.id,
                                venueId: venueId!,
                                sectionId: z.sectionId,
                                rowFrom: z.rowFrom,
                                rowTo: z.rowTo,
                                seatFrom: z.seatFrom,
                                seatTo: z.seatTo,
                            },
                        }),
                    ),
                );
            }

            return tt;
        });

        this.logger.log(
            `Ticket type created: ${ticketType.id} for event ${eventId}` +
            (zones?.length ? ` (${zones.length} zone selectors)` : ''),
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
            zones: (zones ?? []).map(z => this.formatZone(z as any)),
        };
    }

    /**
     * List all ticket types with their zone selectors.
     */
    async findAll(eventId: string, organizerId: string) {
        await this.eventsService.findOne(eventId, organizerId);

        const ticketTypes = await this.prisma.ticketType.findMany({
            where: { eventId },
            orderBy: { createdAt: 'asc' },
            include: {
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
        });

        return ticketTypes.map(tt => ({
            ...tt,
            zones: tt.sectionMappings.map(m => this.formatZone(m)),
            sectionMappings: undefined,
        }));
    }

    /**
     * Get a single ticket type with zone selectors.
     */
    async findOne(id: string, eventId: string, organizerId: string) {
        await this.eventsService.findOne(eventId, organizerId);

        const ticketType = await this.prisma.ticketType.findFirst({
            where: { id, eventId },
            include: {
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
        });

        if (!ticketType) {
            throw new NotFoundException('Ticket type not found');
        }

        return {
            ...ticketType,
            zones: ticketType.sectionMappings.map(m => this.formatZone(m)),
            sectionMappings: undefined,
        };
    }

    /**
     * Update a ticket type. Replaces zone selectors if provided.
     * Both `zones[]` and `sectionIds[]` are accepted (fix C1: single tx).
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

        const existing = await this.prisma.ticketType.findFirst({
            where: { id, eventId },
        });

        if (!existing) {
            throw new NotFoundException('Ticket type not found');
        }

        const zones = this.normalizeZones(dto);
        let venueId: string | null = null;

        if (zones !== undefined && zones.length > 0) {
            const venueInfo = await this.getVenueSections(eventId);
            if (!venueInfo) {
                throw new BadRequestException(
                    'Cannot map zones: event has no linked venue',
                );
            }
            this.validateZones(zones, venueInfo.sections);
            venueId = venueInfo.venueId;
        }

        // Build update data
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

        // Single transaction: update ticket type + replace zones (fix C1)
        const updated = await this.prisma.$transaction(async (tx) => {
            if (zones !== undefined) {
                // Delete old mappings
                await tx.ticketTypeSectionMap.deleteMany({
                    where: { ticketTypeId: id },
                });

                // Create new zone selectors
                if (zones.length > 0 && venueId) {
                    await Promise.all(
                        zones.map(z =>
                            tx.ticketTypeSectionMap.create({
                                data: {
                                    ticketTypeId: id,
                                    venueId: venueId!,
                                    sectionId: z.sectionId,
                                    rowFrom: z.rowFrom,
                                    rowTo: z.rowTo,
                                    seatFrom: z.seatFrom,
                                    seatTo: z.seatTo,
                                },
                            }),
                        ),
                    );
                }
            }

            return tx.ticketType.update({
                where: { id },
                data,
                include: {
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
            });
        });

        this.logger.log(`Ticket type updated: ${id}`);

        return {
            ...updated,
            zones: updated.sectionMappings.map(m => this.formatZone(m)),
            sectionMappings: undefined,
        };
    }

    /**
     * Delete a ticket type. Only for draft events and if no tickets minted.
     * Zone selectors cascade-deleted via Prisma.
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

        return { deleted: true, id };
    }
}
