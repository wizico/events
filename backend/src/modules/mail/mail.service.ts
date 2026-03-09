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

export interface VerificationEmailPayload {
  to: string;
  displayName: string;
  token: string;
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
    this.from = `"${this.config.get('SMTP_FROM_NAME', 'WIZICO Events')}" <${this.config.get('SMTP_FROM', 'noreply@example.com')}>`;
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
    const seatLine = payload.seat ? `<p style="margin:0;color:#666;">Место: <strong style="color:#1a1a1a;">${payload.seat}</strong></p>` : '';

    return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:'Inter',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:40px 20px;">
    <tr><td align="center">
      <table width="520" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.08);">
        
        <!-- Header -->
        <tr><td style="background:linear-gradient(135deg,#7C3AED 0%,#9945FF 100%);padding:32px 40px;text-align:center;">
          <h1 style="margin:0;color:#fff;font-size:24px;font-weight:700;">Ваш билет готов!</h1>
        </td></tr>

        <!-- Content -->
        <tr><td style="padding:32px 40px;">
          <h2 style="margin:0 0 8px;color:#1a1a1a;font-size:20px;">${payload.eventTitle}</h2>
          <p style="margin:0 0 4px;color:#666;">${payload.eventDate}</p>
          <p style="margin:0 0 16px;color:#666;">${payload.venue}</p>
          
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:20px;margin-bottom:24px;">
            <p style="margin:0 0 4px;color:#666;">Тип билета: <strong style="color:#1a1a1a;">${payload.ticketType}</strong></p>
            ${seatLine}
            <p style="margin:8px 0 0;color:#94a3b8;font-size:12px;">ID: ${payload.mintAddress.slice(0, 8)}...${payload.mintAddress.slice(-6)}</p>
          </div>

          <!-- CTA Button -->
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr><td align="center">
              <a href="${walletUrl}" 
                 style="display:inline-block;background:linear-gradient(135deg,#7C3AED 0%,#9945FF 100%);
                        color:#fff;text-decoration:none;padding:16px 48px;border-radius:12px;
                        font-size:16px;font-weight:600;letter-spacing:0.5px;">
                Открыть билет →
              </a>
            </td></tr>
          </table>

          <p style="margin:24px 0 0;color:#94a3b8;font-size:13px;text-align:center;">
            Или перейдите по ссылке:<br>
            <a href="${walletUrl}" style="color:#7C3AED;word-break:break-all;">${walletUrl}</a>
          </p>
        </td></tr>

        <!-- Footer -->
        <tr><td style="padding:20px 40px;border-top:1px solid #e2e8f0;text-align:center;">
          <p style="margin:0;color:#94a3b8;font-size:12px;">
            WIZICO Events — цифровые билеты с защитой от подделок
          </p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
  }

  // ─── Email Verification ──────────────────────────────────────

  /**
   * Send email verification link to a newly registered organizer.
   */
  async sendVerificationEmail(payload: VerificationEmailPayload): Promise<void> {
    const verifyUrl = `${this.frontendUrl}/verify-email?token=${payload.token}`;
    const subject = 'Подтвердите ваш email — WIZICO Events';
    const html = this.buildVerificationHtml(payload.displayName, verifyUrl);

    if (!this.enabled || !this.transporter) {
      this.logger.log(
        `[DRY-RUN] Would send verification email to ${payload.to}\n` +
        `  Subject: ${subject}\n` +
        `  Verify URL: ${verifyUrl}`,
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
      this.logger.log(`Verification email sent to ${payload.to} (messageId: ${info.messageId})`);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to send verification email to ${payload.to}: ${msg}`);
    }
  }

  private buildVerificationHtml(displayName: string, verifyUrl: string): string {
    const seatLine = '';
    void seatLine; // unused in this template

    return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:'Inter',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:40px 20px;">
    <tr><td align="center">
      <table width="520" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.08);">
        
        <!-- Header -->
        <tr><td style="background:linear-gradient(135deg,#7C3AED 0%,#9945FF 100%);padding:32px 40px;text-align:center;">
          <h1 style="margin:0;color:#fff;font-size:24px;font-weight:700;">Подтвердите email</h1>
        </td></tr>

        <!-- Content -->
        <tr><td style="padding:32px 40px;">
          <p style="margin:0 0 16px;color:#1a1a1a;font-size:16px;">
            Здравствуйте, <strong>${displayName}</strong>!
          </p>
          <p style="margin:0 0 24px;color:#666;font-size:14px;line-height:1.6;">
            Спасибо за регистрацию в WIZICO Events. Пожалуйста, подтвердите ваш email, 
            чтобы начать создавать мероприятия и продавать билеты.
          </p>

          <!-- CTA Button -->
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr><td align="center">
              <a href="${verifyUrl}" 
                 style="display:inline-block;background:linear-gradient(135deg,#7C3AED 0%,#9945FF 100%);
                        color:#fff;text-decoration:none;padding:16px 48px;border-radius:12px;
                        font-size:16px;font-weight:600;letter-spacing:0.5px;">
                Подтвердить email →
              </a>
            </td></tr>
          </table>

          <p style="margin:24px 0 0;color:#94a3b8;font-size:13px;text-align:center;">
            Или перейдите по ссылке:<br>
            <a href="${verifyUrl}" style="color:#7C3AED;word-break:break-all;">${verifyUrl}</a>
          </p>
        </td></tr>

        <!-- Footer -->
        <tr><td style="padding:20px 40px;border-top:1px solid #e2e8f0;text-align:center;">
          <p style="margin:0;color:#94a3b8;font-size:12px;">
            WIZICO Events — цифровые билеты с защитой от подделок
          </p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
  }

  // ─── Buyer Magic Link Login ──────────────────────────────────

  /**
   * Send magic link login email to a buyer.
   */
  async sendBuyerLoginEmail(payload: { to: string; loginUrl: string }): Promise<void> {
    const subject = '🔑 Вход в личный кабинет — WIZICO Events';
    const html = this.buildBuyerLoginHtml(payload.loginUrl);

    if (!this.enabled || !this.transporter) {
      this.logger.log(
        `[DRY-RUN] Would send buyer login email to ${payload.to}\n` +
        `  Subject: ${subject}\n` +
        `  Login URL: ${payload.loginUrl}`,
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
      this.logger.log(`Buyer login email sent to ${payload.to} (messageId: ${info.messageId})`);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to send buyer login email to ${payload.to}: ${msg}`);
    }
  }

  private buildBuyerLoginHtml(loginUrl: string): string {
    return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:'Inter',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:40px 20px;">
    <tr><td align="center">
      <table width="520" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.08);">
        
        <!-- Header -->
        <tr><td style="background:linear-gradient(135deg,#7C3AED 0%,#9945FF 100%);padding:32px 40px;text-align:center;">
          <h1 style="margin:0;color:#fff;font-size:24px;font-weight:700;">Вход в личный кабинет</h1>
        </td></tr>

        <!-- Content -->
        <tr><td style="padding:32px 40px;">
          <p style="margin:0 0 16px;color:#1a1a1a;font-size:16px;">
            Вы запросили вход в личный кабинет WIZICO Events.
          </p>
          <p style="margin:0 0 24px;color:#666;font-size:14px;line-height:1.6;">
            Нажмите на кнопку ниже, чтобы войти. Ссылка действительна 15 минут.
          </p>

          <!-- CTA Button -->
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr><td align="center">
              <a href="${loginUrl}" 
                 style="display:inline-block;background:linear-gradient(135deg,#7C3AED 0%,#9945FF 100%);
                        color:#fff;text-decoration:none;padding:16px 48px;border-radius:12px;
                        font-size:16px;font-weight:600;letter-spacing:0.5px;">
                Войти в кабинет →
              </a>
            </td></tr>
          </table>

          <p style="margin:24px 0 0;color:#94a3b8;font-size:13px;text-align:center;">
            Если вы не запрашивали вход — просто игнорируйте это письмо.
          </p>
        </td></tr>

        <!-- Footer -->
        <tr><td style="padding:20px 40px;border-top:1px solid #e2e8f0;text-align:center;">
          <p style="margin:0;color:#94a3b8;font-size:12px;">
            WIZICO Events — цифровые билеты с защитой от подделок
          </p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
  }
}

