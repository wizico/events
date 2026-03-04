import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EventsController } from './events.controller';
import { TicketTypesController } from './ticket-types.controller';
import { EventsService } from './events.service';
import { TicketTypesService } from './ticket-types.service';

@Module({
    imports: [AuthModule],
    controllers: [EventsController, TicketTypesController],
    providers: [EventsService, TicketTypesService],
    exports: [EventsService, TicketTypesService],
})
export class EventsModule { }
