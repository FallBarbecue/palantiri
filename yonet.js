#!/usr/bin/env node
// Sunucudan (Pi'den) kullanıcı yönetimi — örneğin admin kendi şifresini unuttuysa.
//
//   Docker ile:  sudo docker compose exec -u node sohbet node yonet.js <komut> [kullanıcı]
//   Doğrudan:    node yonet.js <komut> [kullanıcı]
//
// Komutlar:
//   liste                 tüm kullanıcılar
//   sifirla <ad|e-posta>  geçici şifre üretir (ilk girişte değiştirilmesi zorunlu)
//   admin <ad>            admin yapar (hesabı ve e-postasını da onaylar)
//   onayla <ad>           hesabı ve e-postasını onaylar
//   engel-kaldir <ad>     engeli kaldırır
//   yedek [tür]           veritabanının yedeğini alır (data/yedekler/ içine), dosya yolunu yazar
//   surum                 kurulu sürümü yazar
process.removeAllListeners('warning');
const db = require('./src/db');
const { sifreHashle, asama } = require('./src/auth');
const { geciciSifreUret } = require('./src/yonetim');

const [komut, hedef] = process.argv.slice(2);
const bul = (x) => db.prepare('SELECT * FROM kullanicilar WHERE ad = ? OR eposta = ? COLLATE NOCASE').get(x, String(x).toLowerCase());
const cik = (mesaj, kod = 1) => { console.log(mesaj); process.exit(kod); };

(async () => {
  if (komut === 'surum') cik(require('./package.json').version, 0);
  if (komut === 'yedek') {
    const { yedekAl } = require('./src/bakim');
    const tur = ['gunluk', 'elle', 'guncelleme'].includes(hedef) ? hedef : 'elle';
    const y = yedekAl(tur);
    require('./src/log').log('sistem', `Yedek alındı (${tur}): ${y.dosya}`);
    cik(y.yol, 0);
  }
  if (komut === 'liste') {
    const satirlar = db.prepare('SELECT * FROM kullanicilar ORDER BY id').all();
    if (!satirlar.length) cik('Henüz kullanıcı yok.', 0);
    console.table(satirlar.map((k) => ({ id: k.id, ad: k.ad, eposta: k.eposta || '-', admin: k.admin ? 'evet' : '', durum: asama(k) })));
    return;
  }
  if (!['sifirla', 'admin', 'onayla', 'engel-kaldir'].includes(komut) || !hedef) {
    cik('Kullanım: node yonet.js liste | sifirla <ad> | admin <ad> | onayla <ad> | engel-kaldir <ad> | yedek | surum');
  }
  const k = bul(hedef);
  if (!k) cik(`"${hedef}" adında bir kullanıcı yok.`);

  if (komut === 'sifirla') {
    const gecici = geciciSifreUret();
    const { hash, tuz } = await sifreHashle(gecici);
    db.prepare('UPDATE kullanicilar SET sifre_hash = ?, tuz = ?, sifre_degismeli = 1 WHERE id = ?').run(hash, tuz, k.id);
    db.prepare('DELETE FROM oturumlar WHERE kullanici_id = ?').run(k.id);
    require('./src/log').log('admin', `${k.ad} için sunucudan (yonet.js) geçici şifre üretildi`);
    cik(`${k.ad} için geçici şifre:  ${gecici}\nBu şifreyle giriş yapınca yeni şifre belirlemesi istenecek.`, 0);
  }
  if (komut === 'admin') db.prepare("UPDATE kullanicilar SET admin = 1, durum = 'aktif', eposta_dogrulandi = 1 WHERE id = ?").run(k.id);
  if (komut === 'onayla') db.prepare("UPDATE kullanicilar SET durum = 'aktif', eposta_dogrulandi = 1 WHERE id = ?").run(k.id);
  if (komut === 'engel-kaldir') db.prepare("UPDATE kullanicilar SET durum = 'aktif' WHERE id = ?").run(k.id);
  require('./src/log').log('admin', `Sunucudan (yonet.js): ${k.ad} → ${komut}`);
  cik(`Tamam: ${k.ad} → ${komut}. (Açık sayfalarda görünmesi için sayfayı yenilemeleri yeterli.)`, 0);
})();
