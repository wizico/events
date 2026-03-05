import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RolesGuard } from '../../common/guards/roles.guard';
import { EventsController } from './events.controller';
import { TicketTypesController } from './ticket-types.controller';
import { EventsService } from './events.service';
import { TicketTypesService } from './ticket-types.service';

@Module({
    imports: [AuthModule],
    controllers: [EventsController, TicketTypesController],
    providers: [EventsService, TicketTypesService, RolesGuard],
    exports: [EventsService, TicketTypesService],
})
export class EventsModule { }
