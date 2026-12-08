import nodemailer from 'nodemailer';
import type { Env } from '../config/env.js';
import type { Logger } from './logger.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

/**
 * Sends through the SMTP server in SMTP_URL (a local mail catcher in development).
 * Without SMTP_URL nothing is sent and the body is never logged, because it can contain a
 * password-reset link.
 */
export function createMailer(env: Pick<Env, 'SMTP_URL' | 'MAIL_FROM'>, logger: Logger): Mailer {
  if (!env.SMTP_URL) {
    return {
      async send(message) {
        logger.warn({ subject: message.subject }, 'Email not sent: SMTP_URL is not configured');
      },
    };
  }

  const transport = nodemailer.createTransport(env.SMTP_URL);
  return {
    async send(message) {
      await transport.sendMail({ from: env.MAIL_FROM, ...message });
    },
  };
}
