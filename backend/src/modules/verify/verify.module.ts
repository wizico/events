import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ConfigModule } from '@nestjs/config';
import { VerifyController } from './verify.controller';
import { VerifyService } from './verify.service';
import { ScanLogBufferService } from './scan-log-buffer.service';
import { OfflineController } from './offline.controller';
import { OfflineService } from './offline.service';
import { ScanLogsModule } from '../scan-logs/scan-logs.module';

@Module({
    imports: [
        ConfigModule,
        ScanLogsModule,
        ThrottlerModule.forRoot([{
            ttl: 60000,   // 1 minute
            limit: 120,   // 120 requests per gate per minute
        }]),
    ],
    controllers: [VerifyController, OfflineController],
    providers: [VerifyService, ScanLogBufferService, OfflineService],
})
export class VerifyModule { }

