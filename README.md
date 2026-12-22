# Palantíri — self-hosted voice & text chat

**[English](#english) · [Türkçe](#türkçe)**

![runs on](https://img.shields.io/badge/runs%20on-Raspberry%20Pi%205-0d1117) ![node](https://img.shields.io/badge/Node.js-22-e8873a) ![webrtc](https://img.shields.io/badge/WebRTC-mesh-5fd38d) ![license](https://img.shields.io/badge/license-MIT-5fd38d)

---

## English

A small Discord-style app I run on my Raspberry Pi so my friends and I can talk without a third-party service. Friends join with **just a link in the browser**; accounts are approved by the admin; the data never leaves my Pi. Version 3.2.1.

### Features

- **Voice rooms** — every participant connects directly to every other one (WebRTC mesh, comfortable up to 6–8 people). Mute/deafen, green "speaking" ring, per-user volume, "mute only for me".
- **Connection details** per person: ping, packet loss, jitter, direct vs. relayed (TURN).
- **Noise suppression**: the browser's own, optional **RNNoise** (runs in the browser via WebAssembly, downloaded only when selected), or off.
- **"Hide my IP"**: forces all audio through the TURN relay so other users can't see your IP; refuses to connect rather than leaking it if TURN is not configured.
- **Text chat** per room plus **direct messages**, with history, infinite scroll, unread counters, "new messages" divider, typing indicator, clickable links, per-user rate limits.
- **Accounts**: email verification (6-digit code), admin approval, forgot-password flow, optional registration code.
- **Admin panel**: overview (online users, memory, DB size, last backup, one-click backup/download), user management (approve, reset password, log out everywhere, ban, delete), logs with filters (logins, failed attempts, admin actions, room/voice events, errors), settings (app name, registrations on/off, retention).
- **One-command updates** with `guncelle.sh`: backup → install → health check → automatic rollback on failure. Daily automatic backups.
- A little decoration: a line-art air conditioner that only the admin can switch on (animated airflow, synced live to everyone) and a stand sign with admin-editable text.
- Mobile layout: single column, chat opens full screen.

### Architecture

```
Browser (vanilla JS)                       Raspberry Pi (Docker, non-root)
────────────────────                       ──────────────────────────────
giris.html  ── REST (login, signup) ───►   Express  ── node:sqlite (users, messages, logs, settings)
index.html  ── Socket.io ──────────────►   Socket.io: presence, rooms, chat, typing, signalling
   │                                         │   (offer / answer / ICE forwarding only)
   └── WebRTC audio ◄════ peer to peer ════► other browsers (or via TURN relay)
                                           nodemailer → Resend SMTP (verification emails)
Internet ── Cloudflare Tunnel (cloudflared) ──► 127.0.0.1:3000   (no open ports on my router)
```

Why it is built this way:

- **The server never touches audio.** It only relays WebRTC signalling, so a Raspberry Pi is plenty: ~60–100 MB RAM idle.
- **Node 22's built-in SQLite** (`node:sqlite`) — no separate database server, the whole state is one file that is easy to back up.
- **Cloudflare Tunnel** publishes the app on my own subdomain with HTTPS (required by browsers for microphone access) without opening any port on my home router. A public TURN service (Metered Open Relay) is the fallback for strict NATs.
- **Security**: passwords hashed with scrypt, session tokens, CSP headers, login/signup rate limits, admin approval for new accounts, container runs as a non-root user.
- Vanilla JS front end with no build step, so updating is just replacing files.

### Tech stack

Node.js 22 · Express 4 · Socket.io 4 · `node:sqlite` · WebRTC · RNNoise (WASM) · nodemailer + Resend · Docker / docker-compose · Cloudflare Tunnel · Tailscale for admin SSH.

### Install

See **[docs/KULLANIM.md](docs/KULLANIM.md)** (Turkish, step by step). In short, on the Pi:

```bash
unzip sesli-sohbet.zip && cd sesli-sohbet
sudo ./kurulum.sh        # asks how friends will connect, writes .env, starts Docker
```

The first account created becomes the admin.

---

## Türkçe

Arkadaşlarımla üçüncü taraf bir servis kullanmadan konuşabilmek için Raspberry Pi'mde çalıştırdığım küçük, Discord benzeri bir uygulama. Arkadaşlar **tarayıcıda sadece bir linkle** katılır, hesapları admin onaylar, veriler Pi'den hiç çıkmaz. Sürüm 3.2.1.

### Özellikler

- **Sesli odalar**: herkes birbirine doğrudan bağlanır (WebRTC mesh, 6–8 kişiye kadar rahat). Mikrofon/kulaklık kapatma, konuşanın etrafında yeşil halka, kişi başı ses seviyesi, "sadece benim için sustur".
- Kişi başı **bağlantı bilgisi**: ping, paket kaybı, titreşim, doğrudan mı aktarma (TURN) üzerinden mi.
- **Gürültü engelleme**: tarayıcının kendi engellemesi, isteğe bağlı **RNNoise** (WebAssembly ile tarayıcıda çalışır, sadece seçilince indirilir) ya da kapalı.
- **"IP'mi gizle"**: bütün sesi TURN aktarma sunucusundan geçirir, diğerleri IP'ni göremez. TURN ayarlı değilse IP'yi açığa çıkarmak yerine bağlanmaz.
- Her odanın **yazılı sohbeti** ve **özel mesajlar**: geçmiş, yukarı kaydırdıkça eski mesajlar, okunmamış sayıları, "yazıyor…" göstergesi, kişi başı hız sınırı.
- **Hesaplar**: e-posta doğrulama (6 haneli kod), admin onayı, şifremi unuttum, isteğe bağlı kayıt kodu.
- **Yönetim paneli**: genel bakış, kullanıcı yönetimi, filtrelenebilir kayıtlar, ayarlar.
- `guncelle.sh` ile **tek komutla güncelleme**: yedek → kurulum → kontrol → sorun çıkarsa otomatik geri dönüş. Günlük otomatik yedek.
- Biraz süs: sadece adminin çalıştırabildiği çizgi bir klima (herkese canlı yansır) ve yazısını adminin değiştirdiği ayaklı bir tabela.
- Telefonda tek sütun düzen.

### Neden böyle yapıldı

- **Sunucu sese hiç dokunmaz.** Sadece WebRTC sinyallerini iletir; bu yüzden bir Raspberry Pi fazlasıyla yeter (boşta yaklaşık 60–100 MB RAM).
- **Node 22'nin yerleşik SQLite'ı** kullanılır: ayrı bir veritabanı sunucusu yok, bütün veri yedeklemesi kolay tek bir dosya.
- **Cloudflare Tunnel** uygulamayı kendi alt alan adımda HTTPS ile yayınlar (tarayıcılar mikrofon için HTTPS ister). Ev modeminde hiçbir port açılmaz. Katı NAT'lar için genel bir TURN servisi yedek olarak kullanılır.
- **Güvenlik**: şifreler scrypt ile özetlenerek saklanır, oturum anahtarları, CSP başlıkları, giriş ve kayıtta hız sınırı, yeni hesaplara admin onayı, konteyner root olmayan kullanıcıyla çalışır.
- Arayüz derleme adımı olmayan sade JavaScript; güncelleme sadece dosyaları değiştirmek demek.

### Kullanılan teknolojiler

Node.js 22 · Express 4 · Socket.io 4 · `node:sqlite` · WebRTC · RNNoise (WASM) · nodemailer + Resend · Docker / docker-compose · Cloudflare Tunnel · yönetim için Tailscale SSH.

### Kurulum

Adım adım anlatım: **[docs/KULLANIM.md](docs/KULLANIM.md)**. Kısaca Pi'de `sudo ./kurulum.sh`; ilk açılan hesap admin olur.

---

Made by **Umut** ([@FallBarbecue](https://github.com/FallBarbecue)), developed together with Claude (Anthropic). MIT License.
