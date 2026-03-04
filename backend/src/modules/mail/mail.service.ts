import { Injectable, Logger, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

export interface TicketEmailPayload {
    to: string;
    eventTitle: string;
    eventDate: string;
    venue: string;
    ticketType: string;
    seat?: string;
    authToken: string;
    mintAddress: string;
}

@Injectable()
export class MailService {
    private readonly logger = new Logger(MailService.name);
    private transporter: Transporter | null = null;
    private readonly enabled: boolean;
    private readonly from: string;
    private readonly frontendUrl: string;

    constructor(@Inject(ConfigService) private readonly config: ConfigService) {
        this.enabled = this.config.get('SMTP_ENABLED', 'false') === 'true';
        this.from = `"${this.config.get('SMTP_FROM_NAME', 'Crypto Ticketing')}" <${this.config.get('SMTP_FROM', 'noreply@example.com')}>`;
        this.frontendUrl = this.config.get('FRONTEND_URL', 'http://localhost:3000');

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

    /**
     * Send ticket delivery email with a link to the attendee wallet.
     */
    async sendTicketEmail(payload: TicketEmailPayload): Promise<void> {
        const walletUrl = `${this.frontendUrl}/t/${payload.authToken}`;
        const subject = `🎟️ Ваш билет на ${payload.eventTitle}`;
        const html = this.buildTicketHtml(payload, walletUrl);

        if (!this.enabled || !this.transporter) {
            this.logger.log(
                `[DRY-RUN] Would send ticket email to ${payload.to}\n` +
                `  Subject: ${subject}\n` +
                `  Wallet URL: ${walletUrl}`,
            );
            return;
        }

        try {
            const info = await this.transporter.sendMail({
                from: this.from,
                to: payload.to,
                subject,
                html,
            });
            this.logger.log(`Ticket email sent to ${payload.to} (messageId: ${info.messageId})`);
        } catch (error) {
            // Non-blocking: mint succeeded, email is best-effort
            this.logger.error(`Failed to send ticket email to ${payload.to}: ${error.message}`, error.stack);
        }
    }

    private buildTicketHtml(payload: TicketEmailPayload, walletUrl: string): string {
        const seatLine = payload.seat ? `<p style="margin:0;color:#aaa;">Место: <strong>${payload.seat}</strong></p>` : '';

        return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#0a0a0a;font-family:'Inter',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#0a0a0a;padding:40px 20px;">
    <tr><td align="center">
      <table width="520" cellpadding="0" cellspacing="0" style="background:#1a1a2e;border-radius:16px;overflow:hidden;">
        
        <!-- Header -->
        <tr><td style="background:linear-gradient(135deg,#667eea 0%,#764ba2 100%);padding:32px 40px;text-align:center;">
          <h1 style="margin:0;color:#fff;font-size:24px;font-weight:700;">🎟️ Ваш билет готов!</h1>
        </td></tr>

        <!-- Content -->
        <tr><td style="padding:32px 40px;">
          <h2 style="margin:0 0 8px;color:#fff;font-size:20px;">${payload.eventTitle}</h2>
          <p style="margin:0 0 4px;color:#aaa;">${payload.eventDate}</p>
          <p style="margin:0 0 16px;color:#aaa;">📍 ${payload.venue}</p>
          
          <div style="background:#0f0f23;border-radius:12px;padding:20px;margin-bottom:24px;">
            <p style="margin:0 0 4px;color:#aaa;">Тип билета: <strong style="color:#fff;">${payload.ticketType}</strong></p>
            ${seatLine}
            <p style="margin:8px 0 0;color:#555;font-size:12px;">Mint: ${payload.mintAddress.slice(0, 8)}...${payload.mintAddress.slice(-6)}</p>
          </div>

          <!-- CTA Button -->
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr><td align="center">
              <a href="${walletUrl}" 
                 style="display:inline-block;background:linear-gradient(135deg,#667eea 0%,#764ba2 100%);
                        color:#fff;text-decoration:none;padding:16px 48px;border-radius:12px;
                        font-size:16px;font-weight:600;letter-spacing:0.5px;">
                Открыть билет →
              </a>
            </td></tr>
          </table>

          <p style="margin:24px 0 0;color:#555;font-size:13px;text-align:center;">
            Или перейдите по ссылке:<br>
            <a href="${walletUrl}" style="color:#667eea;word-break:break-all;">${walletUrl}</a>
          </p>
        </td></tr>

        <!-- Footer -->
        <tr><td style="padding:20px 40px;border-top:1px solid #2a2a3e;text-align:center;">
          <p style="margin:0;color:#444;font-size:12px;">
            Билет подтверждён на блокчейне Solana ✅
          </p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
    }
}
