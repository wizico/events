import { Injectable, Logger, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import {
    createCipheriv,
    createDecipheriv,
    randomBytes,
    createHmac,
} from 'crypto';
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
        if (!masterKeyHex || masterKeyHex.length !== 64) {
            this.logger.warn(
                'MASTER_ENCRYPTION_KEY is not set or invalid (expected 64 hex chars). ' +
                'Custodial wallet operations will fail.',
            );
        }
        this.masterKey = Buffer.from(masterKeyHex || '0'.repeat(64), 'hex');
    }

    /**
     * Create a custodial wallet (without linking to a ticket yet).
     * Generates a Solana keypair, encrypts the private key, and stores it.
     *
     * The wallet is created with ticketId=null. Call linkToTicket()
     * after the ticket is created in DB to associate them.
     */
    async createWallet(
        contactType: 'email' | 'phone',
        contactValue: string,
        txClient?: Prisma.TransactionClient,
    ): Promise<{ walletAddress: string; authToken: string }> {
        const db = txClient ?? this.prisma;
        const keypair = Keypair.generate();
        const walletAddress = keypair.publicKey.toBase58();

        // Encrypt private key
        const { encrypted, iv, tag } = this.encryptPrivateKey(
            keypair.secretKey,
            walletAddress,
        );

        // Generate auth token for access via link
        const authToken = randomBytes(64).toString('hex');

        // Hash contact value for storage (privacy)
        const contactHash = createHmac('sha256', this.masterKey)
            .update(contactValue)
            .digest('hex');

        await (db as any).custodialWallet.create({
            data: {
                ticketId: null, // linked later via linkToTicket()
                walletAddress,
                encryptedKey: new Uint8Array(encrypted),
                iv: new Uint8Array(iv),
                authTag: new Uint8Array(tag),
                authToken,
                contactType,
                contactValue: contactHash,
            },
        });

        this.logger.log(`Custodial wallet created: ${walletAddress}`);

        return { walletAddress, authToken };
    }

    /**
     * Link a custodial wallet to a ticket (after ticket is created).
     */
    async linkToTicket(walletAddress: string, ticketId: string, txClient?: Prisma.TransactionClient): Promise<void> {
        const db = txClient ?? this.prisma;
        await (db as any).custodialWallet.update({
            where: { walletAddress },
            data: { ticketId },
        });

        this.logger.log(
            `Custodial wallet ${walletAddress} linked to ticket ${ticketId}`,
        );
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
