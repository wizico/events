import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { ConflictException } from '@nestjs/common';
import { VerifyService, VerifyResult } from './verify.service';
import { ScanLogBufferService } from './scan-log-buffer.service';
import { TicketCacheService } from './ticket-cache.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ScanGateway } from '../scan-logs/scan.gateway';
import nacl from 'tweetnacl';
import bs58 from 'bs58';

// ─── Test Keypair & Config ────────────────────────────────────

const gateKeypair = nacl.sign.keyPair();
const gatePubkeyBase58 = bs58.encode(gateKeypair.publicKey);

// A different keypair for invalid signature tests
const wrongKeypair = nacl.sign.keyPair();

const EVENT_ID = '550e8400-e29b-41d4-a716-446655440000';
const TICKET_ID = '770e8400-e29b-41d4-a716-446655440002';
const MINT_ADDRESS = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';
const OWNER_WALLET = 'BvZpFPgREzmYXCFQj3Ag6ogfJBF9dDrmagxLyFqBhWuP';

// ─── Helper: create signed QR payload ─────────────────────────

function createSignedPayload(
    overrides: Partial<{
        v: number;
        eid: string;
        tid: string;
        mint: string;
        wal: string;
        exp: number;
        non: string;
    }> = {},
    keypair: nacl.SignKeyPair = gateKeypair,
): string {
    const payload = {
        v: 1,
        eid: EVENT_ID,
        tid: TICKET_ID,
        mint: MINT_ADDRESS,
        wal: OWNER_WALLET,
        exp: Math.floor(Date.now() / 1000) + 300, // 5 min from now
        non: Math.random().toString(36).substring(2, 14),
        ...overrides,
    };

    const message = Buffer.from(JSON.stringify(payload));
    const signature = nacl.sign.detached(message, keypair.secretKey);

    const payloadWithSig = {
        ...payload,
        sig: bs58.encode(signature),
    };

    return Buffer.from(JSON.stringify(payloadWithSig)).toString('base64');
}

// ─── Mock PrismaService ───────────────────────────────────────

const mockPrisma = {
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
    $transaction: jest.fn(),
    scanLog: {
        createMany: jest.fn(),
    },
};

// ─── Mock ScanLogBufferService ────────────────────────────────

const mockScanLogBuffer = {
    push: jest.fn(),
    flush: jest.fn(),
};

// ─── Mock TicketCacheService ──────────────────────────────────

const mockTicketCache = {
    getTicket: jest.fn().mockResolvedValue(null), // default: cache miss
    setTicket: jest.fn().mockResolvedValue(undefined),
    invalidate: jest.fn().mockResolvedValue(undefined),
};

// ─── Mock ConfigService ───────────────────────────────────────

const mockConfig = {
    get: jest.fn((key: string) => {
        const config: Record<string, string> = {};
        return config[key] ?? '';
    }),
};

// ─── Mock ScanGateway ─────────────────────────────────────────

const mockScanGateway = {
    emitScan: jest.fn().mockResolvedValue(undefined),
};

// ─── Event & Ticket row factories ─────────────────────────────

function mockEventRow(overrides: Record<string, unknown> = {}) {
    return {
        id: EVENT_ID,
        title: 'DevConf Almaty 2026',
        status: 'active',
        gate_pubkey: gatePubkeyBase58,
        ...overrides,
    };
}

function mockTicketRow(overrides: Record<string, unknown> = {}) {
    return {
        id: TICKET_ID,
        event_id: EVENT_ID,
        type_id: 'type-uuid-1',
        mint_address: MINT_ADDRESS,
        owner_wallet: OWNER_WALLET,
        status: 'active',
        entry_count: 0,
        used_at: null,
        type_name: 'Standard',
        max_entries: 1,
        ...overrides,
    };
}

// ─── Tests ────────────────────────────────────────────────────

describe('VerifyService', () => {
    let service: VerifyService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                VerifyService,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: ScanLogBufferService, useValue: mockScanLogBuffer },
                { provide: TicketCacheService, useValue: mockTicketCache },
                { provide: ConfigService, useValue: mockConfig },
                { provide: ScanGateway, useValue: mockScanGateway },
            ],
        }).compile();

        service = module.get<VerifyService>(VerifyService);
        service.onModuleInit();
        jest.clearAllMocks();

        // Default: cache miss → DB read path
        mockTicketCache.getTicket.mockResolvedValue(null);
    });

    afterEach(() => {
        // Clean up interval timer to prevent Jest worker leak
        service.onModuleDestroy();
    });

    // ──────────────────────────────────────────────────────────
    // VALID TICKET → 200 ✅
    // ──────────────────────────────────────────────────────────

    describe('valid ticket', () => {
        it('should return result=valid with optimistic update', async () => {
            const payload = createSignedPayload();

            // Mock: event lookup
            mockPrisma.$queryRaw
                .mockResolvedValueOnce([mockEventRow()])           // event query
                .mockResolvedValueOnce([mockTicketRow()])           // ticket read (cache miss → DB)
                .mockResolvedValueOnce([mockTicketRow({            // optimistic UPDATE RETURNING
                    entry_count: 1,
                    status: 'used',
                })]);

            const result = await service.verify(payload, 'gate-main', '127.0.0.1');

            expect(result.result).toBe('valid');
            expect((result as any).ticket.id).toBe(TICKET_ID);
            expect((result as any).event.title).toBe('DevConf Almaty 2026');
            expect((result as any).scanId).toBeDefined();

            // Verify scan log was pushed
            expect(mockScanLogBuffer.push).toHaveBeenCalledWith(
                expect.objectContaining({
                    ticketId: TICKET_ID,
                    eventId: EVENT_ID,
                    result: 'valid',
                }),
            );

            // Verify cache was populated on read and invalidated after update
            expect(mockTicketCache.setTicket).toHaveBeenCalled();
            expect(mockTicketCache.invalidate).toHaveBeenCalledWith(TICKET_ID);
        });

        it('should use Redis cache on cache hit', async () => {
            const payload = createSignedPayload();

            // Cache HIT → skip DB read
            mockTicketCache.getTicket.mockResolvedValueOnce(mockTicketRow());

            // Mock: event lookup
            mockPrisma.$queryRaw
                .mockResolvedValueOnce([mockEventRow()])           // event query
                .mockResolvedValueOnce([mockTicketRow({            // optimistic UPDATE RETURNING
                    entry_count: 1,
                    status: 'used',
                })]);

            const result = await service.verify(payload, 'gate-main', '127.0.0.1');

            expect(result.result).toBe('valid');
            // Should NOT have called DB for ticket read (only event + update)
            expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(2); // event + update only
        });
    });

    // ──────────────────────────────────────────────────────────
    // ALREADY USED → ConflictException (optimistic lock) ❌
    // ──────────────────────────────────────────────────────────

    describe('already used ticket (optimistic conflict)', () => {
        it('should throw ConflictException when UPDATE RETURNING is empty', async () => {
            const payload = createSignedPayload();

            // Mock: event lookup + ticket read + empty RETURNING (conflict)
            mockPrisma.$queryRaw
                .mockResolvedValueOnce([mockEventRow()])           // event
                .mockResolvedValueOnce([mockTicketRow()])           // ticket read
                .mockResolvedValueOnce([]);                        // UPDATE RETURNING: empty = conflict

            await expect(
                service.verify(payload, 'gate-main', '127.0.0.1'),
            ).rejects.toThrow(ConflictException);
        });

        it('should return result=used when ticket status is already used', async () => {
            const payload = createSignedPayload();

            // Mock: event lookup
            mockPrisma.$queryRaw.mockResolvedValueOnce([mockEventRow()]);

            // Ticket status is already 'used' → fails pre-flight check
            mockPrisma.$queryRaw.mockResolvedValueOnce([
                mockTicketRow({
                    status: 'used',
                    entry_count: 1,
                    used_at: new Date('2026-06-15T09:45:00Z'),
                }),
            ]);

            const result = await service.verify(payload, 'gate-main', '127.0.0.1');

            expect(result.result).toBe('used');
            expect((result as any).reason).toContain('already used');
        });
    });

    // ──────────────────────────────────────────────────────────
    // EXPIRED QR → 400 ❌
    // ──────────────────────────────────────────────────────────

    describe('expired QR', () => {
        it('should return result=invalid when QR is expired', async () => {
            const payload = createSignedPayload({
                exp: Math.floor(Date.now() / 1000) - 60, // 1 min ago
            });

            const result = await service.verify(payload, 'gate-main', '127.0.0.1');

            expect(result.result).toBe('invalid');
            expect((result as any).reason).toBe('QR expired');

            // Should NOT have queried DB
            expect(mockPrisma.$queryRaw).not.toHaveBeenCalled();
        });
    });

    // ──────────────────────────────────────────────────────────
    // INVALID SIGNATURE → 400 ❌
    // ──────────────────────────────────────────────────────────

    describe('invalid signature', () => {
        it('should return result=invalid when signature does not match gate pubkey', async () => {
            const payload = createSignedPayload({}, wrongKeypair);

            mockPrisma.$queryRaw.mockResolvedValueOnce([mockEventRow()]);

            const result = await service.verify(payload, 'gate-main', '127.0.0.1');

            expect(result.result).toBe('invalid');
            expect((result as any).reason).toBe('Bad signature');
        });
    });

    // ──────────────────────────────────────────────────────────
    // RACE CONDITION → optimistic lock catches it
    // ──────────────────────────────────────────────────────────

    describe('race condition (concurrent scans)', () => {
        it('first scan succeeds, second gets ConflictException', async () => {
            const payload1 = createSignedPayload({ non: 'nonce-race-1' });
            const payload2 = createSignedPayload({ non: 'nonce-race-2' });

            // Both get event rows
            mockPrisma.$queryRaw.mockResolvedValueOnce([mockEventRow()]); // event for #1
            mockPrisma.$queryRaw.mockResolvedValueOnce([mockEventRow()]); // event for #2

            // Both read ticket (active)
            mockPrisma.$queryRaw.mockResolvedValueOnce([mockTicketRow()]); // ticket read #1
            mockPrisma.$queryRaw.mockResolvedValueOnce([mockTicketRow()]); // ticket read #2

            // First UPDATE succeeds
            mockPrisma.$queryRaw.mockResolvedValueOnce([mockTicketRow({ entry_count: 1, status: 'used' })]);
            // Second UPDATE: empty RETURNING (concurrent conflict)
            mockPrisma.$queryRaw.mockResolvedValueOnce([]);

            const results = await Promise.allSettled([
                service.verify(payload1, 'gate-A', '10.0.0.1'),
                service.verify(payload2, 'gate-B', '10.0.0.2'),
            ]);

            const outcomes = results.map(r =>
                r.status === 'fulfilled' ? r.value.result : 'conflict',
            );

            // One should succeed, one should conflict
            expect(outcomes).toContain('valid');
            expect(outcomes).toContain('conflict');
        });
    });

    // ──────────────────────────────────────────────────────────
    // ADDITIONAL EDGE CASES
    // ──────────────────────────────────────────────────────────

    describe('edge cases', () => {
        it('should return invalid for garbage base64', async () => {
            const result = await service.verify('not-valid-base64!!!', 'gate-1', null);

            expect(result.result).toBe('invalid');
            expect((result as any).reason).toContain('failed to decode');
        });

        it('should return invalid when event not found', async () => {
            const payload = createSignedPayload();
            mockPrisma.$queryRaw.mockResolvedValueOnce([]); // no event

            const result = await service.verify(payload, 'gate-1', null);

            expect(result.result).toBe('invalid');
            expect((result as any).reason).toBe('Event not found');
        });

        it('should return invalid when event is not active', async () => {
            const payload = createSignedPayload();
            mockPrisma.$queryRaw.mockResolvedValueOnce([
                mockEventRow({ status: 'completed' }),
            ]);

            const result = await service.verify(payload, 'gate-1', null);

            expect(result.result).toBe('invalid');
            expect((result as any).reason).toContain('not active');
        });

        it('should return invalid when wallet does not match', async () => {
            const payload = createSignedPayload({ wal: 'WrongWalletAddress1234567890abcdefghijkl' });

            mockPrisma.$queryRaw.mockResolvedValueOnce([mockEventRow()]);
            mockPrisma.$queryRaw.mockResolvedValueOnce([mockTicketRow()]);

            const result = await service.verify(payload, 'gate-1', null);

            expect(result.result).toBe('invalid');
            expect((result as any).reason).toBe('Wallet mismatch');
        });

        it('should return invalid for ticket not found', async () => {
            const payload = createSignedPayload();

            mockPrisma.$queryRaw.mockResolvedValueOnce([mockEventRow()]);
            mockPrisma.$queryRaw.mockResolvedValueOnce([]); // no ticket

            const result = await service.verify(payload, 'gate-1', null);

            expect(result.result).toBe('invalid');
            expect((result as any).reason).toBe('Ticket not found');
        });

        it('should return used when max entries reached via entry_count', async () => {
            const payload = createSignedPayload();

            mockPrisma.$queryRaw.mockResolvedValueOnce([mockEventRow()]);
            mockPrisma.$queryRaw.mockResolvedValueOnce([
                mockTicketRow({ entry_count: 1, max_entries: 1 }),
            ]);

            const result = await service.verify(payload, 'gate-1', null);

            expect(result.result).toBe('used');
            expect((result as any).reason).toContain('Max entries reached');
        });
    });

    // ──────────────────────────────────────────────────────────
    // DRY RUN
    // ──────────────────────────────────────────────────────────

    describe('dry-run', () => {
        it('should return valid without modifying state', async () => {
            const payload = createSignedPayload();

            // Mock event lookup
            mockPrisma.$queryRaw
                .mockResolvedValueOnce([mockEventRow()])     // event lookup
                .mockResolvedValueOnce([mockTicketRow()]);   // ticket lookup (no lock)

            const result = await service.dryRun(payload, 'gate-1', null);

            expect(result.result).toBe('valid');
            // No UPDATE should happen (dry run)
            expect(mockPrisma.$executeRaw).not.toHaveBeenCalled();
            // Cache invalidate should NOT be called (dry run)
            expect(mockTicketCache.invalidate).not.toHaveBeenCalled();
        });
    });
});
