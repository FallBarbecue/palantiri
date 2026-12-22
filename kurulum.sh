#!/usr/bin/env bash
# ------------------------------------------------------------------
#  Raspberry Pi ilk kurulum betiği
#  Kullanım:  sudo ./kurulum.sh
#  Tekrar çalıştırmak güvenli: ayarları (.env) korur, uygulamayı
#  yeniden derleyip başlatır.
#  Yeni sürüm kurmak için bunun yerine:  sudo ./guncelle.sh <paket.zip>
#  Ayarları baştan girmek için:  sudo ./kurulum.sh --sifirla
# ------------------------------------------------------------------
set -euo pipefail
cd "$(dirname "$0")"
KLASOR=$(pwd)

bilgi() { printf '\033[1;34m▶ %s\033[0m\n' "$*"; }
tamam() { printf '\033[1;32m✔ %s\033[0m\n' "$*"; }
uyari() { printf '\033[1;33m! %s\033[0m\n' "$*"; }
hata()  { printf '\033[1;31m✘ %s\033[0m\n' "$*"; exit 1; }
rastgele() { tr -dc 'a-zA-Z0-9' < /dev/urandom | head -c "$1" || true; }
ayar_yaz() {   # ayar_yaz ANAHTAR DEGER  (.env içinde varsa değiştir, yoksa ekle)
  # Değer tek tırnak içinde yazılır: hem bash hem docker compose aynen okur (& ? gibi karakterler sorun olmaz)
  local d=${2//\'/}; local v=${d//\\/\\\\}; v=${v//&/\\&}; v=${v//|/\\|}
  if grep -q "^$1=" .env 2>/dev/null; then sed -i "s|^$1=.*|$1='$v'|" .env; else echo "$1='$d'" >> .env; fi
}

[ "$(id -u)" -eq 0 ] || hata "sudo ile çalıştır:  sudo ./kurulum.sh"
if [ "${1:-}" = "--sifirla" ] && [ -f .env ]; then
  mv .env ".env.yedek.$(date +%s)"; uyari "Eski ayarlar yedeklendi, baştan soruluyor."
fi

# ---------- 1) Docker ----------
if ! command -v docker >/dev/null 2>&1; then
  uyari "Docker kurulu değil."
  read -rp "Docker'ın resmi kurulum betiğiyle (get.docker.com) kurulsun mu? [E/h] " c
  [[ "${c:-E}" =~ ^[EeYy]$ ]] || hata "Docker olmadan devam edilemez."
  curl -fsSL https://get.docker.com | sh
  [ -n "${SUDO_USER:-}" ] && usermod -aG docker "$SUDO_USER" || true
fi
docker compose version >/dev/null 2>&1 || hata "docker compose eklentisi yok:  sudo apt install docker-compose-plugin"
tamam "Docker hazır"

# ---------- 2) Ayarlar (.env) ----------
if [ -f .env ]; then
  bilgi "Mevcut ayarlar kullanılıyor (.env)"
else
  echo
  echo "Arkadaşların nasıl bağlanacak?"
  echo "  1) Alan adı, Cloudflare tüneli Pi'de ZATEN KURULU (cloudflared'i kendin kurduysan)"
  echo "     Cloudflare'de yayın adresinin hedefi: HTTP  localhost:3000"
  echo "  2) Alan adı, tüneli bu betik kursun (Docker içinde, tünel jetonuyla)"
  echo "     Cloudflare'de yayın adresinin hedefi: HTTP  sohbet:3000"
  echo "  3) Tailscale Funnel linkiyle (https://<pi>.<...>.ts.net, alan adı gerekmez)"
  echo "  4) Sadece Tailscale ağı"
  read -rp "Seçim [1-4] (varsayılan 1): " m
  case "${m:-1}" in 2) MOD=cloudflare ;; 3) MOD=funnel ;; 4) MOD=serve ;; *) MOD=cloudflare-hazir ;; esac

  APP_PORT=3000
  while [ -n "$(ss -ltnH "sport = :$APP_PORT")" ]; do APP_PORT=$((APP_PORT + 1)); done

  : > .env
  chmod 600 .env
  ayar_yaz MOD "$MOD"
  ayar_yaz APP_PORT "$APP_PORT"

  if [ "$MOD" = cloudflare-hazir ]; then
    if [ "$APP_PORT" != 3000 ]; then
      uyari "3000 portu dolu, uygulama $APP_PORT portunu kullanacak."
      uyari "Cloudflare'de yayın adresinin hedefini  localhost:$APP_PORT  yapmayı unutma."
    fi
    read -rp "Kullanacağın adres (ör. ses.alanadin.com): " ALAN_ADI
    ayar_yaz ALAN_ADI "${ALAN_ADI#https://}"
  fi

  if [ "$MOD" = cloudflare ]; then
    echo
    echo "Cloudflare tünel jetonu: Cloudflare panelinde Networking > Tunnels > Create tunnel"
    echo "(Cloudflared) > isim ver > kurulum komutundaki uzun 'eyJ...' ile başlayan metin."
    read -rp "Tünel jetonu: " CF_TUNNEL_TOKEN
    [ -n "$CF_TUNNEL_TOKEN" ] || hata "Tünel jetonu gerekli."
    read -rp "Kullanacağın adres (ör. ses.alanadin.com): " ALAN_ADI
    CF_TUNNEL_TOKEN=${CF_TUNNEL_TOKEN//[[:space:]]/}
    ayar_yaz CF_TUNNEL_TOKEN "$CF_TUNNEL_TOKEN"
    ayar_yaz ALAN_ADI "${ALAN_ADI#https://}"
  fi

  echo
  echo "Ses aktarma (TURN): iki taraf doğrudan bağlanamazsa sesi aktarır."
  echo "  1) Metered Open Relay (kartsız, ayda 20 GB ücretsiz)"
  echo "  2) Cloudflare TURN (ayda 1000 GB ücretsiz, kart tanımlı olmalı)"
  echo "  3) Şimdilik atla"
  read -rp "Seçim [1-3] (varsayılan 1): " ts
  case "${ts:-1}" in
    1) echo "Metered panelinde: TURN Server > 'Show ICE Servers Array' / API bölümündeki"
       echo "   https://<uygulama>.metered.live/api/v1/turn/credentials?apiKey=... adresi"
       read -rp "Metered kimlik bilgisi adresi: " METERED_URL
       METERED_URL=${METERED_URL//[[:space:]]/}
       [ -n "$METERED_URL" ] && ayar_yaz METERED_URL "$METERED_URL" ;;
    2) read -rp "Cloudflare Turn Token ID: " CF_TURN_KEY_ID
       read -rp "Cloudflare API Token: " CF_TURN_API_TOKEN
       ayar_yaz CF_TURN_KEY_ID "$CF_TURN_KEY_ID"
       ayar_yaz CF_TURN_API_TOKEN "$CF_TURN_API_TOKEN" ;;
  esac

  ayar_yaz TURN_SECRET "$(rastgele 40)"
  tamam ".env oluşturuldu"
fi
set -a; . ./.env; set +a

# ---------- 2b) E-posta doğrulaması (bir kez sorulur) ----------
if [ -z "${EPOSTA_SORULDU:-}" ]; then
  echo
  echo "E-posta doğrulaması: kayıtta e-posta kodu ve 'Şifremi unuttum' için gerekir."
  echo "  1) Resend  (önerilen, kendi alan adından gönderir: noreply@alanadin.com)"
  echo "  2) Brevo"
  echo "  3) Gmail   (uygulama şifresiyle)"
  echo "  4) Başka bir SMTP servisi"
  echo "  5) Şimdilik atla (sadece admin onayı)"
  read -rp "Seçim [1-5] (varsayılan 1): " es
  case "${es:-1}" in
    1) read -rp "Resend API anahtarı (re_ ile başlar): " SMTP_PASS
       read -rp "Gönderen adres (Resend'de doğruladığın alan adından, ör. noreply@alanadin.com): " SMTP_GONDEREN
       SMTP_HOST=smtp.resend.com; SMTP_PORT=465; SMTP_USER=resend ;;
    2) read -rp "Brevo SMTP kullanıcı adı (panelde 'Login'): " SMTP_USER
       read -rsp "Brevo SMTP anahtarı (yazarken görünmez): " SMTP_PASS; echo
       read -rp "Gönderen adres (Brevo'da doğrulanmış): " SMTP_GONDEREN
       SMTP_HOST=smtp-relay.brevo.com; SMTP_PORT=587 ;;
    3) read -rp "Gmail adresi: " SMTP_USER
       read -rsp "Uygulama şifresi (16 hane, yazarken görünmez): " SMTP_PASS; echo
       SMTP_GONDEREN=$SMTP_USER; SMTP_HOST=smtp.gmail.com; SMTP_PORT=465 ;;
    4) read -rp "SMTP sunucusu: " SMTP_HOST; read -rp "Port (465 veya 587): " SMTP_PORT
       read -rp "Kullanıcı adı: " SMTP_USER; read -rsp "Şifre (görünmez): " SMTP_PASS; echo
       read -rp "Gönderen adres: " SMTP_GONDEREN ;;
    *) SMTP_HOST="" ;;
  esac
  if [ -n "${SMTP_HOST:-}" ]; then
    SMTP_PASS=${SMTP_PASS//[[:space:]]/}
    ayar_yaz SMTP_HOST "$SMTP_HOST"
    ayar_yaz SMTP_PORT "$SMTP_PORT"
    ayar_yaz SMTP_USER "$SMTP_USER"
    ayar_yaz SMTP_PASS "$SMTP_PASS"
    ayar_yaz SMTP_GONDEREN "$SMTP_GONDEREN"
    tamam "E-posta ayarlandı ($SMTP_HOST). Çalışıp çalışmadığı aşağıda kontrol edilecek."
  else
    uyari "E-posta doğrulaması kapalı: yeni hesaplar sadece admin onayıyla açılır."
  fi
  ayar_yaz EPOSTA_SORULDU 1
  set -a; . ./.env; set +a
fi

# ---------- 3) Tailscale (Funnel / Tailscale modlarında) ----------
PROFILLER=()
if [ "$MOD" = cloudflare ]; then
  PROFILLER+=(--profile cloudflare)
elif [ "$MOD" = cloudflare-hazir ]; then
  if systemctl is-active --quiet cloudflared 2>/dev/null; then tamam "cloudflared servisi çalışıyor"
  else uyari "cloudflared servisi çalışmıyor görünüyor. Kontrol: sudo systemctl status cloudflared"; fi
else
  command -v tailscale >/dev/null 2>&1 || hata "Tailscale kurulu değil:  curl -fsSL https://tailscale.com/install.sh | sh && sudo tailscale up"
  TS_IP=$(tailscale ip -4 2>/dev/null | head -n1 || true)
  [ -n "$TS_IP" ] || hata "Tailscale bağlı değil:  sudo tailscale up"
  TS_AD=$(tailscale status --json | python3 -c 'import json,sys; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))')
  tamam "Tailscale: $TS_AD ($TS_IP)"
  if [ -z "${SERVE_PORT:-}" ]; then
    # Tailscale'in 443 portunu başka bir uygulama kullanıyorsa 8443'e geç
    SERVE_DURUM=$(tailscale serve status 2>/dev/null || true)
    if grep -qE '^https://[^:/ ]+( |$)' <<<"$SERVE_DURUM"; then SERVE_PORT=8443; else SERVE_PORT=443; fi
    ayar_yaz SERVE_PORT "$SERVE_PORT"
  fi
  # Tailscale içi coturn (sadece 3. modda anlamlı: Funnel ile gelenler Tailscale adresine ulaşamaz)
  if [ "$MOD" = serve ]; then
    ayar_yaz TS_IP "$TS_IP"
    ayar_yaz TURN_URL "turn:$TS_IP:3478?transport=udp,turn:$TS_IP:3478?transport=tcp"
    PROFILLER+=(--profile turn)
  else
    ayar_yaz TURN_URL ""
  fi
  set -a; . ./.env; set +a
fi

if [ "$MOD" != serve ] && [ -z "${CF_TURN_KEY_ID:-}" ] && [ -z "${METERED_URL:-}" ]; then
  uyari "Cloudflare TURN girilmedi: çoğu ev ağında ses bağlanır ama bazı mobil ağlarda bağlanmayabilir."
fi

# ---------- 4) Uygulamayı başlat ----------
bilgi "Uygulama derleniyor ve başlatılıyor (ilk seferde birkaç dakika sürebilir)…"
# Mod değiştiyse eski moda ait konteynerler kalmasın
docker compose --profile turn --profile cloudflare down --remove-orphans >/dev/null 2>&1 || true
docker compose "${PROFILLER[@]}" up -d --build

bilgi "Uygulamanın açılması bekleniyor…"
for i in $(seq 1 30); do
  curl -fs "http://127.0.0.1:$APP_PORT/api/ayarlar" >/dev/null 2>&1 && break
  [ "$i" = 30 ] && hata "Uygulama açılmadı. Kayıtlara bak:  cd $KLASOR && sudo docker compose logs sohbet"
  sleep 1
done
tamam "Uygulama çalışıyor (127.0.0.1:$APP_PORT)"
if [ -n "${SMTP_HOST:-}" ]; then
  sleep 4
  SMTP_KAYIT=$(docker compose logs sohbet 2>&1 || true)
  if grep -q "SMTP bağlantısı tamam" <<<"$SMTP_KAYIT"; then tamam "E-posta sunucusuna bağlanıldı"
  elif grep -q "SMTP bağlantısı BAŞARISIZ" <<<"$SMTP_KAYIT"; then uyari "E-posta sunucusuna bağlanılamadı: $(grep 'SMTP bağlantısı BAŞARISIZ' <<<"$SMTP_KAYIT" | tail -1 | sed 's/.*BAŞARISIZ: //')"
  else uyari "E-posta bağlantısı henüz doğrulanmadı. Kontrol: cd $KLASOR && sudo docker compose logs sohbet"; fi
fi

# ---------- 5) Dışarıya açma ----------
if [ "$MOD" = cloudflare-hazir ]; then
  ADRES="https://${ALAN_ADI:-<alan-adin>}"
elif [ "$MOD" = cloudflare ]; then
  sleep 3
  TUNEL_KAYIT=$(docker compose logs tunel 2>&1 || true)
  if grep -qiE 'Registered tunnel connection|Connection .* registered' <<<"$TUNEL_KAYIT"; then
    tamam "Cloudflare tüneli bağlandı"
  else
    uyari "Tünel henüz bağlanmadı ya da jeton hatalı. Kontrol:  cd $KLASOR && sudo docker compose logs tunel"
  fi
  ADRES="https://${ALAN_ADI:-<alan-adin>}"
else
  bilgi "Tailscale $MOD ayarlanıyor (port $SERVE_PORT)…"
  tailscale funnel --https="$SERVE_PORT" off >/dev/null 2>&1 || true
  if ! tailscale "$MOD" --bg --https="$SERVE_PORT" "http://127.0.0.1:$APP_PORT"; then
    hata "Tailscale $MOD açılamadı. Yukarıda bir onay linki varsa açıp izin ver, sonra betiği tekrar çalıştır."
  fi
  if [ "$SERVE_PORT" = 443 ]; then ADRES="https://$TS_AD"; else ADRES="https://$TS_AD:$SERVE_PORT"; fi
fi

# ---------- Özet ----------
echo
printf '\033[1;32m══════════════════ KURULUM TAMAM ══════════════════\033[0m\n'
echo "  Adres       : $ADRES"
if [ -n "${CF_TURN_KEY_ID:-}" ]; then SES="Cloudflare TURN"; elif [ -n "${METERED_URL:-}" ]; then SES="Metered TURN"; elif [ "$MOD" = serve ]; then SES="Pi üzerindeki TURN"; else SES="sadece doğrudan bağlantı"; fi
echo "  Ses         : $SES"
echo
echo "  1. Önce SEN kayıt ol: ilk açılan hesap admin olur (e-posta açıksa onu da doğrularsın)."
echo "     Yeni kayıtlar senin onayını bekler: sol üstteki yönetim paneli simgesinden onayla."
if [ "$MOD" = cloudflare-hazir ]; then
  echo "  2. Cloudflare'de yayın adresinin hedefi:  Service: HTTP   URL: localhost:$APP_PORT"
  echo "  3. Linki arkadaşlarına gönder: kayıt olup e-postasını doğrulayınca onayına düşer."
elif [ "$MOD" = cloudflare ]; then
  echo "  2. Cloudflare'de tünelin yayın adresi (Public hostname) şu hedefi göstermeli:"
  echo "       Service: HTTP   URL: sohbet:3000"
  echo "  3. Linki arkadaşlarına gönder: kayıt olup e-postasını doğrulayınca onayına düşer."
elif [ "$MOD" = funnel ]; then
  echo "  2. Linki arkadaşlarına gönder: kayıt olup e-postasını doğrulayınca onayına düşer."
else
  echo "  2. Pi'yi arkadaşınla paylaş: login.tailscale.com/admin/machines → $(hostname) → ⋯ → Share"
fi
echo
echo "  Kayıtlar   : cd $KLASOR && sudo docker compose logs -f"
echo "  Şifreni unutursan : cd $KLASOR && sudo docker compose exec -u node sohbet node yonet.js sifirla <kullanıcı-adın>"
echo "  Ayarları baştan gir : sudo ./kurulum.sh --sifirla"
echo "  Güncelle   : cd $KLASOR && sudo ./guncelle.sh ~/<yeni-paket>.zip"
printf '\033[1;32m═══════════════════════════════════════════════════\033[0m\n'
