// K-90: her gönderimde geçerli e-posta ayarını seçer: önce panel (Admin > Entegrasyonlar), sonra ortam değişkenleri.
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { IntegrationsStore } from '../integrations/integrations.store.js';
import { DevMailService, type MailService } from './mail.service.js';
import { SmtpMailService, type SmtpOptions, type SmtpTransport } from './smtp-mail.service.js';

export const SMTP_TRANSPORT_FACTORY = Symbol('SMTP_TRANSPORT_FACTORY');
export type SmtpTransportFactory = (options: SmtpOptions) => SmtpTransport;

export interface EmailConfig {
  host: string;
  port: number;
  user: string;
  fromEmail: string;
}

@Injectable()
export class MailRouter {
  constructor(
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
    @Inject(IntegrationsStore) private readonly store: IntegrationsStore,
    @Inject(SMTP_TRANSPORT_FACTORY) private readonly createTransport: SmtpTransportFactory,
  ) {}

  /** Geçerli SMTP hizmeti; ayar yoksa null. Kapalıysa hata verir (kuyruk kaydeder, sonra yeniden gönderilebilir). */
  async smtp(): Promise<SmtpMailService | null> {
    const saved = await this.store.get<EmailConfig>('email');
    if (!saved.enabled) throw new Error('E-posta gönderimi Entegrasyonlar sayfasından kapatılmış.');
    if (saved.secretUnreadable) throw new Error('Kayıtlı SMTP anahtarı okunamadı; Entegrasyonlar sayfasından yeniden girin.');
    if (saved.secret !== null) {
      const { host, port, user, fromEmail } = saved.config as EmailConfig;
      return new SmtpMailService(
        this.createTransport({ host, port, user, pass: saved.secret }),
        `Amisos B2B <${fromEmail}>`,
      );
    }
    const host = this.config.get('SMTP_HOST', { infer: true });
    if (!host) return null;
    return new SmtpMailService(
      this.createTransport({
        host,
        port: this.config.get('SMTP_PORT', { infer: true }),
        user: this.config.get('SMTP_USER', { infer: true }),
        pass: this.config.get('SMTP_PASS', { infer: true }),
      }),
      this.config.get('MAIL_FROM', { infer: true }),
    );
  }

  /** Bildirim kuyruğunun kullandığı hizmet: her çağrıda güncel ayarla gönderir. */
  service(): MailService {
    const dev = new DevMailService(this.config);
    const current = async (): Promise<MailService> => (await this.smtp()) ?? dev;
    return {
      sendPasswordReset: async (...a) => (await current()).sendPasswordReset(...a),
      sendEmailVerification: async (...a) => (await current()).sendEmailVerification(...a),
      sendInvitation: async (...a) => (await current()).sendInvitation(...a),
      sendApprovalReminder: async (...a) => (await current()).sendApprovalReminder(...a),
      sendNewApplication: async (...a) => (await current()).sendNewApplication(...a),
      sendRejection: async (...a) => (await current()).sendRejection(...a),
      sendOrderConfirmation: async (...a) => (await current()).sendOrderConfirmation(...a),
      sendNewOrderToTeam: async (...a) => (await current()).sendNewOrderToTeam(...a),
      sendOrderStatusChanged: async (...a) => (await current()).sendOrderStatusChanged(...a),
    };
  }
}
