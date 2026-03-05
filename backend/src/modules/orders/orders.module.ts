import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { VenuesModule } from '../venues/venues.module';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
    imports: [
        ConfigModule,
        VenuesModule,
    ],
    controllers: [OrdersController],
    providers: [
        OrdersService,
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
    exports: [OrdersService],
})
export class OrdersModule { }
