// Admin paneli: genel bakış, kullanıcı yönetimi, kayıtlar (log), ayarlar, yedek
const crypto = require('crypto');
const express = require('express');
const db = require('./db');
const { adminGerekli, sifreHashle, asama } = require('./auth');
const { log } = require('./log');
const { ayarOku, ayarYaz } = require('./ayarlar');
const { cevrimici, SURUM, BASLANGIC } = require('./canli');
const { iceDurumu } = require('./ice');
const { epostaDurumu } = require('./eposta');
const { yedekAl, yedekler, veritabaniBoyutu } = require('./bakim');
const { kullaniciDmSil } = require('./mesajlar');

// Karışmayan harflerle okunaklı geçici şifre (0/O, 1/l/I yok)
function geciciSifreUret(uzunluk = 10) {
  const harfler = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return Array.from({ length: uzunluk }, () => harfler[crypto.randomInt(harfler.length)]).join('');
}

function yonetimRouter(olaylar) {
  const r = express.Router();
  r.use(express.json({ limit: '10kb' }));
  r.use(adminGerekli);
  r.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  const kullaniciGetir = (id) => db.prepare('SELECT * FROM kullanicilar WHERE id = ?').get(id);
  const aktifAdminSayisi = () => db.prepare("SELECT COUNT(*) AS n FROM kullanicilar WHERE admin = 1 AND durum = 'aktif'").get().n;
  const kayit = (req, mesaj) => log('admin', mesaj, { k: req.kullanici, ip: req.ip });

  // Ortak kontroller: hedef var mı, kendisi mi
  function hedef(req, res, { kendisiOlmaz = true } = {}) {
    const id = Number(req.params.id);
    const k = Number.isInteger(id) ? kullaniciGetir(id) : null;
    if (!k) { res.status(404).json({ hata: 'Kullanıcı bulunamadı' }); return null; }
    if (kendisiOlmaz && k.id === req.kullanici.id) { res.status(400).json({ hata: 'Bu işlemi kendi hesabına uygulayamazsın' }); return null; }
    return k;
  }

  // ======================= Genel bakış =======================
  r.get('/ozet', (req, res) => {
    const sayi = (sql, ...p) => db.prepare(sql).get(...p).n;
    const gunBasi = new Date(); gunBasi.setHours(0, 0, 0, 0);
    const kullanicilar = db.prepare('SELECT * FROM kullanicilar').all().map(asama);
    const sonYedek = yedekler()[0] || null;
    const bellek = process.memoryUsage();
    res.json({
      surum: SURUM,
      node: process.version,
      baslangic: BASLANGIC,
      bellek: bellek.rss,
      veritabani: veritabaniBoyutu(),
      kullanicilar: {
        aktif: kullanicilar.filter((a) => a === 'aktif').length,
        onay: kullanicilar.filter((a) => a === 'onay').length,
        eposta: kullanicilar.filter((a) => a === 'eposta').length,
        engelli: kullanicilar.filter((a) => a === 'engelli').length,
      },
      cevrimici: cevrimici.size,
      seste: [...cevrimici.values()].filter((d) => d.odaId != null).length,
      odalar: sayi('SELECT COUNT(*) AS n FROM odalar'),
      mesajlar: {
        toplam: sayi('SELECT COUNT(*) AS n FROM mesajlar'),
        bugun: sayi('SELECT COUNT(*) AS n FROM mesajlar WHERE zaman >= ?', gunBasi.getTime()),
      },
      uyarilar24s: sayi("SELECT COUNT(*) AS n FROM loglar WHERE seviye != 'bilgi' AND zaman > ?", Date.now() - 24 * 3600_000),
      sonYedek: sonYedek && { dosya: sonYedek.dosya, zaman: sonYedek.zaman, boyut: sonYedek.boyut },
      yedekSayisi: yedekler().length,
      ses: iceDurumu(),
      eposta: epostaDurumu(),
    });
  });

  // ======================= Yedek =======================
  r.post('/yedek', (req, res) => {
    try {
      const y = yedekAl('elle');
      kayit(req, `Elle yedek aldı: ${y.dosya}`);
      res.json({ ok: true, dosya: y.dosya, boyut: y.boyut });
    } catch (e) {
      log('sistem', 'Yedek alınamadı: ' + e.message, { seviye: 'hata' });
      res.status(500).json({ hata: 'Yedek alınamadı: ' + e.message });
    }
  });

  // En son yedeği bilgisayara indir (yoksa yeni bir tane alınır)
  r.get('/yedek/indir', (req, res) => {
    try {
      const y = yedekAl('elle');
      kayit(req, `Veritabanı yedeğini indirdi: ${y.dosya}`);
      res.download(y.yol, y.dosya);
    } catch (e) {
      res.status(500).json({ hata: 'Yedek alınamadı: ' + e.message });
    }
  });

  // ======================= Kayıtlar (log) =======================
  r.get('/kayitlar', (req, res) => {
    const kosul = [], p = [];
    const tur = String(req.query.tur || '');
    const seviye = String(req.query.seviye || '');
    const ara = String(req.query.ara || '').trim().slice(0, 60);
    const once = Number(req.query.once) || 0;
    if (tur) { kosul.push('tur = ?'); p.push(tur); }
    if (seviye === 'sorun') kosul.push("seviye != 'bilgi'");
    if (ara) { kosul.push('(mesaj LIKE ? OR kullanici_ad LIKE ? OR ip LIKE ?)'); const d = `%${ara.replace(/[%_]/g, '')}%`; p.push(d, d, d); }
    if (once) { kosul.push('id < ?'); p.push(once); }
    const satirlar = db.prepare(`SELECT * FROM loglar ${kosul.length ? 'WHERE ' + kosul.join(' AND ') : ''} ORDER BY id DESC LIMIT 101`).all(...p);
    res.json({ kayitlar: satirlar.slice(0, 100), dahaVar: satirlar.length > 100 });
  });

  // ======================= Ayarlar =======================
  const ayarlariVer = () => ({
    uygulamaAdi: ayarOku('uygulama_adi'),
    kayitAcik: ayarOku('kayit_acik') !== '0',
    kayitKodu: ayarOku('kayit_kodu'),
    mesajSaklamaGun: Number(ayarOku('mesaj_saklama_gun')) || 0,
    logSaklamaGun: Number(ayarOku('log_saklama_gun')) || 30,
  });
  r.get('/ayarlar', (req, res) => res.json(ayarlariVer()));

  r.post('/ayarlar', (req, res) => {
    const b = req.body || {};
    const degisen = [];
    if (b.uygulamaAdi !== undefined) {
      const ad = String(b.uygulamaAdi).trim().replace(/\s+/g, ' ');
      if (!/^[^<>"\\]{1,32}$/u.test(ad)) return res.status(400).json({ hata: 'Uygulama adı 1–32 karakter olmalı (< > " \\ olmadan)' });
      if (ad !== ayarOku('uygulama_adi')) { ayarYaz('uygulama_adi', ad); degisen.push(`uygulama adı → "${ad}"`); }
    }
    if (b.kayitAcik !== undefined) {
      const v = b.kayitAcik ? '1' : '0';
      if (v !== ayarOku('kayit_acik')) { ayarYaz('kayit_acik', v); degisen.push(`yeni kayıtlar ${b.kayitAcik ? 'açıldı' : 'kapatıldı'}`); }
    }
    if (b.kayitKodu !== undefined) {
      const kod = String(b.kayitKodu).trim();
      if (kod && !/^[a-zA-Z0-9_-]{4,40}$/.test(kod)) return res.status(400).json({ hata: 'Kayıt kodu 4–40 karakter olmalı (harf, rakam, _ -). Boş bırakırsan kod sorulmaz.' });
      if (kod !== ayarOku('kayit_kodu')) { ayarYaz('kayit_kodu', kod); degisen.push(kod ? 'kayıt kodu değiştirildi' : 'kayıt kodu kaldırıldı'); }
    }
    for (const [alan, anahtar, en, enCok, ad] of [['mesajSaklamaGun', 'mesaj_saklama_gun', 0, 3650, 'mesaj saklama'], ['logSaklamaGun', 'log_saklama_gun', 1, 365, 'kayıt saklama']]) {
      if (b[alan] === undefined) continue;
      const n = Number(b[alan]);
      if (!Number.isInteger(n) || n < en || n > enCok) return res.status(400).json({ hata: `Geçersiz ${ad} süresi` });
      if (String(n) !== ayarOku(anahtar)) { ayarYaz(anahtar, n); degisen.push(`${ad} süresi → ${n || 'sınırsız'} gün`); }
    }
    if (degisen.length) {
      kayit(req, 'Ayarları değiştirdi: ' + degisen.join(', '));
      olaylar.emit('ayarlar-degisti');
    }
    res.json({ ok: true, ...ayarlariVer() });
  });

  // ======================= Kullanıcılar =======================
  r.get('/kullanicilar', (req, res) => {
    const liste = db.prepare(`SELECT id, ad, admin, durum, eposta, eposta_dogrulandi, olusturma, son_giris
                              FROM kullanicilar ORDER BY olusturma DESC`).all()
      .map((k) => ({ id: k.id, ad: k.ad, admin: !!k.admin, eposta: k.eposta, epostaDogrulandi: !!k.eposta_dogrulandi,
        olusturma: k.olusturma, sonGiris: k.son_giris, asama: asama(k), cevrimici: cevrimici.has(k.id) }));
    res.json(liste);
  });

  r.post('/kullanicilar/:id/onayla', (req, res) => {
    const k = hedef(req, res); if (!k) return;
    if (k.durum !== 'bekliyor') return res.status(400).json({ hata: 'Bu hesap onay beklemiyor' });
    db.prepare("UPDATE kullanicilar SET durum = 'aktif' WHERE id = ?").run(k.id);
    kayit(req, `${k.ad} hesabını onayladı`);
    olaylar.emit('kullanicilar-degisti');
    res.json({ ok: true });
  });

  r.post('/kullanicilar/:id/reddet', (req, res) => {
    const k = hedef(req, res); if (!k) return;
    if (k.durum !== 'bekliyor') return res.status(400).json({ hata: 'Bu hesap onay beklemiyor' });
    db.prepare('DELETE FROM kullanicilar WHERE id = ?').run(k.id);   // oturumları da silinir (CASCADE)
    kayit(req, `${k.ad} başvurusunu reddetti`);
    olaylar.emit('kullanicilar-degisti');
    res.json({ ok: true });
  });

  r.post('/kullanicilar/:id/engelle', (req, res) => {
    const k = hedef(req, res); if (!k) return;
    if (k.durum === 'engelli') {
      db.prepare("UPDATE kullanicilar SET durum = 'aktif' WHERE id = ?").run(k.id);
      kayit(req, `${k.ad} hesabının engelini kaldırdı`);
    } else {
      if (k.admin && aktifAdminSayisi() <= 1) return res.status(400).json({ hata: 'Son admin engellenemez' });
      db.prepare("UPDATE kullanicilar SET durum = 'engelli' WHERE id = ?").run(k.id);
      db.prepare('DELETE FROM oturumlar WHERE kullanici_id = ?').run(k.id);
      kayit(req, `${k.ad} hesabını engelledi`);
      olaylar.emit('kullanici-kapat', { id: k.id, sebep: 'Hesabın bir admin tarafından engellendi.' });
    }
    olaylar.emit('kullanicilar-degisti');
    res.json({ ok: true });
  });

  r.post('/kullanicilar/:id/admin', (req, res) => {
    const k = hedef(req, res); if (!k) return;
    if (k.durum !== 'aktif') return res.status(400).json({ hata: 'Önce hesabın aktif olması gerekiyor' });
    db.prepare('UPDATE kullanicilar SET admin = ? WHERE id = ?').run(k.admin ? 0 : 1, k.id);
    kayit(req, `${k.ad} ${k.admin ? 'artık admin değil' : 'admin yapıldı'}`);
    olaylar.emit('yeniden-yukle', k.id);   // yetkileri değişti, sayfası yenilensin
    olaylar.emit('kullanicilar-degisti');
    res.json({ ok: true });
  });

  r.post('/kullanicilar/:id/eposta-onayla', (req, res) => {
    const k = hedef(req, res, { kendisiOlmaz: false }); if (!k) return;
    db.prepare('UPDATE kullanicilar SET eposta_dogrulandi = 1 WHERE id = ?').run(k.id);
    kayit(req, `${k.ad} kullanıcısının e-postasını elle onayladı`);
    olaylar.emit('kullanicilar-degisti');
    res.json({ ok: true });
  });

  // Şifreyi unutan kişi için geçici şifre üret; ilk girişte kendi şifresini belirlemek zorunda
  r.post('/kullanicilar/:id/sifre-sifirla', async (req, res) => {
    const k = hedef(req, res); if (!k) return;
    const gecici = geciciSifreUret();
    const { hash, tuz } = await sifreHashle(gecici);
    db.prepare('UPDATE kullanicilar SET sifre_hash = ?, tuz = ?, sifre_degismeli = 1 WHERE id = ?').run(hash, tuz, k.id);
    db.prepare('DELETE FROM oturumlar WHERE kullanici_id = ?').run(k.id);
    kayit(req, `${k.ad} için geçici şifre üretti`);
    olaylar.emit('kullanici-kapat', { id: k.id, sebep: 'Şifren sıfırlandı. Adminin verdiği geçici şifreyle giriş yap.' });
    res.json({ ok: true, geciciSifre: gecici });
  });

  // Kullanıcının tüm cihazlardaki oturumlarını kapat
  r.post('/kullanicilar/:id/oturumlari-kapat', (req, res) => {
    const k = hedef(req, res); if (!k) return;
    const { changes } = db.prepare('DELETE FROM oturumlar WHERE kullanici_id = ?').run(k.id);
    kayit(req, `${k.ad} kullanıcısının ${changes} oturumunu kapattı`);
    olaylar.emit('kullanici-kapat', { id: k.id, sebep: 'Oturumun bir admin tarafından kapatıldı, yeniden giriş yap.' });
    res.json({ ok: true, kapanan: changes });
  });

  r.delete('/kullanicilar/:id', (req, res) => {
    const k = hedef(req, res); if (!k) return;
    if (k.admin && aktifAdminSayisi() <= 1) return res.status(400).json({ hata: 'Son admin silinemez' });
    olaylar.emit('kullanici-kapat', { id: k.id, sebep: 'Hesabın silindi.' });
    kullaniciDmSil(k.id);
    db.prepare('DELETE FROM kullanicilar WHERE id = ?').run(k.id);
    kayit(req, `${k.ad} hesabını sildi`);
    olaylar.emit('kullanicilar-degisti');
    res.json({ ok: true });
  });

  return r;
}

module.exports = { yonetimRouter, geciciSifreUret };
