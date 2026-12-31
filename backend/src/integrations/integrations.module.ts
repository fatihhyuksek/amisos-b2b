// K-90: Admin > Entegrasyonlar uçları. Yetki sunucuda (AdminGuard); gizli değerler yalnızca yazılır, okunmaz.
import {
  BadGatewayException,
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Injectable,
  Module,
  Param,
  Post,
  Put,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { AdminGuard, CurrentUser } from '../auth/auth.guards.js';
import { AuthModule } from '../auth/auth.module.js';
import { JsonOnlyGuard } from '../auth/json-only.guard.js';
import type { AuthIdentity } from '../auth/sessions.service.js';
import { CLOCK, type Clock } from '../common/clock.js';
import { createValidationPipe } from '../common/validation.js';
import type { Env } from '../config/env.js';
import { DB, type Database } from '../database/database.module.js';
import { MailRouter, type EmailConfig } from '../mail/mail-router.js';
import { IntegrationsStore, type Integration, type IntegrationKey } from './integrations.store.js';

// Başlıkta/SMTP'de taşınan değerler: boşluk ve kontrol karakteri içermez.
const secret = z.string().trim().min(1, 'Anahtar boş olamaz.').max(500).regex(/^[\x21-\x7e]+$/, 'Anahtar boşluk veya Türkçe karakter içeremez.');
const tokenSchema = z.object({ token: secret });
const emailSchema = z.object({
  host: z.string().trim().toLowerCase().max(253)
    .regex(/^(?=.*[a-z])([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*$/, 'Geçerli bir sunucu adı girin (ör. smtp-relay.brevo.com).'),
  port: z.union([z.literal(2525), z.literal(587), z.literal(465)], { error: 'Port 2525, 587 veya 465 olmalı.' }),
  user: z.string().trim().min(1, 'Kullanıcı adı boş olamaz.').max(254).regex(/^[\x21-\x7e]+$/, 'Kullanıcı adı boşluk içeremez.'),
  pass: secret.optional(),
  fromEmail: z.email('Geçerli bir e-posta adresi girin.').max(254),
});
type EmailInput = z.infer<typeof emailSchema>;
const enabledSchema = z.object({ enabled: z.boolean() });
const paramSchema = z.object({ key: z.enum(['bizimhesap', 'email']) });

const fail = (field: string, message: string) => ({ statusCode: 400, code: 'VALIDATION', message, fields: { [field]: message } });

/** SMTP hatasını sade Türkçe açıklamaya çevirir; sunucu yanıtı ve kimlik bilgisi aktarılmaz. */
export function smtpErrorMessage(error: unknown): string {
  const e = error as { code?: string; responseCode?: number };
  if (e?.code === 'EAUTH') return 'Kullanıcı adı veya SMTP anahtarı kabul edilmedi.';
  if (e?.code === 'EENVELOPE' || (e?.responseCode ?? 0) >= 500) {
    return 'Sunucu e-postayı reddetti. Gönderen adresin sağlayıcınızda doğrulandığından emin olun.';
  }
  if (e?.code === 'ETLS') return 'Güvenli bağlantı kurulamadı. Başka bir port deneyin.';
  if (['ECONNECTION', 'ETIMEDOUT', 'EDNS', 'ESOCKET', 'ECONNREFUSED'].includes(e?.code ?? '')) {
    return 'E-posta sunucusuna ulaşılamadı. Sunucu adını ve portu kontrol edin.';
  }
  return 'E-posta gönderilemedi. Ayarları kontrol edip yeniden deneyin.';
}

@Injectable()
export class IntegrationsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
    @Inject(IntegrationsStore) private readonly store: IntegrationsStore,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(MailRouter) private readonly mail: MailRouter,
  ) {}

  async list() {
    const [bh, email] = [await this.store.get('bizimhesap'), await this.store.get<EmailConfig>('email')];
    const env = <K extends keyof Env>(key: K) => this.config.get(key, { infer: true });
    const state = (i: Integration, inEnv: boolean) => ({
      enabled: i.enabled,
      /** Geçerli ayarın kaynağı; null = bağlı değil. */
      source: i.secret !== null ? ('panel' as const) : !i.secretUnreadable && inEnv ? ('env' as const) : null,
      needsReentry: i.secretUnreadable,
      lastRun: i.lastRun,
    });
    return {
      bizimhesap: state(bh, Boolean(env('BIZIMHESAP_TOKEN'))),
      email: {
        ...state(email, Boolean(env('SMTP_HOST') && env('SMTP_USER') && env('SMTP_PASS'))),
        config: {
          host: email.config.host ?? env('SMTP_HOST') ?? 'smtp-relay.brevo.com',
          port: email.config.port ?? 2525,
          user: email.config.user ?? '',
          fromEmail: email.config.fromEmail ?? '',
        },
      },
    };
  }

  async saveToken(token: string, adminId: string) {
    // Başka bir hesap olabilir: otomatik güncelleme, stoklar elle bir kez güncellenene kadar bekler.
    await this.write('bizimhesap', { secret: token, lastRun: null }, { secret: 'yenilendi' }, adminId);
    return this.list();
  }

  async saveEmail(input: EmailInput, adminId: string) {
    const { pass, ...config } = input;
    const current = await this.store.get<EmailConfig>('email');
    if (!pass) {
      if (current.secret === null) throw new BadRequestException(fail('pass', 'SMTP anahtarını girin.'));
      // Kayıtlı anahtar yalnızca girildiği sunucu ve kullanıcıya gider; başka sunucuya yönlendirilemez.
      if (current.config.host !== config.host || current.config.user !== config.user || current.config.port !== config.port) {
        throw new BadRequestException(fail('pass', 'Sunucu, port veya kullanıcı değişti; SMTP anahtarını yeniden girin.'));
      }
    }
    await this.write(
      'email',
      { config, lastRun: null, ...(pass ? { secret: pass } : {}) },
      { previous: current.config, next: config, ...(pass ? { secret: 'yenilendi' } : {}) },
      adminId,
    );
    return this.list();
  }

  async setEnabled(key: IntegrationKey, enabled: boolean, adminId: string) {
    await this.write(key, { enabled }, { enabled }, adminId);
    return this.list();
  }

  /** Paneldeki anahtarı siler; ortam değişkeni varsa ona dönülür. */
  async disconnect(key: IntegrationKey, adminId: string) {
    await this.write(key, { secret: null, ...(key === 'email' ? { config: {}, lastRun: null } : {}) }, { secret: 'silindi' }, adminId);
    return this.list();
  }

  /** Deneme e-postası yalnızca istekte bulunan yöneticinin kendi adresine gider. */
  async testEmail(admin: AuthIdentity) {
    let error: string | null = null;
    try {
      const smtp = await this.mail.smtp();
      if (!smtp) throw new ConflictException({ statusCode: 409, code: 'NOT_CONFIGURED', message: 'Önce e-posta ayarlarını kaydedin.', fields: { _: 'Önce e-posta ayarlarını kaydedin.' } });
      try {
        await smtp.sendTest(admin.email);
      } catch (e) {
        error = smtpErrorMessage(e);
      }
    } catch (e) {
      if (e instanceof ConflictException) throw e;
      const message = e instanceof Error ? e.message : 'E-posta ayarları okunamadı.';
      throw new ConflictException({ statusCode: 409, code: 'NOT_READY', message, fields: { _: message } });
    }
    await this.store.save(
      'email',
      { lastRun: { at: this.clock.now().toISOString(), ok: error === null, message: error ?? `Deneme e-postası gönderildi: ${admin.email}` } },
      null,
    );
    if (error) throw new BadGatewayException({ statusCode: 502, code: 'SMTP', message: error, fields: { _: error } });
    return this.list();
  }

  private write(
    key: IntegrationKey,
    patch: Parameters<IntegrationsStore['save']>[1],
    data: Record<string, unknown>,
    adminId: string,
  ): Promise<void> {
    return this.db.transaction(async (tx) => {
      await this.store.save(key, patch, adminId, tx);
      await this.audit.record(
        { actorType: 'admin', actorId: adminId, action: 'integration.updated', entityType: 'integrations', entityId: key, data },
        tx,
      );
    });
  }
}

@Controller('admin/integrations')
@UseGuards(JsonOnlyGuard, AdminGuard)
@UsePipes(createValidationPipe())
export class AdminIntegrationsController {
  constructor(@Inject(IntegrationsService) private readonly service: IntegrationsService) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Put('bizimhesap')
  saveToken(@Body({ schema: tokenSchema }) body: { token: string }, @CurrentUser() admin: AuthIdentity) {
    return this.service.saveToken(body.token, admin.id);
  }

  @Put('email')
  saveEmail(@Body({ schema: emailSchema }) body: EmailInput, @CurrentUser() admin: AuthIdentity) {
    return this.service.saveEmail(body, admin.id);
  }

  @Post('email/test')
  @HttpCode(200)
  testEmail(@CurrentUser() admin: AuthIdentity) {
    return this.service.testEmail(admin);
  }

  @Put(':key/enabled')
  setEnabled(
    @Param({ schema: paramSchema }) params: { key: IntegrationKey },
    @Body({ schema: enabledSchema }) body: { enabled: boolean },
    @CurrentUser() admin: AuthIdentity,
  ) {
    return this.service.setEnabled(params.key, body.enabled, admin.id);
  }

  @Delete(':key')
  disconnect(@Param({ schema: paramSchema }) params: { key: IntegrationKey }, @CurrentUser() admin: AuthIdentity) {
    return this.service.disconnect(params.key, admin.id);
  }
}

@Module({
  imports: [AuthModule],
  controllers: [AdminIntegrationsController],
  providers: [IntegrationsService],
})
export class IntegrationsModule {}
