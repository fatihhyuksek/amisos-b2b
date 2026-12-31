# Canlıya alma (ücretsiz)

Site Render'da, veritabanı ve ürün görselleri Neon'da, e-posta gönderimi Brevo'da çalışır; üçünün de ücretsiz planı
kullanılır. Kurulum bir kez yapılır. Sonrasında `main` dalına alınan her değişiklik kendiliğinden yayınlanır;
bilgisayarda bir şey çalıştırmak gerekmez.

## İlk kurulum

1. **Neon (veritabanı):** https://neon.com adresinde üye olun, yeni proje açın (bölge: **Frankfurt**). **Connect** düğmesindeki
   `postgresql://…` ile başlayan bağlantı metnini kopyalayın. Bu metin şifre içerir; kimseyle paylaşmayın.
2. **Brevo (e-posta):** https://www.brevo.com adresinde üye olun. **Senders** bölümünde gönderen adresinizi doğrulayın,
   **SMTP & API** bölümünden SMTP kullanıcı adını (login) ve SMTP anahtarını alın. Bu adım sonraya bırakılabilir.
3. **Render (site):** https://render.com adresinde GitHub hesabıyla üye olun. **New → Blueprint** deyip `amisos-b2b` deposunu
   seçin ve sorulan değerleri girin:
   - `DATABASE_URL`: Neon'dan kopyaladığınız metin.
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD`: yönetim paneli girişiniz (en az 8 karakter; büyük harf, küçük harf, rakam).
   - `SMTP_USER`, `SMTP_PASS`: Brevo kullanıcı adı ve SMTP anahtarı.
   - `MAIL_FROM`: Brevo'da doğruladığınız adres, ör. `Amisos B2B <onay@amisosb2b.com>`.
4. **Apply** deyin. Site `https://….onrender.com` adresinde açılır; yönetim girişi `/yonetim/giris`.
5. İlk girişten sonra Render'da **Environment** bölümünden `ADMIN_PASSWORD` değerini silin.

SMTP bilgileri kurulumdan sonra Admin → **Entegrasyonlar** sayfasından da girilebilir; paneldeki değer önceliklidir. Panelden
girilen anahtarlar şifreli saklanır. Veritabanı şifresi değişirse yeniden girilmeleri gerekir.

E-posta bilgileri girilmezse site açılır ama e-posta gitmez; Admin → Bildirimler'de hatalı görünür.

## BizimHesap (stok okuma, isteğe bağlı)

1. BizimHesap'tan hesabınıza ait API anahtarını (token) alın.
2. Admin → **Entegrasyonlar** → BizimHesap bölümüne girip kaydedin. Anahtarı depoya veya mesaja yazmayın.
3. Admin → **BizimHesap stok** → **Bağlantıyı sına** (hiçbir şeyi değiştirmez). Depoyu seçin, eşleşmeleri kontrol edin,
   **Stokları güncelle** deyin. İlk başarılı güncellemeden sonra otomatik güncelleme açılabilir.

Site uykudayken otomatik güncelleme çalışmaz; uyandıktan sonra en geç on dakika içinde yakalar.

## Kendi alan adı

1. Render'da hizmet → **Settings → Custom Domains** bölümüne alan adını ekleyin, gösterilen DNS kaydını alan adı
   sağlayıcınıza girin. SSL kendiliğinden kurulur.
2. **Environment** bölümüne `APP_URL=https://<alan adınız>` ekleyin (e-posta bağlantıları bu adresle kurulur).

## Ücretsiz planın sınırları

- 15 dakika ziyaret olmazsa site uykuya geçer; sonraki ilk ziyaretçi yaklaşık bir dakika bekler.
- Siteyi dışarıdan sürekli uyararak uyanık tutmayın: Neon'un aylık ücretsiz işlem hakkı ay bitmeden dolar ve veritabanı durur.
- Uykudayken zamanlanmış işler (onay hatırlatması, e-postanın yeniden denenmesi) çalışmaz; e-posta denemeleri uyanınca sürer.
- Neon: 1 GB alan, ayda 5 GB veri aktarımı. Brevo: günde 300 e-posta.

## Ücretliye geçiş

Uyku istenmiyorsa Render'da hizmetin planını yükseltmek ve `render.yaml` içindeki `plan: free` satırını buna göre
değiştirmek yeterlidir; veriler Neon'da olduğu gibi kalır. Site sürekli açık kalacağı için Neon'un da ücretli planı gerekebilir.

## Bilinmesi gerekenler

- İlk açılışta `backend/data/urunler-ilk-yukleme.xlsx` içindeki ürünler yüklenir. Fiyatı 0 olanlar sipariş edilemez (K-79);
  fiyatlar Admin → Ürünler → Excel'den yükle ile girilir.
- Geliştirme hesapları ve demo verisi canlıda oluşturulmaz.
- Veritabanı ve görseller Frankfurt'ta tutulur; KVKK metni hazırlanırken yurt dışına aktarım dikkate alınmalıdır.
