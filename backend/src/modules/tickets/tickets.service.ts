import {
    Injectable,
    Inject,
    Logger,
    NotFoundException,
    ConflictException,
    InternalServerErrorException,
    OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { SolanaConnectionService } from '../solana/solana-connection.service';
import { CustodialWalletService } from './custodial-wallet.service';
import { MailService } from '../mail/mail.service';
import { MintTicketDto } from './dto';
import { Keypair, PublicKey } from '@solana/web3.js';
import { Metaplex, keypairIdentity } from '@metaplex-foundation/js';
import nacl from 'tweetnacl';
import bs58 from 'bs58';
import { randomBytes } from 'crypto';

/** QR payload TTL in seconds */
const QR_TTL_SECONDS = 300; // 5 minutes

@Injectable()
export class TicketsService implements OnModuleInit {
    private readonly logger = new Logger(TicketsService.name);

    /** Cached keypairs — parsed once at startup (M2) */
    private payerKeypair!: Keypair;
    private gateKeypair!: nacl.SignKeyPair;

    constructor(
        @Inject(PrismaService) private readonly prisma: PrismaService,
        @Inject(SolanaConnectionService) private readonly solana: SolanaConnectionService,
        @Inject(CustodialWalletService) private readonly custodialWalletService: CustodialWalletService,
        @Inject(ConfigService) private readonly configService: ConfigService,
        @Inject(MailService) private readonly mailService: MailService,
    ) { }

    /** Parse keypairs at startup if available; warn if missing */
    onModuleInit() {
        const payerKey = this.configService.get<string>('SOLANA_PAYER_PRIVATE_KEY', '');
        if (payerKey) {
            this.payerKeypair = Keypair.fromSecretKey(bs58.decode(payerKey));
        } else {
            this.logger.warn(
                'SOLANA_PAYER_PRIVATE_KEY is not set — mint operations will fail at runtime.',
            );
        }

        const gateKey = this.configService.get<string>('GATE_AUTHORITY_PRIVATE_KEY', '');
        if (gateKey) {
            this.gateKeypair = nacl.sign.keyPair.fromSecretKey(bs58.decode(gateKey));
        } else {
            this.logger.warn(
                'GATE_AUTHORITY_PRIVATE_KEY is not set — QR signing will fail at runtime.',
            );
        }

        if (payerKey && gateKey) {
            this.logger.log('Keypairs loaded and cached successfully');
        }
    }

    /** Ensure payer keypair is available (throws 500 if not configured) */
    private ensurePayerKeypair(): Keypair {
        if (!this.payerKeypair) {
            throw new InternalServerErrorException(
                'SOLANA_PAYER_PRIVATE_KEY is not configured',
            );
        }
        return this.payerKeypair;
    }

    /** Ensure gate keypair is available (throws 500 if not configured) */
    private ensureGateKeypair(): nacl.SignKeyPair {
        if (!this.gateKeypair) {
            throw new InternalServerErrorException(
                'GATE_AUTHORITY_PRIVATE_KEY is not configured',
            );
        }
        return this.gateKeypair;
    }

    // ──────────────────────────────────────────────────────────
    // MINT
    // ──────────────────────────────────────────────────────────

    /**
     * Mint an NFT ticket.
     *
     * Uses an interactive Prisma transaction so that mintedCount
     * is rolled back if Solana mint or any subsequent step fails (C1).
     *
     * Custodial wallet is created BEFORE the mint so the real wallet
     * address is used for both on-chain and off-chain records (C3).
     */
    async mint(organizerId: string, dto: MintTicketDto) {
        // Resolve shorthand aliases → contactType + contactValue
        if (!dto.ownerWallet && !dto.contactType) {
            if (dto.recipientEmail) {
                dto.contactType = 'email';
                dto.contactValue = dto.recipientEmail;
            } else if (dto.recipientPhone) {
                dto.contactType = 'phone';
                dto.contactValue = dto.recipientPhone;
            }
        }

        return this.prisma.$transaction(async (tx) => {
            // 1. Load & verify event ownership (IDOR-safe)
            const event = await tx.event.findUnique({
                where: { id: dto.eventId },
            });

            if (!event || (organizerId && event.organizerId !== organizerId)) {
                throw new NotFoundException('Event not found');
            }

            if (event.status !== 'active') {
                throw new ConflictException(
                    `Cannot mint tickets for event with status "${event.status}". Event must be active.`,
                );
            }

            // 2. Load ticket type + atomic supply check
            const ticketType = await tx.ticketType.findUnique({
                where: { id: dto.ticketTypeId },
            });

            if (!ticketType || ticketType.eventId !== dto.eventId) {
                throw new NotFoundException('Ticket type not found for this event');
            }

            // Atomic increment: only succeeds if under max_supply
            const updated = await tx.ticketType.updateMany({
                where: {
                    id: dto.ticketTypeId,
                    OR: [
                        { maxSupply: null }, // unlimited
                        { mintedCount: { lt: ticketType.maxSupply ?? 0 } },
                    ],
                },
                data: {
                    mintedCount: { increment: 1 },
                },
            });

            if (updated.count === 0) {
                throw new ConflictException(
                    `Max supply reached for ticket type "${ticketType.name}"`,
                );
            }

            // Post-increment number for NFT name (L1)
            const ticketNumber = ticketType.mintedCount + 1;

            // 3. Determine wallet — create custodial FIRST if needed (C3)
            //    Pass `tx` so the custodial wallet participates in the transaction (M1)
            let ownerWallet = dto.ownerWallet;
            let authToken: string | undefined;

            if (!ownerWallet && dto.contactType && dto.contactValue) {
                const custodial = await this.custodialWalletService.createWallet(
                    dto.contactType,
                    dto.contactValue,
                    tx,
                );
                ownerWallet = custodial.walletAddress;
                authToken = custodial.authToken;
            }

            if (!ownerWallet) {
                throw new ConflictException(
                    'Either ownerWallet or contactType + contactValue is required',
                );
            }

            // 4. Mint NFT on Solana (if this fails, tx rolls back mintedCount)
            const mintResult = await this.mintNft(
                event,
                ticketType,
                ticketNumber,
                ownerWallet,
                dto.seat,
            );

            // 5. Save ticket to DB
            const ticket = await tx.ticket.create({
                data: {
                    eventId: dto.eventId,
                    typeId: dto.ticketTypeId,
                    mintAddress: mintResult.mintAddress,
                    ownerWallet: mintResult.ownerWallet,
                    txSignature: mintResult.txSignature,
                    seat: dto.seat ?? null,
                    status: 'active',
                },
            });

            // 6. Link custodial wallet to ticket (if custodial flow)
            if (authToken) {
                await this.custodialWalletService.linkToTicket(
                    ownerWallet,
                    ticket.id,
                    tx,
                );
            }

            this.logger.log(
                `Ticket minted: ${ticket.id} (mint: ${mintResult.mintAddress}) ` +
                `for event ${dto.eventId}`,
            );

            const result = {
                id: ticket.id,
                eventId: ticket.eventId,
                ticketType: ticketType.name,
                mintAddress: mintResult.mintAddress,
                ownerWallet: mintResult.ownerWallet,
                txSignature: mintResult.txSignature,
                status: ticket.status,
                createdAt: ticket.createdAt,
                ...(authToken ? { authToken } : {}),
            };

            // Fire-and-forget: send ticket email (non-blocking)
            const recipientEmail = dto.recipientEmail || (dto.contactType === 'email' ? dto.contactValue : undefined);
            if (recipientEmail && authToken) {
                this.mailService.sendTicketEmail({
                    to: recipientEmail,
                    eventTitle: event.title,
                    eventDate: event.startAt
                        ? new Date(event.startAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
                        : 'Дата уточняется',
                    venue: event.venue || 'Площадка уточняется',
                    ticketType: ticketType.name,
                    seat: dto.seat,
                    authToken,
                    mintAddress: mintResult.mintAddress,
                }).catch(() => { /* already logged inside MailService */ });
            }

            return result;
        });
    }

    // ──────────────────────────────────────────────────────────
    // MINT FOR PAID ORDER (no supply check)
    // ──────────────────────────────────────────────────────────

    /**
     * Mint an NFT ticket for a paid order.
     *
     * Unlike mint(), this does NOT increment minted_count because
     * the slot was already reserved during OrdersService.createOrder().
     * Used exclusively by PaymentOrchestratorService.mintForOrder().
     */
    async mintForPaidOrder(params: {
        eventId: string;
        ticketTypeId: string;
        ownerWallet?: string;
        buyerEmail?: string;
        seat?: string;
    }) {
        return this.prisma.$transaction(async (tx) => {
            // 1. Load event (no ownership check — internal call)
            const event = await tx.event.findUnique({
                where: { id: params.eventId },
            });
            if (!event) throw new NotFoundException('Event not found');

            // 2. Load ticket type (DO NOT increment minted_count — already reserved)
            const ticketType = await tx.ticketType.findUnique({
                where: { id: params.ticketTypeId },
            });
            if (!ticketType) throw new NotFoundException('Ticket type not found');

            // Use current minted_count for NFT name numbering
            const ticketNumber = ticketType.mintedCount;

            // 3. Determine wallet
            let ownerWallet = params.ownerWallet;
            let authToken: string | undefined;

            if (!ownerWallet && params.buyerEmail) {
                const custodial = await this.custodialWalletService.createWallet(
                    'email',
                    params.buyerEmail,
                    tx,
                );
                ownerWallet = custodial.walletAddress;
                authToken = custodial.authToken;
            }

            if (!ownerWallet) {
                throw new ConflictException(
                    'Either ownerWallet or buyerEmail is required for minting',
                );
            }

            // 4. Mint NFT on Solana
            const mintResult = await this.mintNft(
                event,
                ticketType,
                ticketNumber,
                ownerWallet,
                params.seat,
            );

            // 5. Save ticket to DB
            const ticket = await tx.ticket.create({
                data: {
                    eventId: params.eventId,
                    typeId: params.ticketTypeId,
                    mintAddress: mintResult.mintAddress,
                    ownerWallet: mintResult.ownerWallet,
                    txSignature: mintResult.txSignature,
                    seat: params.seat ?? null,
                    status: 'active',
                },
            });

            // 6. Link custodial wallet to ticket
            if (authToken) {
                await this.custodialWalletService.linkToTicket(
                    ownerWallet,
                    ticket.id,
                    tx,
                );
            }

            this.logger.log(
                `Ticket minted for paid order: ${ticket.id} (mint: ${mintResult.mintAddress})`,
            );

            // 7. Fire-and-forget email
            if (params.buyerEmail && authToken) {
                this.mailService.sendTicketEmail({
                    to: params.buyerEmail,
                    eventTitle: event.title,
                    eventDate: event.startAt
                        ? new Date(event.startAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
                        : 'Дата уточняется',
                    venue: event.venue || 'Площадка уточняется',
                    ticketType: ticketType.name,
                    seat: params.seat,
                    authToken,
                    mintAddress: mintResult.mintAddress,
                }).catch(() => { /* already logged inside MailService */ });
            }

            return {
                id: ticket.id,
                eventId: ticket.eventId,
                ticketType: ticketType.name,
                mintAddress: mintResult.mintAddress,
                ownerWallet: mintResult.ownerWallet,
                txSignature: mintResult.txSignature,
                status: ticket.status,
                createdAt: ticket.createdAt,
            };
        });
    }

    // ──────────────────────────────────────────────────────────
    // FIND ONE
    // ──────────────────────────────────────────────────────────

    /**
     * Get ticket details by ID.
     * Verifies organizer ownership — returns NotFoundException for
     * both missing tickets and ownership mismatches (IDOR-safe, C2).
     */
    async findOne(id: string, organizerId: string) {
        const ticket = await this.prisma.ticket.findUnique({
            where: { id },
            include: {
                event: {
                    select: {
                        id: true,
                        title: true,
                        venue: true,
                        startAt: true,
                        endAt: true,
                        status: true,
                        organizerId: true, // needed for auth check, stripped below
                    },
                },
                ticketType: {
                    select: {
                        id: true,
                        name: true,
                        description: true,
                        maxEntries: true,
                        transferable: true,
                    },
                },
            },
        });

        if (!ticket || (organizerId && ticket.event.organizerId !== organizerId)) {
            throw new NotFoundException('Ticket not found');
        }

        // Strip organizerId from response (M2 — minimal disclosure)
        const { organizerId: _, ...eventData } = ticket.event;
        return { ...ticket, event: eventData };
    }

    // ──────────────────────────────────────────────────────────
    // GENERATE QR
    // ──────────────────────────────────────────────────────────

    /**
     * Generate a signed QR payload for a ticket.
     * Uses Ed25519 signature with cached gate_authority keypair.
     * Includes nonce + 5-minute expiration.
     */
    async generateQr(id: string, organizerId: string) {
        const ticket = await this.prisma.ticket.findUnique({
            where: { id },
            include: { event: true },
        });

        if (!ticket) {
            throw new NotFoundException('Ticket not found');
        }

        // Verify organizer owns the event
        if (organizerId && ticket.event.organizerId !== organizerId) {
            throw new NotFoundException('Ticket not found');
        }

        if (ticket.status !== 'active') {
            throw new ConflictException(
                `Cannot generate QR for ticket with status "${ticket.status}"`,
            );
        }

        // Build payload (without signature)
        const now = Math.floor(Date.now() / 1000);
        const payload = {
            v: 1 as const,
            eid: ticket.eventId,
            tid: ticket.id,
            mint: ticket.mintAddress,
            wal: ticket.ownerWallet,
            exp: now + QR_TTL_SECONDS,
            non: randomBytes(12).toString('hex'),
        };

        // Sign payload with cached gate keypair (M2)
        const gateKp = this.ensureGateKeypair();
        const message = Buffer.from(JSON.stringify(payload));
        const signature = nacl.sign.detached(message, gateKp.secretKey);

        const signedPayload = {
            ...payload,
            sig: bs58.encode(signature),
        };

        // Encode as base64
        const qrPayload = Buffer.from(JSON.stringify(signedPayload)).toString('base64');

        return {
            qrPayload,
            expiresAt: new Date((now + QR_TTL_SECONDS) * 1000).toISOString(),
            refreshAfter: new Date((now + QR_TTL_SECONDS - 60) * 1000).toISOString(),
        };
    }

    // ──────────────────────────────────────────────────────────
    // REVOKE
    // ──────────────────────────────────────────────────────────

    /**
     * Revoke a ticket (organizer only).
     * Only active tickets can be revoked.
     */
    async revoke(id: string, organizerId: string) {
        const ticket = await this.prisma.ticket.findUnique({
            where: { id },
            include: { event: true },
        });

        if (!ticket) {
            throw new NotFoundException('Ticket not found');
        }

        if (organizerId && ticket.event.organizerId !== organizerId) {
            throw new NotFoundException('Ticket not found');
        }

        if (ticket.status !== 'active') {
            throw new ConflictException(
                `Cannot revoke ticket with status "${ticket.status}". Only active tickets can be revoked.`,
            );
        }

        const updated = await this.prisma.ticket.update({
            where: { id },
            data: { status: 'revoked' },
        });

        this.logger.log(`Ticket revoked: ${id}`);

        return {
            id: updated.id,
            status: updated.status,
            updatedAt: updated.updatedAt,
        };
    }

    // ──────────────────────────────────────────────────────────
    // PRIVATE HELPERS
    // ──────────────────────────────────────────────────────────

    /**
     * Mint an NFT on Solana using Metaplex SDK.
     * Uses SolanaConnectionService for failover RPC.
     */
    private async mintNft(
        event: { id: string; title: string; network: string },
        ticketType: { name: string; maxEntries: number },
        ticketNumber: number,
        ownerWallet: string,
        seat?: string,
    ): Promise<{
        mintAddress: string;
        ownerWallet: string;
        txSignature: string;
    }> {
        const payer = this.ensurePayerKeypair();

        return this.solana.execute(async (connection) => {
            const metaplex = Metaplex.make(connection).use(
                keypairIdentity(payer),
            );

            const formattedNumber = String(ticketNumber).padStart(4, '0');

            // Build metadata per docs/03-data-model.md §NFT Metadata
            // Metaplex Token Metadata enforces max 32 BYTES for name (UTF-8)
            const MAX_NAME_BYTES = 32;
            const prefix = seat
                ? `#${formattedNumber} ${seat} `
                : `#${formattedNumber} `;
            const prefixBytes = Buffer.byteLength(prefix, 'utf-8');
            const maxTitleBytes = MAX_NAME_BYTES - prefixBytes;

            // Truncate title by bytes, not characters
            let truncatedTitle = event.title;
            if (Buffer.byteLength(truncatedTitle, 'utf-8') > maxTitleBytes) {
                // Trim character by character until it fits (safe for multi-byte)
                while (Buffer.byteLength(truncatedTitle + '..', 'utf-8') > maxTitleBytes && truncatedTitle.length > 0) {
                    truncatedTitle = truncatedTitle.slice(0, -1);
                }
                truncatedTitle += '..';
            }
            const nftName = `${prefix}${truncatedTitle}`;

            const { nft } = await metaplex.nfts().create({
                name: nftName,
                symbol: 'TICKET',
                sellerFeeBasisPoints: 0,
                uri: '', // metadata URI — would be uploaded to Arweave/IPFS in production
                tokenOwner: new PublicKey(ownerWallet),
            });

            const mintAddress = nft.address.toBase58();

            this.logger.log(`NFT minted: ${mintAddress} on ${event.network}`);

            return {
                mintAddress,
                ownerWallet,
                // Metaplex JS SDK v0.20 does not directly expose tx signature
                // from create(), so we use the mint address as a reference.
                // In production, use a lower-level approach to capture the sig.
                txSignature: mintAddress,
            };
        }, 'nft-mint');
    }
}
