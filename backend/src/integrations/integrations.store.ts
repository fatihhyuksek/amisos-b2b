// K-90: entegrasyon ayarları (Admin > Entegrasyonlar). Gizli değerler AES-256-GCM ile şifreli saklanır; hiçbir uçta,
// log'da veya işlem kaydında geri verilmez. Panelde değer yoksa ortam değişkenleri kullanılır.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { Global, Inject, Injectable, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { eq } from 'drizzle-orm';
import { CLOCK, type Clock } from '../common/clock.js';
import type { Env } from '../config/env.js';
import { DB, type Database } from '../database/database.module.js';
import { integrations } from '../database/schema.js';

export type IntegrationKey = 'bizimhesap' | 'email';
type Executor = Pick<Database, 'insert'>;

export interface Integration<C = Record<string, unknown>> {
  enabled: boolean;
  config: Partial<C>;
  secret: string | null;
  /** Kayıtlı gizli değer çözülemedi (şifreleme anahtarı değişti); yeniden girilmeli. */
  secretUnreadable: boolean;
  lastRun: unknown;
}

/** Ayrı anahtar verilmemişse veritabanı şifresinden türetilir: yalnızca tablo dökümü gizli değeri açmaya yetmez. */
export function encryptionKey(env: { INTEGRATION_SECRET?: string; DATABASE_URL: string }): Buffer {
  let source = env.INTEGRATION_SECRET;
  if (!source) {
    try {
      source = new URL(env.DATABASE_URL).password;
    } catch {
      /* aşağıda bütün metin kullanılır */
    }
  }
  return Buffer.from(hkdfSync('sha256', source || env.DATABASE_URL, 'amisos-b2b', 'integrations', 32));
}

export function encrypt(key: Buffer, name: string, value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(name));
  const data = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return ['v1', iv, cipher.getAuthTag(), data].map((p) => (typeof p === 'string' ? p : p.toString('base64url'))).join('.');
}

/** Çözülemezse null. */
export function decrypt(key: Buffer, name: string, stored: string): string | null {
  const [version, iv, tag, data] = stored.split('.');
  if (version !== 'v1' || !iv || !tag || data === undefined) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'), { authTagLength: 16 });
    decipher.setAAD(Buffer.from(name));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

@Injectable()
export class IntegrationsStore {
  private readonly logger = new Logger(IntegrationsStore.name);
  private readonly key: Buffer;

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ConfigService) config: ConfigService<Env, true>,
  ) {
    this.key = encryptionKey({
      INTEGRATION_SECRET: config.get('INTEGRATION_SECRET', { infer: true }),
      DATABASE_URL: config.get('DATABASE_URL', { infer: true }),
    });
  }

  async get<C>(name: IntegrationKey): Promise<Integration<C>> {
    const [row] = await this.db.select().from(integrations).where(eq(integrations.key, name));
    const secret = row?.secret ? decrypt(this.key, name, row.secret) : null;
    const secretUnreadable = Boolean(row?.secret) && secret === null;
    if (secretUnreadable) this.logger.warn(`${name}: kayıtlı anahtar çözülemedi, panelden yeniden girilmeli.`);
    return {
      enabled: row?.enabled ?? true,
      config: (row?.config ?? {}) as Partial<C>,
      secret,
      secretUnreadable,
      lastRun: row?.lastRun ?? null,
    };
  }

  /** Verilen alanları yazar; `secret: null` kayıtlı değeri siler, verilmezse dokunulmaz. */
  async save(
    name: IntegrationKey,
    patch: { enabled?: boolean; config?: object; secret?: string | null; lastRun?: object | null },
    adminId: string | null,
    executor: Executor = this.db,
  ): Promise<void> {
    const { secret, ...rest } = patch;
    const set = {
      ...rest,
      ...(secret === undefined ? {} : { secret: secret === null ? null : encrypt(this.key, name, secret) }),
      updatedAt: this.clock.now(),
      ...(adminId ? { updatedBy: adminId } : {}),
    };
    await executor
      .insert(integrations)
      .values({ key: name, ...set })
      .onConflictDoUpdate({ target: integrations.key, set });
  }
}

@Global()
@Module({ providers: [IntegrationsStore], exports: [IntegrationsStore] })
export class IntegrationsStoreModule {}
