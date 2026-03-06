import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import Redis from 'ioredis';
import { AuthModule } from '../auth/auth.module';
import { RolesGuard } from '../../common/guards/roles.guard';
import { VenuesController } from './venues.controller';
import { VenuesService } from './venues.service';
import { SeatAvailabilityService } from './seat-availability.service';
import { SeatsGateway } from './seats.gateway';

@Module({
    imports: [
        AuthModule,
        ConfigModule,
        ThrottlerModule.forRoot([{
            ttl: 60000,   // 1 minute window
            limit: 10,    // lock/unlock: 10 req/min per IP
        }]),
    ],
    controllers: [VenuesController],
    providers: [
        VenuesService,
        SeatAvailabilityService,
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
    exports: [VenuesService, SeatAvailabilityService, SeatsGateway],
})
export class VenuesModule { }
