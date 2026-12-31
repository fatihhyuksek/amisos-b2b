import { matchProducts, parseQuantity, priceFields, rowsOf, type LocalProduct } from './parse.js';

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

  it('alış fiyatını göstermez', () => {
    expect(priceFields({ price: 10, buyingPrice: 4, alisFiyati: 3, tax: 20, title: 'x' })).toEqual({ price: '10', tax: '20' });
  });
});
