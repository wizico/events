import {
    Controller,
    Get,
    Param,
    Query,
    Header,
    Headers,
    Res,
    UseGuards,
    Inject,
} from '@nestjs/common';
import type { Response } from 'express';
import { ThrottlerGuard, Throttle } from '@nestjs/throttler';
import { EventsService } from './events.service';
import { QueryPublicEventsDto } from './dto';
import { parseLang } from '../../common/utils/i18n.util';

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
    @Header('Vary', 'Accept-Language')
    findAll(
        @Query() query: QueryPublicEventsDto,
        @Headers('accept-language') acceptLang?: string,
        @Res({ passthrough: true }) res?: Response,
    ) {
        // H3: disable CDN caching for search requests (different queries must not share cache)
        if (query.search) {
            res?.setHeader('Cache-Control', 'no-store');
        } else {
            res?.setHeader('Cache-Control', 's-maxage=10, stale-while-revalidate=30');
        }
        return this.eventsService.findAllPublic(query, parseLang(acceptLang));
    }

    @Get('featured')
    @UseGuards(ThrottlerGuard)
    @Throttle({ default: { ttl: 60000, limit: 60 } })
    @Header('Cache-Control', 's-maxage=10, stale-while-revalidate=30')
    @Header('Vary', 'Accept-Language')
    findFeatured(@Headers('accept-language') acceptLang?: string) {
        return this.eventsService.findFeatured(parseLang(acceptLang));
    }

    @Get(':slug')
    @UseGuards(ThrottlerGuard)
    @Throttle({ default: { ttl: 60000, limit: 120 } })
    @Header('Cache-Control', 's-maxage=5, stale-while-revalidate=30')
    @Header('Vary', 'Accept-Language')
    findBySlug(
        @Param('slug') slug: string,
        @Headers('accept-language') acceptLang?: string,
    ) {
        return this.eventsService.findBySlug(slug, parseLang(acceptLang));
    }
}
