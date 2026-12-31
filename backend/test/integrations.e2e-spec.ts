// Entegrasyon yönetimi (e2e). Gereksinim: K-90.
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { hash } from '@node-rs/argon2';
import { AppModule } from '../src/app.module.js';
import { BIZIMHESAP_FETCH } from '../src/bizimhesap/client.js';
import { DB, type Database } from '../src/database/database.module.js';
import { adminUsers, auditLog, integrations, sessions } from '../src/database/schema.js';
import { MAIL_SERVICE, type MailService } from '../src/mail/mail.service.js';
import { SMTP_TRANSPORT_FACTORY } from '../src/mail/mail-router.js';
import type { SmtpOptions } from '../src/mail/smtp-mail.service.js';

const PASSWORD = 'Sifre-12345';
const TOKEN = 'bh-cok-gizli-token';
const SMTP_KEY = 'smtp-cok-gizli-anahtar';
const run = randomUUID().slice(0, 8);
const email = { host: 'smtp-relay.brevo.com', port: 2525, user: 'login@brevo.example', fromEmail: 'onay@x.example' };

describe('Entegrasyonlar (e2e)', () => {
  let app: INestApplication<App>;
  let db: Database;
  let admin: ReturnType<typeof request.agent>;
  let adminId: string;
  let adminEmail: string;
  let smtpError: object | null = null;
  const sent: { options: SmtpOptions; from: string; to: string }[] = [];
  const tokens: (string | null)[] = [];
  const saved: Record<string, string | undefined> = {};
  const ENV = ['BIZIMHESAP_TOKEN', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'];

  beforeAll(async () => {
    for (const k of ENV) {
      saved[k] = process.env[k];
      process.env[k] = '';
    }
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMTP_TRANSPORT_FACTORY)
      .useValue((options: SmtpOptions) => ({
        sendMail: (m: { from: string; to: string }) => {
          if (smtpError) return Promise.reject(Object.assign(new Error(`535 ${SMTP_KEY}`), smtpError));
          sent.push({ options, from: m.from, to: m.to });
          return Promise.resolve({});
        },
      }))
      .overrideProvider(BIZIMHESAP_FETCH)
      .useValue((_url: string, init: RequestInit) => {
        tokens.push(new Headers(init.headers).get('Token'));
        return Promise.resolve(new Response('[]'));
      })
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    db = app.get<Database>(DB);
    await db.delete(integrations);
    adminEmail = `ent-${run}@test.example`;
    const [a] = await db.insert(adminUsers).values({ email: adminEmail, fullName: 'Admin', passwordHash: await hash(PASSWORD) }).returning();
    adminId = a.id;
    admin = request.agent(app.getHttpServer());
    await admin.post('/api/auth/admin/login').send({ email: adminEmail, password: PASSWORD }).expect(200);
  });

  afterAll(async () => {
    for (const k of ENV) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
    await db.delete(integrations);
    await db.delete(auditLog).where(eq(auditLog.actorId, adminId));
    await db.delete(sessions).where(eq(sessions.subjectId, adminId));
    await db.delete(adminUsers).where(eq(adminUsers.id, adminId));
    await app.close();
  });

  const mail = () => app.get<MailService>(MAIL_SERVICE);

  it('yalnızca Admin erişir; başlangıçta bağlı değildir', async () => {
    const anon = request(app.getHttpServer());
    await anon.get('/api/admin/integrations').expect(401);
    await anon.put('/api/admin/integrations/bizimhesap').send({ token: 'x' }).expect(401);
    await anon.delete('/api/admin/integrations/email').expect(401);
    const res = await admin.get('/api/admin/integrations').expect(200);
    expect(res.body.bizimhesap).toMatchObject({ enabled: true, source: null, needsReentry: false });
    expect(res.body.email.source).toBeNull();
    await admin.post('/api/admin/integrations/email/test').expect(409);
  });

  it('BizimHesap anahtarı panelden girilir, şifreli saklanır ve geri verilmez', async () => {
    const res = await admin.put('/api/admin/integrations/bizimhesap').send({ token: ` ${TOKEN} ` }).expect(200);
    expect(res.body.bizimhesap.source).toBe('panel');
    expect(res.text).not.toContain(TOKEN);
    const [row] = await db.select().from(integrations).where(eq(integrations.key, 'bizimhesap'));
    expect(row.secret).not.toContain(TOKEN);
    expect(JSON.stringify(await db.select().from(auditLog).where(eq(auditLog.actorId, adminId)))).not.toContain(TOKEN);
    expect((await admin.get('/api/admin/bizimhesap')).body.configured).toBe(true);
    await admin.post('/api/admin/bizimhesap/check').expect(200);
    expect(new Set(tokens)).toEqual(new Set([TOKEN]));
  });

  it('kapatılınca BizimHesap’a istek gitmez, açılınca anahtar korunmuştur', async () => {
    const before = tokens.length;
    await admin.put('/api/admin/integrations/bizimhesap/enabled').send({ enabled: false }).expect(200);
    expect((await admin.get('/api/admin/bizimhesap')).body.configured).toBe(false);
    await admin.post('/api/admin/bizimhesap/check').expect(502);
    expect(tokens).toHaveLength(before);
    await admin.put('/api/admin/integrations/bizimhesap/enabled').send({ enabled: true }).expect(200);
    await admin.post('/api/admin/bizimhesap/check').expect(200);
  });

  it('e-posta: hatalı değerler reddedilir', async () => {
    const put = (over: object) => admin.put('/api/admin/integrations/email').send({ ...email, pass: SMTP_KEY, ...over });
    expect((await put({ host: '127.0.0.1' }).expect(400)).body.fields.host).toBeTruthy();
    await put({ host: 'localhost' }).expect(400);
    expect((await put({ port: 25 }).expect(400)).body.fields.port).toBeTruthy();
    await put({ fromEmail: 'a@x.co>\r\nBcc: b@x.co' }).expect(400);
    expect((await put({ pass: undefined }).expect(400)).body.fields.pass).toBeTruthy();
  });

  it('e-posta: kaydedilen ayarla gönderir; deneme yalnızca yöneticinin adresine gider', async () => {
    const res = await admin.put('/api/admin/integrations/email').send({ ...email, pass: SMTP_KEY }).expect(200);
    expect(res.body.email).toMatchObject({ source: 'panel', config: email });
    expect(res.text).not.toContain(SMTP_KEY);
    const test = await admin.post('/api/admin/integrations/email/test').expect(200);
    expect(test.body.email.lastRun.ok).toBe(true);
    await mail().sendRejection('bayi@x.example');
    expect(sent.map((s) => s.to)).toEqual([adminEmail, 'bayi@x.example']);
    expect(sent[1]).toMatchObject({ from: 'Amisos B2B <onay@x.example>', options: { host: email.host, port: 2525, user: email.user, pass: SMTP_KEY } });
  });

  it('e-posta: anahtar başka sunucuya yeniden girilmeden yönlendirilemez', async () => {
    await admin.put('/api/admin/integrations/email').send({ ...email, fromEmail: 'yeni@x.example' }).expect(200);
    const res = await admin.put('/api/admin/integrations/email').send({ ...email, host: 'smtp.kotu.example' }).expect(400);
    expect(res.body.fields.pass).toContain('yeniden girin');
  });

  it('e-posta: hata sade açıklanır, sunucu yanıtı sızmaz', async () => {
    smtpError = { code: 'EAUTH', responseCode: 535 };
    const res = await admin.post('/api/admin/integrations/email/test').expect(502);
    smtpError = null;
    expect(res.body.fields._).toContain('kabul edilmedi');
    expect(res.text).not.toContain(SMTP_KEY);
    expect((await admin.get('/api/admin/integrations')).body.email.lastRun.ok).toBe(false);
  });

  it('e-posta: kapalıyken gönderim hata verir (kuyrukta görünür)', async () => {
    await admin.put('/api/admin/integrations/email/enabled').send({ enabled: false }).expect(200);
    await expect(mail().sendRejection('b@x.example')).rejects.toThrow('kapatılmış');
    await admin.put('/api/admin/integrations/email/enabled').send({ enabled: true }).expect(200);
  });

  it('çözülemeyen anahtar yeniden istenir', async () => {
    await db.update(integrations).set({ secret: 'v1.a.b.c' }).where(eq(integrations.key, 'bizimhesap'));
    expect((await admin.get('/api/admin/integrations')).body.bizimhesap).toMatchObject({ source: null, needsReentry: true });
  });

  it('anahtar silinir; geçersiz entegrasyon adı reddedilir', async () => {
    const res = await admin.delete('/api/admin/integrations/email').expect(200);
    expect(res.body.email).toMatchObject({ source: null, config: { user: '' } });
    await admin.delete('/api/admin/integrations/baska').expect(400);
  });
});
