import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';
import { CustodialWalletService } from './custodial-wallet.service';
import { SolanaModule } from '../solana/solana.module';

@Module({
    imports: [SolanaModule, ConfigModule],
    controllers: [TicketsController],
    providers: [TicketsService, CustodialWalletService],
    exports: [TicketsService],
})
export class TicketsModule { }
