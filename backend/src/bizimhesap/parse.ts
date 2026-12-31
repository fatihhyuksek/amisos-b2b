// BizimHesap yanıtlarının okunması (K-89). Resmî belgede yanıt gövdesi yazmadığı için alan adları birkaç olası
// adla aranır; tanınmayan yanıtta hata verilir ve hiçbir şey değiştirilmez. Bkz. docs/research/bizimhesap-api.md
export type Raw = Record<string, unknown>;

export class BizimhesapError extends Error {}

const FIELDS = {
  id: ['id', 'productid', 'urunid', 'guid'],
  barcode: ['barcode', 'barkod'],
  code: ['code', 'productcode', 'stockcode', 'kod', 'urunkodu', 'stokkodu'],
  name: ['title', 'name', 'productname', 'ad', 'urunadi'],
  quantity: ['qty', 'quantity', 'stock', 'stok', 'miktar', 'adet'],
} as const;
type Field = keyof typeof FIELDS;

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Alanın değeri: ilk eşleşen ad (büyük/küçük harf duyarsız). Yoksa undefined. */
export function pick(row: Raw, field: Field): unknown {
  const byKey = new Map(Object.keys(row).map((k) => [k.toLowerCase(), k]));
  for (const name of FIELDS[field]) {
    const key = byKey.get(name);
    if (key !== undefined) return row[key];
  }
  return undefined;
}

export function text(value: unknown): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  return String(value).trim() || null;
}

/** "2,400.00", "1.234,56", "12" ve 12 biçimlerini okur; okunamayan değer null. */
export function parseQuantity(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  let s = value.replace(/\s/g, '');
  if (!/^-?\d[\d.,]*$/.test(s)) return null;
  const decimal = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
  if (decimal >= 0) {
    s = `${s.slice(0, decimal).replace(/[.,]/g, '')}.${s.slice(decimal + 1)}`;
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Yanıttaki kayıt listesini bulur (kökte ya da `data` benzeri sarmalayıcılarda). Hata mesajı taşıyan yanıt fırlatır. */
export function rowsOf(body: unknown, what: string): Raw[] {
  if (isObject(body)) {
    for (const [key, value] of Object.entries(body)) {
      if (/^(error|errortext|errormessage)$/i.test(key) && typeof value === 'string' && value.trim()) {
        throw new BizimhesapError(`BizimHesap hatası: ${value.trim().slice(0, 200)}`);
      }
    }
  }
  const find = (node: unknown, depth: number): Raw[] | null => {
    if (Array.isArray(node)) return node.every(isObject) ? node : null;
    if (!isObject(node) || depth === 0) return null;
    for (const child of Object.values(node)) {
      const found = find(child, depth - 1);
      if (found) return found;
    }
    return null;
  };
  const rows = find(body, 3);
  if (!rows) throw new BizimhesapError(`BizimHesap ${what} yanıtı tanınmadı; hiçbir şey değiştirilmedi.`);
  return rows;
}

export const fieldNames = (rows: Raw[]): string[] => [...new Set(rows.slice(0, 50).flatMap(Object.keys))].sort();

/** Satış fiyatı ve KDV adayları (sınama ekranı için). Alış/maliyet alanları gösterilmez. */
export function priceFields(row: Raw): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(row)) {
    if (!/price|fiyat|tax|vat|kdv|currency|birim/i.test(key) || /buy|purchase|cost|al[iı][sş]|maliyet/i.test(key)) continue;
    const t = text(value);
    if (t) out[key] = t.slice(0, 40);
  }
  return out;
}

export interface LocalProduct {
  id: string;
  name: string;
  barcode: string;
  code: string | null;
  bizimhesapId: string | null;
  stockStatus: 'in_stock' | 'out_of_stock';
}

export interface Match {
  product: LocalProduct;
  remoteId: string | null;
  remote: Raw;
  quantity: number | null;
}

/**
 * Portal ürünlerini BizimHesap kayıtlarıyla eşler: önce kayıtlı BizimHesap ID (K-80), sonra barkod, sonra ürün kodu
 * (K-15). Aynı anahtar birden çok kayıtta varsa belirsizdir ve eşlenmez. Miktar: depo verildiyse depolardaki toplam,
 * yoksa ürün listesindeki miktar. Bulunamayan miktar null kalır (stok değişmez).
 */
export function matchProducts(local: LocalProduct[], remote: Raw[], inventory: Raw[] | null) {
  const index = (rows: Raw[], field: Field) => {
    const map = new Map<string, Raw | null>();
    for (const row of rows) {
      const key = text(pick(row, field));
      if (key) map.set(key, map.has(key) ? null : row);
    }
    return map;
  };
  const by = { id: index(remote, 'id'), barcode: index(remote, 'barcode'), code: index(remote, 'code') };

  const totals = (field: Field) => {
    const map = new Map<string, number>();
    for (const row of inventory ?? []) {
      const key = text(pick(row, field));
      const qty = parseQuantity(pick(row, 'quantity'));
      if (key && qty !== null) map.set(key, (map.get(key) ?? 0) + qty);
    }
    return map;
  };
  const stock = { id: totals('id'), barcode: totals('barcode') };

  const matches: Match[] = [];
  const unmatched: LocalProduct[] = [];
  let ambiguous = 0;
  for (const product of local) {
    const candidates = [
      product.bizimhesapId ? by.id.get(product.bizimhesapId) : undefined,
      by.barcode.get(product.barcode),
      product.code ? by.code.get(product.code) : undefined,
    ];
    const hit = candidates.find((c) => c !== undefined);
    if (!hit) {
      if (hit === null) ambiguous++;
      unmatched.push(product);
      continue;
    }
    const remoteId = text(pick(hit, 'id'));
    // Aynı ID birden çok üründe (varyant) ise depo toplamı ürüne ait değildir; barkodla bakılır.
    const uniqueId = remoteId !== null && by.id.get(remoteId) !== null;
    const quantity = inventory
      ? (stock.barcode.get(product.barcode) ?? (uniqueId ? stock.id.get(remoteId) : undefined) ?? null)
      : parseQuantity(pick(hit, 'quantity'));
    matches.push({ product, remoteId: uniqueId ? remoteId : null, remote: hit, quantity });
  }
  return { matches, unmatched, ambiguous };
}
