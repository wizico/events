import { Test, TestingModule } from '@nestjs/testing';
import { SettlementsService } from './settlements.service';
import { PrismaService } from '../../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { NotFoundException, ConflictException } from '@nestjs/common';

// ─── Mocks ─────────────────────────────────────────────────────

const mockPrisma = {
    event: { findUnique: jest.fn(), findMany: jest.fn() },
    order: { aggregate: jest.fn(), count: jest.fn(), findMany: jest.fn() },
    settlement: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
    },
    organizer: { findUnique: jest.fn() },
    user: { findFirst: jest.fn() },
    // B1: appendNote uses $transaction — pass mock itself as tx client
    $transaction: jest.fn((cb: (tx: any) => Promise<any>) => cb(mockPrisma)),
};

const mockMailService = {
    sendSettlementPaid: jest.fn().mockResolvedValue(undefined),
};

const mockRedis = {
    set: jest.fn(),
    del: jest.fn(),
};

describe('SettlementsService', () => {
    let service: SettlementsService;

    beforeEach(async () => {
        jest.clearAllMocks();

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                SettlementsService,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: MailService, useValue: mockMailService },
                { provide: 'REDIS_CLIENT', useValue: mockRedis },
            ],
        }).compile();

        service = module.get<SettlementsService>(SettlementsService);
    });

    // ─── calculateSettlement ────────────────────────────────────

    describe('calculateSettlement', () => {
        it('should return null when event not found', async () => {
            mockPrisma.event.findUnique.mockResolvedValue(null);
            const result = await service.calculateSettlement('event-1');
            expect(result).toBeNull();
        });

        it('should return null when event has no organizer', async () => {
            mockPrisma.event.findUnique.mockResolvedValue({
                id: 'event-1',
                organizerId: null,
                startAt: new Date(),
                endAt: new Date(),
                title: 'Test',
            });
            const result = await service.calculateSettlement('event-1');
            expect(result).toBeNull();
        });

        it('should return null when no eligible fiat orders', async () => {
            mockPrisma.event.findUnique.mockResolvedValue({
                id: 'event-1',
                organizerId: 'org-1',
                startAt: new Date(),
                endAt: new Date(),
                title: 'Test',
            });
            mockPrisma.order.aggregate.mockResolvedValue({
                _sum: { totalAmount: null, serviceFee: null },
                _count: 0,
            });
            mockPrisma.order.count.mockResolvedValue(0);

            const result = await service.calculateSettlement('event-1');
            expect(result).toBeNull();
        });

        it('should create settlement with correct amounts', async () => {
            const startAt = new Date('2026-01-01');
            const endAt = new Date('2026-01-02');
            mockPrisma.event.findUnique.mockResolvedValue({
                id: 'event-1',
                organizerId: 'org-1',
                startAt,
                endAt,
                title: 'Concert',
            });
            mockPrisma.order.aggregate.mockResolvedValue({
                _sum: { totalAmount: 10000, serviceFee: 1500 },
                _count: 5,
            });
            mockPrisma.order.count.mockResolvedValue(0); // no SOL orders
            mockPrisma.settlement.create.mockResolvedValue({
                id: 'sett-1',
                organizerId: 'org-1',
                eventId: 'event-1',
                grossAmount: 10000,
                platformFee: 1500,
                netAmount: 8500,
                currency: 'KZT',
                status: 'pending',
            });

            const result = await service.calculateSettlement('event-1');

            expect(result).toBeDefined();
            expect(mockPrisma.settlement.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    organizerId: 'org-1',
                    eventId: 'event-1',
                    grossAmount: 10000,
                    platformFee: 1500,
                    netAmount: 8500,
                    currency: 'KZT',
                    status: 'pending',
                }),
            });
        });

        it('should note SOL order exclusion', async () => {
            mockPrisma.event.findUnique.mockResolvedValue({
                id: 'event-1',
                organizerId: 'org-1',
                startAt: new Date(),
                endAt: new Date(),
                title: 'Test',
            });
            mockPrisma.order.aggregate.mockResolvedValue({
                _sum: { totalAmount: 5000, serviceFee: 500 },
                _count: 3,
            });
            mockPrisma.order.count.mockResolvedValue(2); // 2 SOL orders
            mockPrisma.settlement.create.mockResolvedValue({ id: 'sett-1' });

            await service.calculateSettlement('event-1');

            const createCall = mockPrisma.settlement.create.mock.calls[0][0];
            expect(createCall.data.note).toContain('SOL orders excluded (2 шт.)');
        });

        it('should handle P2002 (idempotency) gracefully', async () => {
            mockPrisma.event.findUnique.mockResolvedValue({
                id: 'event-1',
                organizerId: 'org-1',
                startAt: new Date(),
                endAt: new Date(),
                title: 'Test',
            });
            mockPrisma.order.aggregate.mockResolvedValue({
                _sum: { totalAmount: 1000, serviceFee: 100 },
                _count: 1,
            });
            mockPrisma.order.count.mockResolvedValue(0);
            const error = new Error('Unique constraint');
            (error as any).code = 'P2002';
            mockPrisma.settlement.create.mockRejectedValue(error);

            const result = await service.calculateSettlement('event-1');
            expect(result).toBeNull();
        });
    });

    // ─── FSM Transitions (atomic) ──────────────────────────────

    describe('approveSettlement', () => {
        it('should approve a pending settlement', async () => {
            mockPrisma.settlement.updateMany.mockResolvedValue({ count: 1 });
            mockPrisma.settlement.findUnique.mockResolvedValue({ note: null });
            mockPrisma.settlement.update.mockResolvedValue({ id: 'sett-1', status: 'approved' });

            const result = await service.approveSettlement('sett-1');

            expect(result).toEqual({ id: 'sett-1', status: 'approved' });
            expect(mockPrisma.settlement.updateMany).toHaveBeenCalledWith({
                where: { id: 'sett-1', status: 'pending' },
                data: { status: 'approved' },
            });
        });

        it('should throw ConflictException if not pending', async () => {
            mockPrisma.settlement.updateMany.mockResolvedValue({ count: 0 });
            mockPrisma.settlement.findUnique.mockResolvedValue({ status: 'paid' });

            await expect(service.approveSettlement('sett-1')).rejects.toThrow(ConflictException);
        });

        it('should throw NotFoundException if settlement not found', async () => {
            mockPrisma.settlement.updateMany.mockResolvedValue({ count: 0 });
            mockPrisma.settlement.findUnique.mockResolvedValue(null);

            await expect(service.approveSettlement('sett-1')).rejects.toThrow(NotFoundException);
        });
    });

    describe('markAsPaid', () => {
        it('should mark approved settlement as paid', async () => {
            mockPrisma.settlement.findUnique.mockResolvedValue({
                id: 'sett-1',
                organizerId: 'org-1',
                status: 'approved',
                netAmount: 8500,
                currency: 'KZT',
                event: { title: 'Concert' },
                organizer: { id: 'org-1', email: 'org@test.com' },
                note: null,
            });
            mockPrisma.settlement.updateMany.mockResolvedValue({ count: 1 });
            mockPrisma.settlement.update.mockResolvedValue({});
            mockPrisma.organizer.findUnique.mockResolvedValue({ email: 'org@test.com' });

            const result = await service.markAsPaid('sett-1', {
                payoutReference: 'TXN-001',
            });

            expect(result).toEqual({ id: 'sett-1', status: 'paid' });
        });

        it('should throw NotFoundException if settlement not found', async () => {
            mockPrisma.settlement.findUnique.mockResolvedValue(null);

            await expect(
                service.markAsPaid('sett-1', { payoutReference: 'TX' }),
            ).rejects.toThrow(NotFoundException);
        });
    });

    describe('markAsFailed', () => {
        it('should fail a pending/approved settlement', async () => {
            mockPrisma.settlement.updateMany.mockResolvedValue({ count: 1 });
            mockPrisma.settlement.findUnique.mockResolvedValue({ note: null });
            mockPrisma.settlement.update.mockResolvedValue({});

            const result = await service.markAsFailed('sett-1', { reason: 'Bank error' });

            expect(result).toEqual({ id: 'sett-1', status: 'failed' });
            expect(mockPrisma.settlement.updateMany).toHaveBeenCalledWith({
                where: { id: 'sett-1', status: { in: ['pending', 'approved'] } },
                data: { status: 'failed' },
            });
        });

        it('should throw ConflictException if already paid', async () => {
            mockPrisma.settlement.updateMany.mockResolvedValue({ count: 0 });
            mockPrisma.settlement.findUnique.mockResolvedValue({ status: 'paid' });

            await expect(
                service.markAsFailed('sett-1', { reason: 'test' }),
            ).rejects.toThrow(ConflictException);
        });
    });

    describe('retrySettlement', () => {
        it('should retry a failed settlement', async () => {
            mockPrisma.settlement.updateMany.mockResolvedValue({ count: 1 });
            mockPrisma.settlement.findUnique.mockResolvedValue({ note: null });
            mockPrisma.settlement.update.mockResolvedValue({});

            const result = await service.retrySettlement('sett-1');

            expect(result).toEqual({ id: 'sett-1', status: 'pending' });
        });

        it('should throw ConflictException if not failed', async () => {
            mockPrisma.settlement.updateMany.mockResolvedValue({ count: 0 });
            mockPrisma.settlement.findUnique.mockResolvedValue({ status: 'approved' });

            await expect(service.retrySettlement('sett-1')).rejects.toThrow(ConflictException);
        });
    });

    // ─── Event Cancel Hook ─────────────────────────────────────

    describe('failOnEventCancel', () => {
        it('should auto-fail pending/approved settlement', async () => {
            mockPrisma.settlement.updateMany.mockResolvedValue({ count: 1 });
            mockPrisma.settlement.findUnique.mockResolvedValue({ id: 'sett-1', note: null });
            mockPrisma.settlement.update.mockResolvedValue({});

            await service.failOnEventCancel('event-1');

            expect(mockPrisma.settlement.updateMany).toHaveBeenCalledWith({
                where: {
                    eventId: 'event-1',
                    status: { in: ['pending', 'approved'] },
                },
                data: { status: 'failed' },
            });
        });

        it('should not fail if no settlement exists', async () => {
            mockPrisma.settlement.updateMany.mockResolvedValue({ count: 0 });

            await service.failOnEventCancel('event-1');

            expect(mockPrisma.settlement.update).not.toHaveBeenCalled();
        });
    });

    // ─── Cron ──────────────────────────────────────────────────

    describe('autoCreateSettlements', () => {
        it('should skip if lock already held', async () => {
            mockRedis.set.mockResolvedValue(null);

            await service.autoCreateSettlements();

            expect(mockPrisma.event.findMany).not.toHaveBeenCalled();
        });

        it('should acquire lock and process events', async () => {
            mockRedis.set.mockResolvedValue('OK');
            mockPrisma.event.findMany.mockResolvedValue([]);

            await service.autoCreateSettlements();

            expect(mockRedis.set).toHaveBeenCalledWith(
                'settlement:cron:lock', '1', 'EX', 300, 'NX',
            );
            expect(mockRedis.del).toHaveBeenCalledWith('settlement:cron:lock');
        });

        it('should release lock even on error', async () => {
            mockRedis.set.mockResolvedValue('OK');
            mockPrisma.event.findMany.mockRejectedValue(new Error('DB down'));

            await service.autoCreateSettlements();

            expect(mockRedis.del).toHaveBeenCalledWith('settlement:cron:lock');
        });
    });

    // ─── findAll ───────────────────────────────────────────────

    describe('findAll', () => {
        it('should handle string page/limit from query params', async () => {
            mockPrisma.settlement.findMany.mockResolvedValue([]);
            mockPrisma.settlement.count.mockResolvedValue(0);

            await service.findAll({ page: '2' as any, limit: '10' as any });

            expect(mockPrisma.settlement.findMany).toHaveBeenCalledWith(
                expect.objectContaining({ skip: 10, take: 10 }),
            );
        });

        it('should cap limit at 100', async () => {
            mockPrisma.settlement.findMany.mockResolvedValue([]);
            mockPrisma.settlement.count.mockResolvedValue(0);

            await service.findAll({ limit: 500 });

            expect(mockPrisma.settlement.findMany).toHaveBeenCalledWith(
                expect.objectContaining({ take: 100 }),
            );
        });
    });

    // ─── findOne ───────────────────────────────────────────────

    describe('findOne', () => {
        it('should throw NotFoundException if not found', async () => {
            mockPrisma.settlement.findUnique.mockResolvedValue(null);
            await expect(service.findOne('nonexistent')).rejects.toThrow(NotFoundException);
        });
    });
});
