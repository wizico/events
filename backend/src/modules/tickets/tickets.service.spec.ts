import { Test, TestingModule } from '@nestjs/testing';
import {
    NotFoundException,
    ConflictException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TicketsService } from './tickets.service';
import { PrismaService } from '../../prisma/prisma.service';
import { SolanaConnectionService } from '../solana/solana-connection.service';
import { CustodialWalletService } from './custodial-wallet.service';
import { MailService } from '../mail/mail.service';
import nacl from 'tweetnacl';
import bs58 from 'bs58';

// ─── Mock PrismaService ───────────────────────────────────────

const mockPrisma = {
    event: {
        findUnique: jest.fn(),
    },
    ticketType: {
        findUnique: jest.fn(),
        updateMany: jest.fn(),
    },
    ticket: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
    },
    custodialWallet: {
        create: jest.fn(),
        update: jest.fn(),
    },
    // Interactive transaction: passes tx client (which is the same mock)
    $transaction: jest.fn(),
};

// ─── Mock SolanaConnectionService ─────────────────────────────

const mockSolana = {
    execute: jest.fn(),
    getConnection: jest.fn(),
};

// ─── Mock CustodialWalletService ──────────────────────────────

const mockCustodialWallet = {
    createWallet: jest.fn(),
    linkToTicket: jest.fn(),
    decryptKeypair: jest.fn(),
};

// ─── Mock MailService ─────────────────────────────────────────

const mockMailService = {
    sendTicketEmail: jest.fn().mockResolvedValue(undefined),
};

// ─── Mock ConfigService ───────────────────────────────────────

// Generate a real gate authority keypair for QR signing tests
const gateKeypair = nacl.sign.keyPair();
const gateSecretKeyBase58 = bs58.encode(gateKeypair.secretKey);

// Generate a payer keypair
const payerSecretKey = nacl.sign.keyPair().secretKey;
const payerSecretKeyBase58 = bs58.encode(payerSecretKey);

const mockConfig = {
    get: jest.fn((key: string, defaultValue?: string) => {
        const config: Record<string, string> = {
            GATE_AUTHORITY_PRIVATE_KEY: gateSecretKeyBase58,
            SOLANA_PAYER_PRIVATE_KEY: payerSecretKeyBase58,
            MASTER_ENCRYPTION_KEY: 'a'.repeat(64),
        };
        return config[key] ?? defaultValue ?? '';
    }),
};

// ─── Test Data ────────────────────────────────────────────────

const ORG_ID = 'org-uuid-1';
const OTHER_ORG_ID = 'org-uuid-2';
const EVENT_ID = 'event-uuid-1';
const TICKET_TYPE_ID = 'type-uuid-1';
const TICKET_ID = 'ticket-uuid-1';
const MINT_ADDRESS = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';
const OWNER_WALLET = 'BvZpFPgREzmYXCFQj3Ag6ogfJBF9dDrmagxLyFqBhWuP';

const mockEvent = (overrides: Record<string, unknown> = {}) => ({
    id: EVENT_ID,
    title: 'DevConf 2026',
    organizerId: ORG_ID,
    status: 'active',
    network: 'devnet',
    gatePubkey: bs58.encode(gateKeypair.publicKey),
    ...overrides,
});

const mockTicketType = (overrides: Record<string, unknown> = {}) => ({
    id: TICKET_TYPE_ID,
    eventId: EVENT_ID,
    name: 'Standard',
    maxSupply: 100,
    mintedCount: 5,
    maxEntries: 1,
    ...overrides,
});

const mockTicket = (overrides: Record<string, unknown> = {}) => ({
    id: TICKET_ID,
    eventId: EVENT_ID,
    typeId: TICKET_TYPE_ID,
    mintAddress: MINT_ADDRESS,
    ownerWallet: OWNER_WALLET,
    txSignature: 'tx-sig-1',
    status: 'active',
    entryCount: 0,
    usedAt: null,
    createdAt: new Date('2026-05-15T10:00:00Z'),
    updatedAt: new Date('2026-05-15T10:00:00Z'),
    ...overrides,
});

// ─── Helper: setup $transaction mock ──────────────────────────

/** Mock interactive transaction that passes txClient = mockPrisma */
function setupTransaction() {
    mockPrisma.$transaction.mockImplementation(async (fn: Function) => fn(mockPrisma));
}

describe('TicketsService', () => {
    let service: TicketsService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                TicketsService,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: SolanaConnectionService, useValue: mockSolana },
                { provide: CustodialWalletService, useValue: mockCustodialWallet },
                { provide: ConfigService, useValue: mockConfig },
                { provide: MailService, useValue: mockMailService },
            ],
        }).compile();

        service = module.get<TicketsService>(TicketsService);
        // Manually trigger onModuleInit since TestingModule doesn't auto-call it
        service.onModuleInit();
        jest.clearAllMocks();
    });

    // ──────────────────────────────────────────────────────────
    // MINT
    // ──────────────────────────────────────────────────────────

    describe('mint', () => {
        const mintDto = {
            eventId: EVENT_ID,
            ticketTypeId: TICKET_TYPE_ID,
            ownerWallet: OWNER_WALLET,
        };

        it('should mint a ticket with self-custody wallet inside $transaction', async () => {
            setupTransaction();
            mockPrisma.event.findUnique.mockResolvedValue(mockEvent());
            mockPrisma.ticketType.findUnique.mockResolvedValue(mockTicketType());
            mockPrisma.ticketType.updateMany.mockResolvedValue({ count: 1 });

            // Mock Solana NFT mint
            mockSolana.execute.mockResolvedValue({
                mintAddress: MINT_ADDRESS,
                ownerWallet: OWNER_WALLET,
                txSignature: 'tx-sig-1',
            });

            const created = mockTicket();
            mockPrisma.ticket.create.mockResolvedValue(created);

            const result = await service.mint(ORG_ID, mintDto);

            expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
            expect(mockPrisma.event.findUnique).toHaveBeenCalledWith({
                where: { id: EVENT_ID },
            });
            expect(mockPrisma.ticketType.updateMany).toHaveBeenCalledTimes(1);
            expect(mockSolana.execute).toHaveBeenCalledTimes(1);
            expect(mockPrisma.ticket.create).toHaveBeenCalledTimes(1);
            expect(result.id).toBe(TICKET_ID);
            expect(result.mintAddress).toBe(MINT_ADDRESS);
            expect(result.status).toBe('active');
        });

        it('should mint a ticket with custodial wallet (create before mint)', async () => {
            const custodialDto = {
                eventId: EVENT_ID,
                ticketTypeId: TICKET_TYPE_ID,
                contactType: 'email' as const,
                contactValue: 'user@example.com',
            };

            setupTransaction();
            mockPrisma.event.findUnique.mockResolvedValue(mockEvent());
            mockPrisma.ticketType.findUnique.mockResolvedValue(mockTicketType());
            mockPrisma.ticketType.updateMany.mockResolvedValue({ count: 1 });

            // Custodial wallet is created BEFORE mint (C3 fix)
            mockCustodialWallet.createWallet.mockResolvedValue({
                walletAddress: 'custodial-wallet-addr',
                authToken: 'auth-token-123',
            });

            mockSolana.execute.mockResolvedValue({
                mintAddress: MINT_ADDRESS,
                ownerWallet: 'custodial-wallet-addr',
                txSignature: 'tx-sig-2',
            });

            mockPrisma.ticket.create.mockResolvedValue(mockTicket());
            mockCustodialWallet.linkToTicket.mockResolvedValue(undefined);

            const result = await service.mint(ORG_ID, custodialDto);

            // Verify custodial wallet created before mint (with tx client)
            expect(mockCustodialWallet.createWallet).toHaveBeenCalledWith(
                'email',
                'user@example.com',
                expect.anything(), // tx client
            );
            // Verify linkToTicket called after ticket creation (with tx client)
            expect(mockCustodialWallet.linkToTicket).toHaveBeenCalledWith(
                'custodial-wallet-addr',
                TICKET_ID,
                expect.anything(), // tx client
            );
            expect(result.authToken).toBe('auth-token-123');
        });

        it('should rollback mintedCount when Solana mint fails (C1)', async () => {
            setupTransaction();
            mockPrisma.event.findUnique.mockResolvedValue(mockEvent());
            mockPrisma.ticketType.findUnique.mockResolvedValue(mockTicketType());
            mockPrisma.ticketType.updateMany.mockResolvedValue({ count: 1 });

            // Solana mint fails
            mockSolana.execute.mockRejectedValue(
                new Error('All RPC endpoints exhausted'),
            );

            // The $transaction should reject, rolling back mintedCount
            await expect(
                service.mint(ORG_ID, mintDto),
            ).rejects.toThrow('All RPC endpoints exhausted');

            // Ticket should NOT be created
            expect(mockPrisma.ticket.create).not.toHaveBeenCalled();
        });

        it('should throw 409 when max supply reached', async () => {
            setupTransaction();
            mockPrisma.event.findUnique.mockResolvedValue(mockEvent());
            mockPrisma.ticketType.findUnique.mockResolvedValue(
                mockTicketType({ mintedCount: 100, maxSupply: 100 }),
            );
            mockPrisma.ticketType.updateMany.mockResolvedValue({ count: 0 });

            await expect(
                service.mint(ORG_ID, mintDto),
            ).rejects.toThrow(ConflictException);
        });

        it('should throw 404 when event not found', async () => {
            setupTransaction();
            mockPrisma.event.findUnique.mockResolvedValue(null);

            await expect(
                service.mint(ORG_ID, mintDto),
            ).rejects.toThrow(NotFoundException);
        });

        it('should throw 404 when wrong organizer (IDOR-safe)', async () => {
            setupTransaction();
            mockPrisma.event.findUnique.mockResolvedValue(
                mockEvent({ organizerId: OTHER_ORG_ID }),
            );

            await expect(
                service.mint(ORG_ID, mintDto),
            ).rejects.toThrow(NotFoundException);
        });

        it('should throw 409 when event is not active', async () => {
            setupTransaction();
            mockPrisma.event.findUnique.mockResolvedValue(
                mockEvent({ status: 'draft' }),
            );

            await expect(
                service.mint(ORG_ID, mintDto),
            ).rejects.toThrow(ConflictException);
        });
    });

    // ──────────────────────────────────────────────────────────
    // FIND ONE
    // ──────────────────────────────────────────────────────────

    describe('findOne', () => {
        it('should return ticket details with relations for the owner', async () => {
            const ticket = {
                ...mockTicket(),
                event: {
                    id: EVENT_ID,
                    title: 'DevConf 2026',
                    venue: 'Almaty Arena',
                    startAt: new Date(),
                    endAt: null,
                    status: 'active',
                    organizerId: ORG_ID,
                },
                ticketType: {
                    id: TICKET_TYPE_ID,
                    name: 'Standard',
                    description: null,
                    maxEntries: 1,
                    transferable: false,
                },
            };
            mockPrisma.ticket.findUnique.mockResolvedValue(ticket);

            const result = await service.findOne(TICKET_ID, ORG_ID);

            expect(result.id).toBe(TICKET_ID);
            expect(result.event.title).toBe('DevConf 2026');
            expect(result.ticketType.name).toBe('Standard');
        });

        it('should throw 404 when ticket not found', async () => {
            mockPrisma.ticket.findUnique.mockResolvedValue(null);

            await expect(
                service.findOne('nonexistent', ORG_ID),
            ).rejects.toThrow(NotFoundException);
        });

        it('should throw 404 for wrong organizer (IDOR-safe, C2)', async () => {
            const ticket = {
                ...mockTicket(),
                event: {
                    id: EVENT_ID,
                    title: 'DevConf 2026',
                    venue: 'Almaty Arena',
                    startAt: new Date(),
                    endAt: null,
                    status: 'active',
                    organizerId: OTHER_ORG_ID,
                },
                ticketType: {
                    id: TICKET_TYPE_ID,
                    name: 'Standard',
                    description: null,
                    maxEntries: 1,
                    transferable: false,
                },
            };
            mockPrisma.ticket.findUnique.mockResolvedValue(ticket);

            await expect(
                service.findOne(TICKET_ID, ORG_ID),
            ).rejects.toThrow(NotFoundException);
        });
    });

    // ──────────────────────────────────────────────────────────
    // GENERATE QR
    // ──────────────────────────────────────────────────────────

    describe('generateQr', () => {
        it('should return a signed QR payload with nonce and expiration', async () => {
            const ticket = {
                ...mockTicket(),
                event: mockEvent(),
            };
            mockPrisma.ticket.findUnique.mockResolvedValue(ticket);

            const result = await service.generateQr(TICKET_ID, ORG_ID);

            // Decode and verify the QR payload
            expect(result.qrPayload).toBeDefined();
            expect(result.expiresAt).toBeDefined();
            expect(result.refreshAfter).toBeDefined();

            const decoded = JSON.parse(
                Buffer.from(result.qrPayload, 'base64').toString(),
            );

            expect(decoded.v).toBe(1);
            expect(decoded.eid).toBe(EVENT_ID);
            expect(decoded.tid).toBe(TICKET_ID);
            expect(decoded.mint).toBe(MINT_ADDRESS);
            expect(decoded.wal).toBe(OWNER_WALLET);
            expect(decoded.non).toBeDefined();
            expect(decoded.sig).toBeDefined();

            // Verify exp is ~5 min in the future
            const now = Math.floor(Date.now() / 1000);
            expect(decoded.exp).toBeGreaterThan(now);
            expect(decoded.exp).toBeLessThanOrEqual(now + 300 + 2); // ±2s tolerance

            // Verify Ed25519 signature
            const { sig, ...message } = decoded;
            const messageBytes = Buffer.from(JSON.stringify(message));
            const sigBytes = bs58.decode(sig);
            const isValid = nacl.sign.detached.verify(
                messageBytes,
                sigBytes,
                gateKeypair.publicKey,
            );
            expect(isValid).toBe(true);
        });

        it('should throw 404 for wrong organizer', async () => {
            const ticket = {
                ...mockTicket(),
                event: mockEvent({ organizerId: OTHER_ORG_ID }),
            };
            mockPrisma.ticket.findUnique.mockResolvedValue(ticket);

            await expect(
                service.generateQr(TICKET_ID, ORG_ID),
            ).rejects.toThrow(NotFoundException);
        });

        it('should throw 409 for non-active ticket', async () => {
            const ticket = {
                ...mockTicket({ status: 'revoked' }),
                event: mockEvent(),
            };
            mockPrisma.ticket.findUnique.mockResolvedValue(ticket);

            await expect(
                service.generateQr(TICKET_ID, ORG_ID),
            ).rejects.toThrow(ConflictException);
        });

        it('should throw 404 when ticket not found', async () => {
            mockPrisma.ticket.findUnique.mockResolvedValue(null);

            await expect(
                service.generateQr('nonexistent', ORG_ID),
            ).rejects.toThrow(NotFoundException);
        });
    });

    // ──────────────────────────────────────────────────────────
    // REVOKE
    // ──────────────────────────────────────────────────────────

    describe('revoke', () => {
        it('should revoke an active ticket', async () => {
            const ticket = {
                ...mockTicket(),
                event: mockEvent(),
            };
            mockPrisma.ticket.findUnique.mockResolvedValue(ticket);

            const revokedTicket = mockTicket({
                status: 'revoked',
                updatedAt: new Date(),
            });
            mockPrisma.ticket.update.mockResolvedValue(revokedTicket);

            const result = await service.revoke(TICKET_ID, ORG_ID);

            expect(mockPrisma.ticket.update).toHaveBeenCalledWith({
                where: { id: TICKET_ID },
                data: { status: 'revoked' },
            });
            expect(result.id).toBe(TICKET_ID);
            expect(result.status).toBe('revoked');
        });

        it('should throw 409 when ticket is already revoked', async () => {
            const ticket = {
                ...mockTicket({ status: 'revoked' }),
                event: mockEvent(),
            };
            mockPrisma.ticket.findUnique.mockResolvedValue(ticket);

            await expect(
                service.revoke(TICKET_ID, ORG_ID),
            ).rejects.toThrow(ConflictException);
        });

        it('should throw 409 when ticket is used', async () => {
            const ticket = {
                ...mockTicket({ status: 'used' }),
                event: mockEvent(),
            };
            mockPrisma.ticket.findUnique.mockResolvedValue(ticket);

            await expect(
                service.revoke(TICKET_ID, ORG_ID),
            ).rejects.toThrow(ConflictException);
        });

        it('should throw 404 for wrong organizer (IDOR-safe)', async () => {
            const ticket = {
                ...mockTicket(),
                event: mockEvent({ organizerId: OTHER_ORG_ID }),
            };
            mockPrisma.ticket.findUnique.mockResolvedValue(ticket);

            await expect(
                service.revoke(TICKET_ID, ORG_ID),
            ).rejects.toThrow(NotFoundException);
        });

        it('should throw 404 when ticket not found', async () => {
            mockPrisma.ticket.findUnique.mockResolvedValue(null);

            await expect(
                service.revoke('nonexistent', ORG_ID),
            ).rejects.toThrow(NotFoundException);
        });
    });
});
