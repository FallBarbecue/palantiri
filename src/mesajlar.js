// Yazılı mesajlar: oda sohbetleri ve özel mesajlar (DM)
//   Kanal adları:  'o:<odaId>'                → odanın sohbeti (tüm aktif kullanıcılar okuyup yazabilir)
//                  'd:<küçükId>-<büyükId>'    → iki kişi arasındaki özel sohbet
const db = require('./db');

const MAKS_UZUNLUK = 2000;
const SAYFA = 50;

const dmKanali = (a, b) => `d:${Math.min(a, b)}-${Math.max(a, b)}`;

function kanalCoz(kanal) {
  if (typeof kanal !== 'string' || kanal.length > 40) return null;
  let m = /^o:(\d{1,9})$/.exec(kanal);
  if (m) return { tur: 'oda', odaId: Number(m[1]) };
  m = /^d:(\d{1,9})-(\d{1,9})$/.exec(kanal);
  if (m && Number(m[1]) < Number(m[2])) return { tur: 'dm', a: Number(m[1]), b: Number(m[2]) };
  return null;
}

// Kullanıcı bu kanalı görebilir mi? Görebiliyorsa çözümlenmiş kanal bilgisi döner.
function erisim(k, kanal) {
  const c = kanalCoz(kanal);
  if (!c) return null;
  if (c.tur === 'oda') return db.prepare('SELECT 1 FROM odalar WHERE id = ?').get(c.odaId) ? c : null;
  if (c.a !== k.id && c.b !== k.id) return null;
  c.diger = c.a === k.id ? c.b : c.a;
  return c;
}

// Metni temizle: kontrol karakterlerini at, satır sonlarını düzelt, art arda boş satırları kısalt
function metinTemizle(metin) {
  return String(metin ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F​-‏‪-‮⁦-⁩]/g, '')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
}

const SECIM = `SELECT m.id, m.kanal, m.gonderen_id AS gonderen, k.ad, m.metin, m.zaman
               FROM mesajlar m LEFT JOIN kullanicilar k ON k.id = m.gonderen_id`;

// En yeni 50 mesaj (ya da onceId'den önceki 50), eskiden yeniye sıralı
function gecmis(kanal, onceId) {
  const satirlar = onceId
    ? db.prepare(`${SECIM} WHERE m.kanal = ? AND m.id < ? ORDER BY m.id DESC LIMIT ?`).all(kanal, onceId, SAYFA + 1)
    : db.prepare(`${SECIM} WHERE m.kanal = ? ORDER BY m.id DESC LIMIT ?`).all(kanal, SAYFA + 1);
  return { mesajlar: satirlar.slice(0, SAYFA).reverse(), dahaVar: satirlar.length > SAYFA };
}

function mesajEkle(kanal, gonderen, metin) {
  const zaman = Date.now();
  const { lastInsertRowid } = db.prepare('INSERT INTO mesajlar (kanal, gonderen_id, metin, zaman) VALUES (?, ?, ?, ?)')
    .run(kanal, gonderen.id, metin, zaman);
  return { id: Number(lastInsertRowid), kanal, gonderen: gonderen.id, ad: gonderen.ad, metin, zaman };
}

function okunduIsaretle(kullaniciId, kanal, id) {
  db.prepare(`INSERT INTO okunma (kullanici_id, kanal, son_id) VALUES (?, ?, ?)
              ON CONFLICT (kullanici_id, kanal) DO UPDATE SET son_id = MAX(son_id, excluded.son_id)`)
    .run(kullaniciId, kanal, id);
}

const dmDesenleri = (id) => [`d:${id}-%`, `d:%-${id}`];

// { kanal: okunmamış sayısı }  (kullanıcı kayıt olmadan önceki oda mesajları sayılmaz)
function okunmamislar(kullaniciId) {
  const kayit = db.prepare('SELECT olusturma FROM kullanicilar WHERE id = ?').get(kullaniciId)?.olusturma || 0;
  const satirlar = db.prepare(`
    SELECT m.kanal, COUNT(*) AS n FROM mesajlar m
    LEFT JOIN okunma o ON o.kullanici_id = ? AND o.kanal = m.kanal
    WHERE m.id > COALESCE(o.son_id, 0)
      AND (m.gonderen_id IS NULL OR m.gonderen_id != ?)
      AND m.zaman > ?
      AND (m.kanal LIKE 'o:%' OR m.kanal LIKE ? OR m.kanal LIKE ?)
    GROUP BY m.kanal`).all(kullaniciId, kullaniciId, kayit, ...dmDesenleri(kullaniciId));
  return Object.fromEntries(satirlar.map((s) => [s.kanal, s.n]));
}

// Kullanıcının özel sohbetleri, en son konuşulan en üstte
function dmListesi(kullaniciId) {
  const satirlar = db.prepare(`
    SELECT kanal, MAX(id) AS son, MAX(zaman) AS zaman FROM mesajlar
    WHERE kanal LIKE ? OR kanal LIKE ? GROUP BY kanal ORDER BY son DESC LIMIT 100`).all(...dmDesenleri(kullaniciId));
  const adBul = db.prepare('SELECT ad FROM kullanicilar WHERE id = ?');
  return satirlar.map((s) => {
    const c = kanalCoz(s.kanal);
    const diger = c.a === kullaniciId ? c.b : c.a;
    return { kanal: s.kanal, diger, ad: adBul.get(diger)?.ad || 'Silinmiş kullanıcı', zaman: s.zaman };
  });
}

function odaMesajlariniSil(odaId) {
  db.prepare('DELETE FROM mesajlar WHERE kanal = ?').run('o:' + odaId);
  db.prepare('DELETE FROM okunma WHERE kanal = ?').run('o:' + odaId);
}

// Hesap silinince özel mesajları da silinir (oda mesajları "silinmiş kullanıcı" olarak kalır)
function kullaniciDmSil(kullaniciId) {
  const [a, b] = dmDesenleri(kullaniciId);
  db.prepare('DELETE FROM mesajlar WHERE kanal LIKE ? OR kanal LIKE ?').run(a, b);
  db.prepare('DELETE FROM okunma WHERE kanal LIKE ? OR kanal LIKE ?').run(a, b);
}

module.exports = {
  MAKS_UZUNLUK, dmKanali, erisim, metinTemizle, gecmis, mesajEkle, okunduIsaretle,
  okunmamislar, dmListesi, odaMesajlariniSil, kullaniciDmSil,
};
