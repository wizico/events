import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class EventsService {
    private readonly logger = new Logger(EventsService.name);

    constructor(private readonly prisma: PrismaService) { }

    // TODO: Implement CRUD for events
    // POST /events — create event
    // GET /events — list events (filtered by organizer, status, paginated)
    // GET /events/:id — get event details
    // PATCH /events/:id — update event (draft/active only)
    // POST /events/:id/activate — draft → active
    // POST /events/:id/complete — active → completed (expire tickets)
    // POST /events/:id/cancel — active → cancelled (revoke tickets)
}
