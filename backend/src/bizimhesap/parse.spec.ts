import { matchProducts, missingProducts, parseQuantity, priceFields, rowsOf, type LocalProduct } from './parse.js';

const local = (over: Partial<LocalProduct>): LocalProduct => ({
  id: 'p', name: 'Ürün', barcode: '869', code: null, bizimhesapId: null, stockStatus: 'in_stock', ...over,
});

describe('BizimHesap yanıtı', () => {
  it('miktarı farklı biçimlerde okur, okunamayanı sıfır saymaz', () => {
    expect(['2,400.00', '1.234,56', '12', 7, '-3', '0'].map(parseQuantity)).toEqual([2400, 1234.56, 12, 7, -3, 0]);
    expect(['', 'yok', null, undefined, Number.NaN].map(parseQuantity)).toEqual([null, null, null, null, null]);
  });

  it('listeyi kökte ya da sarmalayıcıda bulur; hata ve tanınmayan yanıtta fırlatır', () => {
    expect(rowsOf([{ id: 1 }], 'x')).toHaveLength(1);
    expect(rowsOf({ resultCode: 1, errorText: '', data: { products: [{ id: 1 }] } }, 'x')).toHaveLength(1);
    expect(() => rowsOf({ errorText: 'Token geçersiz', data: null }, 'x')).toThrow('Token geçersiz');
    expect(() => rowsOf({ ok: true }, 'x')).toThrow('tanınmadı');
  });

  it('önce ID, sonra barkod, sonra kodla eşler; depo stoklarını toplar', () => {
    const remote = [
      { id: 1, barcode: '111', code: 'A' },
      { id: 2, barcode: '222', code: 'B' },
      { id: 3, barcode: '', code: 'C' },
    ];
    const stock = [{ id: 1, qty: '2' }, { id: 1, qty: '3' }, { id: 2, qty: '0' }];
    const r = matchProducts(
      [
        local({ id: 'a', barcode: 'eski', bizimhesapId: '1' }),
        local({ id: 'b', barcode: '222' }),
        local({ id: 'c', barcode: 'BH-1', code: 'C' }),
        local({ id: 'd', barcode: '999' }),
      ],
      remote, stock,
    );
    expect(r.matches.map((m) => [m.product.id, m.quantity])).toEqual([['a', 5], ['b', 0], ['c', null]]);
    expect(r.unmatched.map((p) => p.id)).toEqual(['d']);
  });

  it('yinelenen barkodu belirsiz sayar, eşlemez', () => {
    const r = matchProducts([local({ barcode: '111' })], [{ id: 1, barcode: '111' }, { id: 2, barcode: '111' }], null);
    expect(r).toMatchObject({ matches: [], ambiguous: 1 });
  });

  it('eksik ürünler: sitedekiler çıkar, barkodsuza geçici barkod, yinelenen barkod eklenemez', () => {
    const items = missingProducts(
      [local({ id: 'a', barcode: '111', code: 'K1', name: 'Var olan' }), local({ id: 'b', barcode: 'BH-x', bizimhesapId: 'R2' })],
      [
        { id: 'R1', barcode: '111', title: 'Var olan' },
        { id: 'R2', barcode: '', title: 'ID ile var' },
        { id: 'R3', barcode: '333', code: 'K1', title: 'Yeni', quantity: 4 },
        { id: 'ABCDEFGHIJKLMN', barcode: '', title: 'VAR  OLAN' },
        { id: 'R5', barcode: '555', title: 'Çift' },
        { id: 'R6', barcode: '555', title: 'Çift 2' },
        { id: 'R7', barcode: '777', title: '' },
      ],
      null,
    );
    expect(items.map((m) => [m.name, m.key, m.code])).toEqual([
      ['(adsız)', null, null], ['Çift', null, null], ['Çift 2', null, null],
      ['VAR  OLAN', 'BH-ABCDEFGHIJ', null], ['Yeni', '333', null],
    ]);
    expect(items[3]).toMatchObject({ temporaryBarcode: true, note: 'Sitede aynı adlı ürün var' });
    expect(items[4]).toMatchObject({ quantity: 4, note: expect.stringContaining('kodsuz') as string });
  });

  it('ID başlangıcı aynı olan barkodsuz ürünlere farklı geçici barkod verir', () => {
    const items = missingProducts([], [{ id: 'AAAAAAAAAA1', title: 'a' }, { id: 'AAAAAAAAAA2', title: 'b' }, { id: 'BBBBBBBBBB1', title: 'c' }], null);
    expect(items.map((m) => m.key)).toEqual(['BH-AAAAAAAAAA1', 'BH-AAAAAAAAAA2', 'BH-BBBBBBBBBB']);
  });

  it('alış fiyatını göstermez', () => {
    expect(priceFields({ price: 10, buyingPrice: 4, alisFiyati: 3, tax: 20, title: 'x' })).toEqual({ price: '10', tax: '20' });
  });
});
