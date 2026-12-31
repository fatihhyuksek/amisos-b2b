// Gerçek e-posta gönderimi (SMTP). SMTP_HOST tanımlıysa kullanılır (mail-router.ts).
// Hata fırlatılırsa bildirim kuyruğu (notifications.service.ts) yeniden dener ve Admin'de gösterir.
import nodemailer, { type Transporter } from 'nodemailer';
import {
  CONTACT_INFO,
  formatDelivery,
  formatOrderForTeam,
  oneLine,
  type MailService,
  type OrderMail,
  type OrderStatusMail,
} from './mail.service.js';

export interface SmtpOptions {
  host: string;
  port: number;
  user?: string;
  pass?: string;
}

export type SmtpTransport = Pick<Transporter, 'sendMail'>;

export function createSmtpTransport(o: SmtpOptions): SmtpTransport {
  return nodemailer.createTransport({
    host: o.host,
    port: o.port,
    // 465 baştan TLS'tir; diğer portlarda STARTTLS zorunludur (şifre açık gitmesin).
    secure: o.port === 465,
    requireTLS: o.port !== 465,
    auth: o.user ? { user: o.user, pass: o.pass ?? '' } : undefined,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
}

export class SmtpMailService implements MailService {
  constructor(
    private readonly transport: SmtpTransport,
    private readonly from: string,
  ) {}

  /** K-90: Admin > Entegrasyonlar deneme e-postası. */
  sendTest(to: string): Promise<void> {
    return this.send(to, 'Deneme e-postası', ['Amisos B2B e-posta bağlantınız çalışıyor.']);
  }

  sendPasswordReset(to: string, link: string): Promise<void> {
    return this.send(to, 'Şifre sıfırlama', [
      'Amisos B2B hesabınız için şifre sıfırlama isteği aldık. Yeni şifrenizi belirlemek için:',
      link,
      'Bağlantı 1 saat geçerlidir. Bu isteği siz yapmadıysanız bu e-postayı dikkate almayın.',
    ]);
  }

  sendEmailVerification(to: string, link: string): Promise<void> {
    return this.send(to, 'E-posta adresinizi doğrulayın', [
      'Amisos B2B bayi başvurunuzu tamamlamak için e-posta adresinizi doğrulayın:',
      link,
      'Bağlantı 24 saat geçerlidir. Başvurunuz en geç 2 iş günü içinde sonuçlanır.',
    ]);
  }

  sendInvitation(to: string, link: string): Promise<void> {
    return this.send(to, 'Bayi hesabınız hazır', [
      'Amisos B2B bayi hesabınız açıldı. Şifrenizi belirleyip giriş yapmak için:',
      link,
      'Bağlantı 72 saat geçerlidir.',
    ]);
  }

  sendApprovalReminder(to: string, counts: { dueSoon: number; overdue: number }): Promise<void> {
    return this.send(to, 'Onay bekleyen bayi başvuruları', [
      `${counts.overdue} başvuru 2 iş gününü aştı, ${counts.dueSoon} başvuru süreye yaklaşıyor.`,
      'Başvuruları yönetim panelindeki Bayiler sayfasından sonuçlandırabilirsiniz.',
    ]);
  }

  sendNewApplication(to: string, companyTitle: string): Promise<void> {
    return this.send(to, `Yeni bayi başvurusu: ${companyTitle}`, [
      `${oneLine(companyTitle)} bayi başvurusunda bulundu ve e-postasını doğruladı.`,
      'Başvuruyu yönetim panelindeki Bayiler sayfasından inceleyebilirsiniz.',
    ]);
  }

  sendRejection(to: string): Promise<void> {
    return this.send(to, 'Bayi başvurunuz hakkında', [
      'Başvurunuz onaylanmadı. Bilgi için bizimle iletişime geçebilir, yeniden başvurabilirsiniz.',
    ]);
  }

  sendOrderConfirmation(to: string, order: OrderMail): Promise<void> {
    return this.send(to, `Ön siparişiniz alındı #${order.orderNo}`, [
      `#${order.orderNo} numaralı ön siparişinizi aldık. Ödeme ve teslim detayları için ekibimiz sizinle iletişime geçecek.`,
      order.lines
        .map((l) => `${oneLine(l.name)} | ${l.quantity} adet | ${l.unitPrice} TL${l.outOfStock ? ' | tedarik süresi görüşülecek' : ''}`)
        .join('\n'),
      `KDV hariç ${order.netTotal} TL, KDV ${order.vatTotal} TL, genel toplam ${order.grandTotal} TL`,
      `Teslimat: ${formatDelivery(order)}`,
    ]);
  }

  sendNewOrderToTeam(to: string, order: OrderMail): Promise<void> {
    return this.send(to, `Yeni ön sipariş #${order.orderNo} - ${order.dealerCompany}`, [formatOrderForTeam(order)]);
  }

  sendOrderStatusChanged(to: string, info: OrderStatusMail): Promise<void> {
    return this.send(to, `Ön sipariş #${info.orderNo}: ${info.statusLabel}`, [
      `#${info.orderNo} numaralı ön siparişinizin yeni durumu: ${info.statusLabel}`,
      ...(info.note ? [`Not: ${oneLine(info.note)}`] : []),
      `Ayrıntılar: ${info.link}`,
    ]);
  }

  /** Düz metin gönderilir: içerikte bayi girdisi var, HTML kaçışı gerekmez. */
  private async send(to: string, subject: string, paragraphs: string[]): Promise<void> {
    await this.transport.sendMail({
      from: this.from,
      to,
      subject: oneLine(subject),
      text: ['Merhaba,', ...paragraphs, `Amisos B2B\n${CONTACT_INFO}`].join('\n\n'),
    });
  }
}
