import { Injectable, Inject, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class MarketplaceService {
    private readonly logger = new Logger(MarketplaceService.name);

    constructor(@Inject(PrismaService) private readonly prisma: PrismaService) { }

    // TODO: Implement secondary market
    // POST /marketplace/listings — create listing (sell ticket)
    // GET /marketplace/events/:eventId/listings — available listings
    // POST /marketplace/listings/:id/buy — buy from secondary market
    // DELETE /marketplace/listings/:id — cancel listing
}
