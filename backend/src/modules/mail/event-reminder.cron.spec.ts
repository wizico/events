import { Test, TestingModule } from '@nestjs/testing';
import { EventReminderCron } from './event-reminder.cron';
import { PrismaService } from '../../prisma/prisma.service';
import { MailService } from './mail.service';

// ─── Mocks ────────────────────────────────────────────────────

const mockPrisma = {
    event: {
        findMany: jest.fn(),
    },
    order: {
        findMany: jest.fn(),
    },
};

const mockMailService = {
    sendEventReminder: jest.fn().mockResolvedValue(undefined),
};

describe('EventReminderCron', () => {
    let cron: EventReminderCron;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                EventReminderCron,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: MailService, useValue: mockMailService },
            ],
        }).compile();

        cron = module.get<EventReminderCron>(EventReminderCron);
        jest.clearAllMocks();
    });

    it('should do nothing when no events found', async () => {
        mockPrisma.event.findMany.mockResolvedValue([]);

        await cron.handleEventReminders();

        expect(mockMailService.sendEventReminder).not.toHaveBeenCalled();
    });

    it('should send reminders for events starting tomorrow', async () => {
        mockPrisma.event.findMany.mockResolvedValue([
            {
                id: 'event-1',
                title: 'DevConf',
                startAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
                venue: 'Almaty Arena',
            },
        ]);
        mockPrisma.order.findMany.mockResolvedValue([
            { buyerEmail: 'buyer1@test.com' },
            { buyerEmail: 'buyer2@test.com' },
        ]);

        await cron.handleEventReminders();

        expect(mockMailService.sendEventReminder).toHaveBeenCalledTimes(2);
        expect(mockMailService.sendEventReminder).toHaveBeenCalledWith(
            expect.objectContaining({
                to: 'buyer1@test.com',
                eventTitle: 'DevConf',
                venue: 'Almaty Arena',
            }),
        );
    });

    it('should handle multiple events', async () => {
        mockPrisma.event.findMany.mockResolvedValue([
            { id: 'e-1', title: 'Event A', startAt: new Date(Date.now() + 24 * 60 * 60 * 1000), venue: 'Venue A' },
            { id: 'e-2', title: 'Event B', startAt: new Date(Date.now() + 24 * 60 * 60 * 1000), venue: 'Venue B' },
        ]);
        mockPrisma.order.findMany
            .mockResolvedValueOnce([{ buyerEmail: 'a@test.com' }])
            .mockResolvedValueOnce([{ buyerEmail: 'b@test.com' }]);

        await cron.handleEventReminders();

        expect(mockMailService.sendEventReminder).toHaveBeenCalledTimes(2);
    });

    it('should continue sending when one email fails', async () => {
        mockPrisma.event.findMany.mockResolvedValue([
            { id: 'e-1', title: 'Event', startAt: new Date(Date.now() + 24 * 60 * 60 * 1000), venue: 'V' },
        ]);
        mockPrisma.order.findMany.mockResolvedValue([
            { buyerEmail: 'fail@test.com' },
            { buyerEmail: 'ok@test.com' },
        ]);

        mockMailService.sendEventReminder
            .mockRejectedValueOnce(new Error('SMTP error'))
            .mockResolvedValueOnce(undefined);

        // Should not throw
        await expect(cron.handleEventReminders()).resolves.toBeUndefined();
    });
});
