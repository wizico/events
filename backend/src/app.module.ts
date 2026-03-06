import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';

import { appConfig } from './config/app.config';
import { PrismaModule } from './prisma/prisma.module';

import { AuthModule } from './modules/auth/auth.module';
import { EventsModule } from './modules/events/events.module';
import { TicketsModule } from './modules/tickets/tickets.module';
import { VerifyModule } from './modules/verify/verify.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { MarketplaceModule } from './modules/marketplace/marketplace.module';
import { SolanaModule } from './modules/solana/solana.module';
import { ScanLogsModule } from './modules/scan-logs/scan-logs.module';
import { MailModule } from './modules/mail/mail.module';
import { WalletModule } from './modules/wallet/wallet.module';
import { UsersModule } from './modules/users/users.module';
import { UploadModule } from './modules/upload/upload.module';
import { VenuesModule } from './modules/venues/venues.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PricingModule } from './modules/pricing/pricing.module';

import { RedisModule } from './shared/redis.module';

@Module({
  imports: [
    ConfigModule.forRoot(appConfig),
    ScheduleModule.forRoot(),
    PrismaModule,
    RedisModule,
    PricingModule,
    SolanaModule,
    MailModule,
    AuthModule,
    EventsModule,
    TicketsModule,
    VerifyModule,
    PaymentsModule,
    MarketplaceModule,
    ScanLogsModule,
    WalletModule,
    UsersModule,
    UploadModule,
    VenuesModule,
    OrdersModule,
  ],
})
export class AppModule { }

