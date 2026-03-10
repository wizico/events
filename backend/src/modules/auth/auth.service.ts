import {
    Injectable,
    Inject,
    Logger,
    UnauthorizedException,
    BadRequestException,
    ConflictException,
    NotFoundException,
    HttpException,
    HttpStatus,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { randomBytes, randomUUID } from 'node:crypto';
import { MailService } from '../mail/mail.service';
import nacl from 'tweetnacl';
import bs58 from 'bs58';
import * as bcrypt from 'bcrypt';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';

export type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';

/** In-memory rate limiter for email login attempts */
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 60_000; // 1 minute

@Injectable()
export class AuthService {
    private readonly logger = new Logger(AuthService.name);
    private readonly nonceExpiryMs: number;

    constructor(
        @Inject(PrismaService) private readonly prisma: PrismaService,
        @Inject(JwtService) private readonly jwtService: JwtService,
        @Inject(ConfigService) private readonly configService: ConfigService,
        @Inject(MailService) private readonly mailService: MailService,
    ) {
        this.nonceExpiryMs = 5 * 60 * 1000; // 5 minutes
    }

    // ─── Email/Password Auth ──────────────────────────────────────

    /**
     * Email/password login.
     * Rate limited: 5 attempts/min per email.
     */
    async emailLogin(
        email: string,
        password: string,
    ): Promise<{ accessToken: string; expiresIn: number; user: object }> {
        // Rate limiting
        const now = Date.now();
        const key = email.toLowerCase();
        const attempts = loginAttempts.get(key);

        if (attempts) {
            if (now < attempts.resetAt) {
                if (attempts.count >= MAX_ATTEMPTS) {
                    throw new HttpException(
                        'Too many login attempts. Try again in 1 minute.',
                        HttpStatus.TOO_MANY_REQUESTS,
                    );
                }
                attempts.count++;
            } else {
                // Window expired, reset
                loginAttempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
            }
        } else {
            loginAttempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
        }

        // Find user
        const user = await (this.prisma as any).user.findFirst({
            where: { email: key, isActive: true },
        });

        if (!user) {
            throw new UnauthorizedException('Invalid email or password');
        }

        // Verify password
        const isValid = await bcrypt.compare(password, user.passwordHash);
        if (!isValid) {
            throw new UnauthorizedException('Invalid email or password');
        }

        // Clear rate limit on success
        loginAttempts.delete(key);

        // Update lastLoginAt (fire-and-forget)
        (this.prisma as any).user
            .update({
                where: { id: user.id },
                data: { lastLoginAt: new Date() },
            })
            .catch((err: unknown) => this.logger.warn('Failed to update lastLoginAt', err));

        // Ensure organizer/admin users have an Organizer record
        let effectiveOrganizerId = user.organizerId || '';
        if (!user.organizerId && (user.role === 'organizer' || user.role === 'admin')) {
            const organizer = await (this.prisma as any).organizer.create({
                data: {
                    walletAddress: user.walletAddress || `email:${user.id}`,
                    displayName: user.displayName || user.email,
                    email: user.email,
                },
            });
            // Link user to the new organizer
            await (this.prisma as any).user.update({
                where: { id: user.id },
                data: { organizerId: organizer.id },
            });
            effectiveOrganizerId = organizer.id;
            this.logger.log(`Auto-created Organizer ${organizer.id} for user ${user.id}`);
        }

        // Sign JWT
        const payload: JwtPayload = {
            organizerId: effectiveOrganizerId,
            wallet: user.walletAddress || '',
            userId: user.id,
            role: user.role as JwtPayload['role'],
            emailVerified: user.emailVerified,
            email: user.email,
            displayName: user.displayName || '',
        };

        const expiresIn = Number(this.configService.get<string>('JWT_EXPIRES_IN', '86400'));
        const accessToken = this.jwtService.sign(payload);

        this.logger.log(`Email login successful for ${email} (user: ${user.id}, role: ${user.role})`);

        return {
            accessToken,
            expiresIn,
            user: {
                id: user.id,
                email: user.email,
                displayName: user.displayName,
                role: user.role,
                organizerId: effectiveOrganizerId || user.organizerId,
                emailVerified: user.emailVerified,
            },
        };
    }

    /**
     * Register a new user with email/password.
     * Public endpoint — for initial setup / dev.
     */
    async register(
        email: string,
        password: string,
        displayName?: string,
        role?: string,
    ): Promise<{ id: string; email: string; role: string }> {
        const key = email.toLowerCase();

        // Check if email already taken
        const existing = await (this.prisma as any).user.findUnique({
            where: { email: key },
        });

        if (existing) {
            throw new ConflictException('Email already registered');
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const user = await (this.prisma as any).user.create({
            data: {
                email: key,
                passwordHash,
                displayName: displayName || null,
                role: role || 'scanner',
            },
        });

        this.logger.log(`User registered: ${user.email} (role: ${user.role})`);

        return {
            id: user.id,
            email: user.email,
            role: user.role,
        };
    }

    // ─── Organizer Self-Registration ──────────────────────────────

    /**
     * Register a new organizer with email verification.
     * Creates User (role: organizer) + Organizer record.
     * Sends verification email with a token link.
     */
    async registerOrganizer(dto: {
        email: string;
        password: string;
        displayName: string;
        companyName: string;
        phone?: string;
        city?: string;
    }): Promise<{ id: string; email: string; message: string }> {
        const key = dto.email.toLowerCase();

        // Check if email already taken
        const existing = await this.prisma.user.findUnique({
            where: { email: key },
        });

        if (existing) {
            throw new ConflictException('Email already registered');
        }

        const passwordHash = await bcrypt.hash(dto.password, 12);
        const verificationToken = randomUUID();

        // Create User + Organizer in a transaction
        const { user } = await this.prisma.$transaction(async (tx) => {
            const organizer = await tx.organizer.upsert({
                where: { walletAddress: `email:${key}` },
                update: {
                    displayName: dto.companyName,
                    email: key,
                },
                create: {
                    walletAddress: `email:${key}`,
                    displayName: dto.companyName,
                    email: key,
                },
            });

            const user = await tx.user.create({
                data: {
                    email: key,
                    passwordHash,
                    displayName: dto.displayName,
                    role: 'organizer',
                    organizerId: organizer.id,
                    emailVerified: false,
                    verificationToken,
                    verificationTokenExpiry: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24h
                },
            });

            return { user, organizer };
        });

        // Send verification email (best-effort)
        this.mailService
            .sendVerificationEmail({
                to: key,
                displayName: dto.displayName,
                token: verificationToken,
            })
            .catch((err: unknown) =>
                this.logger.error(`Failed to send verification email to ${key}`, err),
            );

        this.logger.log(`Organizer registered: ${key} (user: ${user.id})`);

        return {
            id: user.id,
            email: user.email,
            message: 'Registration successful. Please check your email to verify your account.',
        };
    }

    // ─── Email Verification ──────────────────────────────────────

    /**
     * Verify email using the token from the verification link.
     */
    async verifyEmail(token: string): Promise<{ message: string }> {
        if (!token) {
            throw new BadRequestException('Verification token is required');
        }

        const user = await this.prisma.user.findFirst({
            where: { verificationToken: token },
        });

        if (!user) {
            throw new NotFoundException('Invalid or expired verification token');
        }

        // Check token expiry
        if (user.verificationTokenExpiry && user.verificationTokenExpiry < new Date()) {
            throw new BadRequestException('Verification token has expired. Please register again.');
        }

        if (user.emailVerified) {
            return { message: 'Email already verified' };
        }

        await this.prisma.user.update({
            where: { id: user.id },
            data: {
                emailVerified: true,
                verificationToken: null,
            },
        });

        this.logger.log(`Email verified for user ${user.id} (${user.email})`);

        // Send organizer welcome email (best-effort)
        if (user.role === 'organizer' && user.email) {
            this.mailService
                .sendOrganizerWelcome({
                    to: user.email,
                    displayName: user.displayName || user.email,
                })
                .catch((err: unknown) =>
                    this.logger.error(`Failed to send welcome email to ${user.email}`, err),
                );
        }

        return { message: 'Email verified successfully' };
    }

    // ─── Wallet Signature Auth (existing) ─────────────────────────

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
     * Returns a JWT scoped to the buyer's email (all their tickets).
     */
    async tokenLogin(
        token: string,
    ): Promise<{ accessToken: string; expiresIn: number; email: string; wallet: string }> {
        // 1. Find custodial wallet by authToken
        const custodialWallet = await (this.prisma as any).custodialWallet.findUnique({
            where: { authToken: token },
        });

        if (!custodialWallet) {
            throw new UnauthorizedException('Invalid or expired token');
        }

        // 2. Sign JWT with buyer role (access to all buyer's tickets)
        const payload: JwtPayload = {
            organizerId: undefined as unknown as string,
            wallet: custodialWallet.walletAddress,
            role: 'buyer',
            email: custodialWallet.buyerEmail,
        };

        const expiresIn = Number(this.configService.get<string>('JWT_EXPIRES_IN', '86400'));
        const accessToken = this.jwtService.sign(payload);

        this.logger.log(
            `Token login successful for wallet ${custodialWallet.walletAddress} ` +
            `(buyer: ${custodialWallet.buyerEmail})`,
        );

        return {
            accessToken,
            expiresIn,
            email: custodialWallet.buyerEmail,
            wallet: custodialWallet.walletAddress,
        };
    }

    // ─── Buyer Magic Link Auth ─────────────────────────────────────

    /**
     * Send a magic link to the buyer's email.
     * Buyer enters email → we check if any orders exist with this email →
     * generate a one-time token → send email with link to /t/buyer/{token}.
     */
    async sendBuyerMagicLink(
        email: string,
    ): Promise<{ message: string }> {
        const key = email.toLowerCase().trim();

        // Rate limiting
        const now = Date.now();
        const rateLimitKey = `buyer-login:${key}`;
        const attempts = loginAttempts.get(rateLimitKey);
        if (attempts) {
            if (now < attempts.resetAt && attempts.count >= MAX_ATTEMPTS) {
                throw new HttpException(
                    'Слишком много попыток. Попробуйте через минуту.',
                    HttpStatus.TOO_MANY_REQUESTS,
                );
            }
            if (now < attempts.resetAt) {
                attempts.count++;
            } else {
                loginAttempts.set(rateLimitKey, { count: 1, resetAt: now + WINDOW_MS });
            }
        } else {
            loginAttempts.set(rateLimitKey, { count: 1, resetAt: now + WINDOW_MS });
        }

        // Check if buyer has any orders
        const orderCount = await this.prisma.order.count({
            where: { buyerEmail: key },
        });

        if (orderCount === 0) {
            // Don't reveal whether email exists — return success anyway
            const atIdx = key.indexOf('@');
            const masked = atIdx > 2 ? key.slice(0, 2) + '***' + key.slice(atIdx) : '***';
            this.logger.warn(`Buyer magic link request for unknown email: ${masked}`);
            return { message: 'Если у вас есть заказы, ссылка для входа отправлена на email.' };
        }

        // Generate token
        const token = randomUUID();
        const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

        // Delete any existing tokens for this email
        await this.prisma.buyerLoginToken.deleteMany({
            where: { email: key },
        });

        // Create new token
        await this.prisma.buyerLoginToken.create({
            data: { email: key, token, expiresAt },
        });

        // Send email (best-effort)
        const frontendUrl = this.configService.get<string>(
            'FRONTEND_URL',
            'http://localhost:3000',
        );
        const loginUrl = `${frontendUrl}/t/buyer/${token}`;

        this.mailService
            .sendBuyerLoginEmail({ to: key, loginUrl })
            .catch((err: unknown) =>
                this.logger.error(`Failed to send buyer login email to ${key}`, err),
            );

        const atIdx = key.indexOf('@');
        const maskedEmail = atIdx > 2 ? key.slice(0, 2) + '***' + key.slice(atIdx) : '***';
        this.logger.log(`Buyer magic link sent to ${maskedEmail}`);
        return { message: 'Если у вас есть заказы, ссылка для входа отправлена на email.' };
    }

    /**
     * Exchange a buyer magic link token for a JWT.
     * Returns JWT scoped with `role: buyer` + `email`.
     */
    async buyerTokenLogin(
        token: string,
    ): Promise<{ accessToken: string; expiresIn: number; email: string }> {
        const record = await this.prisma.buyerLoginToken.findUnique({
            where: { token },
        });

        if (!record) {
            throw new UnauthorizedException('Недействительная или просроченная ссылка');
        }

        if (record.expiresAt < new Date()) {
            // Clean up expired token
            await this.prisma.buyerLoginToken.delete({ where: { id: record.id } });
            throw new UnauthorizedException('Ссылка для входа истекла. Запросите новую.');
        }

        // One-time use — delete token
        await this.prisma.buyerLoginToken.delete({ where: { id: record.id } });

        // Sign JWT with buyer role — no organizerId/wallet needed
        const payload: JwtPayload = {
            organizerId: undefined as unknown as string,
            wallet: undefined as unknown as string,
            role: 'buyer',
            email: record.email,
        };

        const expiresIn = Number(this.configService.get<string>('JWT_EXPIRES_IN', '86400'));
        const accessToken = this.jwtService.sign(payload);

        this.logger.log(`Buyer token login successful: ${record.email}`);

        return { accessToken, expiresIn, email: record.email };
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
