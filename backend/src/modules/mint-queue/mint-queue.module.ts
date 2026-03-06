import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { TicketsModule } from '../tickets/tickets.module';
import { MintQueueService } from './mint-queue.service';
import { MintProcessor } from './mint.processor';

@Module({
    imports: [
        ConfigModule,
        BullModule.registerQueue({ name: 'mint' }),
        TicketsModule,
    ],
    providers: [MintQueueService, MintProcessor],
    exports: [MintQueueService],
})
export class MintQueueModule { }

