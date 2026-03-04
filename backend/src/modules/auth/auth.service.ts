import {
    Injectable,
    Inject,
    Logger,
    UnauthorizedException,
    BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { randomBytes } from 'crypto';
import nacl from 'tweetnacl';
import bs58 from 'bs58';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';

export type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';

@Injectable()
export class AuthService {
    private readonly logger = new Logger(AuthService.name);
    private readonly nonceExpiryMs: number;

    constructor(
        @Inject(PrismaService) private readonly prisma: PrismaService,
        @Inject(JwtService) private readonly jwtService: JwtService,
        @Inject(ConfigService) private readonly configService: ConfigService,
    ) {
        this.nonceExpiryMs = 5 * 60 * 1000; // 5 minutes
    }

    /**
     * Generate a nonce for wallet signature authentication.
     * Expired nonces are cleaned up in the background (fire-and-forget).
     */
    async generateNonce(wallet: string): Promise<{ nonce: string; expiresAt: Date }> {
        // Validate wallet address format (base58, 32-44 chars)
        if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(wallet)) {
            throw new BadRequestException('Invalid wallet address format');
        }

        // Clean up expired nonces (fire-and-forget, don't block the response)
        (this.prisma as any).nonce
            .deleteMany({ where: { expiresAt: { lt: new Date() } } })
            .catch((err: unknown) => this.logger.warn('Nonce cleanup failed', err));

        const nonceString = randomBytes(32).toString('hex');
        const message = `Sign this message to authenticate: ${nonceString}`;
        const expiresAt = new Date(Date.now() + this.nonceExpiryMs);

        await (this.prisma as any).nonce.create({
            data: {
                wallet,
                nonce: nonceString,
                expiresAt,
            },
        });

        this.logger.debug(`Nonce generated for wallet ${wallet}`);

        return { nonce: message, expiresAt };
    }

    /**
     * Authenticate by verifying Ed25519 signature of the nonce.
     * Auto-creates organizer on first login (upsert).
     *
     * Nonce is consumed (deleted) BEFORE signature verification.
     * This is intentional — it prevents brute-force attacks against
     * a valid nonce. Failed signature = nonce wasted = client must
     * request a new nonce. Security > convenience here.
     */
    async login(
        wallet: string,
        signature: string,
        nonce: string,
    ): Promise<{ accessToken: string; expiresIn: number; wallet: string; organizerId: string }> {
        // 1. Find the nonce
        const nonceRecord = await (this.prisma as any).nonce.findFirst({
            where: {
                wallet,
                nonce,
                expiresAt: { gt: new Date() },
            },
        });

        if (!nonceRecord) {
            throw new UnauthorizedException('Invalid or expired nonce');
        }

        // 2. Atomically consume (delete) the nonce BEFORE verification.
        //    If a concurrent request already deleted it, Prisma throws
        //    P2025 (record not found) → caught → UnauthorizedException.
        //    This prevents both TOCTOU replay AND brute-force on valid nonces.
        try {
            await (this.prisma as any).nonce.delete({
                where: { id: nonceRecord.id },
            });
        } catch {
            throw new UnauthorizedException('Nonce already used');
        }

        // 3. Verify Ed25519 signature
        const message = `Sign this message to authenticate: ${nonce}`;
        const messageBytes = new TextEncoder().encode(message);

        let signatureBytes: Uint8Array;
        let publicKeyBytes: Uint8Array;

        try {
            signatureBytes = bs58.decode(signature);
            publicKeyBytes = bs58.decode(wallet);
        } catch {
            throw new UnauthorizedException('Invalid signature or wallet encoding');
        }

        // Ed25519 signature must be exactly 64 bytes
        if (signatureBytes.length !== 64) {
            throw new UnauthorizedException('Invalid signature length');
        }

        const isValid = nacl.sign.detached.verify(
            messageBytes,
            signatureBytes,
            publicKeyBytes,
        );

        if (!isValid) {
            throw new UnauthorizedException('Invalid signature');
        }

        // 4. Upsert organizer (auto-create on first login)
        const organizer = await (this.prisma as any).organizer.upsert({
            where: { walletAddress: wallet },
            update: {},  // @updatedAt handles timestamp automatically
            create: { walletAddress: wallet },
        });

        // 5. Sign JWT
        const payload: JwtPayload = {
            organizerId: organizer.id,
            wallet,
        };

        const expiresIn = Number(this.configService.get<string>('JWT_EXPIRES_IN', '86400'));
        const accessToken = this.jwtService.sign(payload);

        this.logger.log(`Login successful for wallet ${wallet} (organizer: ${organizer.id})`);

        return {
            accessToken,
            expiresIn,
            wallet,
            organizerId: organizer.id,
        };
    }

    /**
     * Authenticate via custodial wallet authToken (from SMS/email link).
     * Returns a JWT scoped to the attendee's ticket.
     */
    async tokenLogin(
        token: string,
    ): Promise<{ accessToken: string; expiresIn: number; ticketId: string; wallet: string }> {
        // 1. Find custodial wallet by authToken
        const custodialWallet = await (this.prisma as any).custodialWallet.findUnique({
            where: { authToken: token },
            include: { ticket: true },
        });

        if (!custodialWallet) {
            throw new UnauthorizedException('Invalid or expired token');
        }

        if (!custodialWallet.ticketId) {
            throw new UnauthorizedException('Ticket not yet linked to this wallet');
        }

        // 2. Sign JWT with attendee role
        const payload: JwtPayload = {
            organizerId: '', // not applicable for attendees
            wallet: custodialWallet.walletAddress,
            ticketId: custodialWallet.ticketId,
            role: 'attendee',
        };

        const expiresIn = Number(this.configService.get<string>('JWT_EXPIRES_IN', '86400'));
        const accessToken = this.jwtService.sign(payload);

        this.logger.log(
            `Token login successful for wallet ${custodialWallet.walletAddress} ` +
            `(ticket: ${custodialWallet.ticketId})`,
        );

        return {
            accessToken,
            expiresIn,
            ticketId: custodialWallet.ticketId,
            wallet: custodialWallet.walletAddress,
        };
    }

    /**
     * Verify a JWT token and return the payload.
     */
    verifyToken(token: string): JwtPayload {
        try {
            return this.jwtService.verify<JwtPayload>(token);
        } catch {
            throw new UnauthorizedException('Invalid or expired token');
        }
    }
}
