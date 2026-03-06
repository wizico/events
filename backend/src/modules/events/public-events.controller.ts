import {
    Controller,
    Get,
    Param,
    Query,
    Header,
    UseGuards,
    Inject,
} from '@nestjs/common';
import { ThrottlerGuard, Throttle } from '@nestjs/throttler';
import { EventsService } from './events.service';
import { QueryPublicEventsDto } from './dto';

/**
 * Public events controller — NO JWT authentication required.
 *
 * Serves the public event catalog for the frontend:
 * - GET /events/public          — paginated catalog with filters
 * - GET /events/public/featured — featured events (max 5)
 * - GET /events/public/:slug    — event detail by slug
 */
@Controller('events/public')
export class PublicEventsController {
    constructor(
        @Inject(EventsService) private readonly eventsService: EventsService,
    ) { }

    @Get()
    @UseGuards(ThrottlerGuard)
    @Throttle({ default: { ttl: 60000, limit: 60 } })
    @Header('Cache-Control', 's-maxage=10, stale-while-revalidate=30')
    findAll(@Query() query: QueryPublicEventsDto) {
        return this.eventsService.findAllPublic(query);
    }

    @Get('featured')
    @UseGuards(ThrottlerGuard)
    @Throttle({ default: { ttl: 60000, limit: 60 } })
    @Header('Cache-Control', 's-maxage=10, stale-while-revalidate=30')
    findFeatured() {
        return this.eventsService.findFeatured();
    }

    @Get(':slug')
    @UseGuards(ThrottlerGuard)
    @Throttle({ default: { ttl: 60000, limit: 120 } })
    @Header('Cache-Control', 's-maxage=5, stale-while-revalidate=30')
    findBySlug(@Param('slug') slug: string) {
        return this.eventsService.findBySlug(slug);
    }
}
