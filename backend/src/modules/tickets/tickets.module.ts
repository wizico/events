import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RolesGuard } from '../../common/guards/roles.guard';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';
import { CustodialWalletService } from './custodial-wallet.service';
import { SolanaModule } from '../solana/solana.module';
import { AuthModule } from '../auth/auth.module';

@Module({
    imports: [SolanaModule, ConfigModule, AuthModule],
    controllers: [TicketsController],
    providers: [TicketsService, CustodialWalletService, RolesGuard],
    exports: [TicketsService],
})
export class TicketsModule { }
