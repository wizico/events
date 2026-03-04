import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from '../auth/auth.module';
import { ScanLogsController } from './scan-logs.controller';
import { ScanLogsService } from './scan-logs.service';
import { ScanGateway } from './scan.gateway';

@Module({
    imports: [
        ConfigModule,
        AuthModule, // re-uses JwtModule from AuthModule (single source of truth for JWT config)
    ],
    controllers: [ScanLogsController],
    providers: [ScanLogsService, ScanGateway],
    exports: [ScanGateway, ScanLogsService],
})
export class ScanLogsModule { }
