import { Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { VenuesModule } from '../venues/venues.module';
import { MintQueueModule } from '../mint-queue/mint-queue.module';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
    imports: [
        VenuesModule,
        AuthModule,
        forwardRef(() => MintQueueModule),
    ],
    controllers: [OrdersController],
    providers: [
        OrdersService,
    ],
    exports: [OrdersService],
})
export class OrdersModule { }
