import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ConfigModule } from '@nestjs/config';
import { VerifyController } from './verify.controller';
import { VerifyService } from './verify.service';
import { ScanLogBufferService } from './scan-log-buffer.service';
import { TicketCacheService } from './ticket-cache.service';
import { OfflineController } from './offline.controller';
import { OfflineService } from './offline.service';
import { ScanLogsModule } from '../scan-logs/scan-logs.module';
import { AuthModule } from '../auth/auth.module';

@Module({
    imports: [
        ConfigModule,
        ScanLogsModule,
        AuthModule,
        ThrottlerModule.forRoot([{
            ttl: 60000,   // 1 minute
            limit: 120,   // 120 requests per gate per minute
        }]),
    ],
    controllers: [VerifyController, OfflineController],
    providers: [VerifyService, ScanLogBufferService, TicketCacheService, OfflineService],
})
export class VerifyModule { }

