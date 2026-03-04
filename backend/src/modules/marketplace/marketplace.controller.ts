import { Controller, Get, Post, Delete, Param, Body, Inject } from '@nestjs/common';
import { MarketplaceService } from './marketplace.service';

@Controller('marketplace')
export class MarketplaceController {
    constructor(@Inject(MarketplaceService) private readonly marketplaceService: MarketplaceService) { }

    @Post('listings')
    createListing(@Body() body: Record<string, unknown>) {
        return { id: 'placeholder', ...body };
    }

    @Get('events/:eventId/listings')
    getListings(@Param('eventId') eventId: string) {
        return { data: [], eventId };
    }

    @Post('listings/:id/buy')
    buy(
        @Param('id') id: string,
        @Body() body: Record<string, unknown>,
    ) {
        return { id, ...body };
    }

    @Delete('listings/:id')
    cancel(@Param('id') id: string) {
        return { id, status: 'cancelled' };
    }
}
