// Çıkış kodu 0: kurulum adımları gerekli (yeni migration, Admin ya da ürün yok). 1: gerekmiyor.
// Zayıf sunucuda uykudan uyanma kısalsın diye start.sh ağır adımları yalnızca gerektiğinde çalıştırır.
import { readFileSync } from 'node:fs';
import pg from 'pg';

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 15_000 });
try {
  const journal = JSON.parse(readFileSync('drizzle/meta/_journal.json', 'utf8'));
  await client.connect();
  const { rows } = await client.query(
    `select (select max(created_at) from drizzle.__drizzle_migrations)::text as last,
            exists(select 1 from admin_users) as admin, exists(select 1 from products) as products`,
  );
  const upToDate = Number(rows[0].last) >= Math.max(...journal.entries.map((e) => e.when));
  process.exitCode = upToDate && rows[0].admin && rows[0].products ? 1 : 0;
} catch {
  // Tablolar henüz yok ya da bağlantı kurulamadı: tam kurulum yolu hatayı ayrıntılı gösterir.
  process.exitCode = 0;
} finally {
  await client.end().catch(() => {});
}
