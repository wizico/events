import { Module } from '@nestjs/common';
import { VenuesModule } from '../venues/venues.module';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
    imports: [
        VenuesModule,
    ],
    controllers: [OrdersController],
    providers: [
        OrdersService,
    ],
    exports: [OrdersService],
})
export class OrdersModule { }
