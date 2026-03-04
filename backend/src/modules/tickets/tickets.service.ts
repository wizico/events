import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { SolanaConnectionService } from '../solana/solana-connection.service';

@Injectable()
export class TicketsService {
    private readonly logger = new Logger(TicketsService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly solana: SolanaConnectionService,
    ) { }

    // TODO: Implement ticket operations
    // POST /tickets/mint — mint NFT ticket (atomic supply check)
    // GET /tickets/:id — get ticket by ID
    // GET /tickets/by-mint/:mintAddress — get by mint address
    // GET /tickets/my — list tickets for current user
    // POST /tickets/:id/revoke — revoke ticket (organizer only)
    // GET /tickets/:id/qr — generate signed QR payload
}
