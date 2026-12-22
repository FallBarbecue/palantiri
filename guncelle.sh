#!/usr/bin/env bash
# ------------------------------------------------------------------
#  Tek komutla güncelleme
#
#    sudo ./guncelle.sh ~/sesli-sohbet-3.1.0.zip    yeni sürümü kur
#    sudo ./guncelle.sh --geri-al                     son güncellemeyi geri al
#
#  Ne yapar?
#    1) Paketi açar, doğru uygulama mı ve sürümü ne, kontrol eder
#    2) Veritabanının ve mevcut uygulama dosyalarının yedeğini alır
#    3) Yeni dosyaları kopyalar (.env ayarların ve veriler korunur)
#    4) Yeni sürümü derler; derleme bitene kadar eski sürüm çalışmaya devam eder
#    5) Yeni sürümü başlatır ve gerçekten açıldığını kontrol eder
#    6) Açılmazsa her şeyi otomatik olarak eski sürüme döndürür
#  Açık olan sayfalar yeni sürümü kendiliğinden yükler; sesli sohbetteki kişiler
#  birkaç saniyelik kopmadan sonra tek tıkla odaya geri döner.
# ------------------------------------------------------------------
set -euo pipefail

# Betik kendi dosyasını da güncelleyeceği için geçici bir kopyasından çalışır
if [ -z "${GUNCELLE_KLASOR:-}" ]; then
  GUNCELLE_KLASOR=$(cd "$(dirname "$(readlink -f "$0")")" && pwd)
  KOPYA=$(mktemp /tmp/guncelle.XXXXXX.sh)
  cp "$0" "$KOPYA"
  GUNCELLE_KLASOR="$GUNCELLE_KLASOR" exec bash "$KOPYA" "$@"
fi
trap 'rm -f "$0"' EXIT
KLASOR=$GUNCELLE_KLASOR
cd "$KLASOR"

bilgi() { printf '\033[1;34m▶ %s\033[0m\n' "$*"; }
tamam() { printf '\033[1;32m✔ %s\033[0m\n' "$*"; }
uyari() { printf '\033[1;33m! %s\033[0m\n' "$*"; }
hata()  { printf '\033[1;31m✘ %s\033[0m\n' "$*"; exit 1; }
surum_oku() { sed -nE 's/.*"version" *: *"([^"]+)".*/\1/p' "$1" | head -n1; }
ad_oku()    { sed -nE 's/.*"name" *: *"([^"]+)".*/\1/p' "$1" | head -n1; }

[ "$(id -u)" -eq 0 ] || hata "sudo ile çalıştır:  sudo ./guncelle.sh <paket.zip>"
[ -f .env ] || hata "Bu klasörde kurulum yok (.env bulunamadı). İlk kurulum için:  sudo ./kurulum.sh"
docker compose version >/dev/null 2>&1 || hata "docker compose bulunamadı"
set -a
# shellcheck disable=SC1091
. ./.env
set +a
APP_PORT=${APP_PORT:-3000}

YEDEK_KOK="$(dirname "$KLASOR")/$(basename "$KLASOR")-yedekler"
mkdir -p "$YEDEK_KOK"
SON_KAYIT="$YEDEK_KOK/son-guncelleme"

# Kuruluma göre hangi ek konteynerler çalışıyor
PROFILLER=()
case "${MOD:-}" in
  cloudflare) PROFILLER+=(--profile cloudflare) ;;
  serve) PROFILLER+=(--profile turn) ;;
esac

# Uygulama açıldı mı ve beklenen sürümde mi? (60 sn bekler)
saglik_kontrol() {
  local beklenen=$1 yanit
  for _ in $(seq 1 60); do
    yanit=$(curl -fs "http://127.0.0.1:$APP_PORT/api/ayarlar" 2>/dev/null || true)
    if [ -n "$yanit" ] && grep -q "\"surum\":\"$beklenen\"" <<<"$yanit"; then return 0; fi
    sleep 1
  done
  return 1
}

# Uygulama dosyalarını sil (.env, eski ayar yedekleri ve veri klasörü kalır)
dosyalari_temizle() {
  find "$KLASOR" -mindepth 1 -maxdepth 1 ! -name '.env' ! -name '.env.*' ! -name 'data' ! -name 'node_modules' -exec rm -rf {} +
}

baslat() {
  docker compose "${PROFILLER[@]}" up -d --remove-orphans
}

# Uygulama yedeğinden dosyaları geri koy, derle, başlat
uygulamayi_geri_yukle() {
  local arsiv=$1
  dosyalari_temizle
  tar xzf "$arsiv" -C "$KLASOR" --exclude='./.env'
  docker compose build sohbet
  baslat
}

# Veritabanını bir yedek dosyasından geri yükle (konteyner içindeki yol)
veritabanini_geri_yukle() {
  local yedek=$1
  docker compose stop sohbet
  docker compose run --rm --no-deps --entrypoint sh sohbet -c \
    "test -f '$yedek' && cp '$yedek' /app/data/sohbet.db && rm -f /app/data/sohbet.db-wal /app/data/sohbet.db-shm && chown node:node /app/data/sohbet.db 2>/dev/null; true"
  baslat
}

# ======================= Geri alma =======================
if [ "${1:-}" = "--geri-al" ]; then
  [ -f "$SON_KAYIT" ] || hata "Geri alınacak bir güncelleme kaydı yok."
  # shellcheck disable=SC1090
  . "$SON_KAYIT"
  [ -f "$UYG_YEDEK" ] || hata "Uygulama yedeği bulunamadı: $UYG_YEDEK"
  echo "Son güncelleme: $ESKI_SURUM → $YENI_SURUM  ($TARIH)"
  read -rp "Uygulama $ESKI_SURUM sürümüne geri döndürülsün mü? [E/h] " c
  [[ "${c:-E}" =~ ^[EeYy]$ ]] || exit 0
  bilgi "Eski sürüm geri yükleniyor…"
  uygulamayi_geri_yukle "$UYG_YEDEK"
  if [ -n "${DB_YEDEK:-}" ]; then
    echo
    echo "Veritabanını da güncelleme öncesine döndürebilirim."
    echo "DİKKAT: güncellemeden sonra yazılan mesajlar ve yapılan değişiklikler silinir."
    read -rp "Veritabanı da geri dönsün mü? [e/H] " c
    if [[ "${c:-H}" =~ ^[EeYy]$ ]]; then veritabanini_geri_yukle "$DB_YEDEK"; tamam "Veritabanı geri yüklendi"; fi
  fi
  if saglik_kontrol "$ESKI_SURUM"; then tamam "Uygulama $ESKI_SURUM sürümünde çalışıyor"
  else hata "Uygulama açılmadı. Kayıtlar:  cd $KLASOR && sudo docker compose logs --tail 50 sohbet"; fi
  rm -f "$SON_KAYIT"
  exit 0
fi

# ======================= Güncelleme =======================
PAKET=${1:-}
[ -n "$PAKET" ] || hata "Kullanım:  sudo ./guncelle.sh <paket.zip>   ya da   sudo ./guncelle.sh --geri-al"
[ -f "$PAKET" ] || hata "Paket bulunamadı: $PAKET"
PAKET=$(readlink -f "$PAKET")

# ---------- 1) Paketi aç ve kontrol et ----------
GECICI=$(mktemp -d /tmp/guncelleme.XXXXXX)
trap 'rm -rf "$GECICI"; rm -f "$0"' EXIT
bilgi "Paket açılıyor…"
if command -v unzip >/dev/null 2>&1; then unzip -q "$PAKET" -d "$GECICI"
else python3 -c 'import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])' "$PAKET" "$GECICI"; fi

# Paketin içinde ya doğrudan dosyalar ya da tek bir klasör olabilir
KAYNAK=$(dirname "$(find "$GECICI" -maxdepth 3 -name package.json -not -path '*/node_modules/*' | head -n1)")
[ -f "$KAYNAK/package.json" ] && [ -f "$KAYNAK/server.js" ] && [ -f "$KAYNAK/docker-compose.yml" ] \
  || hata "Bu paket bu uygulamaya ait görünmüyor (package.json / server.js / docker-compose.yml yok)."
[ "$(ad_oku "$KAYNAK/package.json")" = "$(ad_oku package.json)" ] || hata "Paketteki uygulama adı farklı: $(ad_oku "$KAYNAK/package.json")"

ESKI=$(surum_oku package.json)
YENI=$(surum_oku "$KAYNAK/package.json")
echo
echo "  Kurulu sürüm : $ESKI"
echo "  Yeni sürüm   : $YENI"
echo
if [ "$ESKI" = "$YENI" ]; then
  read -rp "Aynı sürüm zaten kurulu. Yine de yeniden kurulsun mu? [e/H] " c
  [[ "${c:-H}" =~ ^[EeYy]$ ]] || exit 0
elif [ "$(printf '%s\n%s\n' "$ESKI" "$YENI" | sort -V | tail -n1)" = "$ESKI" ]; then
  uyari "Yeni paket kurulu sürümden ESKİ görünüyor."
  read -rp "Yine de devam edilsin mi? [e/H] " c
  [[ "${c:-H}" =~ ^[EeYy]$ ]] || exit 0
fi

# ---------- 2) Yedekler ----------
DAMGA=$(date +%Y-%m-%d-%H%M%S)
DB_YEDEK=""
bilgi "Veritabanı yedekleniyor…"
if DB_YEDEK=$(docker compose exec -T sohbet node --disable-warning=ExperimentalWarning -e '
    const { DatabaseSync } = require("node:sqlite"); const fs = require("fs");
    const d = "/app/data/yedekler"; fs.mkdirSync(d, { recursive: true });
    const f = d + "/sohbet-" + process.argv[1] + "-guncelleme.db";
    new DatabaseSync("/app/data/sohbet.db").exec("VACUUM INTO \x27" + f + "\x27");
    console.log(f);' "$DAMGA" 2>/dev/null | tr -d '\r' | tail -n1) && [ -n "$DB_YEDEK" ]; then
  tamam "Veritabanı yedeği: $DB_YEDEK (Docker verisinin içinde)"
else
  DB_YEDEK=""
  uyari "Uygulama çalışmıyor, veritabanı yedeği alınamadı (veriler yerinde duruyor, devam ediliyor)."
fi

UYG_YEDEK="$YEDEK_KOK/uygulama-$ESKI-$DAMGA.tar.gz"
tar czf "$UYG_YEDEK" --exclude='./node_modules' --exclude='./data' -C "$KLASOR" .
chmod 600 "$UYG_YEDEK"   # .env (şifreler) de içinde
tamam "Uygulama dosyalarının yedeği: $UYG_YEDEK"
# En fazla 5 uygulama yedeği tut
find "$YEDEK_KOK" -maxdepth 1 -name 'uygulama-*.tar.gz' -printf '%T@ %p\n' | sort -rn | tail -n +6 | cut -d' ' -f2- | xargs -r rm -f

cat > "$SON_KAYIT" <<EOF
ESKI_SURUM='$ESKI'
YENI_SURUM='$YENI'
TARIH='$(date '+%d.%m.%Y %H:%M')'
UYG_YEDEK='$UYG_YEDEK'
DB_YEDEK='$DB_YEDEK'
EOF

# ---------- 3) Yeni dosyalar ----------
bilgi "Yeni dosyalar kopyalanıyor…"
SAHIP=$(stat -c '%u:%g' "$KLASOR")
dosyalari_temizle
cp -a "$KAYNAK"/. "$KLASOR"/
find "$KLASOR" -mindepth 1 -maxdepth 1 ! -name '.env' ! -name '.env.*' -exec chown -R "$SAHIP" {} +
chmod +x "$KLASOR"/*.sh

# ---------- 4) Derle (eski sürüm bu sırada çalışmaya devam eder) ----------
bilgi "Yeni sürüm derleniyor (Pi'de birkaç dakika sürebilir, bu sırada uygulama çalışmaya devam ediyor)…"
if ! docker compose build sohbet; then
  uyari "Derleme başarısız. Dosyalar eski sürüme döndürülüyor (çalışan uygulamaya dokunulmadı)."
  dosyalari_temizle
  tar xzf "$UYG_YEDEK" -C "$KLASOR" --exclude='./.env'
  rm -f "$SON_KAYIT"
  hata "Güncelleme yapılmadı. Uygulama $ESKI sürümünde çalışmaya devam ediyor."
fi

# ---------- 5) Başlat ve kontrol et ----------
bilgi "Yeni sürüm başlatılıyor…"
baslat
if saglik_kontrol "$YENI"; then
  tamam "Uygulama $YENI sürümünde çalışıyor"
else
  uyari "Yeni sürüm açılmadı! Son kayıtlar:"
  docker compose logs --tail 30 sohbet || true
  uyari "Eski sürüme ($ESKI) otomatik olarak dönülüyor…"
  uygulamayi_geri_yukle "$UYG_YEDEK"
  if saglik_kontrol "$ESKI"; then
    rm -f "$SON_KAYIT"
    hata "Güncelleme geri alındı, uygulama $ESKI sürümünde çalışıyor. Yukarıdaki hatayı bana gönderebilirsin."
  fi
  hata "Eski sürüm de açılmadı. Kayıtlar:  cd $KLASOR && sudo docker compose logs --tail 80 sohbet"
fi

# Eski Docker katmanlarını temizle (SD kartta yer açar)
docker image prune -f >/dev/null 2>&1 || true

echo
printf '\033[1;32m══════════════════ GÜNCELLEME TAMAM ══════════════════\033[0m\n'
echo "  $ESKI → $YENI"
echo "  Açık sayfalar yeni sürümü kendiliğinden yükleyecek."
echo "  Sorun olursa geri almak için:  sudo ./guncelle.sh --geri-al"
printf '\033[1;32m═════════════════════════════════════════════════════\033[0m\n'
