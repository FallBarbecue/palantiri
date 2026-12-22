// Admin panelinden değiştirilebilen ayarlar. Veritabanında yoksa ortam değişkeni / varsayılan kullanılır.
const db = require('./db');

const VARSAYILAN = {
  uygulama_adi: () => process.env.UYGULAMA_ADI || 'Palantíri',
  kayit_acik: () => '1',
  kayit_kodu: () => '',            // isteğe bağlı ek kilit; varsayılan kapalı (e-posta doğrulaması + admin onayı yeterli)
  mesaj_saklama_gun: () => '0',    // 0 = mesajlar silinmez
  log_saklama_gun: () => '30',
  klima_acik: () => '0',             // sağ sütundaki klima çalışıyor mu (herkes görür, admin açar/kapar)
  tabela_metni: () => 'Salonumuz Klimalıdır',
};

const onbellek = new Map();

function ayarOku(anahtar) {
  if (onbellek.has(anahtar)) return onbellek.get(anahtar);
  const satir = db.prepare('SELECT deger FROM ayarlar WHERE anahtar = ?').get(anahtar);
  const deger = satir ? satir.deger : VARSAYILAN[anahtar]();
  onbellek.set(anahtar, deger);
  return deger;
}

function ayarYaz(anahtar, deger) {
  if (!(anahtar in VARSAYILAN)) throw new Error('Bilinmeyen ayar: ' + anahtar);
  db.prepare('INSERT INTO ayarlar (anahtar, deger) VALUES (?, ?) ON CONFLICT (anahtar) DO UPDATE SET deger = excluded.deger')
    .run(anahtar, String(deger));
  onbellek.set(anahtar, String(deger));
}

const uygulamaAdi = () => ayarOku('uygulama_adi');

module.exports = { ayarOku, ayarYaz, uygulamaAdi };
