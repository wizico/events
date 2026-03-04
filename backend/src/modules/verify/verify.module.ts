import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ConfigModule } from '@nestjs/config';
import { VerifyController } from './verify.controller';
import { VerifyService } from './verify.service';
import { ScanLogBufferService } from './scan-log-buffer.service';

@Module({
    imports: [
        ConfigModule,
        ThrottlerModule.forRoot([{
            ttl: 60000,   // 1 minute
            limit: 120,   // 120 requests per gate per minute
        }]),
    ],
    controllers: [VerifyController],
    providers: [VerifyService, ScanLogBufferService],
})
export class VerifyModule { }
