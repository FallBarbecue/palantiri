// Olay kayıtları: hem veritabanına (admin panelinde görünür) hem konsola (docker compose logs).
// Hafif tutmak için: mesaj içerikleri yazılmaz, eski kayıtlar bakım sırasında silinir.
const db = require('./db');

const ekle = db.prepare('INSERT INTO loglar (zaman, seviye, tur, kullanici_id, kullanici_ad, ip, mesaj) VALUES (?, ?, ?, ?, ?, ?, ?)');

// log('giris', 'Giriş yaptı', { k: kullanici, ip, seviye: 'uyari' })
function log(tur, mesaj, { k = null, ip = null, seviye = 'bilgi' } = {}) {
  mesaj = String(mesaj).slice(0, 500);
  try { ekle.run(Date.now(), seviye, tur, k?.id ?? null, k?.ad ?? null, ip, mesaj); } catch {}
  const satir = `[${tur}] ${k?.ad ? k.ad + ': ' : ''}${mesaj}${ip ? ` (${ip})` : ''}`;
  if (seviye === 'hata') console.error(satir);
  else if (seviye === 'uyari') console.warn(satir);
  else console.log(satir);
}

module.exports = { log };
