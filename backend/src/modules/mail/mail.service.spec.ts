import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { MailService } from './mail.service';

// ─── Mock nodemailer ──────────────────────────────────────────

const mockSendMail = jest.fn().mockResolvedValue({ messageId: 'test-msg-id' });

jest.mock('nodemailer', () => ({
    createTransport: jest.fn(() => ({ sendMail: mockSendMail })),
}));

// ─── Mock fs for template reading ─────────────────────────────

jest.mock('node:fs', () => ({
    readFileSync: jest.fn(() => '<html>{{eventTitle}} {{venue}}</html>'),
    existsSync: jest.fn(() => true),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const fsMock = require('node:fs') as {
    readFileSync: jest.Mock;
    existsSync: jest.Mock;
};

// ─── Test Setup ───────────────────────────────────────────────

const createConfig = (enabled: boolean) => ({
    get: jest.fn((key: string, defaultValue?: string) => {
        const config: Record<string, string> = {
            SMTP_ENABLED: enabled ? 'true' : 'false',
            SMTP_HOST: 'smtp.test.com',
            SMTP_PORT: '587',
            SMTP_USER: 'user',
            SMTP_PASSWORD: 'pass',
            SMTP_FROM_NAME: 'WIZICO Events',
            SMTP_FROM: 'noreply@test.com',
            FRONTEND_URL: 'https://app.test.com',
            ADMIN_URL: 'https://admin.test.com',
            NODE_ENV: 'production',
        };
        return config[key] ?? defaultValue ?? '';
    }),
});

describe('MailService', () => {
    let service: MailService;

    // ── SMTP ENABLED ────────────────────────────────────────

    describe('with SMTP enabled', () => {
        beforeEach(async () => {
            const module: TestingModule = await Test.createTestingModule({
                providers: [
                    MailService,
                    { provide: ConfigService, useValue: createConfig(true) },
                ],
            }).compile();

            service = module.get<MailService>(MailService);
            jest.clearAllMocks();
            fsMock.existsSync.mockReturnValue(true);
            fsMock.readFileSync.mockReturnValue('<html>{{eventTitle}} {{venue}}</html>');
        });

        it('should send ticket-purchased email', async () => {
            await service.sendTicketEmail({
                to: 'buyer@test.com',
                eventTitle: 'DevConf',
                eventDate: '15 марта 2026',
                venue: 'Almaty Arena',
                ticketType: 'Standard',
                authToken: 'token-123',
                mintAddress: 'ABCDEFGH12345IJKLM',
            });

            expect(mockSendMail).toHaveBeenCalledWith(
                expect.objectContaining({
                    to: 'buyer@test.com',
                    subject: 'Ваш билет на DevConf',
                }),
            );
        });

        it('should send event-reminder email', async () => {
            await service.sendEventReminder({
                to: 'buyer@test.com',
                eventTitle: 'DevConf',
                eventDate: '15 марта 2026',
                eventTime: '19:00',
                venue: 'Almaty Arena',
                walletUrl: 'https://app.test.com/t/abc',
            });

            expect(mockSendMail).toHaveBeenCalledWith(
                expect.objectContaining({
                    to: 'buyer@test.com',
                    subject: 'Напоминание: DevConf — завтра',
                }),
            );
        });

        it('should send event-changed email', async () => {
            await service.sendEventChanged({
                to: 'buyer@test.com',
                eventTitle: 'DevConf',
                newDate: '20 марта 2026',
                oldDate: '15 марта 2026',
            });

            expect(mockSendMail).toHaveBeenCalledWith(
                expect.objectContaining({
                    to: 'buyer@test.com',
                    subject: 'Изменения в мероприятии: DevConf',
                }),
            );
        });

        it('should send event-cancelled email', async () => {
            await service.sendEventCancelled({
                to: 'buyer@test.com',
                eventTitle: 'DevConf',
                eventDate: '15 марта 2026',
                venue: 'Almaty Arena',
            });

            expect(mockSendMail).toHaveBeenCalledWith(
                expect.objectContaining({
                    to: 'buyer@test.com',
                    subject: 'Мероприятие отменено: DevConf',
                }),
            );
        });

        it('should send refund-processed email', async () => {
            await service.sendRefundProcessed({
                to: 'buyer@test.com',
                eventTitle: 'DevConf',
                amount: '5000',
                currency: 'KZT',
                orderId: 'order-123',
            });

            expect(mockSendMail).toHaveBeenCalledWith(
                expect.objectContaining({
                    to: 'buyer@test.com',
                    subject: 'Возврат обработан — DevConf',
                }),
            );
        });

        it('should send organizer-welcome email', async () => {
            await service.sendOrganizerWelcome({
                to: 'organizer@test.com',
                displayName: 'John',
            });

            expect(mockSendMail).toHaveBeenCalledWith(
                expect.objectContaining({
                    to: 'organizer@test.com',
                    subject: 'Добро пожаловать в WIZICO Events',
                }),
            );
        });

        it('should send settlement-paid email', async () => {
            await service.sendSettlementPaid({
                to: 'organizer@test.com',
                eventTitle: 'DevConf',
                amount: '150000',
                currency: 'KZT',
                txRef: 'TX-001',
            });

            expect(mockSendMail).toHaveBeenCalledWith(
                expect.objectContaining({
                    to: 'organizer@test.com',
                    subject: 'Выплата проведена — DevConf',
                }),
            );
        });

        it('should send verification email via HBS template', async () => {
            await service.sendVerificationEmail({
                to: 'organizer@test.com',
                displayName: 'John',
                token: 'verify-token-123',
            });

            expect(mockSendMail).toHaveBeenCalledWith(
                expect.objectContaining({
                    to: 'organizer@test.com',
                    subject: 'Подтвердите ваш email — WIZICO Events',
                }),
            );
        });

        it('should send buyer-login email via HBS template', async () => {
            await service.sendBuyerLoginEmail({
                to: 'buyer@test.com',
                loginUrl: 'https://app.test.com/t/buyer/token-123',
            });

            expect(mockSendMail).toHaveBeenCalledWith(
                expect.objectContaining({
                    to: 'buyer@test.com',
                    subject: 'Вход в личный кабинет — WIZICO Events',
                }),
            );
        });

        // Q1: error handling test
        it('should log error and not throw when sendMail rejects', async () => {
            mockSendMail.mockRejectedValueOnce(new Error('SMTP connection refused'));

            // Should NOT throw
            await expect(
                service.sendTicketEmail({
                    to: 'buyer@test.com',
                    eventTitle: 'DevConf',
                    eventDate: '15 марта 2026',
                    venue: 'Almaty Arena',
                    ticketType: 'Standard',
                    authToken: 'token-123',
                    mintAddress: 'ABCDEFGH12345IJKLM',
                }),
            ).resolves.toBeUndefined();
        });

        // a4: missing template test
        it('should return fallback HTML when template file is missing', async () => {
            fsMock.existsSync.mockReturnValue(false);

            await service.sendTicketEmail({
                to: 'buyer@test.com',
                eventTitle: 'DevConf',
                eventDate: '15 марта 2026',
                venue: 'Almaty Arena',
                ticketType: 'Standard',
                authToken: 'token-123',
                mintAddress: 'ABCDEFGH12345IJKLM',
            });

            expect(mockSendMail).toHaveBeenCalledWith(
                expect.objectContaining({
                    html: expect.stringContaining('template'),
                }),
            );
        });

        // q6: empty mintAddress edge case
        it('should handle empty mintAddress without crashing', async () => {
            await expect(
                service.sendTicketEmail({
                    to: 'buyer@test.com',
                    eventTitle: 'DevConf',
                    eventDate: '15 марта 2026',
                    venue: 'Almaty Arena',
                    ticketType: 'Standard',
                    authToken: 'token-123',
                    mintAddress: '',
                }),
            ).resolves.toBeUndefined();
        });
    });

    // ── SMTP DISABLED (DRY-RUN) ─────────────────────────────

    describe('with SMTP disabled (DRY-RUN)', () => {
        beforeEach(async () => {
            const module: TestingModule = await Test.createTestingModule({
                providers: [
                    MailService,
                    { provide: ConfigService, useValue: createConfig(false) },
                ],
            }).compile();

            service = module.get<MailService>(MailService);
            jest.clearAllMocks();
            fsMock.existsSync.mockReturnValue(true);
        });

        it('should DRY-RUN ticket-purchased', async () => {
            await service.sendTicketEmail({
                to: 'buyer@test.com',
                eventTitle: 'DevConf',
                eventDate: '15 марта 2026',
                venue: 'Almaty Arena',
                ticketType: 'Standard',
                authToken: 'token-123',
                mintAddress: 'ABCDEFGH12345IJKLM',
            });
            expect(mockSendMail).not.toHaveBeenCalled();
        });

        it('should DRY-RUN event-reminder', async () => {
            await service.sendEventReminder({
                to: 'buyer@test.com',
                eventTitle: 'DevConf',
                eventDate: '15 марта 2026',
                eventTime: '19:00',
                venue: 'Almaty Arena',
                walletUrl: 'https://app.test.com/t/abc',
            });
            expect(mockSendMail).not.toHaveBeenCalled();
        });

        // Q5: verification email DRY-RUN
        it('should DRY-RUN verification email', async () => {
            await service.sendVerificationEmail({
                to: 'organizer@test.com',
                displayName: 'John',
                token: 'verify-token-123',
            });
            expect(mockSendMail).not.toHaveBeenCalled();
        });

        it('should DRY-RUN buyer-login email', async () => {
            await service.sendBuyerLoginEmail({
                to: 'buyer@test.com',
                loginUrl: 'https://app.test.com/t/buyer/token-123',
            });
            expect(mockSendMail).not.toHaveBeenCalled();
        });

        it('should DRY-RUN refund-processed', async () => {
            await service.sendRefundProcessed({
                to: 'buyer@test.com',
                eventTitle: 'DevConf',
                amount: '5000',
                currency: 'KZT',
                orderId: 'order-123',
            });
            expect(mockSendMail).not.toHaveBeenCalled();
        });
    });
});
