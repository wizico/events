import { Module } from '@nestjs/common';
import { SolanaConnectionService } from './solana-connection.service';

@Module({
    providers: [SolanaConnectionService],
    exports: [SolanaConnectionService],
})
export class SolanaModule { }
