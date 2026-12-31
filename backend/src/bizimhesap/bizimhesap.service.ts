// BizimHesap'tan stok okuma (K-19, K-34, K-89). Sınama hiçbir şey yazmaz; güncelleme yalnızca portaldaki
// Var/Yok bilgisini ve boş BizimHesap ID'lerini değiştirir. BizimHesap'a veri gönderilmez.
import { BadGatewayException, ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { eq, inArray } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import { LOCK_BIZIMHESAP_SYNC, runExclusive, type Tx } from '../common/advisory-lock.js';
import { BUSINESS_TIME_ZONE } from '../common/business-days.js';
import { DEFAULT_VAT } from '../catalog/import-format.js';
import { loadTakenProductSlugs } from '../catalog/slugs.js';
import { pickFreeSlug, slugify } from '../common/slug.js';
import { CLOCK, type Clock } from '../common/clock.js';
import { DB, type Database } from '../database/database.module.js';
import { productGroups, products } from '../database/schema.js';
import { IntegrationsStore } from '../integrations/integrations.store.js';
import { BizimhesapClient } from './client.js';
import { BizimhesapError, fieldNames, matchProducts, missingProducts, pick, priceFields, text, type Match, type Raw } from './parse.js';

const SETTINGS_KEY = 'bizimhesap';
const SYNC_INTERVAL_MS = 2 * 3_600_000;
/** Bu kadar üründen fazlası ve yarısından çoğu birden "Yok" olacaksa açık onay istenir. */
const MASS_CHANGE_MIN = 10;

export interface BizimhesapSettings {
  warehouseIds: string[];
  autoSync: boolean;
}
export interface BizimhesapRun {
  at: string;
  ok: boolean;
  auto: boolean;
  message: string;
  /** En az bir başarılı elle güncelleme yapıldı: otomatik güncelleme açılabilir. */
  verified: boolean;
}

const conflict = (code: string, message: string) =>
  new ConflictException({ statusCode: 409, code, message, fields: { _: message } });

@Injectable()
export class BizimhesapService {
  private readonly logger = new Logger(BizimhesapService.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(BizimhesapClient) private readonly client: BizimhesapClient,
    @Inject(IntegrationsStore) private readonly store: IntegrationsStore,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async status() {
    return { configured: await this.client.ready(), settings: await this.settings(), lastRun: await this.lastRun() };
  }

  async saveSettings(input: BizimhesapSettings, adminId: string) {
    if (input.autoSync && !(await this.lastRun())?.verified) {
      throw conflict('NOT_VERIFIED', 'Otomatik güncellemeyi açmadan önce stokları bir kez elle güncelleyin.');
    }
    const previous = await this.settings();
    await this.db.transaction(async (tx) => {
      await this.store.save(SETTINGS_KEY, { config: input }, adminId, tx);
      await this.audit.record(
        {
          actorType: 'admin', actorId: adminId, action: 'bizimhesap.settings_changed',
          entityType: 'integrations', entityId: SETTINGS_KEY, data: { changes: { bizimhesap: { previous, next: input } } },
        },
        tx,
      );
    });
    return this.status();
  }

  /** Bağlantı sınaması: okur, eşler, raporlar; yazmaz. */
  async check() {
    return this.guarded(async () => {
      const warehouses = (await this.client.warehouses()).flatMap((row) => {
        const id = text(pick(row, 'id'));
        return id ? [{ id, name: text(pick(row, 'name')) ?? id }] : [];
      });
      const plan = await this.plan();
      const shown = [...plan.matches].slice(0, 5);
      return {
        warehouses,
        productFields: plan.productFields,
        inventoryFields: plan.inventoryFields,
        remoteCount: plan.remoteCount,
        ...plan.summary,
        unmatchedSample: plan.unmatched.slice(0, 20).map((p) => ({ name: p.name, barcode: p.barcode })),
        sample: shown.map((m) => ({
          name: m.product.name,
          barcode: m.product.barcode,
          remoteName: text(pick(m.remote, 'name')),
          quantity: m.quantity,
          prices: priceFields(m.remote),
        })),
      };
    });
  }

  /** BizimHesap'ta olup portalda olmayan ürünler (K-91). Yazmaz. */
  async missing() {
    return this.guarded(async () => {
      const { remote, inventory, local } = await this.load();
      return { remoteCount: remote.length, items: missingProducts(local, remote, inventory) };
    });
  }

  /** Seçilen eksik ürünleri pasif ve fiyatsız ekler (K-91); değerler istemciden değil BizimHesap'tan yeniden okunur. */
  async importMissing(input: { keys: string[]; groupId: string }, adminId: string) {
    const [group] = await this.db.select({ id: productGroups.id }).from(productGroups).where(eq(productGroups.id, input.groupId));
    if (!group) throw conflict('GROUP_NOT_FOUND', 'Seçilen ürün grubu bulunamadı.');
    return this.guarded(async () => {
      const { remote, inventory, local } = await this.load();
      const wanted = new Set(input.keys);
      const rows = missingProducts(local, remote, inventory).filter((m) => m.key !== null && wanted.has(m.key));
      const run = await runExclusive(this.db, LOCK_BIZIMHESAP_SYNC, async (tx) => {
        const now = this.clock.now();
        const slugs = await loadTakenProductSlugs(tx);
        const values = rows.map((m) => {
          const slug = pickFreeSlug(slugify(m.name, 'urun'), slugs);
          slugs.add(slug);
          return {
            groupId: group.id, slug, barcode: m.barcode!, code: m.code, bizimhesapId: m.bizimhesapId, name: m.name,
            listPrice: '0.00', vatRate: DEFAULT_VAT, isActive: false,
            stockStatus: m.quantity !== null && m.quantity > 0 ? ('in_stock' as const) : ('out_of_stock' as const),
            stockSource: m.quantity !== null ? ('bizimhesap' as const) : ('manual' as const), stockUpdatedAt: now,
          };
        });
        // Bu sırada başka yoldan eklenen ürün atlanır.
        const created = values.length
          ? await tx.insert(products).values(values).onConflictDoNothing().returning({ id: products.id, barcode: products.barcode })
          : [];
        if (created.length) {
          await this.audit.record(
            {
              actorType: 'admin', actorId: adminId, action: 'product.imported_bizimhesap', entityType: 'products',
              entityId: SETTINGS_KEY, data: { count: created.length, barcodes: created.map((c) => c.barcode) },
            },
            tx,
          );
        }
        return created.length;
      });
      if (!run.ran) throw conflict('SYNC_RUNNING', 'Başka bir güncelleme sürüyor. Biraz sonra yeniden deneyin.');
      return { created: run.result, skipped: wanted.size - run.result };
    });
  }

  async sync(actor: { adminId: string | null; confirm: boolean }) {
    const auto = actor.adminId === null;
    const verified = (await this.lastRun())?.verified ?? false;
    try {
      const result = await this.guarded(async () => {
        const plan = await this.plan();
        const { summary } = plan;
        if (summary.withQuantity === 0) {
          throw new BizimhesapError('BizimHesap ile eşleşen ve stok adedi okunabilen ürün bulunamadı; hiçbir şey değiştirilmedi.');
        }
        if (!actor.confirm && summary.toOutOfStock >= MASS_CHANGE_MIN && summary.toOutOfStock * 2 > summary.inStockBefore) {
          throw conflict(
            'CONFIRM_REQUIRED',
            `${summary.toOutOfStock} ürün birden "Stokta yok" olacak. Doğruysa onaylayarak güncelleyin.`,
          );
        }
        const run = await runExclusive(this.db, LOCK_BIZIMHESAP_SYNC, (tx) => this.apply(tx, plan.matches, summary, actor.adminId));
        if (!run.ran) throw conflict('SYNC_RUNNING', 'Başka bir güncelleme sürüyor. Biraz sonra yeniden deneyin.');
        return summary;
      });
      await this.record({
        ok: true, auto, verified: verified || !auto,
        message: `${result.withQuantity} ürün güncellendi: ${result.toInStock} ürün "Var", ${result.toOutOfStock} ürün "Yok" oldu.`,
      });
      return result;
    } catch (error) {
      const response = error instanceof ConflictException || error instanceof BadGatewayException ? error.message : 'Beklenmeyen hata.';
      await this.record({ ok: false, auto, verified, message: response });
      throw error;
    }
  }

  /** 08:00–20:00 arası on dakikada bir bakar, iki saatte bir günceller (K-34). Uykudan uyanan site de böyle yakalar. */
  @Cron('*/10 8-19 * * *', { timeZone: BUSINESS_TIME_ZONE })
  async scheduled(): Promise<void> {
    try {
      await this.syncIfDue();
    } catch (error) {
      this.logger.error(`BizimHesap stok güncellemesi yapılamadı: ${error instanceof Error ? error.message : 'bilinmeyen hata'}`);
    }
  }

  async syncIfDue(): Promise<boolean> {
    if (!(await this.client.ready()) || !(await this.settings()).autoSync) return false;
    const last = await this.lastRun();
    if (!last?.verified) return false;
    if (this.clock.now().getTime() - Date.parse(last.at) < SYNC_INTERVAL_MS) return false;
    await this.sync({ adminId: null, confirm: false });
    return true;
  }

  private async load() {
    const { warehouseIds } = await this.settings();
    const remote = await this.client.products();
    const inventory: Raw[] | null = warehouseIds.length > 0 ? [] : null;
    // Sırayla: istek sınırı belgede yazmıyor. Bir depo okunamazsa eksik toplamla devam edilmez.
    for (const id of warehouseIds) inventory?.push(...(await this.client.inventory(id)));
    const local = await this.db
      .select({
        id: products.id, name: products.name, barcode: products.barcode, code: products.code,
        bizimhesapId: products.bizimhesapId, stockStatus: products.stockStatus,
      })
      .from(products)
      .orderBy(products.name);
    return { remote, inventory, local };
  }

  private async plan() {
    const { remote, inventory, local } = await this.load();
    const { matches, unmatched, ambiguous } = matchProducts(local, remote, inventory);
    const known = matches.filter((m) => m.quantity !== null);
    const summary = {
      localCount: local.length,
      matched: matches.length,
      unmatched: unmatched.length,
      ambiguous,
      withQuantity: known.length,
      inStockBefore: known.filter((m) => m.product.stockStatus === 'in_stock').length,
      toInStock: known.filter((m) => m.quantity! > 0 && m.product.stockStatus !== 'in_stock').length,
      toOutOfStock: known.filter((m) => m.quantity! <= 0 && m.product.stockStatus === 'in_stock').length,
    };
    return {
      matches, unmatched, summary, remoteCount: remote.length,
      productFields: fieldNames(remote), inventoryFields: inventory ? fieldNames(inventory) : [],
    };
  }

  private async apply(tx: Tx, matches: Match[], summary: Record<string, number>, adminId: string | null) {
    const now = this.clock.now();
    const known = matches.filter((m) => m.quantity !== null);
    for (const status of ['in_stock', 'out_of_stock'] as const) {
      const ids = known.filter((m) => m.quantity! > 0 === (status === 'in_stock')).map((m) => m.product.id);
      for (let i = 0; i < ids.length; i += 1000) {
        await tx
          .update(products)
          .set({ stockStatus: status, stockSource: 'bizimhesap', stockUpdatedAt: now })
          .where(inArray(products.id, ids.slice(i, i + 1000)));
      }
    }
    // K-80: eşleşen üründe BizimHesap ID boşsa doldurulur (başka üründe kullanılan ID atlanır).
    const used = new Set((await tx.select({ id: products.bizimhesapId }).from(products)).map((r) => r.id));
    for (const m of matches) {
      if (m.product.bizimhesapId || !m.remoteId || used.has(m.remoteId)) continue;
      used.add(m.remoteId);
      await tx.update(products).set({ bizimhesapId: m.remoteId }).where(eq(products.id, m.product.id));
    }
    await this.audit.record(
      {
        actorType: adminId ? 'admin' : 'system', actorId: adminId, action: 'product.stock_synced',
        entityType: 'products', entityId: SETTINGS_KEY, data: { ...summary },
      },
      tx,
    );
  }

  /** Dış servis hataları 502 olarak, anlaşılır mesajla döner. */
  private async guarded<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (!(error instanceof BizimhesapError)) throw error;
      throw new BadGatewayException({
        statusCode: 502, code: 'BIZIMHESAP', message: error.message, fields: { _: error.message },
      });
    }
  }

  private async settings(): Promise<BizimhesapSettings> {
    const { config } = await this.store.get<BizimhesapSettings>(SETTINGS_KEY);
    return { warehouseIds: config.warehouseIds ?? [], autoSync: config.autoSync ?? false };
  }

  private async lastRun(): Promise<BizimhesapRun | null> {
    return (await this.store.get(SETTINGS_KEY)).lastRun as BizimhesapRun | null;
  }

  private record(run: Omit<BizimhesapRun, 'at'>): Promise<void> {
    return this.store.save(SETTINGS_KEY, { lastRun: { ...run, at: this.clock.now().toISOString() } }, null);
  }
}
