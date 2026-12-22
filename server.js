const express = require('express');
const http = require('http');
const path = require('path');
const { EventEmitter } = require('events');
const { Server } = require('socket.io');
const { authRouter } = require('./src/auth');
const { sesKur } = require('./src/ses');
const { iceDurumu } = require('./src/ice');
const { yonetimRouter } = require('./src/yonetim');
const { epostaDurumu, smtpDene } = require('./src/eposta');
const { bakimBaslat } = require('./src/bakim');
const { uygulamaAdi } = require('./src/ayarlar');
const { log } = require('./src/log');
const { SURUM } = require('./src/canli');

const app = express();
const server = http.createServer(app);
const olaylar = new EventEmitter();   // HTTP tarafı ile Socket.io tarafı arasında haberleşme

// tailscale serve / Cloudflare tüneli arkasındayken gerçek IP ve HTTPS bilgisini doğru oku
app.set('trust proxy', 'loopback, uniquelocal');   // uniquelocal: Docker ağı
app.disable('x-powered-by');

// ---------- Güvenlik başlıkları ----------
// CSP: sayfa sadece kendi sunucumuzdan betik/stil/bağlantı yükleyebilir. Bir XSS açığı olsa bile
// dışarıdan kod çekilemez, veri başka bir siteye gönderilemez.
app.use((req, res, next) => {
  const host = String(req.headers.host || '').replace(/[^a-zA-Z0-9.:\-[\]]/g, '');
  res.set({
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self' 'wasm-unsafe-eval'",          // wasm: isteğe bağlı RNNoise gürültü engelleme
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      `connect-src 'self' wss://${host} ws://${host}`,
      "media-src 'self' blob: mediastream:",
      "font-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'microphone=(self), camera=(), geolocation=(), payment=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  });
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=15552000');
  next();
});

// Sayfalar betik ve stilleri sürüm numarasıyla ister (app.js?v=3.1.1): güncellemeden sonra
// tarayıcılar önbellekteki eski dosyayı değil, kesinlikle yenisini yükler
const fs = require('fs');
const sayfaHazirla = (ad) => fs.readFileSync(path.join(__dirname, 'public', ad), 'utf8')
  .replace(/(href|src)="(\/[^"?]+\.(?:js|css))"/g, `$1="$2?v=${SURUM}"`);
const SAYFALAR = { index: sayfaHazirla('index.html'), giris: sayfaHazirla('giris.html') };
const sayfaGonder = (ad) => (req, res) => res.type('html').set('Cache-Control', 'no-cache').send(SAYFALAR[ad]);
app.get(['/', '/index.html'], sayfaGonder('index'));
app.get('/giris.html', sayfaGonder('giris'));

app.use('/api/admin', yonetimRouter(olaylar));
app.use('/api', authRouter(olaylar));
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders(res, dosya) {
    // Sayfa, betik ve stiller her açılışta kontrol edilsin (güncellemeden sonra eski sürüm kalmasın);
    // yazı tipleri ve gürültü engelleme dosyaları bir hafta önbellekte kalabilir
    if (/[\\/](fonts|vendor)[\\/]/.test(dosya)) res.set('Cache-Control', 'public, max-age=604800');
    else res.set('Cache-Control', 'no-cache');
  },
}));

// Başka sitelerden bağlantı denemesi: SameSite=Strict cookie gönderilmediği için zaten "yetkisiz" düşer
const io = new Server(server, {
  maxHttpBufferSize: 64 * 1024,     // tek bir mesaj/sinyal en fazla 64 KB
  pingInterval: 20000,
  pingTimeout: 20000,
});
sesKur(io, olaylar);
bakimBaslat();

// Beklenmeyen hatada kaydı yaz ve çık: Docker uygulamayı birkaç saniyede temiz bir şekilde yeniden başlatır
process.on('uncaughtException', (e) => { log('sistem', 'Beklenmeyen hata: ' + (e.stack || e.message), { seviye: 'hata' }); process.exit(1); });
process.on('unhandledRejection', (e) => { log('sistem', 'Yakalanmamış hata: ' + (e?.stack || e), { seviye: 'hata' }); });

// docker compose stop/restart: bağlantıları düzgün kapat
let kapaniyor = false;
for (const sinyal of ['SIGTERM', 'SIGINT']) {
  process.on(sinyal, () => {
    if (kapaniyor) return;
    kapaniyor = true;
    log('sistem', `Sunucu kapanıyor (sürüm ${SURUM})`);
    io.close();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  log('sistem', `${uygulamaAdi()} ${SURUM} başladı (port ${PORT})`);
  console.log(`Ses bağlantısı: ${iceDurumu()} · E-posta: ${epostaDurumu()}`);
  smtpDene();
});
