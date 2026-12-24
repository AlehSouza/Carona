import { Injectable, Logger } from '@nestjs/common';
import { createTransport } from 'nodemailer';
import { env } from '../common/config.js';
import { AppError } from '../common/errors.js';

/** Envio de códigos por e-mail (SMTP) e SMS (Twilio). Sem provedor, só funciona com DEMO_MODE. */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger('Notifications');
  private readonly mailer = env.SMTP_URL ? createTransport(env.SMTP_URL) : null;

  readonly canSms = Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM);

  /** Devolve true quando o código precisa ser exibido no app por não haver canal real. */
  async sendCode(channel: 'email' | 'sms', target: string, code: string): Promise<boolean> {
    const text = `Seu código da Carona é ${code}. Ele vale por 10 minutos. Não compartilhe com ninguém.`;
    if (channel === 'email' && this.mailer) {
      await this.mailer.sendMail({ from: env.MAIL_FROM, to: target, subject: `${code} é o seu código da Carona`, text });
      return false;
    }
    if (channel === 'sms' && this.canSms) {
      await this.sendSms(target, text);
      return false;
    }
    if (env.DEMO_MODE) return true;
    this.logger.error(`Nenhum provedor de ${channel} configurado`);
    throw new AppError('CHANNEL_UNAVAILABLE', 'O envio de códigos está indisponível no momento.', 503);
  }

  async sendSms(to: string, body: string) {
    const sid = env.TWILIO_ACCOUNT_SID!;
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: `Basic ${Buffer.from(`${sid}:${env.TWILIO_AUTH_TOKEN}`).toString('base64')}` },
      body: new URLSearchParams({ To: to, From: env.TWILIO_FROM!, Body: body }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      this.logger.error(`Twilio respondeu ${res.status}`);
      throw new AppError('CHANNEL_UNAVAILABLE', 'Não foi possível enviar o SMS. Tente de novo em instantes.', 503);
    }
  }
}
