# Canlıya alma (Render)

Kurulum bir kez yapılır. Sonrasında `main` dalına alınan her değişiklik kendiliğinden yayınlanır; bilgisayarda
bir şey çalıştırmak gerekmez.

## İlk kurulum

1. https://render.com adresinde GitHub hesabıyla üye olun, ödeme yöntemi ekleyin.
2. **New → Blueprint** deyip `amisos-b2b` deposunu seçin. Render `render.yaml` dosyasını okur ve aylık ücreti gösterir.
3. Sorulan değerleri girin:
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD`: yönetim paneli girişiniz (en az 8 karakter; büyük harf, küçük harf, rakam).
   - `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`: e-posta sağlayıcınızın verdiği bilgiler (port 587; farklıysa `SMTP_PORT`).
     Henüz yoksa boş bırakılabilir: site açılır, e-postalar gitmez ve Admin → Bildirimler'de hatalı görünür.
4. **Apply** deyin. Site `https://….onrender.com` adresinde açılır; yönetim girişi `/yonetim/giris`.
5. İlk girişten sonra Render'da **Environment** bölümünden `ADMIN_PASSWORD` değerini silin.

## Kendi alan adı

1. Render'da hizmet → **Settings → Custom Domains** bölümüne alan adını ekleyin, gösterilen DNS kaydını alan adı
   sağlayıcınıza girin. SSL kendiliğinden kurulur.
2. **Environment** bölümüne `APP_URL=https://<alan adınız>` ekleyin (e-posta bağlantıları bu adresle kurulur).

## Bilinmesi gerekenler

- İlk açılışta `backend/data/urunler-ilk-yukleme.xlsx` içindeki ürünler yüklenir. Fiyatı 0 olanlar sipariş edilemez (K-79);
  fiyatlar Admin → Ürünler → Excel'den yükle ile girilir.
- Geliştirme hesapları ve demo verisi canlıda oluşturulmaz.
- Render'ın ücretsiz planı uygun değildir: kalıcı disk yoktur, SMTP portları kapalıdır, veritabanı 30 gün sonra silinir.
- Veritabanı ve görseller Frankfurt'ta tutulur; KVKK metni hazırlanırken yurt dışına aktarım dikkate alınmalıdır.
