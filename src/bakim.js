// Periyodik bakım: eski kayıtları temizle, günlük veritabanı yedeği al
const fs = require('fs');
const path = require('path');
const db = require('./db');
const { ayarOku } = require('./ayarlar');
const { log } = require('./log');

const GUN = 24 * 3600 * 1000;
const YEDEK_KLASORU = path.join(path.dirname(db.DB_YOLU), 'yedekler');
const SAKLA = { gunluk: 7, elle: 5, guncelleme: 5 };   // her türden en fazla bu kadar yedek tutulur
const MAKS_LOG = 50_000;

function temizlik() {
  const simdi = Date.now();
  db.prepare('DELETE FROM oturumlar WHERE bitis < ?').run(simdi);
  db.prepare("DELETE FROM kullanicilar WHERE durum = 'bekliyor' AND olusturma < ?").run(simdi - 7 * GUN);
  // E-postasını 1 günde doğrulamayan yeni başvurular da silinsin
  db.prepare("DELETE FROM kullanicilar WHERE durum = 'bekliyor' AND eposta_dogrulandi = 0 AND eposta IS NOT NULL AND olusturma < ?").run(simdi - GUN);

  const logGun = Number(ayarOku('log_saklama_gun')) || 30;
  db.prepare('DELETE FROM loglar WHERE zaman < ?').run(simdi - logGun * GUN);
  db.prepare('DELETE FROM loglar WHERE id <= (SELECT id FROM loglar ORDER BY id DESC LIMIT 1 OFFSET ?)').run(MAKS_LOG);

  const mesajGun = Number(ayarOku('mesaj_saklama_gun')) || 0;
  if (mesajGun > 0) {
    const { changes } = db.prepare('DELETE FROM mesajlar WHERE zaman < ?').run(simdi - mesajGun * GUN);
    if (changes) log('sistem', `${changes} eski mesaj silindi (${mesajGun} günden eski)`);
  }
}

// ---------- Yedek ----------
// VACUUM INTO: uygulama çalışırken bile tutarlı, sıkıştırılmış tek dosyalık kopya üretir
function yedekler() {
  if (!fs.existsSync(YEDEK_KLASORU)) return [];
  return fs.readdirSync(YEDEK_KLASORU)
    .filter((f) => /^sohbet-.+\.db$/.test(f))
    .map((f) => {
      const st = fs.statSync(path.join(YEDEK_KLASORU, f));
      return { dosya: f, yol: path.join(YEDEK_KLASORU, f), boyut: st.size, zaman: st.mtimeMs, tur: f.split('-').pop().replace('.db', '') };
    })
    .sort((a, b) => b.zaman - a.zaman);
}

function yedekAl(tur = 'elle') {
  fs.mkdirSync(YEDEK_KLASORU, { recursive: true });
  const t = new Date(), iki = (n) => String(n).padStart(2, '0');
  const damga = `${t.getFullYear()}-${iki(t.getMonth() + 1)}-${iki(t.getDate())}-${iki(t.getHours())}${iki(t.getMinutes())}${iki(t.getSeconds())}`;
  const yol = path.join(YEDEK_KLASORU, `sohbet-${damga}-${tur}.db`);
  if (fs.existsSync(yol)) fs.unlinkSync(yol);
  db.exec(`VACUUM INTO '${yol.replace(/'/g, "''")}'`);
  // Eski yedekleri sil
  const ayni = yedekler().filter((y) => y.tur === tur);
  for (const y of ayni.slice(SAKLA[tur] ?? 5)) fs.unlinkSync(y.yol);
  const boyut = fs.statSync(yol).size;
  return { dosya: path.basename(yol), yol, boyut };
}

function gunlukYedekGerekirse() {
  const son = yedekler().find((y) => y.tur === 'gunluk');
  if (son && Date.now() - son.zaman < GUN - 60_000) return;
  try {
    const y = yedekAl('gunluk');
    log('sistem', `Günlük yedek alındı: ${y.dosya} (${Math.round(y.boyut / 1024)} KB)`);
  } catch (e) {
    log('sistem', 'Günlük yedek alınamadı: ' + e.message, { seviye: 'hata' });
  }
}

function veritabaniBoyutu() {
  let t = 0;
  for (const ek of ['', '-wal']) { try { t += fs.statSync(db.DB_YOLU + ek).size; } catch {} }
  return t;
}

function bakimBaslat() {
  const calistir = () => {
    try { temizlik(); } catch (e) { log('sistem', 'Temizlik hatası: ' + e.message, { seviye: 'hata' }); }
    gunlukYedekGerekirse();
  };
  calistir();
  setInterval(calistir, 60 * 60 * 1000).unref();
}

module.exports = { bakimBaslat, temizlik, yedekAl, yedekler, veritabaniBoyutu, YEDEK_KLASORU };
