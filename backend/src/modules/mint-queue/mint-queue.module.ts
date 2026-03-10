import { Module, forwardRef } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { TicketsModule } from '../tickets/tickets.module';
import { OrdersModule } from '../orders/orders.module';
import { MintQueueService } from './mint-queue.service';
import { MintProcessor } from './mint.processor';
import { MintRecoveryCron } from './mint-recovery.cron';

@Module({
    imports: [
        ConfigModule,
        BullModule.registerQueue({ name: 'mint' }),
        TicketsModule,
        forwardRef(() => OrdersModule),
    ],
    providers: [MintQueueService, MintProcessor, MintRecoveryCron],
    exports: [MintQueueService],
})
export class MintQueueModule { }
