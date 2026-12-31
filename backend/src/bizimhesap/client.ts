// BizimHesap B2B API istemcisi (K-89): yalnızca okuma. Token log'a ve hata mesajlarına yazılmaz.
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { BizimhesapError, rowsOf, type Raw } from './parse.js';

export const BIZIMHESAP_FETCH = Symbol('BIZIMHESAP_FETCH');
const BASE = 'https://bizimhesap.com/api/b2b';
/** Resmî belgede herkese açık yazan sabit B2B anahtarı; hesaba özel gizli değer Token'dır. */
const PUBLIC_KEY = 'BZMHB2B724018943908D0B82491F203F';
const TIMEOUT_MS = 45_000;

@Injectable()
export class BizimhesapClient {
  constructor(
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
    @Inject(BIZIMHESAP_FETCH) private readonly http: typeof fetch,
  ) {}

  get configured(): boolean {
    return Boolean(this.token);
  }

  private get token(): string | undefined {
    return this.config.get('BIZIMHESAP_TOKEN', { infer: true });
  }

  products = (): Promise<Raw[]> => this.get('products', 'ürün listesi');
  warehouses = (): Promise<Raw[]> => this.get('warehouses', 'depo listesi');
  inventory = (id: string): Promise<Raw[]> => this.get(`inventory/${encodeURIComponent(id)}`, 'depo stoğu');

  private async get(path: string, what: string): Promise<Raw[]> {
    const token = this.token;
    if (!token) throw new BizimhesapError('BizimHesap anahtarı (BIZIMHESAP_TOKEN) girilmemiş.');
    let status: number;
    let body: string;
    try {
      const res = await this.http(`${BASE}/${path}`, {
        headers: { Key: PUBLIC_KEY, Token: token, Accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      status = res.status;
      body = await res.text();
    } catch {
      throw new BizimhesapError(`BizimHesap'a ulaşılamadı (${what}). Biraz sonra yeniden deneyin.`);
    }
    if (status === 401 || status === 403) {
      throw new BizimhesapError('BizimHesap anahtarı kabul edilmedi. Render ortamındaki BIZIMHESAP_TOKEN değerini kontrol edin.');
    }
    if (status !== 200) throw new BizimhesapError(`BizimHesap ${what} isteğine ${status} yanıtı verdi.`);
    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch {
      throw new BizimhesapError(`BizimHesap ${what} yanıtı okunamadı (JSON değil).`);
    }
    return rowsOf(json, what);
  }
}
