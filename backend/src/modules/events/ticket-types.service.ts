import {
    Injectable,
    Inject,
    Logger,
    NotFoundException,
    ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EventsService } from './events.service';
import { CreateTicketTypeDto } from './dto/create-ticket-type.dto';
import { UpdateTicketTypeDto } from './dto/update-ticket-type.dto';
import { EventStatus, EDITABLE_STATUSES } from './enums';

@Injectable()
export class TicketTypesService {
    private readonly logger = new Logger(TicketTypesService.name);

    constructor(
        @Inject(PrismaService) private readonly prisma: PrismaService,
        @Inject(EventsService) private readonly eventsService: EventsService,
    ) { }

    /**
     * Create a ticket type for an event.
     * Delegates ownership + status check to EventsService.findOne.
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

        const ticketType = await this.prisma.ticketType.create({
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

        this.logger.log(
            `Ticket type created: ${ticketType.id} for event ${eventId}`,
        );

        return {
            id: ticketType.id,
            eventId: ticketType.eventId,
            name: ticketType.name,
            priceSol: ticketType.priceSol,
            maxSupply: ticketType.maxSupply,
            mintedCount: ticketType.mintedCount,
            createdAt: ticketType.createdAt,
        };
    }

    /**
     * List all ticket types for an event.
     */
    async findAll(eventId: string, organizerId: string) {
        // Verify ownership (throws NotFoundException if not owner)
        await this.eventsService.findOne(eventId, organizerId);

        return this.prisma.ticketType.findMany({
            where: { eventId },
            orderBy: { createdAt: 'asc' },
        });
    }

    /**
     * Get a single ticket type.
     */
    async findOne(id: string, eventId: string, organizerId: string) {
        await this.eventsService.findOne(eventId, organizerId);

        const ticketType = await this.prisma.ticketType.findFirst({
            where: { id, eventId },
        });

        if (!ticketType) {
            throw new NotFoundException('Ticket type not found');
        }

        return ticketType;
    }

    /**
     * Update a ticket type. Only for draft/active events.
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
        });

        this.logger.log(`Ticket type updated: ${id}`);
        return updated;
    }

    /**
     * Delete a ticket type. Only for draft events and if no tickets minted.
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
