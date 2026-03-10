import { Injectable, Logger, Inject } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { MailService } from './mail.service';

/**
 * Cron job: send event reminders 24 hours before start.
 * Runs daily at 10:00 Asia/Almaty timezone.
 *
 * Finds active events starting tomorrow, then emails
 * all buyers with completed orders for those events.
 */
@Injectable()
export class EventReminderCron {
    private readonly logger = new Logger(EventReminderCron.name);

    constructor(
        @Inject(PrismaService) private readonly prisma: PrismaService,
        @Inject(MailService) private readonly mailService: MailService,
    ) { }

    @Cron('0 10 * * *', { timeZone: 'Asia/Almaty' })
    async handleEventReminders() {
        // M1 fix: compute "tomorrow" in Almaty time, then convert to UTC for DB query
        const almatyNow = new Date(
            new Date().toLocaleString('en-US', { timeZone: 'Asia/Almaty' }),
        );
        const tomorrowStart = new Date(almatyNow);
        tomorrowStart.setDate(tomorrowStart.getDate() + 1);
        tomorrowStart.setHours(0, 0, 0, 0);

        const tomorrowEnd = new Date(tomorrowStart);
        tomorrowEnd.setHours(23, 59, 59, 999);

        // Find events starting tomorrow (in Almaty time)
        const events = await this.prisma.event.findMany({
            where: {
                status: 'active',
                startAt: {
                    gte: tomorrowStart,
                    lte: tomorrowEnd,
                },
            },
            select: {
                id: true,
                title: true,
                startAt: true,
                venue: true,
            },
        });

        if (events.length === 0) return;

        this.logger.log(`Found ${events.length} event(s) starting tomorrow, sending reminders...`);

        for (const event of events) {
            // Get unique buyer emails for this event
            const orders = await this.prisma.order.findMany({
                where: {
                    eventId: event.id,
                    status: 'completed',
                    buyerEmail: { not: null },
                },
                select: {
                    buyerEmail: true,
                },
                distinct: ['buyerEmail'],
            });

            const eventDate = event.startAt
                ? new Date(event.startAt).toLocaleDateString('ru-RU', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                      timeZone: 'Asia/Almaty',
                  })
                : 'Дата уточняется';

            const eventTime = event.startAt
                ? new Date(event.startAt).toLocaleTimeString('ru-RU', {
                      hour: '2-digit',
                      minute: '2-digit',
                      timeZone: 'Asia/Almaty',
                  })
                : '';

            // C2 fix: parallel send via Promise.allSettled
            const results = await Promise.allSettled(
                orders
                    .filter(o => o.buyerEmail)
                    .map(o => this.mailService.sendEventReminder({
                        to: o.buyerEmail!,
                        eventTitle: event.title,
                        eventDate,
                        eventTime,
                        venue: event.venue || 'Площадка уточняется',
                        walletUrl: '',
                    })),
            );

            const sent = results.filter(r => r.status === 'fulfilled').length;
            this.logger.log(`Event ${event.id}: sent ${sent}/${orders.length} reminder(s)`);
        }
    }
}
