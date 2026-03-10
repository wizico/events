import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from '../auth/auth.module';
import { VenuesModule } from '../venues/venues.module';
import { RefundsModule } from '../refunds/refunds.module';
import { SettlementsModule } from '../settlements/settlements.module';
import { RolesGuard } from '../../common/guards/roles.guard';
import { EventsController } from './events.controller';
import { PublicEventsController } from './public-events.controller';
import { TicketTypesController } from './ticket-types.controller';
import { EventsService } from './events.service';
import { TicketTypesService } from './ticket-types.service';

@Module({
    imports: [
        AuthModule,
        VenuesModule,
        RefundsModule,
        SettlementsModule,
        ThrottlerModule.forRoot([{
            ttl: 60000,   // 1 minute window
            limit: 120,   // default: 120 req/min per IP
        }]),
    ],
    controllers: [PublicEventsController, EventsController, TicketTypesController],
    providers: [EventsService, TicketTypesService, RolesGuard],
    exports: [EventsService, TicketTypesService],
})
export class EventsModule { }

