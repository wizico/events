import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { VerifyService, VerifyResult } from './verify.service';
import { ScanLogBufferService } from './scan-log-buffer.service';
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
                { provide: ConfigService, useValue: mockConfig },
                { provide: ScanGateway, useValue: mockScanGateway },
            ],
        }).compile();

        service = module.get<VerifyService>(VerifyService);
        service.onModuleInit();
        jest.clearAllMocks();
    });

    // ──────────────────────────────────────────────────────────
    // VALID TICKET → 200 ✅
    // ──────────────────────────────────────────────────────────

    describe('valid ticket', () => {
        it('should return result=valid and increment entry_count', async () => {
            const payload = createSignedPayload();

            // Mock: event lookup
            mockPrisma.$queryRaw.mockResolvedValueOnce([mockEventRow()]);

            // Mock: $transaction runs the callback
            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                // Inside transaction: SELECT FOR UPDATE returns the ticket
                mockPrisma.$queryRaw.mockResolvedValueOnce([mockTicketRow()]);
                // Inside transaction: UPDATE returns 1 row
                mockPrisma.$executeRaw.mockResolvedValueOnce(1);
                return fn(mockPrisma);
            });

            const result = await service.verify(payload, 'gate-main', '127.0.0.1');

            expect(result.result).toBe('valid');
            expect((result as any).ticket.id).toBe(TICKET_ID);
            expect((result as any).ticket.entryCount).toBe(1);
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
        });
    });

    // ──────────────────────────────────────────────────────────
    // ALREADY USED → 409 ❌
    // ──────────────────────────────────────────────────────────

    describe('already used ticket', () => {
        it('should return result=used when ticket status is used', async () => {
            const payload = createSignedPayload();

            // Mock: event lookup
            mockPrisma.$queryRaw.mockResolvedValueOnce([mockEventRow()]);

            // Mock: $transaction with used ticket
            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                mockPrisma.$queryRaw.mockResolvedValueOnce([
                    mockTicketRow({
                        status: 'used',
                        entry_count: 1,
                        used_at: new Date('2026-06-15T09:45:00Z'),
                    }),
                ]);
                return fn(mockPrisma);
            });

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
            // Create payload with exp in the past
            const payload = createSignedPayload({
                exp: Math.floor(Date.now() / 1000) - 60, // 1 min ago
            });

            const result = await service.verify(payload, 'gate-main', '127.0.0.1');

            expect(result.result).toBe('invalid');
            expect((result as any).reason).toBe('QR expired');

            // Should NOT have queried DB (fails before DB check)
            expect(mockPrisma.$transaction).not.toHaveBeenCalled();
        });
    });

    // ──────────────────────────────────────────────────────────
    // INVALID SIGNATURE → 400 ❌
    // ──────────────────────────────────────────────────────────

    describe('invalid signature', () => {
        it('should return result=invalid when signature does not match gate pubkey', async () => {
            // Sign with a DIFFERENT keypair than the event's gate authority
            const payload = createSignedPayload({}, wrongKeypair);

            // Mock: event lookup returns event with CORRECT pubkey
            mockPrisma.$queryRaw.mockResolvedValueOnce([mockEventRow()]);

            const result = await service.verify(payload, 'gate-main', '127.0.0.1');

            expect(result.result).toBe('invalid');
            expect((result as any).reason).toBe('Bad signature');

            // Should NOT have entered the transaction
            expect(mockPrisma.$transaction).not.toHaveBeenCalled();
        });
    });

    // ──────────────────────────────────────────────────────────
    // RACE CONDITION → only 1 passes
    // ──────────────────────────────────────────────────────────

    describe('race condition (concurrent scans)', () => {
        it('should allow only 1 of 2 concurrent verifications for the same ticket', async () => {
            // Use different nonces for two concurrent requests
            const payload1 = createSignedPayload({ non: 'nonce-race-1' });
            const payload2 = createSignedPayload({ non: 'nonce-race-2' });

            // First call: event lookup succeeds for both
            mockPrisma.$queryRaw.mockResolvedValueOnce([mockEventRow()]); // for payload1
            mockPrisma.$queryRaw.mockResolvedValueOnce([mockEventRow()]); // for payload2

            let firstCallDone = false;

            // First transaction: succeeds — ticket is active, update works
            mockPrisma.$transaction
                .mockImplementationOnce(async (fn: Function) => {
                    // SELECT FOR UPDATE: ticket is active
                    mockPrisma.$queryRaw.mockResolvedValueOnce([mockTicketRow()]);
                    mockPrisma.$executeRaw.mockResolvedValueOnce(1);
                    const res = await fn(mockPrisma);
                    firstCallDone = true;
                    return res;
                })
                // Second transaction: ticket is now 'used' (changed by first)
                .mockImplementationOnce(async (fn: Function) => {
                    // SELECT FOR UPDATE: ticket is now 'used'
                    mockPrisma.$queryRaw.mockResolvedValueOnce([
                        mockTicketRow({
                            status: 'used',
                            entry_count: 1,
                            used_at: new Date(),
                        }),
                    ]);
                    return fn(mockPrisma);
                });

            // Run both concurrently
            const [result1, result2] = await Promise.all([
                service.verify(payload1, 'gate-A', '10.0.0.1'),
                service.verify(payload2, 'gate-B', '10.0.0.2'),
            ]);

            // Exactly 1 should be valid, 1 should be used
            const results = [result1.result, result2.result].sort();
            expect(results).toEqual(['used', 'valid']);

            // The successful one has ticket info
            const validResult = result1.result === 'valid' ? result1 : result2;
            expect((validResult as any).ticket.id).toBe(TICKET_ID);

            // The rejected one has reason
            const usedResult = result1.result === 'used' ? result1 : result2;
            expect((usedResult as any).reason).toContain('already used');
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
            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                mockPrisma.$queryRaw.mockResolvedValueOnce([mockTicketRow()]);
                return fn(mockPrisma);
            });

            const result = await service.verify(payload, 'gate-1', null);

            expect(result.result).toBe('invalid');
            expect((result as any).reason).toBe('Wallet mismatch');
        });

        it('should return invalid for ticket not found in transaction', async () => {
            const payload = createSignedPayload();

            mockPrisma.$queryRaw.mockResolvedValueOnce([mockEventRow()]);
            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                mockPrisma.$queryRaw.mockResolvedValueOnce([]); // no ticket
                return fn(mockPrisma);
            });

            const result = await service.verify(payload, 'gate-1', null);

            expect(result.result).toBe('invalid');
            expect((result as any).reason).toBe('Ticket not found');
        });

        it('should return used when max entries reached via entry_count', async () => {
            const payload = createSignedPayload();

            mockPrisma.$queryRaw.mockResolvedValueOnce([mockEventRow()]);
            mockPrisma.$transaction.mockImplementation(async (fn: Function) => {
                // entry_count already at max_entries
                mockPrisma.$queryRaw.mockResolvedValueOnce([
                    mockTicketRow({ entry_count: 1, max_entries: 1 }),
                ]);
                return fn(mockPrisma);
            });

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
            // $transaction should NOT be called (dry run doesn't write)
            expect(mockPrisma.$transaction).not.toHaveBeenCalled();
            // $executeRaw should NOT be called (no UPDATE)
            expect(mockPrisma.$executeRaw).not.toHaveBeenCalled();
        });
    });
});
