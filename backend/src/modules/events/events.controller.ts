import {
    Controller,
    Get,
    Post,
    Patch,
    Param,
    Body,
    Query,
    UseGuards,
    ParseUUIDPipe,
    HttpCode,
    HttpStatus,
    Inject,
} from '@nestjs/common';
import { EventsService } from './events.service';
import { CreateEventDto, UpdateEventDto, QueryEventsDto } from './dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';

@Controller('events')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EventsController {
    constructor(@Inject(EventsService) private readonly eventsService: EventsService) { }

    @Post()
    @Roles('organizer', 'admin')
    create(
        @CurrentUser() user: JwtPayload,
        @Body() dto: CreateEventDto,
    ) {
        return this.eventsService.create(user.organizerId, dto, user.userId);
    }

    @Get()
    @Roles('organizer', 'admin', 'scanner')
    findAll(
        @CurrentUser() user: JwtPayload,
        @Query() query: QueryEventsDto,
    ) {
        // Scanner gets filtered by organizerId from JWT (same as organizer)
        return this.eventsService.findAll(user.organizerId, query);
    }

    @Get(':id')
    @Roles('organizer', 'admin', 'scanner')
    findOne(
        @CurrentUser() user: JwtPayload,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.eventsService.findOne(id, user.organizerId);
    }

    @Patch(':id')
    @Roles('organizer', 'admin')
    update(
        @CurrentUser() user: JwtPayload,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateEventDto,
    ) {
        return this.eventsService.update(id, user.organizerId, dto);
    }

    @Post(':id/activate')
    @HttpCode(HttpStatus.OK)
    @Roles('organizer', 'admin')
    activate(
        @CurrentUser() user: JwtPayload,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.eventsService.activate(id, user.organizerId);
    }

    @Post(':id/complete')
    @HttpCode(HttpStatus.OK)
    @Roles('organizer', 'admin')
    complete(
        @CurrentUser() user: JwtPayload,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.eventsService.complete(id, user.organizerId);
    }

    @Post(':id/cancel')
    @HttpCode(HttpStatus.OK)
    @Roles('organizer', 'admin')
    cancel(
        @CurrentUser() user: JwtPayload,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.eventsService.cancel(id, user.organizerId);
    }
}
