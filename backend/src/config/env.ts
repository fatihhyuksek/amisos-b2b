export interface Env {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  DATABASE_URL: string;
  CORS_ORIGIN: string;
  /** Arayüzün kök adresi; e-postalardaki bağlantılar bununla kurulur. */
  APP_URL: string;
  /** Admin liste Excel'inde en fazla sipariş sayısı (varsayılan 5000). */
  EXPORT_MAX_ORDERS: number;
  /** Gönderen adres (K-56). */
  MAIL_FROM: string;
  /** SMTP sunucusu; boşsa e-posta gönderilmez (development: log'a yazılır, production: bildirim hatalı görünür). */
  SMTP_HOST?: string;
  SMTP_PORT: number;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  /** Giriş ve şifre sıfırlama uçlarında IP başına dakikadaki istek sınırı (GR-BAYI-007). */
  AUTH_RATE_LIMIT_PER_MINUTE: number;
  /** K-84: olay toplama ucunda IP başına dakikadaki istek sınırı (varsayılan 120). */
  EVENTS_RATE_LIMIT_PER_MINUTE: number;
  /**
   * Express `trust proxy` ayarı. Varsayılan kapalı: X-Forwarded-For dikkate alınmaz, hız sınırı
   * gerçek bağlantı IP'sine göre çalışır. Ters vekil arkasında: atlama sayısı (ör. 1) veya
   * virgülle ayrılmış IP/CIDR listesi.
   */
  TRUST_PROXY: boolean | number | string;
  /** Görsel kütüphanesi dizini (K-61, K-62). Göreli yol, backend çalışma dizinine göredir. */
  MEDIA_DIR: string;
  /** `disk`: yalnızca MEDIA_DIR. `database`: içerik veritabanında kalıcıdır, MEDIA_DIR önbellek olur (kalıcı diski olmayan barındırma). */
  MEDIA_STORAGE: 'disk' | 'database';
  /** K-90: panelden girilen anahtarları şifreler. Boşsa veritabanı şifresinden türetilir. */
  INTEGRATION_SECRET?: string;
  /** K-89: BizimHesap hesabına ait API anahtarı (token). Boşsa bağlantı kapalıdır. */
  BIZIMHESAP_TOKEN?: string;
  /** K-82: verilirse backend vitrini (derlenmiş frontend) sunar ve sayfaya özel meta enjekte eder (canlıda `frontend/dist`). */
  SERVE_FRONTEND_DIR?: string;
}

/** Çerez `Secure` ve token'lı bağlantı log'u: yalnızca açıkça development/test dışında güvenli mod. */
export const isProductionLike = (nodeEnv: Env['NODE_ENV']): boolean =>
  nodeEnv !== 'development' && nodeEnv !== 'test';

export function parseTrustProxy(raw: unknown): boolean | number | string {
  if (raw === undefined || raw === null) return false;
  const value = (typeof raw === 'string' ? raw : JSON.stringify(raw)).trim();
  if (value === '' || value === 'false') return false;
  if (value === 'true') {
    throw new Error(
      'TRUST_PROXY=true güvenli değil (herkesin X-Forwarded-For değerine güvenir). Atlama sayısı veya IP/CIDR listesi verin.',
    );
  }
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}

export function validateEnv(raw: Record<string, unknown>): Env {
  const databaseUrl = raw.DATABASE_URL;
  if (typeof databaseUrl !== 'string' || databaseUrl.length === 0) {
    throw new Error(
      'DATABASE_URL tanımlı değil. backend/.env.example dosyasına bakın.',
    );
  }

  // NODE_ENV verilmemişse güvenli tarafta kalınır: production gibi davranılır.
  const nodeEnv = (raw.NODE_ENV ?? 'production') as Env['NODE_ENV'];
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error(`Geçersiz NODE_ENV: ${String(nodeEnv)}`);
  }

  const port = Number(raw.PORT ?? 3100);
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error(`Geçersiz PORT: ${String(raw.PORT)}`);
  }

  const rateLimit = Number(raw.AUTH_RATE_LIMIT_PER_MINUTE ?? 5);
  if (!Number.isInteger(rateLimit) || rateLimit <= 0) {
    throw new Error(
      `Geçersiz AUTH_RATE_LIMIT_PER_MINUTE: ${String(raw.AUTH_RATE_LIMIT_PER_MINUTE)}`,
    );
  }

  if (
    isProductionLike(nodeEnv) &&
    !(typeof raw.APP_URL === 'string' && raw.APP_URL)
  ) {
    throw new Error(
      "APP_URL tanımlı değil. Production'da e-posta bağlantıları için zorunludur.",
    );
  }
  const appUrl =
    typeof raw.APP_URL === 'string' && raw.APP_URL
      ? raw.APP_URL
      : 'http://localhost:5180';

  const exportMax = Number(raw.EXPORT_MAX_ORDERS ?? 5000);
  if (!Number.isInteger(exportMax) || exportMax <= 0) {
    throw new Error(`Geçersiz EXPORT_MAX_ORDERS: ${String(raw.EXPORT_MAX_ORDERS)}`);
  }

  const eventsLimit = Number(raw.EVENTS_RATE_LIMIT_PER_MINUTE ?? 120);
  if (!Number.isInteger(eventsLimit) || eventsLimit <= 0) {
    throw new Error(`Geçersiz EVENTS_RATE_LIMIT_PER_MINUTE: ${String(raw.EVENTS_RATE_LIMIT_PER_MINUTE)}`);
  }

  const text = (value: unknown): string | undefined =>
    typeof value === 'string' && value.trim() ? value.trim() : undefined;
  const smtpPort = Number(text(raw.SMTP_PORT) ?? 587);
  if (!Number.isInteger(smtpPort) || smtpPort <= 0) {
    throw new Error(`Geçersiz SMTP_PORT: ${String(raw.SMTP_PORT)}`);
  }

  const mediaStorage = text(raw.MEDIA_STORAGE) ?? 'disk';
  if (mediaStorage !== 'disk' && mediaStorage !== 'database') {
    throw new Error(`Geçersiz MEDIA_STORAGE: ${mediaStorage} (disk veya database olmalı)`);
  }

  return {
    MEDIA_STORAGE: mediaStorage,
    INTEGRATION_SECRET: text(raw.INTEGRATION_SECRET),
    BIZIMHESAP_TOKEN: text(raw.BIZIMHESAP_TOKEN),
    SMTP_HOST: text(raw.SMTP_HOST),
    SMTP_PORT: smtpPort,
    SMTP_USER: text(raw.SMTP_USER),
    SMTP_PASS: text(raw.SMTP_PASS),
    NODE_ENV: nodeEnv,
    EVENTS_RATE_LIMIT_PER_MINUTE: eventsLimit,
    EXPORT_MAX_ORDERS: exportMax,
    PORT: port,
    DATABASE_URL: databaseUrl,
    CORS_ORIGIN:
      typeof raw.CORS_ORIGIN === 'string'
        ? raw.CORS_ORIGIN
        : 'http://localhost:5180',
    APP_URL: appUrl.replace(/\/+$/, ''),
    MAIL_FROM:
      typeof raw.MAIL_FROM === 'string' && raw.MAIL_FROM
        ? raw.MAIL_FROM
        : 'Amisos B2B <onay@amisosb2b.com>',
    AUTH_RATE_LIMIT_PER_MINUTE: rateLimit,
    TRUST_PROXY: parseTrustProxy(raw.TRUST_PROXY),
    MEDIA_DIR:
      typeof raw.MEDIA_DIR === 'string' && raw.MEDIA_DIR.trim()
        ? raw.MEDIA_DIR.trim()
        : 'storage/media',
    SERVE_FRONTEND_DIR:
      typeof raw.SERVE_FRONTEND_DIR === 'string' && raw.SERVE_FRONTEND_DIR.trim()
        ? raw.SERVE_FRONTEND_DIR.trim()
        : undefined,
  };
}
