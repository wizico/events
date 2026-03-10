import { Module, Global } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MailService } from './mail.service';
import { EventReminderCron } from './event-reminder.cron';

@Global()
@Module({
    imports: [ConfigModule],
    providers: [MailService, EventReminderCron],
    exports: [MailService],
})
export class MailModule { }
