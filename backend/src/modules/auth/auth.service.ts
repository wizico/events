import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class AuthService {
    private readonly logger = new Logger(AuthService.name);

    constructor(private readonly prisma: PrismaService) { }

    // TODO: Implement wallet-based authentication
    // GET /auth/nonce — generate nonce for wallet signature
    // POST /auth/login — verify Ed25519 signature, upsert organizer, return JWT
}
