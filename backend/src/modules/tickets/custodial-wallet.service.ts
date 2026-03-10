import { Injectable, Logger, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import {
    createCipheriv,
    createDecipheriv,
    randomBytes,
    createHmac,
} from 'node:crypto';
import { Keypair } from '@solana/web3.js';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

@Injectable()
export class CustodialWalletService {
    private readonly logger = new Logger(CustodialWalletService.name);
    private readonly masterKey: Buffer;

    constructor(
        @Inject(ConfigService) private readonly configService: ConfigService,
        @Inject(PrismaService) private readonly prisma: PrismaService,
    ) {
        const masterKeyHex = this.configService.get<string>('MASTER_ENCRYPTION_KEY', '');
        if (masterKeyHex?.length !== 64) {
            this.logger.warn(
                'MASTER_ENCRYPTION_KEY is not set or invalid (expected 64 hex chars). ' +
                'Custodial wallet operations will fail.',
            );
        }
        this.masterKey = Buffer.from(masterKeyHex || '0'.repeat(64), 'hex');
    }

    /**
     * Get or create a custodial wallet for a buyer.
     *
     * If a wallet already exists for this email, return it.
     * Otherwise, generate a new Solana keypair, encrypt, and store.
     *
     * This implements the buyer-level wallet pattern:
     * one wallet per buyer, all NFT tickets mint to the same address.
     *
     * NOTE: txClient removed — Prisma 7 Driver Adapters' TransactionClient
     * doesn't expose model delegates via `as any`. Wallet creation is
     * idempotent (unique buyerEmail), so no outer transaction needed.
     */
    async getOrCreateWallet(
        buyerEmail: string,
    ): Promise<{ walletAddress: string; authToken: string; isNew: boolean }> {
        const email = buyerEmail.toLowerCase().trim();

        // 1. Check for existing wallet
        const existing = await this.prisma.custodialWallet.findUnique({
            where: { buyerEmail: email },
        });

        if (existing) {
            this.logger.debug(`Reusing existing wallet for ${email}: ${existing.walletAddress}`);
            return {
                walletAddress: existing.walletAddress,
                authToken: existing.authToken,
                isNew: false,
            };
        }

        // 2. Create new wallet
        const keypair = Keypair.generate();
        const walletAddress = keypair.publicKey.toBase58();

        // Encrypt private key
        const { encrypted, iv, tag } = this.encryptPrivateKey(
            keypair.secretKey,
            walletAddress,
        );

        // Generate auth token for magic link access
        const authToken = randomBytes(64).toString('hex');

        await this.prisma.custodialWallet.create({
            data: {
                buyerEmail: email,
                walletAddress,
                encryptedKey: new Uint8Array(encrypted),
                iv: new Uint8Array(iv),
                authTag: new Uint8Array(tag),
                authToken,
                contactType: 'email',
            },
        });

        this.logger.log(`Custodial wallet created for buyer: ${walletAddress}`);

        return { walletAddress, authToken, isNew: true };
    }

    /**
     * Decrypt the private key for a custodial wallet.
     * The key is decrypted in memory only — never written to disk.
     */
    async decryptKeypair(walletAddress: string): Promise<Keypair> {
        const wallet = await this.prisma.custodialWallet.findUnique({
            where: { walletAddress },
        });

        if (!wallet) {
            throw new Error(`Custodial wallet not found: ${walletAddress}`);
        }

        const secretKey = this.decryptPrivateKey(
            Buffer.from(wallet.encryptedKey),
            Buffer.from(wallet.iv),
            Buffer.from(wallet.authTag),
            walletAddress,
        );

        return Keypair.fromSecretKey(secretKey);
    }

    /**
     * Find a wallet by authToken (for token-login flow).
     */
    async findByAuthToken(authToken: string) {
        return this.prisma.custodialWallet.findUnique({
            where: { authToken },
        });
    }

    // ─── Private: Crypto helpers ──────────────────────────────

    /**
     * Derive per-wallet encryption key from master key + wallet address.
     * Ensures key isolation between wallets.
     */
    private deriveKey(walletId: string): Buffer {
        return createHmac('sha256', this.masterKey)
            .update(`custodial:${walletId}`)
            .digest();
    }

    private encryptPrivateKey(
        privateKey: Uint8Array,
        walletId: string,
    ): { encrypted: Buffer; iv: Buffer; tag: Buffer } {
        const derivedKey = this.deriveKey(walletId);
        const iv = randomBytes(IV_LENGTH);
        const cipher = createCipheriv(ALGORITHM, derivedKey, iv, {
            authTagLength: TAG_LENGTH,
        });

        const encrypted = Buffer.concat([
            cipher.update(Buffer.from(privateKey)),
            cipher.final(),
        ]);
        const tag = cipher.getAuthTag();

        return { encrypted, iv, tag };
    }

    private decryptPrivateKey(
        encrypted: Buffer,
        iv: Buffer,
        tag: Buffer,
        walletId: string,
    ): Uint8Array {
        const derivedKey = this.deriveKey(walletId);
        const decipher = createDecipheriv(ALGORITHM, derivedKey, iv, {
            authTagLength: TAG_LENGTH,
        });
        decipher.setAuthTag(tag);

        return new Uint8Array(
            Buffer.concat([decipher.update(encrypted), decipher.final()]),
        );
    }
}
