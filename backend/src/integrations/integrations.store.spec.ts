import { decrypt, encrypt, encryptionKey } from './integrations.store.js';

const url = 'postgres://u:sifre@host:5432/db';

describe('K-90 anahtar şifreleme', () => {
  const key = encryptionKey({ DATABASE_URL: url });

  it('şifreler, çözer; her seferinde farklı metin üretir', () => {
    const a = encrypt(key, 'email', 'gizli');
    expect(a).not.toContain('gizli');
    expect(encrypt(key, 'email', 'gizli')).not.toBe(a);
    expect(decrypt(key, 'email', a)).toBe('gizli');
  });

  it('başka anahtar, başka entegrasyon veya bozuk veri çözülemez', () => {
    const a = encrypt(key, 'email', 'gizli');
    expect(decrypt(encryptionKey({ DATABASE_URL: url.replace('sifre', 'yeni') }), 'email', a)).toBeNull();
    expect(decrypt(key, 'bizimhesap', a)).toBeNull();
    expect(decrypt(key, 'email', `${a.slice(0, -2)}xx`)).toBeNull();
    expect(decrypt(key, 'email', 'düz metin')).toBeNull();
  });

  it('yalnızca veritabanı adresi değişirse (aynı şifre) anahtar korunur', () => {
    const a = encrypt(key, 'email', 'gizli');
    expect(decrypt(encryptionKey({ DATABASE_URL: url.replace('host', 'host-pooler') }), 'email', a)).toBe('gizli');
  });
});
