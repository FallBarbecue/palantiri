#!/bin/sh
# Konteyner başlangıcı: eski sürümlerde root ile oluşturulan veri dosyalarını "node" kullanıcısına devret,
# sonra uygulamayı root olmadan çalıştır. (Bir açık bulunsa bile saldırgan konteynerde root olamaz.)
set -e
mkdir -p /app/data
chown -R node:node /app/data
exec su-exec node "$@"
