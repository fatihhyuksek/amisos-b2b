# Proje İlerlemesi

Son güncelleme: 2026-12-31

## Tamamlananlar

1. Repo sıfırlandı; eski Spring Boot kaldırıldı.
2. Gereksinimler: 51 karar, 27 gereksinim (`docs/requirements/bayi-hesabi.md`).
3. BizimHesap API araştırması (`docs/research/bizimhesap-api.md`).
4. Teknoloji seçimi: NestJS + React (Vite) + PostgreSQL, Drizzle ORM, decimal.js.
5. Proje iskeleti: `backend/`, `frontend/`, `docker-compose.yml`.
6. Ajanlar (`.claude/agents/`): requirements-analyst, solution-architect, backend-developer,
   frontend-developer, ui-ux-designer, code-reviewer, qa-reviewer, test-engineer.
7. Veri modeli (`docs/veri-modeli.md`).
8. Tasarım sistemi, nötr palet (`docs/design/README.md`, önizleme `#/tasarim`).
   (1–8: PR fatihhyuksek/amisos-b2b#4)
9. Kimlik doğrulama (branch `claude/auth`):
   - Backend: `/api/auth/*` (bayi/Admin girişi, çıkış, `me`, şifre sıfırlama, e-posta doğrulama),
     `sessions` tablosu, argon2id, sunucu taraflı oturum (httpOnly çerez, 7 gün kayan,
     30 gün mutlak), IP + e-posta bazlı hız sınırı, `TRUST_PROXY`, AdminGuard/DealerGuard,
     audit kaydı, `npm run admin:create`.
   - Frontend: `/giris`, `/yonetim/giris`, `/sifremi-unuttum`, `/sifre-sifirla`,
     `/eposta-dogrula`, korumalı karşılama sayfaları.
   - Kod incelemesi yapıldı; bulgular düzeltildi.
   - İş sahibi kararları: K-52 (oturum 7/30 gün), K-53 (şifre: 8 karakter, büyük/küçük harf,
     rakam), K-54 (pasif bayiye açık mesaj), K-55 (doğrulama 24 saat), K-56 (gönderen
     onay@amisosb2b.com). PR: fatihhyuksek/amisos-b2b#5

10. Bayi başvurusu ve Admin onay akışı (branch `claude/dealer-onboarding`):
   - Başvuru formu (K-35), KVKK/koşul/pazarlama onayları (sürümlü), e-posta doğrulama,
     doğrulanmamış başvurunun 24 saat sonra düşmesi.
   - Admin: ana sayfa özeti, bayi listesi (filtre, arama, sayfalama), bayi detayı (onay, ret
     gerekçesi, pasife alma, aktif etme, daveti yeniden gönderme, genel iskonto, onaylar, geçmiş),
     davetle bayi oluşturma.
   - Davetle şifre belirleme + KVKK/koşul onayı (K-57); tek tıkla yeniden aktif etme (K-58).
   - E-postalar: doğrulama, davet, ret, yeni başvuru bildirimi (doğrulamada), günlük hatırlatma
     (yaklaşan + gecikmiş, Türkiye saati).
   - Ürün grubu iskontoları katalog adımına bırakıldı.

11. Ürün kataloğu ve fiyatlandırma (branch `claude/catalog`):
   - Admin: ürünler (filtre, hızlı stok Var/Yok), ürün formu, ürün grupları, görsel kütüphanesi
     (toplu yükleme, kütüphaneden seçme), Excel şablonu ve içe aktarma (kontrol + hep-ya-hiç),
     bayiye ürün grubu iskontoları.
   - Bayi: katalog (grup, ad/barkod arama, iskontolu KDV hariç fiyat, stok Var/Yok), ürün detayı.
   - Fiyat: genel ve grup iskontosundan yüksek olan (K-13), 2 basamak yuvarlama; sipariş satırı
     için `dealerLineNet` hazır (miktar × yuvarlanmış birim fiyat).
   - Kararlar: K-59 – K-62.

12. Sepet, ön sipariş, mağaza tasarımı ve kampanya görselleri (branch `claude/cart`):
   - Sepet (koli katı, canlı fiyat, stokta yok uyarısı), ön sipariş onayı (teslimat şekli, ambar
     alanları), fiyat/içerik değişince yeniden onay (expectedTotal + expectedVersion), çift
     gönderim koruması, Siparişlerim ve tekrar sipariş ver.
   - E-posta kuyruğu (outbox): tüm e-postalar kayda yazılır, gönderilemezse tekrar denenir; Admin
     "Bildirimler" sayfası.
   - Mağaza tasarımı: logo, siyah-krem-altın kimlik, referans sitenin tüm sayfa tiplerinin genel
     hatları (`docs/design/referans-analizi.md`), WhatsApp butonu, iletişim bilgileri (K-63, K-64).
   - Kampanya görselleri (banner) Admin'den yönetilir (K-65).
   - Katalog: en yeni sıralaması, stok filtresi, grup görselleri.
   - e2e testleri ayrı `_test` veritabanı kullanır.

13. Admin sipariş yönetimi (branch `claude/admin-orders`):
   - Sipariş listesi (durum sekmeleri, arama, tarih, bayi, BizimHesap'a girilmedi filtresi, Excel),
     detay (bayi iletişim, satırlar, KDV ayrı toplamlar), durum değiştirme (bayiye görünür not,
     iptalde zorunlu gerekçe, bayiye e-posta), durum geçmişi.
   - BizimHesap'a elle giriş (K-17 yedek yolu): satırları kopyala, sipariş Excel'i, "girildi"
     işareti (referans, kim, ne zaman); geri alma "elle girilecek" yapar (mükerrer aktarım yok).
   - Admin ana sayfa sipariş kartları; bayi detayında son siparişler; bayi tarafında "Amisos notu".

14. Raporlar (branch `claude/reports`):
   - Dönem seçici; önceki dönem ve geçen yıl karşılaştırması (tutar + yüzde).
   - Genel bakış (KPI, 12 ay trend, grup dağılımı), siparişler, bayiler, ürünler, ürün grupları, durumlar
     (ortalama bekleme), stokta yokken sipariş, 60 gündür sipariş vermeyen bayiler; her biri Excel.
   - Admin ana sayfa "Bugün / Bu ay" kartları; `npm run db:demo` örnek veri.

15. Açık vitrin, bayi hesabı ve admin araçları — backend (K-66 – K-76, sözleşme `docs/api/vitrin-hesap-api.md`):
   - Katalog/banner/grup uçları oturumsuz açık (OptionalAuthGuard); oturumsuz ve Admin oturumunda fiyat, iskonto,
     stok, KDV null (`priceVisible`); `isFavorite/isFeatured/isNew`, `featured`/`new` süzgeçleri, fiyat sıralaması.
   - `site_settings`, `GET /api/site`, `/api/site/pages/:slug`, admin `GET/PUT /api/admin/site`; varsayılan Türkçe içerikler.
   - `/api/account` (bilgi, PATCH, şifre, diğer oturumlar, pazarlama onayı, kayıtlı adresler), favoriler,
     `POST /api/cart/quick-add`, fiyat listesi ve bayi sipariş Excel'i.
   - Admin: bayi PATCH, iç notlar, ürün `isFeatured` + toplu işlem, `GET /api/admin/audit`, admin hesabı/şifre.
   - Migration `0010_vitrin_hesap`; e2e `test/vitrin-hesap.e2e-spec.ts` (fiyat sızmaması dahil).
   - Frontend:
     - Açık vitrin (`/`, `/katalog`, `/urun/:id`, bilgi sayfaları) oturumsuz açılır; fiyat/stok yalnızca bayide. Girişten sonra `?donus=` ile dönüş.
     - Yeni: ana sayfa vitrini, bilgi sayfaları (`/hakkimizda /sss /teslimat /kvkk /kullanim-kosullari /iletisim`), Hesabım sekmeleri,
       `/favorilerim`, `/hizli-siparis`, sipariş onayında kayıtlı adres, sipariş yazdır/Excel, fiyat listesi indir.
     - Admin: `/yonetim/site-ayarlari`, `/yonetim/islem-gecmisi`, `/yonetim/hesabim`, bayi düzenleme + iç notlar, ürün toplu işlem + öne çıkan.
   - Demo: 31 ürün (6 grup, Dekorasyon dahil) çizim görselleriyle, 3 kampanya görseli, öne çıkan/yeni ürünler
     (`backend/demo-assets/`, `npm run db:demo`; `baslat.cmd` boş veritabanında otomatik yükler).
   - Kod incelemesi (backend + frontend) yapıldı, bulgular düzeltildi: e-posta değişiminde token iptali, KVKK sürümü,
     şifre deneme sınırı, hızlı sipariş eşleşmesi, WhatsApp gizleme, işlem geçmişi süzgeci vb. (branch `claude/dreamy-albattani-rnp2v3`)
16. Yönetim paneli yenilemesi ve sosyal medya — backend (K-77, K-78, sözleşme `docs/api/admin-panel-api.md`, uygulama kararları sözleşmenin sonunda):
   - Sosyal medya alanları (`GET /api/site`, `PUT /api/admin/site`), genel arama, dashboard, bildirim akışı
     (`admin_users.notifications_read_at`), sipariş iç notları (`order_notes`), ürün kopyalama, ürün ve bayi Excel'i.
   - Ürün içe aktarma başlık takma adları (`Kod`, `Ad`, `Grup`, `Koli içi`, `KDV %`, `Durum`): dışa aktarılan dosya yeniden içe aktarılır.
   - Migration `0011_admin_panel`; e2e `backend/test/admin-panel.e2e-spec.ts`; dashboard gün/iptal kuralları rapor servisiyle ortak.
17. Yönetim paneli yenilemesi ve sosyal medya — frontend (K-77, K-78):
   - Kabuk: koyu, gruplu, ikonlu, daraltılabilir kenar menü (mobilde çekmece), kırıntı yolu, genel arama (Ctrl/Cmd+K komut paleti),
     "Yeni" menüsü, bildirim merkezi, hesap menüsü. Admin belirteçleri `tokens.css` (`--adm-*`, açık + iki koyu blok), stiller `styles/admin.css`.
   - Ana sayfa: KPI'lar, 30 günlük satış grafiği, açık sipariş hattı, "ilgilenilmesi gerekenler", son siparişler, en iyi bayiler, son işlemler.
   - Listeler: tek satır filtre çubuğu, tüm satır tıklanabilir, sayfa başına adet (`adet`), ürün/bayi Excel'i; sipariş detayı: durum adımları, iç notlar, yazdır;
     bayi detayı: sekmeler + mini göstergeler; ürün kopyalama; site ayarları sekmeli + sosyal medya; vitrin üst şerit ve footer sosyal simgeleri; yeni giriş sayfası.
18. SEO, fiyatı girilmemiş ürün, bildirim birleştirme, rapor okunabilirliği — frontend (K-79 – K-83, sözleşme `docs/api/seo-fiyat-api.md`):
   - Yönlendirme History API'ye geçti (`router.ts`, `Link.tsx`): `/katalog`, `/katalog/<grupSlug>`, `/urun/<slug>`, `/yonetim/...`. Eski `#/...` adresler açılışta
     `replaceState` ile taşınır; `?grup=<id>` slug bilinince `/katalog/<slug>`'a döner; `/urun/<id>` slug'a düzelir; eski slug `redirectTo` ile taşınır. `?donus=` artık yol.
   - Sayfa başlığı/meta (`shop/pageTitle.ts`): site SEO şablonu, ürün/grup seo alanları, noindex, canonical; GA4 yalnızca vitrinde (kimlik girildiyse). Admin sekme başlığı "Sayfa · AMİSOS Yönetim".
   - K-79: kart, detay, favoriler, sepet, hızlı sipariş, ödeme: "Fiyat için bize ulaşın", "Fiyat sor" (WhatsApp, ürün adı+barkod), PRICE_NOT_SET mesajları; admin "Fiyatı girilmemiş" filtresi/rozeti, dashboard satırı.
   - Admin SEO: Site ayarları "SEO" sekmesi + Google önizleme; ürün formunda SEO bölümü (slug, sayaçlar) ve BizimHesap ID; grup düzenlemede slug/açıklama/SEO; grup sayfasında açıklama.
   - K-83: `/yonetim/bildirimler` Etkinlikler + E-posta gönderimleri sekmeleri; menü rozeti = okunmamış etkinlik + başarısız e-posta.
   - Raporlar/ana sayfa: büyük KPI, değişim hapları, "bin/mn" eksenler, soluk ızgara, belirgin ipucu, kesik çizgili karşılaştırma, sıralı yatay çubuklar, anlamlı boş durum, "Bu çeyrek" hazır aralığı.

19. SEO, fiyatı girilmemiş ürün, BizimHesap ID — backend (K-79 – K-82, sözleşme `docs/api/seo-fiyat-api.md`, "Uygulama notları"):
   - Migration `0012_seo_fiyat`: `products.bizimhesap_id/slug/seo_*`, `product_groups.slug/seo_*/description`, `product_slug_redirects`; mevcut kayıtlara slug üretildi; slug boş eklenirse DB tetikleyicisi üretir.
   - K-79: `priceOnRequest`; PRICE_NOT_SET (sepet, hızlı sipariş satır hatası, gönderim 409, tekrar sipariş `skipped`), fiyat listesi Excel'i, admin `priceMissing`, dashboard `attention.priceMissing`.
   - K-80: `bizimhesapId` (admin gövde/yanıt, içe aktarma "BizimHesap ID", dışa aktarma sütunu). K-82: site `seo` ayarları, ürün/grup slug + SEO alanları, by-slug uçları, 301 yönlendirme tablosu,
     `/sitemap.xml`, `/robots.txt`, `SERVE_FRONTEND_DIR` ile sayfaya özel meta/JSON-LD enjeksiyonu (HTML/JSON-LD kaçışı, fiyat yok). Testler: `test/seo-fiyat.e2e-spec.ts`.

20. Analitik, veriye dayalı öne çıkarma, yönetilebilir vitrin — frontend (K-84 – K-87, sözleşme `docs/api/analitik-vitrin-api.md`):
   - K-84: `shop/analytics.ts` olay izleyici (sessionStorage anahtarı, 5 sn / 10 olay kuyruğu, `sendBeacon` text/plain; page_view, product_view, search, add_to_cart; admin oturumunda ve /yonetim'de gönderilmez).
   - K-85: Admin "Analitik" grubu: Trafik (canlı kart 30 sn, huni, saat/cihaz/kaynak/sayfa), Ürün ilgisi, Aramalar, Bayi etkinliği; bayi detayı "Etkinlik" sekmesi; ana sayfada trafik kartı ve en çok satanlar.
   - K-86: "Çok satan" rozeti, katalog "En çok satanlar" sıralaması (`sirala=cok-satan`), ana sayfa rafları `GET /api/site/home` + `ids=`.
   - K-87: "Görünüm" grubu: Ana sayfa düzeni, Menü, Duyurular (eski tek duyuru alanı Site ayarlarından kalktı); vitrin bu ayarlara göre çizilir, ayar yoksa varsayılan görünüm. Kaydedilmemiş değişiklik uyarısı (`router.setNavigationBlocker`).

21. Analitik, veriye dayalı öne çıkarma, yönetilebilir vitrin — backend (K-84 – K-87, sözleşme `docs/api/analitik-vitrin-api.md`, "Uygulama notları"):
   - Migration `0013_analitik`: `analytics_events` (4 indeks), `analytics_daily_salts`. `POST /api/events` (json + sendBeacon text/plain, aynı köken, hız sınırı, bot/Admin süzgeci, IP saklanmaz, günlük tuz),
     sunucu tarafı `login`/`order_submitted`, 400 gün temizleme işi.
   - K-85: `/api/admin/analytics/{overview,live,products,searches,dealers}`, `/api/admin/dealers/:id/activity`, dashboard `traffic`. Gün ve iptal-hariç yardımcıları `common/day-sql.ts` (rapor servisiyle ortak).
   - K-86: `isBestSeller`, `sort=popular`, `ids=`, `GET /api/catalog/highlights`. K-87: site `home`/`navigation`/`announcements` (varsayılanlar, eski duyuru taşıma), `GET /api/site/home` çözülmüş `productIds`.
   - KVKK varsayılan metnine ziyaret istatistiği paragrafı. Dev örnek verisi: `npm run db:analitik-ornek`. Testler: `backend/test/analytics.e2e-spec.ts`, birim testleri.

22. Vitrin görünümü yenilendi (branch `claude/vitrin-modern`, referans: tutkuhome.co genel hatları):
   - Büyük düz başlıklar, sola yaslı raf başlıkları, ürün sayılı yuvarlak kategoriler, kart altında tam genişlik
     "Sepete ekle" çubuğu, koyu yuvarlak köşeli alt bilgi. Marka renkleri ve sipariş akışı değişmedi.

23. Canlı yayın paketi (ücretsiz: Render + Neon + Brevo; görseller `MEDIA_STORAGE=database` ile veritabanında): `Dockerfile`, `render.yaml`, `deploy/` (migration, ilk Admin, ilk ürün yüklemesi), adımlar
   `docs/canliya-alma.md`. Gerçek e-posta gönderimi `SmtpMailService` (`SMTP_*`); SMTP yokken canlıda e-posta artık
   "gönderildi" sayılmaz, Admin → Bildirimler'de hatalı görünür.

## Sıradaki adım

**Canlıya hazırlık** (iş sahibiyle karar gerekiyor):
- Sunucu/barındırma seçimi ve kurulum (alan adı, SSL, veritabanı yedekleme, `TRUST_PROXY`).
- `onay@amisosb2b.com` SMTP bilgileri ve gerçek e-posta gönderimi (outbox hazır).
- KVKK aydınlatma metni ve kullanım koşulları metinleri.
- Gerçek ürün listesi (Excel) ve görsellerin yüklenmesi; geliştirme hesaplarının kaldırılması.

## Sonraki adımlar (sırayla)

1. **BizimHesap entegrasyonu — ERTELENDİ, UNUTULMAYACAK** (iş sahibi kararı, 2026-11-14):
   - Ön sipariş aktarımı (`addinvoice`) ve ürün eşleştirme (GR-SIP-001, GR-SIP-002).
   - Stok "Var/Yok" bilgisini günde 5–6 kez çekme (GR-URN-002, K-19, K-34).
   - Önkoşullar: API token'ı, FirmID, test hesabı; kaydın sipariş mi fatura mı
     oluştuğunun doğrulanması; stokta esas alınacak depo (`docs/research/bizimhesap-api.md`).
   - Veri modelinde hazır alanlar: `orders.transfer_status`, `bizimhesap_guid`,
     `transfer_error`, `transferred_at`; `products.stock_source`.
   - O zamana kadar: siparişler `transfer_status = pending` kalır, ekip e-postayla
     haberdar olur ve BizimHesap'a elle girer; stok ve durum Admin panelinden elle güncellenir.

## İş sahibinden beklenenler

- BizimHesap desteğinden API token'ı, FirmID ve test hesabı.
- KVKK aydınlatma metni ve kullanım koşulları metinleri.
- Stokta esas alınacak BizimHesap deposu (BizimHesap adımında).
- onay@amisosb2b.com e-posta adresinin kurulması ve SMTP bilgileri (K-56).
- Logo dosyası (şimdilik yazı logo "AMİSOS B2B", K-63).

## Notlar

- `.claude/agents/` altındaki ajanlar Claude Code oturumu açılırken yüklenir;
  yeni eklenen ajanlar bir sonraki oturumda kullanılabilir.
- Tüm işler `main` branch'inde. Her yeni adım ayrı bir branch'te yapılır ve PR ile `main`'e alınır.
- Eski Spring Boot iskeleti kaldırıldı (geçmişte `79e180e` commit'inde duruyor).
