import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { AuthModule } from '../auth/auth.module';
import { RolesGuard } from '../../common/guards/roles.guard';
import { VenuesController } from './venues.controller';
import { VenuesService } from './venues.service';
import { SeatsGateway } from './seats.gateway';

@Module({
    imports: [
        AuthModule,
        ConfigModule,
    ],
    controllers: [VenuesController],
    providers: [
        VenuesService,
        SeatsGateway,
        RolesGuard,
        {
            provide: 'REDIS_CLIENT',
            inject: [ConfigService],
            useFactory: (config: ConfigService) => {
                return new Redis({
                    host: config.get<string>('REDIS_HOST', 'localhost'),
                    port: config.get<number>('REDIS_PORT', 6379),
                    lazyConnect: true,
                });
            },
        },
    ],
    exports: [VenuesService, SeatsGateway],
})
export class VenuesModule { }
