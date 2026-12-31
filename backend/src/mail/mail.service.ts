// E-posta gönderimi. Gönderen: MAIL_FROM (K-56, onay@amisosb2b.com). SMTP_HOST tanımlıysa
// SmtpMailService gönderir; değilse DevMailService development'ta log'a yazar, production'da hata verir.
import { Global, Inject, Injectable, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isProductionLike, type Env } from '../config/env.js';
import { createSmtpTransport, SmtpMailService } from './smtp-mail.service.js';

export const MAIL_SERVICE = Symbol('MAIL_SERVICE');

/** Ön sipariş e-postalarının içeriği (GR-BLD-001, K-26, K-17 yedek yolu). Tutarlar KDV hariç, metin. */
export interface OrderMail {
  orderNo: number;
  submittedAt: Date;
  dealerCompany: string;
  dealerContact: string;
  dealerEmail: string;
  dealerPhone: string;
  deliveryMethod: 'carrier' | 'pickup' | 'truck';
  deliveryAddress: string | null;
  carrierName: string | null;
  carrierBranch: string | null;
  note: string | null;
  lines: {
    barcode: string;
    code: string | null;
    name: string;
    quantity: number;
    unitPrice: string;
    outOfStock: boolean;
  }[];
  netTotal: string;
  vatTotal: string;
  grandTotal: string;
}

/** K-64: bayi e-postalarındaki iletişim bilgisi. */
export const CONTACT_INFO = 'İletişim: 0552 492 50 58, info@amisosb2b.com, İSTOÇ Z Blok No: 91';

/**
 * Bayi girdisini tek satıra indirir: kontrol karakterleri (satır sonları, sekme, ESC dahil) ve Unicode
 * satır/paragraf ayırıcıları boşluğa çevrilir, art arda boşluklar teke iner (log/başlık enjeksiyonu).
 */
export function oneLine(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').replace(/ {2,}/g, ' ').trim();
}

/** K-26: durum değişikliği e-postası. Not Admin girdisidir; yine de tek satıra indirilerek loglanır. */
export interface OrderStatusMail {
  orderNo: number;
  statusLabel: string;
  note: string | null;
  link: string;
}

const DELIVERY_LABELS = {
  carrier: 'Ambar ile',
  pickup: 'Bayi kendisi alır',
  truck: 'Tır yüklemesi',
} as const;

/** Teslimat bilgisi metni: ambar ise adres/ambar/şube, değilse "adres görüşmede belirlenecek" (K-37). */
export function formatDelivery(order: OrderMail): string {
  const label = DELIVERY_LABELS[order.deliveryMethod];
  if (order.deliveryMethod === 'carrier') {
    return `${label}; adres: ${oneLine(order.deliveryAddress ?? '')}; ambar: ${oneLine(order.carrierName ?? '')} / ${oneLine(order.carrierBranch ?? '')}`;
  }
  return `${label}; adres görüşmede belirlenecek`;
}

/**
 * Ekibe giden e-postanın gövdesi: BizimHesap'a elle giriş için satır özeti (barkod, ad, adet, birim fiyat,
 * stokta yok işareti) ve teslimat bilgisi (K-17 yedek yolu, GR-SIP-003).
 */
export function formatOrderForTeam(order: OrderMail): string {
  const rows = order.lines.map(
    (l) =>
      `${oneLine(l.barcode)}${l.code ? ` (${oneLine(l.code)})` : ''} | ${oneLine(l.name)} | ${l.quantity} adet | ${l.unitPrice} TL${
        l.outOfStock ? ' | STOKTA YOK' : ''
      }`,
  );
  return [
    `Ön sipariş #${order.orderNo} - ${oneLine(order.dealerCompany)} (${oneLine(order.dealerContact)}, ${oneLine(order.dealerEmail)}, ${oneLine(order.dealerPhone)})`,
    `Teslimat: ${formatDelivery(order)}`,
    ...(order.note ? [`Not: ${oneLine(order.note)}`] : []),
    ...rows,
    `KDV hariç ${order.netTotal} TL, KDV ${order.vatTotal} TL, genel toplam ${order.grandTotal} TL`,
  ].join('\n');
}

export interface MailService {
  /** K-39: bağlantı 1 saat geçerli. */
  sendPasswordReset(to: string, link: string): Promise<void>;
  sendEmailVerification(to: string, link: string): Promise<void>;
  /** K-04: onaylanan/davet edilen bayiye şifre belirleme bağlantısı (72 saat). */
  sendInvitation(to: string, link: string): Promise<void>;
  /**
   * K-04: onay bekleyen başvurular için Admin hatırlatması. `dueSoon`: 1 iş günü geçmiş, 2'yi
   * geçmemiş; `overdue`: 2 iş gününü aşmış.
   */
  sendApprovalReminder(
    to: string,
    counts: { dueSoon: number; overdue: number },
  ): Promise<void>;
  /** GR-BAYI-001, K-04: bayi e-postasını doğruladığında Admin'e yeni başvuru bildirimi. */
  sendNewApplication(to: string, companyTitle: string): Promise<void>;
  /**
   * K-51: reddedilen adaya bilgi. Ret gerekçesi (iç not) e-postaya YAZILMAZ; yeniden başvuru
   * mümkündür.
   */
  sendRejection(to: string): Promise<void>;
  /** GR-BLD-001, K-26: ön sipariş gönderilince bayiye onay. */
  sendOrderConfirmation(to: string, order: OrderMail): Promise<void>;
  /** GR-BLD-001, K-26, K-17: ekibe "Yeni ön sipariş #no"; BizimHesap'a elle giriş için satır özeti içerir. */
  sendNewOrderToTeam(to: string, order: OrderMail): Promise<void>;
  /** K-26: her durum değişikliğinde bayiye; sipariş no, yeni durum, (varsa) Admin notu ve detay bağlantısı. */
  sendOrderStatusChanged(to: string, info: OrderStatusMail): Promise<void>;
}

@Injectable()
export class DevMailService implements MailService {
  private readonly logger = new Logger('DevMail');

  constructor(
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
  ) {}

  async sendPasswordReset(to: string, link: string): Promise<void> {
    await this.log('Şifre sıfırlama', to, link);
  }

  async sendEmailVerification(to: string, link: string): Promise<void> {
    await this.log('E-posta doğrulama', to, link);
  }

  async sendInvitation(to: string, link: string): Promise<void> {
    await this.log('Davet / şifre belirleme', to, link);
  }

  async sendApprovalReminder(
    to: string,
    counts: { dueSoon: number; overdue: number },
  ): Promise<void> {
    await this.log(
      'Onay hatırlatması',
      to,
      `${counts.overdue} başvuru 2 iş gününü aştı, ${counts.dueSoon} başvuru süreye yaklaşıyor`,
    );
  }

  async sendNewApplication(to: string, companyTitle: string): Promise<void> {
    await this.log('Yeni başvuru', to, oneLine(companyTitle));
  }

  async sendRejection(to: string): Promise<void> {
    await this.log(
      'Başvuru sonucu',
      to,
      'Başvurunuz onaylanmadı. Bilgi için bizimle iletişime geçebilir, yeniden başvurabilirsiniz.',
    );
  }

  async sendOrderConfirmation(to: string, order: OrderMail): Promise<void> {
    await this.log(
      `Ön sipariş #${order.orderNo} alındı`,
      to,
      `${order.lines.length} kalem, KDV hariç ${order.netTotal} TL, genel toplam ${order.grandTotal} TL; ${formatDelivery(order)}. ${CONTACT_INFO}`,
    );
  }

  async sendNewOrderToTeam(to: string, order: OrderMail): Promise<void> {
    await this.log(`Yeni ön sipariş #${order.orderNo}`, to, formatOrderForTeam(order));
  }

  async sendOrderStatusChanged(to: string, info: OrderStatusMail): Promise<void> {
    await this.log(
      `Ön sipariş #${info.orderNo}: ${info.statusLabel}`,
      to,
      `${info.note ? `Not: ${oneLine(info.note)}. ` : ''}${info.link}`,
    );
  }

  private log(subject: string, to: string, link: string): Promise<void> {
    // Token'lı bağlantı yalnızca development/test'te log'a yazılır.
    if (isProductionLike(this.config.get('NODE_ENV', { infer: true }))) {
      // Sessizce "gönderildi" sayılmasın: kuyruk hatayı kaydeder, Admin panelinden yeniden gönderilebilir.
      return Promise.reject(
        new Error(`${subject} e-postası gönderilemedi: SMTP ayarları (SMTP_HOST) tanımlı değil.`),
      );
    }
    const from = this.config.get('MAIL_FROM', { infer: true });
    this.logger.log(`${subject} (${from}) -> ${to}: ${link}`);
    return Promise.resolve();
  }
}

@Global()
@Module({
  providers: [
    {
      provide: MAIL_SERVICE,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): MailService => {
        const host = config.get('SMTP_HOST', { infer: true });
        if (!host) return new DevMailService(config);
        const from = config.get('MAIL_FROM', { infer: true });
        const transport = createSmtpTransport({
          host,
          port: config.get('SMTP_PORT', { infer: true }),
          user: config.get('SMTP_USER', { infer: true }),
          pass: config.get('SMTP_PASS', { infer: true }),
        });
        return new SmtpMailService(transport, from);
      },
    },
  ],
  exports: [MAIL_SERVICE],
})
export class MailModule {}
