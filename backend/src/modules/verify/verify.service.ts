import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class VerifyService {
    private readonly logger = new Logger(VerifyService.name);

    constructor(private readonly prisma: PrismaService) { }

    // TODO: Implement atomic verify
    // POST /verify — atomic verify + mark-used in single DB transaction
    //   1. Base64 → JSON deserialize
    //   2. Check version (v == 1)
    //   3. Check expiration (exp > now)
    //   4. Verify Ed25519 signature (gate_pubkey)
    //   5. Check nonce (anti-replay)
    //   6. Ticket exists in DB
    //   7. Event ID matches
    //   8. Event is active
    //   9. Ticket is active
    //  10. Wallet matches owner
    //  11. entry_count < max_entries
    //  → SELECT ... FOR UPDATE → UPDATE tickets → INSERT scan_logs

    // POST /verify/dry-run — same checks, no state change
}
