// BizimHesap stok okuma (e2e, sahte sunucu). Gereksinim: K-19, K-34, K-80, K-89.
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { hash } from '@node-rs/argon2';
import { AppModule } from '../src/app.module.js';
import { BizimhesapService } from '../src/bizimhesap/bizimhesap.service.js';
import { BIZIMHESAP_FETCH } from '../src/bizimhesap/client.js';
import { CLOCK } from '../src/common/clock.js';
import { DB, type Database } from '../src/database/database.module.js';
import { adminUsers, auditLog, productGroups, products, sessions, integrations } from '../src/database/schema.js';
import { MAIL_SERVICE } from '../src/mail/mail.service.js';

const PASSWORD = 'Sifre-12345';
const TOKEN = 'gizli-test-anahtari';
const run = randomUUID().slice(0, 8);
const bc = (i: number) => `${run}-${i}`;

describe('BizimHesap (e2e)', () => {
  let app: INestApplication<App>;
  let db: Database;
  let admin: ReturnType<typeof request.agent>;
  let adminId: string;
  let groupId: string;
  let offset = 0;
  let status = 200;
  let stock: Record<string, unknown>[] = [];
  const calls: { url: string; method: string; token: string | null }[] = [];

  const fake = (url: string, init: RequestInit) => {
    calls.push({ url, method: init.method ?? 'GET', token: new Headers(init.headers).get('Token') });
    const path = url.split('/b2b/')[1];
    const data =
      path === 'warehouses' ? { warehouses: [{ id: 'D1', title: 'Merkez' }] }
      : path === 'products' ? { products: Array.from({ length: 12 }, (_, i) => ({ id: `${run}R${i}`, barcode: bc(i), title: `BH ${i}`, price: 12.5, buyingPrice: 3, quantity: 1 })) }
      : { inventory: stock };
    return Promise.resolve(new Response(JSON.stringify({ resultCode: 1, errorText: '', data }), { status }));
  };
  const rows = () => db.select().from(products).where(eq(products.groupId, groupId)).orderBy(products.name);
  const cleanSettings = () => db.delete(integrations).where(eq(integrations.key, 'bizimhesap'));

  beforeAll(async () => {
    process.env.BIZIMHESAP_TOKEN = TOKEN;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CLOCK).useValue({ now: () => new Date(Date.now() + offset) })
      .overrideProvider(MAIL_SERVICE).useValue({})
      .overrideProvider(BIZIMHESAP_FETCH).useValue(fake)
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    db = app.get<Database>(DB);
    await cleanSettings();
    const [a] = await db.insert(adminUsers)
      .values({ email: `bh-${run}@test.example`, fullName: 'Admin', passwordHash: await hash(PASSWORD) }).returning();
    adminId = a.id;
    admin = request.agent(app.getHttpServer());
    await admin.post('/api/auth/admin/login').send({ email: a.email, password: PASSWORD }).expect(200);
    const [g] = await db.insert(productGroups).values({ name: `BH ${run}`, nameKey: `bh ${run}`, slug: `bh-${run}` }).returning();
    groupId = g.id;
    await db.insert(products).values(
      Array.from({ length: 13 }, (_, i) => ({
        groupId, barcode: bc(i), name: `Ürün ${run} ${String(i).padStart(2, '0')}`, listPrice: '10.00', vatRate: '20',
        stockStatus: 'in_stock' as const,
      })),
    );
  });

  afterAll(async () => {
    delete process.env.BIZIMHESAP_TOKEN;
    await cleanSettings();
    await db.delete(products).where(eq(products.groupId, groupId));
    await db.delete(productGroups).where(eq(productGroups.id, groupId));
    await db.delete(auditLog).where(eq(auditLog.actorId, adminId));
    await db.delete(auditLog).where(eq(auditLog.entityId, 'bizimhesap'));
    await db.delete(sessions).where(eq(sessions.subjectId, adminId));
    await db.delete(adminUsers).where(eq(adminUsers.id, adminId));
    await app.close();
  });

  it('yalnızca Admin erişir; durum anahtarı sızdırmaz', async () => {
    await request(app.getHttpServer()).get('/api/admin/bizimhesap').expect(401);
    await request(app.getHttpServer()).post('/api/admin/bizimhesap/sync').send({}).expect(401);
    const res = await admin.get('/api/admin/bizimhesap').expect(200);
    expect(res.body).toEqual({ configured: true, settings: { warehouseIds: [], autoSync: false }, lastRun: null });
    expect(res.text).not.toContain(TOKEN);
  });

  it('elle güncelleme yapılmadan otomatik güncelleme açılamaz', async () => {
    const res = await admin.put('/api/admin/bizimhesap/settings').send({ warehouseIds: [], autoSync: true }).expect(409);
    expect(res.body.code).toBe('NOT_VERIFIED');
  });

  it('sınama raporlar, hiçbir şey yazmaz ve alış fiyatını göstermez', async () => {
    await admin.put('/api/admin/bizimhesap/settings').send({ warehouseIds: ['D1'], autoSync: false }).expect(200);
    stock = [{ id: `${run}R0`, qty: 5 }, { id: `${run}R1`, qty: 0 }];
    const res = await admin.post('/api/admin/bizimhesap/check').expect(200);
    expect(res.body).toMatchObject({ warehouses: [{ id: 'D1', name: 'Merkez' }], remoteCount: 12, matched: 12, withQuantity: 2, toOutOfStock: 1 });
    expect(res.body.sample[0].prices).toEqual({ price: '12.5' });
    expect((await rows()).every((p) => p.stockSource === 'manual' && p.bizimhesapId === null)).toBe(true);
    expect(calls.every((c) => c.method === 'GET' && c.token === TOKEN && c.url.startsWith('https://uygulama.bizimhesap.com/api/b2b/'))).toBe(true);
  });

  it('günceller: Var/Yok, kaynak ve ID; stoğu bildirilmeyen ürüne dokunmaz', async () => {
    await admin.post('/api/admin/bizimhesap/sync').send({}).expect(200);
    const list = await rows();
    expect(list[0]).toMatchObject({ stockStatus: 'in_stock', stockSource: 'bizimhesap', bizimhesapId: `${run}R0` });
    expect(list[1]).toMatchObject({ stockStatus: 'out_of_stock', stockSource: 'bizimhesap' });
    expect(list[2]).toMatchObject({ stockStatus: 'in_stock', stockSource: 'manual', listPrice: '10.00' });
    expect(list[12]).toMatchObject({ stockSource: 'manual', bizimhesapId: null });
  });

  it('toplu "Yok" değişikliği onay ister', async () => {
    stock = Array.from({ length: 12 }, (_, i) => ({ id: `${run}R${i}`, qty: 0 }));
    const res = await admin.post('/api/admin/bizimhesap/sync').send({}).expect(409);
    expect(res.body.code).toBe('CONFIRM_REQUIRED');
    expect((await rows())[2].stockStatus).toBe('in_stock');
    await admin.post('/api/admin/bizimhesap/sync').send({ confirm: true }).expect(200);
    expect((await rows())[2].stockStatus).toBe('out_of_stock');
  });

  it('servis hatasında 502 döner, stok değişmez, anahtar görünmez', async () => {
    const before = await rows();
    status = 401;
    const res = await admin.post('/api/admin/bizimhesap/sync').send({}).expect(502);
    status = 308;
    const moved = await admin.post('/api/admin/bizimhesap/sync').send({}).expect(502);
    status = 200;
    expect(moved.body.fields._).toContain('adresi değişmiş');
    expect(res.body.fields._).toContain('kabul edilmedi');
    expect(res.text).not.toContain(TOKEN);
    expect(await rows()).toEqual(before);
    expect((await admin.get('/api/admin/bizimhesap')).body.lastRun).toMatchObject({ ok: false, verified: true });
  });

  it('eksik ürünü listeler, seçileni pasif ve fiyatsız ekler; ikinci kez eklemez', async () => {
    await request(app.getHttpServer()).post('/api/admin/bizimhesap/import').send({ keys: ['x'], groupId }).expect(401);
    await db.delete(products).where(eq(products.barcode, bc(3)));
    const mine = async () =>
      ((await admin.post('/api/admin/bizimhesap/missing').expect(200)).body.items as { key: string }[]).filter((m) => m.key?.startsWith(run));
    expect(await mine()).toMatchObject([{ key: bc(3), name: 'BH 3', bizimhesapId: `${run}R3` }]);
    await admin.post('/api/admin/bizimhesap/import').send({ keys: [], groupId }).expect(400);
    await admin.post('/api/admin/bizimhesap/import').send({ keys: [bc(3)], groupId: randomUUID() }).expect(409);
    const send = () => admin.post('/api/admin/bizimhesap/import').send({ keys: [bc(3), 'uydurma'], groupId }).expect(200);
    expect((await send()).body).toEqual({ created: 1, skipped: 1 });
    const [added] = await db.select().from(products).where(eq(products.barcode, bc(3)));
    expect(added).toMatchObject({ isActive: false, listPrice: '0.00', bizimhesapId: `${run}R3`, stockSource: 'bizimhesap' });
    expect((await send()).body).toEqual({ created: 0, skipped: 2 });
    expect(await mine()).toEqual([]);
    await db.update(products).set({ name: `Ürün ${run} 03` }).where(eq(products.id, added.id));
  });

  it('otomatik güncelleme iki saatte bir çalışır', async () => {
    const service = app.get(BizimhesapService);
    expect(await service.syncIfDue()).toBe(false);
    await admin.put('/api/admin/bizimhesap/settings').send({ warehouseIds: ['D1'], autoSync: true }).expect(200);
    expect(await service.syncIfDue()).toBe(false);
    offset = 2 * 3_600_000 + 1000;
    stock = Array.from({ length: 12 }, (_, i) => ({ id: `${run}R${i}`, qty: 4 }));
    expect(await service.syncIfDue()).toBe(true);
    expect((await rows())[2].stockStatus).toBe('in_stock');
    expect(await service.syncIfDue()).toBe(false);
  });
});
