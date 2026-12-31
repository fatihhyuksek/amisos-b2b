#!/bin/sh
# Canlı başlatma: migration, ilk Admin ve ilk ürün yüklemesi, sonra sunucu. Her yayında güvenle yeniden çalışır.
set -e
cd /app/backend

# Kendi alan adı (APP_URL) verilmediyse Render'ın verdiği adres kullanılır.
export APP_URL="${APP_URL:-$RENDER_EXTERNAL_URL}"
export CORS_ORIGIN="${CORS_ORIGIN:-$APP_URL}"

node dist/cli/migrate.js

# İlk kurulum adımları başarısız olursa site yine açılır; neden log'da görünür.
if [ -n "$ADMIN_EMAIL" ] && [ -n "$ADMIN_PASSWORD" ]; then
  node dist/cli/create-admin.js --email "$ADMIN_EMAIL" --name "${ADMIN_NAME:-Amisos Yönetim}" \
    || echo "İlk Admin adımı atlandı (yukarıdaki nedene bakın)."
fi
node dist/cli/import-products.js --if-empty || echo "İlk ürün yüklemesi atlandı (yukarıdaki nedene bakın)."

# Şifre, sunucu sürecinin ortamında kalmasın.
unset ADMIN_PASSWORD
exec node dist/main.js
