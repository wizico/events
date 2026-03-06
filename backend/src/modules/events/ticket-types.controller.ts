import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Param,
    Body,
    Inject,
    UseGuards,
    ParseUUIDPipe,
} from '@nestjs/common';
import { TicketTypesService } from './ticket-types.service';
import { CreateTicketTypeDto, UpdateTicketTypeDto } from './dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';

@Controller('events/:eventId/ticket-types')
@UseGuards(JwtAuthGuard)
export class TicketTypesController {
    constructor(@Inject(TicketTypesService) private readonly ticketTypesService: TicketTypesService) { }

    @Post()
    create(
        @CurrentUser() user: JwtPayload,
        @Param('eventId', ParseUUIDPipe) eventId: string,
        @Body() dto: CreateTicketTypeDto,
    ) {
        return this.ticketTypesService.create(eventId, user.organizerId, dto);
    }

    @Get('venue-sections')
    getVenueSections(
        @Param('eventId', ParseUUIDPipe) eventId: string,
    ) {
        return this.ticketTypesService.getVenueSectionsForEvent(eventId);
    }

    @Get()
    findAll(
        @CurrentUser() user: JwtPayload,
        @Param('eventId', ParseUUIDPipe) eventId: string,
    ) {
        return this.ticketTypesService.findAll(eventId, user.organizerId);
    }

    @Get(':id')
    findOne(
        @CurrentUser() user: JwtPayload,
        @Param('eventId', ParseUUIDPipe) eventId: string,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.ticketTypesService.findOne(id, eventId, user.organizerId);
    }

    @Patch(':id')
    update(
        @CurrentUser() user: JwtPayload,
        @Param('eventId', ParseUUIDPipe) eventId: string,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateTicketTypeDto,
    ) {
        return this.ticketTypesService.update(
            id,
            eventId,
            user.organizerId,
            dto,
        );
    }

    @Delete(':id')
    remove(
        @CurrentUser() user: JwtPayload,
        @Param('eventId', ParseUUIDPipe) eventId: string,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.ticketTypesService.remove(id, eventId, user.organizerId);
    }
}
