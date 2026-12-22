// Veritabanı: Node'un kendi SQLite modülü (ek paket / derleme gerekmez, Pi'de sorunsuz)
const { DatabaseSync } = require('node:sqlite');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DB_YOLU = process.env.DB_YOLU || path.join(__dirname, '..', 'data', 'sohbet.db');
fs.mkdirSync(path.dirname(DB_YOLU), { recursive: true });

const db = new DatabaseSync(DB_YOLU);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 3000;

  CREATE TABLE IF NOT EXISTS kullanicilar (
    id         INTEGER PRIMARY KEY,
    ad         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    sifre_hash TEXT    NOT NULL,
    tuz        TEXT    NOT NULL,
    admin      INTEGER NOT NULL DEFAULT 0,
    renk       TEXT    NOT NULL,
    olusturma  INTEGER NOT NULL
  );

  -- token sütununda oturum anahtarının kendisi değil SHA-256 özeti tutulur
  CREATE TABLE IF NOT EXISTS oturumlar (
    token        TEXT    PRIMARY KEY,
    kullanici_id INTEGER NOT NULL REFERENCES kullanicilar(id) ON DELETE CASCADE,
    bitis        INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS odalar (
    id           INTEGER PRIMARY KEY,
    ad           TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    olusturan_id INTEGER REFERENCES kullanicilar(id) ON DELETE SET NULL,
    kilitli      INTEGER NOT NULL DEFAULT 0,
    kapasite     INTEGER NOT NULL DEFAULT 6,
    olusturma    INTEGER NOT NULL
  );

  -- Uygulama ayarları (admin panelinden değişenler)
  CREATE TABLE IF NOT EXISTS ayarlar (
    anahtar TEXT PRIMARY KEY,
    deger   TEXT NOT NULL
  );

  -- Mesajlar. kanal: 'o:<odaId>' oda sohbeti, 'd:<küçükId>-<büyükId>' özel mesaj
  CREATE TABLE IF NOT EXISTS mesajlar (
    id          INTEGER PRIMARY KEY,
    kanal       TEXT    NOT NULL,
    gonderen_id INTEGER REFERENCES kullanicilar(id) ON DELETE SET NULL,
    metin       TEXT    NOT NULL,
    zaman       INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS mesajlar_kanal ON mesajlar (kanal, id);

  -- Her kullanıcının her kanalda en son okuduğu mesaj
  CREATE TABLE IF NOT EXISTS okunma (
    kullanici_id INTEGER NOT NULL REFERENCES kullanicilar(id) ON DELETE CASCADE,
    kanal        TEXT    NOT NULL,
    son_id       INTEGER NOT NULL,
    PRIMARY KEY (kullanici_id, kanal)
  );

  -- Olay kayıtları (giriş, admin işlemleri, hatalar…). Mesaj içerikleri buraya YAZILMAZ.
  CREATE TABLE IF NOT EXISTS loglar (
    id           INTEGER PRIMARY KEY,
    zaman        INTEGER NOT NULL,
    seviye       TEXT    NOT NULL,     -- bilgi | uyari | hata
    tur          TEXT    NOT NULL,     -- giris | hesap | admin | oda | ses | sistem
    kullanici_id INTEGER,
    kullanici_ad TEXT,
    ip           TEXT,
    mesaj        TEXT    NOT NULL
  );
  CREATE INDEX IF NOT EXISTS loglar_zaman ON loglar (zaman);
`);

// Sonradan eklenen sütunlar (eski veritabanları da sorunsuz güncellensin)
const sutunlar = db.prepare('PRAGMA table_info(kullanicilar)').all().map((c) => c.name);
if (!sutunlar.includes('durum')) db.exec("ALTER TABLE kullanicilar ADD COLUMN durum TEXT NOT NULL DEFAULT 'aktif'");   // bekliyor | aktif | engelli
if (!sutunlar.includes('sifre_degismeli')) db.exec('ALTER TABLE kullanicilar ADD COLUMN sifre_degismeli INTEGER NOT NULL DEFAULT 0');
if (!sutunlar.includes('son_giris')) db.exec('ALTER TABLE kullanicilar ADD COLUMN son_giris INTEGER');
if (!sutunlar.includes('eposta')) db.exec('ALTER TABLE kullanicilar ADD COLUMN eposta TEXT');
if (!sutunlar.includes('eposta_dogrulandi')) db.exec('ALTER TABLE kullanicilar ADD COLUMN eposta_dogrulandi INTEGER NOT NULL DEFAULT 0');
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS kullanicilar_eposta ON kullanicilar (eposta COLLATE NOCASE) WHERE eposta IS NOT NULL');

// Sürüm geçişleri (PRAGMA user_version ile bir kez çalışır)
const surum = db.prepare('PRAGMA user_version').get().user_version;
if (surum < 1) {
  // Oturum anahtarları artık özet olarak saklanıyor: mevcut oturumlar kapanmadan dönüştür
  const ozet = (t) => crypto.createHash('sha256').update(t).digest('hex');
  const guncelle = db.prepare('UPDATE oturumlar SET token = ? WHERE token = ?');
  for (const { token } of db.prepare('SELECT token FROM oturumlar').all()) guncelle.run(ozet(token), token);
  db.exec('PRAGMA user_version = 1');
}
if (surum < 2) {
  // Kayıt kodu artık sorulmuyor: yeni kayıtlar e-posta doğrulamasından sonra doğrudan admin onayına düşer.
  // (İstenirse yönetim panelinden ek kilit olarak yeniden açılabilir.)
  db.exec("DELETE FROM ayarlar WHERE anahtar = 'kayit_kodu'");
  db.exec('PRAGMA user_version = 2');
}

// İlk çalıştırmada varsayılan bir oda olsun
if (!db.prepare('SELECT 1 FROM odalar LIMIT 1').get()) {
  db.prepare('INSERT INTO odalar (ad, kapasite, olusturma) VALUES (?, ?, ?)').run('Genel', 8, Date.now());
}

db.DB_YOLU = DB_YOLU;
module.exports = db;
