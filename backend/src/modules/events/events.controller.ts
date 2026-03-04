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
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';

@Controller('events')
@UseGuards(JwtAuthGuard)
export class EventsController {
    constructor(@Inject(EventsService) private readonly eventsService: EventsService) { }

    @Post()
    create(
        @CurrentUser() user: JwtPayload,
        @Body() dto: CreateEventDto,
    ) {
        return this.eventsService.create(user.organizerId, dto);
    }

    @Get()
    findAll(
        @CurrentUser() user: JwtPayload,
        @Query() query: QueryEventsDto,
    ) {
        return this.eventsService.findAll(user.organizerId, query);
    }

    @Get(':id')
    findOne(
        @CurrentUser() user: JwtPayload,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.eventsService.findOne(id, user.organizerId);
    }

    @Patch(':id')
    update(
        @CurrentUser() user: JwtPayload,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateEventDto,
    ) {
        return this.eventsService.update(id, user.organizerId, dto);
    }

    @Post(':id/activate')
    @HttpCode(HttpStatus.OK)
    activate(
        @CurrentUser() user: JwtPayload,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.eventsService.activate(id, user.organizerId);
    }

    @Post(':id/complete')
    @HttpCode(HttpStatus.OK)
    complete(
        @CurrentUser() user: JwtPayload,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.eventsService.complete(id, user.organizerId);
    }

    @Post(':id/cancel')
    @HttpCode(HttpStatus.OK)
    cancel(
        @CurrentUser() user: JwtPayload,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.eventsService.cancel(id, user.organizerId);
    }
}
