// E-posta gönderimi + doğrulama kodları
//
// Ayar (ortam değişkenleri):
//   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_GONDEREN
//   Gmail için: SMTP_HOST=smtp.gmail.com SMTP_PORT=465, SMTP_PASS = Google "uygulama şifresi"
//   EPOSTA_KONSOL=1  → gerçek e-posta göndermez, kodları terminale yazar (test için)
// Hiçbiri yoksa e-posta doğrulaması kapalıdır; uygulama sadece admin onayıyla çalışır.
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const db = require('./db');
const { uygulamaAdi } = require('./ayarlar');
const { log } = require('./log');

const { SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
const SMTP_PORT = Number(process.env.SMTP_PORT) || 465;
// Gönderen adresi: SMTP_GONDEREN (ör. noreply@alanadin.com), yoksa SMTP kullanıcı adı
const GONDEREN = process.env.SMTP_GONDEREN || SMTP_USER || '';
// Gönderen adı uygulama adıdır (admin panelinden değişebilir)
const gonderenSatiri = () => process.env.SMTP_FROM || `${uygulamaAdi().replace(/["<>\r\n]/g, '')} <${GONDEREN}>`;
const KONSOL = process.env.EPOSTA_KONSOL === '1';
const SMTP_VAR = !!(SMTP_HOST && SMTP_USER && SMTP_PASS);
const EPOSTA_AKTIF = SMTP_VAR || KONSOL;

const KOD_SURESI = 15 * 60 * 1000;      // kod 15 dakika geçerli
const MAKS_DENEME = 5;                   // 5 yanlış denemede kod iptal
const TEKRAR_BEKLEME = 60 * 1000;        // aynı kişiye en sık dakikada bir kod
const SAATLIK_SINIR = 6;                 // bir hesaba saatte en fazla 6 e-posta

const tasiyici = SMTP_VAR
  ? nodemailer.createTransport({
      host: SMTP_HOST, port: SMTP_PORT, secure: SMTP_PORT === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    })
  : null;

const EPOSTA_DESENI = /^[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[a-z]{2,}$/i;
const epostaGecerli = (e) => typeof e === 'string' && e.length <= 120 && EPOSTA_DESENI.test(e);

db.exec(`
  CREATE TABLE IF NOT EXISTS kodlar (
    kullanici_id INTEGER NOT NULL REFERENCES kullanicilar(id) ON DELETE CASCADE,
    amac         TEXT    NOT NULL,              -- 'eposta' | 'sifre'
    kod_hash     TEXT    NOT NULL,
    bitis        INTEGER NOT NULL,
    deneme       INTEGER NOT NULL DEFAULT 0,
    gonderim     INTEGER NOT NULL,
    PRIMARY KEY (kullanici_id, amac)
  );
`);

const kodHash = (kullaniciId, amac, kod) =>
  crypto.createHash('sha256').update(`${kullaniciId}:${amac}:${kod}`).digest('hex');

const gonderimGecmisi = new Map();   // kullaniciId -> [zaman damgaları]

// Kod üret ve e-postayla gönder. { ok } veya { hata }
async function kodGonder(kullanici, amac) {
  if (!EPOSTA_AKTIF) return { hata: 'E-posta gönderimi ayarlı değil' };
  const simdi = Date.now();
  const onceki = db.prepare('SELECT gonderim FROM kodlar WHERE kullanici_id = ? AND amac = ?').get(kullanici.id, amac);
  if (onceki && simdi - onceki.gonderim < TEKRAR_BEKLEME) {
    return { hata: `Yeni kod için ${Math.ceil((TEKRAR_BEKLEME - (simdi - onceki.gonderim)) / 1000)} sn bekle` };
  }
  const gecmis = (gonderimGecmisi.get(kullanici.id) || []).filter((t) => simdi - t < 3600_000);
  if (gecmis.length >= SAATLIK_SINIR) return { hata: 'Çok fazla kod istendi, bir saat sonra tekrar dene' };

  const kod = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  db.prepare(`INSERT INTO kodlar (kullanici_id, amac, kod_hash, bitis, deneme, gonderim) VALUES (?, ?, ?, ?, 0, ?)
              ON CONFLICT (kullanici_id, amac) DO UPDATE SET kod_hash = excluded.kod_hash, bitis = excluded.bitis, deneme = 0, gonderim = excluded.gonderim`)
    .run(kullanici.id, amac, kodHash(kullanici.id, amac, kod), simdi + KOD_SURESI, simdi);
  gonderimGecmisi.set(kullanici.id, [...gecmis, simdi]);

  const konu = amac === 'sifre' ? `Şifre sıfırlama kodun: ${kod}` : `Doğrulama kodun: ${kod}`;
  const ad = uygulamaAdi();
  const htmlAd = ad.replace(/[<>&"]/g, '');
  const aciklama = amac === 'sifre'
    ? `${ad} hesabının şifresini sıfırlamak için bu kodu kullan.`
    : `${ad} hesabını doğrulamak için bu kodu kullan.`;
  const metin = `Merhaba ${kullanici.ad},\n\n${aciklama}\n\n    ${kod}\n\nKod 15 dakika geçerlidir. Bu isteği sen yapmadıysan bu e-postayı yok sayabilirsin.`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:460px;margin:auto;background:#121722;color:#e6e9ef;border-top:3px solid #ff6b1a;padding:28px">
      <div style="font-weight:bold;letter-spacing:3px;color:#ff6b1a;margin-bottom:18px">◆ ${htmlAd.toLocaleUpperCase(/[çğıöşüÇĞİÖŞÜ]/.test(htmlAd) ? 'tr' : 'en')}</div>
      <p>Merhaba <b>${kullanici.ad.replace(/[<>&]/g, '')}</b>,</p>
      <p>${aciklama.replace(/[<>&"]/g, '')}</p>
      <div style="font-size:34px;letter-spacing:10px;font-weight:bold;background:#0a0d12;border:1px solid #262e3f;padding:16px;text-align:center;margin:20px 0">${kod}</div>
      <p style="color:#8a93a6;font-size:13px">Kod 15 dakika geçerlidir. Bu isteği sen yapmadıysan bu e-postayı yok sayabilirsin.</p>
    </div>`;

  if (!SMTP_VAR) {
    console.log(`[e-posta · KONSOL] ${kullanici.eposta} → ${konu}`);
    return { ok: true };
  }
  try {
    await tasiyici.sendMail({ from: gonderenSatiri(), to: kullanici.eposta, subject: konu, text: metin, html });
    return { ok: true };
  } catch (e) {
    log('sistem', `E-posta gönderilemedi (${kullanici.ad}): ${e.message}`, { seviye: 'hata' });
    db.prepare('DELETE FROM kodlar WHERE kullanici_id = ? AND amac = ?').run(kullanici.id, amac);
    return { hata: 'E-posta gönderilemedi, biraz sonra tekrar dene' };
  }
}

// Kodu kontrol et. Doğruysa kodu siler. { ok } veya { hata }
function kodKontrol(kullaniciId, amac, kod) {
  const satir = db.prepare('SELECT * FROM kodlar WHERE kullanici_id = ? AND amac = ?').get(kullaniciId, amac);
  if (!satir || satir.bitis < Date.now()) return { hata: 'Kodun süresi dolmuş, yeni kod iste' };
  const dogru = crypto.timingSafeEqual(Buffer.from(satir.kod_hash, 'hex'), Buffer.from(kodHash(kullaniciId, amac, String(kod).trim()), 'hex'));
  if (!dogru) {
    if (satir.deneme + 1 >= MAKS_DENEME) {
      db.prepare('DELETE FROM kodlar WHERE kullanici_id = ? AND amac = ?').run(kullaniciId, amac);
      return { hata: 'Çok fazla yanlış deneme, yeni kod iste' };
    }
    db.prepare('UPDATE kodlar SET deneme = deneme + 1 WHERE kullanici_id = ? AND amac = ?').run(kullaniciId, amac);
    return { hata: `Kod yanlış (${MAKS_DENEME - satir.deneme - 1} hakkın kaldı)` };
  }
  db.prepare('DELETE FROM kodlar WHERE kullanici_id = ? AND amac = ?').run(kullaniciId, amac);
  return { ok: true };
}

async function smtpDene() {
  if (!tasiyici) return;
  try { await tasiyici.verify(); console.log('[e-posta] SMTP bağlantısı tamam'); }
  catch (e) { console.error('[e-posta] SMTP bağlantısı BAŞARISIZ:', e.message); log('sistem', 'SMTP bağlantısı başarısız: ' + e.message, { seviye: 'hata' }); }
}

module.exports = { EPOSTA_AKTIF, epostaGecerli, kodGonder, kodKontrol, smtpDene,
  epostaDurumu: () => (SMTP_VAR ? `SMTP (${SMTP_HOST})` : KONSOL ? 'konsol (test)' : 'kapalı') };
