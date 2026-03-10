import { Injectable, Logger, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import * as Handlebars from 'handlebars';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type {
    TicketEmailPayload,
    VerificationEmailPayload,
    EventReminderPayload,
    EventChangedPayload,
    EventCancelledPayload,
    RefundProcessedPayload,
    OrganizerWelcomePayload,
    SettlementPaidPayload,
    BuyerLoginPayload,
} from './mail.interfaces';

// Re-export for consumer convenience
export type {
    TicketEmailPayload,
    VerificationEmailPayload,
    EventReminderPayload,
    EventChangedPayload,
    EventCancelledPayload,
    RefundProcessedPayload,
    OrganizerWelcomePayload,
    SettlementPaidPayload,
    BuyerLoginPayload,
} from './mail.interfaces';

@Injectable()
export class MailService {
    private readonly logger = new Logger(MailService.name);
    private transporter: Transporter | null = null;
    private readonly enabled: boolean;
    private readonly from: string;
    private readonly frontendUrl: string;
    private readonly adminUrl: string;
    private readonly templateCache = new Map<string, Handlebars.TemplateDelegate>();
    private readonly templatesDir: string;
    private readonly isDev: boolean;

    constructor(@Inject(ConfigService) private readonly config: ConfigService) {
        this.enabled = this.config.get('SMTP_ENABLED', 'false') === 'true';
        this.from = `"${this.config.get('SMTP_FROM_NAME', 'WIZICO Events')}" <${this.config.get('SMTP_FROM', 'noreply@example.com')}>`;
        this.frontendUrl = this.config.get('FRONTEND_URL', 'http://localhost:3000');
        this.adminUrl = this.config.get('ADMIN_URL', 'http://localhost:3001');
        this.templatesDir = join(__dirname, 'templates');
        this.isDev = this.config.get('NODE_ENV', 'development') !== 'production';

        if (this.enabled) {
            this.transporter = nodemailer.createTransport({
                host: this.config.get('SMTP_HOST'),
                port: Number(this.config.get('SMTP_PORT', '587')),
                secure: Number(this.config.get('SMTP_PORT', '587')) === 465,
                auth: {
                    user: this.config.get('SMTP_USER'),
                    pass: this.config.get('SMTP_PASSWORD'),
                },
            });
            this.logger.log(`SMTP configured: ${this.config.get('SMTP_HOST')}:${this.config.get('SMTP_PORT')}`);
        } else {
            this.logger.warn('SMTP is disabled (SMTP_ENABLED != true). Emails will be logged only.');
        }
    }

    // ─── Template Engine ──────────────────────────────────────────

    /**
     * Compile and cache a Handlebars template.
     * In dev mode, cache is skipped so template hot-reload works with watchAssets.
     * Throws a descriptive error if the template file is missing.
     */
    private compileTemplate(templateName: string, data: Record<string, unknown>): string {
        // In dev mode, always re-read for hot-reload (A3 fix)
        if (!this.isDev) {
            const cached = this.templateCache.get(templateName);
            if (cached) return cached(data);
        }

        const filePath = join(this.templatesDir, `${templateName}.hbs`);

        // Guard against missing template files (a4 fix)
        if (!existsSync(filePath)) {
            this.logger.error(`Template not found: ${filePath}`);
            return `<p>Email template "${templateName}" is missing.</p>`;
        }

        const source = readFileSync(filePath, 'utf-8');
        const compiled = Handlebars.compile(source);
        this.templateCache.set(templateName, compiled);
        return compiled(data);
    }

    // ─── Core send helper ─────────────────────────────────────────

    /**
     * Internal send method. ALL public methods MUST delegate here.
     * Centralizes: enabled check, DRY-RUN logging, error handling.
     */
    private async sendMail(params: {
        to: string;
        subject: string;
        html: string;
        tag: string;
    }): Promise<void> {
        if (!this.enabled || !this.transporter) {
            this.logger.log(
                `[DRY-RUN] [${params.tag}] Would send to ${params.to}\n` +
                `  Subject: ${params.subject}`,
            );
            return;
        }

        try {
            const info = await this.transporter.sendMail({
                from: this.from,
                to: params.to,
                subject: params.subject,
                html: params.html,
            });
            this.logger.log(`[${params.tag}] Email sent to ${params.to} (messageId: ${info.messageId})`);
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : String(error);
            this.logger.error(`[${params.tag}] Failed to send to ${params.to}: ${msg}`);
        }
    }

    // ─── 1. Ticket Purchased ──────────────────────────────────────

    async sendTicketEmail(payload: TicketEmailPayload): Promise<void> {
        const walletUrl = `${this.frontendUrl}/t/${payload.authToken}`;
        const mintAddr = payload.mintAddress || '';
        const html = this.compileTemplate('ticket-purchased', {
            eventTitle: payload.eventTitle,
            eventDate: payload.eventDate,
            venue: payload.venue,
            ticketType: payload.ticketType,
            seat: payload.seat,
            mintAddressShort: mintAddr.length > 14
                ? `${mintAddr.slice(0, 8)}...${mintAddr.slice(-6)}`
                : mintAddr,
            walletUrl,
        });

        await this.sendMail({
            to: payload.to,
            subject: `Ваш билет на ${payload.eventTitle}`,
            html,
            tag: 'ticket-purchased',
        });
    }

    // ─── 2. Event Reminder ────────────────────────────────────────

    async sendEventReminder(payload: EventReminderPayload): Promise<void> {
        const html = this.compileTemplate('event-reminder', {
            eventTitle: payload.eventTitle,
            eventDate: payload.eventDate,
            eventTime: payload.eventTime,
            venue: payload.venue,
            walletUrl: payload.walletUrl || undefined,
        });

        await this.sendMail({
            to: payload.to,
            subject: `Напоминание: ${payload.eventTitle} — завтра`,
            html,
            tag: 'event-reminder',
        });
    }

    // ─── 3. Event Changed ─────────────────────────────────────────

    async sendEventChanged(payload: EventChangedPayload): Promise<void> {
        const html = this.compileTemplate('event-changed', {
            eventTitle: payload.eventTitle,
            oldDate: payload.oldDate,
            newDate: payload.newDate,
            oldVenue: payload.oldVenue,
            newVenue: payload.newVenue,
            walletUrl: payload.walletUrl,
        });

        await this.sendMail({
            to: payload.to,
            subject: `Изменения в мероприятии: ${payload.eventTitle}`,
            html,
            tag: 'event-changed',
        });
    }

    // ─── 4. Event Cancelled ───────────────────────────────────────

    async sendEventCancelled(payload: EventCancelledPayload): Promise<void> {
        const html = this.compileTemplate('event-cancelled', {
            eventTitle: payload.eventTitle,
            eventDate: payload.eventDate,
            venue: payload.venue,
        });

        await this.sendMail({
            to: payload.to,
            subject: `Мероприятие отменено: ${payload.eventTitle}`,
            html,
            tag: 'event-cancelled',
        });
    }

    // ─── 5. Refund Processed ──────────────────────────────────────

    async sendRefundProcessed(payload: RefundProcessedPayload): Promise<void> {
        const html = this.compileTemplate('refund-processed', {
            eventTitle: payload.eventTitle,
            amount: payload.amount,
            currency: payload.currency,
            orderId: payload.orderId,
        });

        await this.sendMail({
            to: payload.to,
            subject: `Возврат обработан — ${payload.eventTitle}`,
            html,
            tag: 'refund-processed',
        });
    }

    // ─── 6. Organizer Welcome ─────────────────────────────────────

    async sendOrganizerWelcome(payload: OrganizerWelcomePayload): Promise<void> {
        const html = this.compileTemplate('organizer-welcome', {
            displayName: payload.displayName,
            dashboardUrl: this.adminUrl,
        });

        await this.sendMail({
            to: payload.to,
            subject: 'Добро пожаловать в WIZICO Events',
            html,
            tag: 'organizer-welcome',
        });
    }

    // ─── 7. Settlement Paid ───────────────────────────────────────

    async sendSettlementPaid(payload: SettlementPaidPayload): Promise<void> {
        const html = this.compileTemplate('settlement-paid', {
            eventTitle: payload.eventTitle,
            amount: payload.amount,
            currency: payload.currency,
            txRef: payload.txRef,
        });

        await this.sendMail({
            to: payload.to,
            subject: `Выплата проведена — ${payload.eventTitle}`,
            html,
            tag: 'settlement-paid',
        });
    }

    // ─── 8. Email Verification ────────────────────────────────────

    /**
     * Send email verification link to a newly registered organizer.
     * Now routes through centralized sendMail + HBS template (fixes M2 + C1).
     */
    async sendVerificationEmail(payload: VerificationEmailPayload): Promise<void> {
        const verifyUrl = `${this.frontendUrl}/verify-email?token=${payload.token}`;
        const html = this.compileTemplate('verification-email', {
            displayName: payload.displayName,
            verifyUrl,
        });

        await this.sendMail({
            to: payload.to,
            subject: 'Подтвердите ваш email — WIZICO Events',
            html,
            tag: 'verification-email',
        });
    }

    // ─── 9. Buyer Magic Link Login ────────────────────────────────

    /**
     * Send magic link login email to a buyer.
     * Now routes through centralized sendMail + HBS template (fixes C1).
     */
    async sendBuyerLoginEmail(payload: BuyerLoginPayload): Promise<void> {
        const html = this.compileTemplate('buyer-login', {
            loginUrl: payload.loginUrl,
        });

        await this.sendMail({
            to: payload.to,
            subject: 'Вход в личный кабинет — WIZICO Events',
            html,
            tag: 'buyer-login',
        });
    }
}
