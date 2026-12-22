// Kayıt, giriş, e-posta doğrulama, şifre sıfırlama + oturum (cookie) yönetimi
//
// Bir hesabın aşamaları:
//   eposta  → e-postasını doğrulamalı (e-posta gönderimi açıksa)
//   onay    → admin onayı bekliyor
//   aktif   → içeri girebilir
//   engelli → admin tarafından engellendi
const crypto = require('crypto');
const { promisify } = require('util');
const express = require('express');
const db = require('./db');
const { iceSunuculari } = require('./ice');
const { EPOSTA_AKTIF, epostaGecerli, kodGonder, kodKontrol } = require('./eposta');
const { ayarOku, uygulamaAdi } = require('./ayarlar');
const { log } = require('./log');
const { SURUM } = require('./canli');

const scrypt = promisify(crypto.scrypt);
const OTURUM_SURESI = 30 * 24 * 60 * 60 * 1000;        // 30 gün
const kayitKodu = () => ayarOku('kayit_kodu');          // varsayılan boş: sorulmaz. Sadece panelden açılırsa istenir
const tokenOzeti = (t) => crypto.createHash('sha256').update(t).digest('hex');
const AD_DESENI = /^[a-zA-Z0-9_.\-çğıöşüÇĞİÖŞÜ]{3,20}$/;
const MAKS_BEKLEYEN = 30;                               // aynı anda en fazla bu kadar onay bekleyen başvuru

// ---------- Şifre ----------
async function sifreHashle(sifre, tuz = crypto.randomBytes(16).toString('hex')) {
  const hash = (await scrypt(sifre, tuz, 64)).toString('hex');
  return { hash, tuz };
}

async function sifreDogrula(sifre, tuz, kayitliHash) {
  const { hash } = await sifreHashle(sifre, tuz);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(kayitliHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);   // zamanlama saldırısına karşı
}

// Kullanıcı yoksa da aynı süre harcansın diye (kullanıcı adı tahminini zorlaştırır)
const SAHTE = { tuz: 'x'.repeat(32), hash: '0'.repeat(128) };

// ---------- Kaba kuvvet koruması ----------
// Aynı IP'den üst üste 5 hatalı denemede kilit; her kilitte süre ikiye katlanır (30 sn, 1 dk, 2 dk…).
// Ayrıca hesap bazında: farklı IP'lerden de olsa bir hesaba 10 hatalı denemede o hesap kısa süre kilitlenir.
const denemeler = new Map();   // anahtar ('ip:..' | 'hesap:..') -> { hata, kilitBitis, kilitSayisi, son }
function kilitliMi(anahtar) {
  const d = denemeler.get(anahtar);
  if (d && d.kilitBitis > Date.now()) return Math.ceil((d.kilitBitis - Date.now()) / 1000);
  return 0;
}
function hataKaydet(anahtar, esik = 5) {
  const d = denemeler.get(anahtar) || { hata: 0, kilitBitis: 0, kilitSayisi: 0 };
  d.hata++;
  d.son = Date.now();
  let kilitlendi = false;
  if (d.hata >= esik) {
    d.kilitSayisi++;
    d.kilitBitis = Date.now() + 30_000 * 2 ** Math.min(d.kilitSayisi - 1, 10);
    d.hata = 0;
    kilitlendi = true;
  }
  denemeler.set(anahtar, d);
  return kilitlendi;
}
const basariKaydet = (anahtar) => denemeler.delete(anahtar);
// Eski kayıtlar bellekte birikmesin
setInterval(() => {
  const simdi = Date.now();
  for (const [a, d] of denemeler) if (d.kilitBitis < simdi && simdi - (d.son || 0) > 24 * 3600_000) denemeler.delete(a);
}, 3600_000).unref();

// Aynı IP'den saatte en fazla N istek (kayıt, şifre sıfırlama)
function sinirlayici(saatlikSinir) {
  const kayit = new Map();
  return (ip) => {
    const simdi = Date.now();
    const liste = (kayit.get(ip) || []).filter((t) => simdi - t < 3600_000);
    if (liste.length >= saatlikSinir) return false;
    liste.push(simdi);
    kayit.set(ip, liste);
    return true;
  };
}
const kayitSiniri = sinirlayici(3);
const unuttumSiniri = sinirlayici(5);

// ---------- Hesap durumu ----------
function asama(k) {
  if (k.durum === 'engelli') return 'engelli';
  if (EPOSTA_AKTIF && !k.eposta_dogrulandi) return 'eposta';
  if (k.durum === 'bekliyor') return 'onay';
  return 'aktif';
}

// ---------- Oturum ----------
function cerezleriOku(baslik = '') {
  const sonuc = {};
  for (const parca of baslik.split(';')) {
    const i = parca.indexOf('=');
    if (i > 0) {
      try { sonuc[parca.slice(0, i).trim()] = decodeURIComponent(parca.slice(i + 1).trim()); } catch {}
    }
  }
  return sonuc;
}

function oturumAc(res, req, kullaniciId) {
  const token = crypto.randomBytes(32).toString('hex');
  // Veritabanına sadece özeti yazılır: veritabanı sızsa bile oturumlar ele geçirilemez
  db.prepare('INSERT INTO oturumlar (token, kullanici_id, bitis) VALUES (?, ?, ?)')
    .run(tokenOzeti(token), kullaniciId, Date.now() + OTURUM_SURESI);
  res.cookie('oturum', token, {
    httpOnly: true,              // JavaScript okuyamaz (XSS'e karşı)
    sameSite: 'strict',          // başka sitelerden gelen isteklerde gönderilmez
    secure: req.secure,          // HTTPS üzerindeyse sadece HTTPS'te gönderilir
    maxAge: OTURUM_SURESI,
    path: '/',
  });
}

// Cookie başlığından kullanıcıyı bul (hem HTTP hem Socket.io için)
function kullaniciBul(cerezBasligi) {
  const token = cerezleriOku(cerezBasligi).oturum;
  if (!token || token.length > 128) return null;
  const k = db.prepare(`
    SELECT k.id, k.ad, k.admin, k.renk, k.durum, k.eposta, k.eposta_dogrulandi, k.sifre_degismeli, o.token
    FROM oturumlar o JOIN kullanicilar k ON k.id = o.kullanici_id
    WHERE o.token = ? AND o.bitis > ?`).get(tokenOzeti(token), Date.now());
  if (!k) return null;
  return {
    id: k.id, ad: k.ad, admin: !!k.admin, renk: k.renk, token: k.token,
    eposta: k.eposta, sifreDegismeli: !!k.sifre_degismeli, asama: asama(k),
  };
}

function girisGerekli(req, res, next) {
  const k = kullaniciBul(req.headers.cookie);
  if (!k) return res.status(401).json({ hata: 'Giriş yapmalısın' });
  req.kullanici = k;
  next();
}
function aktifGerekli(req, res, next) {
  girisGerekli(req, res, () => {
    if (req.kullanici.asama !== 'aktif') return res.status(403).json({ hata: 'Hesabın henüz aktif değil', asama: req.kullanici.asama });
    next();
  });
}
function adminGerekli(req, res, next) {
  aktifGerekli(req, res, () => {
    if (!req.kullanici.admin) return res.status(403).json({ hata: 'Bu işlem için admin olmalısın' });
    next();
  });
}

// E-posta adresi gizlenerek gösterilir: em***@gm***.com
function epostaMaskele(e) {
  if (!e) return null;
  const [ad, alan] = e.split('@');
  const [alanAdi, ...uzanti] = alan.split('.');
  return `${ad.slice(0, 2)}***@${alanAdi.slice(0, 2)}***.${uzanti.join('.')}`;
}

// ---------- Rotalar ----------
function authRouter(olaylar) {
  const r = express.Router();
  r.use(express.json({ limit: '10kb' }));

  const ilkKurulum = () => !db.prepare('SELECT 1 FROM kullanicilar LIMIT 1').get();
  r.get('/ayarlar', (req, res) => res.set('Cache-Control', 'no-store').json({
    ad: uygulamaAdi(), surum: SURUM, eposta: EPOSTA_AKTIF,
    kayitAcik: ayarOku('kayit_acik') !== '0' || ilkKurulum(),
    kayitKoduGerekli: !!kayitKodu() && !ilkKurulum(),
  }));

  // ----- Kayıt -----
  r.post('/kayit', async (req, res) => {
    const ip = req.ip;
    const bekle = kilitliMi('ip:' + ip);
    if (bekle) return res.status(429).json({ hata: `Çok fazla deneme. ${bekle} sn sonra tekrar dene.` });
    const ilkKullanici = ilkKurulum();   // ilk kayıt olan admin olur, onay beklemez, kayıt kodu sorulmaz
    if (!ilkKullanici && ayarOku('kayit_acik') === '0') return res.status(403).json({ hata: 'Yeni kayıtlar şu an kapalı' });

    const ad = String(req.body.ad || '').trim();
    const sifre = String(req.body.sifre || '');
    const eposta = String(req.body.eposta || '').trim().toLowerCase();
    if (!AD_DESENI.test(ad)) return res.status(400).json({ hata: 'Kullanıcı adı 3–20 karakter olmalı (harf, rakam, _ . -)' });
    if (sifre.length < 8 || sifre.length > 100) return res.status(400).json({ hata: 'Şifre en az 8 karakter olmalı' });
    if (EPOSTA_AKTIF && !epostaGecerli(eposta)) return res.status(400).json({ hata: 'Geçerli bir e-posta adresi gir' });
    const kod = kayitKodu();
    if (!ilkKullanici && kod && String(req.body.kayitKodu || '').trim() !== kod) {
      hataKaydet('ip:' + ip);
      log('hesap', `Yanlış kayıt koduyla kayıt denemesi (${ad})`, { ip, seviye: 'uyari' });
      return res.status(403).json({ hata: 'Kayıt kodu yanlış' });
    }
    if (db.prepare('SELECT 1 FROM kullanicilar WHERE ad = ?').get(ad)) return res.status(409).json({ hata: 'Bu kullanıcı adı alınmış' });
    if (EPOSTA_AKTIF && db.prepare('SELECT 1 FROM kullanicilar WHERE eposta = ? COLLATE NOCASE').get(eposta)) {
      return res.status(409).json({ hata: 'Bu e-posta ile zaten bir hesap var. Şifreni unuttuysan "Şifremi unuttum"u kullan.' });
    }
    if (!ilkKullanici && db.prepare("SELECT COUNT(*) AS n FROM kullanicilar WHERE durum = 'bekliyor'").get().n >= MAKS_BEKLEYEN) {
      return res.status(503).json({ hata: 'Şu an çok fazla bekleyen başvuru var, daha sonra tekrar dene' });
    }
    if (!kayitSiniri(ip)) return res.status(429).json({ hata: 'Bu bağlantıdan çok fazla kayıt yapıldı, bir saat sonra tekrar dene' });

    const { hash, tuz } = await sifreHashle(sifre);
    const { lastInsertRowid } = db.prepare(`
      INSERT INTO kullanicilar (ad, sifre_hash, tuz, admin, renk, olusturma, durum, eposta, eposta_dogrulandi)
      VALUES (?, ?, ?, ?, '', ?, ?, ?, 0)`)
      .run(ad, hash, tuz, ilkKullanici ? 1 : 0, Date.now(), ilkKullanici ? 'aktif' : 'bekliyor', EPOSTA_AKTIF ? eposta : null);
    const id = Number(lastInsertRowid);
    log('hesap', ilkKullanici ? 'İlk hesap açıldı (admin)' : 'Yeni kayıt', { k: { id, ad }, ip });

    oturumAc(res, req, id);
    let epostaHata;
    if (EPOSTA_AKTIF) epostaHata = (await kodGonder({ id, ad, eposta }, 'eposta')).hata;
    else if (!ilkKullanici) olaylar.emit('yeni-basvuru', ad);   // e-posta kapalıysa doğrudan admin onayına düşer
    olaylar.emit('kullanicilar-degisti');
    res.json({ ok: true, asama: asama({ durum: ilkKullanici ? 'aktif' : 'bekliyor', eposta_dogrulandi: 0 }), epostaHata });
  });

  // ----- Giriş -----
  r.post('/giris', async (req, res) => {
    const ip = req.ip;
    const ad = String(req.body.ad || '').trim().slice(0, 120);
    const sifre = String(req.body.sifre || '').slice(0, 200);
    const hesapAnahtari = 'hesap:' + ad.toLowerCase();
    const bekle = kilitliMi('ip:' + ip) || kilitliMi(hesapAnahtari);
    if (bekle) return res.status(429).json({ hata: `Çok fazla hatalı deneme. ${bekle} sn sonra tekrar dene.` });

    // Kullanıcı adı veya e-postayla giriş
    const k = db.prepare('SELECT * FROM kullanicilar WHERE ad = ? OR (eposta IS NOT NULL AND eposta = ? COLLATE NOCASE)').get(ad, ad.toLowerCase());
    const dogru = await sifreDogrula(sifre, k ? k.tuz : SAHTE.tuz, k ? k.sifre_hash : SAHTE.hash);
    if (!k || !dogru) {
      const ipKilit = hataKaydet('ip:' + ip);
      const hesapKilit = k ? hataKaydet(hesapAnahtari, 10) : false;
      log('giris', `Hatalı giriş denemesi: "${ad}"${ipKilit ? ' · IP geçici olarak kilitlendi' : ''}${hesapKilit ? ' · hesap geçici olarak kilitlendi' : ''}`,
        { ip, seviye: ipKilit || hesapKilit ? 'uyari' : 'bilgi', k: k ? { id: k.id, ad: k.ad } : null });
      return res.status(401).json({ hata: 'Kullanıcı adı veya şifre yanlış' });   // hangisinin yanlış olduğunu söyleme
    }
    basariKaydet('ip:' + ip);
    basariKaydet(hesapAnahtari);
    if (k.durum === 'engelli') {
      log('giris', 'Engelli hesapla giriş denemesi', { k, ip, seviye: 'uyari' });
      return res.status(403).json({ hata: 'Bu hesap engellendi. Sunucu yöneticisiyle konuş.' });
    }

    db.prepare('UPDATE kullanicilar SET son_giris = ? WHERE id = ?').run(Date.now(), k.id);
    log('giris', 'Giriş yaptı', { k, ip });
    oturumAc(res, req, k.id);
    res.json({ ok: true, asama: asama(k) });
  });

  r.post('/cikis', girisGerekli, (req, res) => {
    log('giris', 'Çıkış yaptı', { k: req.kullanici, ip: req.ip });
    db.prepare('DELETE FROM oturumlar WHERE token = ?').run(req.kullanici.token);
    res.clearCookie('oturum', { path: '/' });
    olaylar.emit('oturum-kapandi', req.kullanici.id);
    res.json({ ok: true });
  });

  r.get('/ben', girisGerekli, (req, res) => {
    const { token, eposta, ...k } = req.kullanici;
    res.json({ ...k, eposta: k.asama === 'aktif' ? eposta : epostaMaskele(eposta), epostaVar: !!eposta });
  });

  // ----- E-posta doğrulama -----
  r.post('/eposta/gonder', girisGerekli, async (req, res) => {
    const k = req.kullanici;
    if (k.asama !== 'eposta') return res.status(400).json({ hata: 'E-posta zaten doğrulanmış' });
    if (!k.eposta) return res.status(400).json({ hata: 'Önce bir e-posta adresi gir' });
    const sonuc = await kodGonder(k, 'eposta');
    res.status(sonuc.hata ? 429 : 200).json(sonuc);
  });

  // Kayıtta yanlış yazılan ya da hiç girilmemiş (eski hesaplar) e-postayı değiştir
  r.post('/eposta/ayarla', girisGerekli, async (req, res) => {
    const k = req.kullanici;
    if (k.asama !== 'eposta') return res.status(400).json({ hata: 'E-posta zaten doğrulanmış' });
    const eposta = String(req.body.eposta || '').trim().toLowerCase();
    if (!epostaGecerli(eposta)) return res.status(400).json({ hata: 'Geçerli bir e-posta adresi gir' });
    if (db.prepare('SELECT 1 FROM kullanicilar WHERE eposta = ? COLLATE NOCASE AND id != ?').get(eposta, k.id)) {
      return res.status(409).json({ hata: 'Bu e-posta başka bir hesapta kayıtlı' });
    }
    db.prepare('UPDATE kullanicilar SET eposta = ? WHERE id = ?').run(eposta, k.id);
    const sonuc = await kodGonder({ ...k, eposta }, 'eposta');
    res.status(sonuc.hata ? 429 : 200).json({ ...sonuc, eposta: epostaMaskele(eposta) });
  });

  r.post('/eposta/dogrula', girisGerekli, (req, res) => {
    const k = req.kullanici;
    if (k.asama !== 'eposta') return res.json({ ok: true, asama: k.asama });
    const sonuc = kodKontrol(k.id, 'eposta', req.body.kod);
    if (sonuc.hata) return res.status(400).json(sonuc);
    db.prepare('UPDATE kullanicilar SET eposta_dogrulandi = 1 WHERE id = ?').run(k.id);
    log('hesap', 'E-postasını doğruladı', { k, ip: req.ip });
    const satir = db.prepare('SELECT * FROM kullanicilar WHERE id = ?').get(k.id);
    const yeniAsama = asama(satir);
    if (yeniAsama === 'onay') olaylar.emit('yeni-basvuru', k.ad);   // admin'lere ancak e-posta doğrulanınca haber ver
    olaylar.emit('kullanicilar-degisti');
    res.json({ ok: true, asama: yeniAsama });
  });

  // ----- Şifremi unuttum -----
  // Hesabın olup olmadığını belli etmemek için her durumda aynı yanıt verilir.
  r.post('/sifre-unuttum', async (req, res) => {
    if (!EPOSTA_AKTIF) return res.status(400).json({ hata: 'E-posta ayarlı değil. Şifreni admin sıfırlayabilir.' });
    if (!unuttumSiniri(req.ip)) return res.status(429).json({ hata: 'Çok fazla istek, bir saat sonra tekrar dene' });
    const eposta = String(req.body.eposta || '').trim().toLowerCase();
    const k = db.prepare("SELECT * FROM kullanicilar WHERE eposta = ? COLLATE NOCASE AND eposta_dogrulandi = 1 AND durum != 'engelli'").get(eposta);
    if (k) { await kodGonder(k, 'sifre'); log('hesap', 'Şifre sıfırlama kodu istedi', { k, ip: req.ip }); }
    res.json({ ok: true });
  });

  r.post('/sifre-sifirla', async (req, res) => {
    const ip = req.ip;
    const bekle = kilitliMi('ip:' + ip);
    if (bekle) return res.status(429).json({ hata: `Çok fazla hatalı deneme. ${bekle} sn sonra tekrar dene.` });
    const eposta = String(req.body.eposta || '').trim().toLowerCase();
    const yeni = String(req.body.yeni || '');
    if (yeni.length < 8 || yeni.length > 100) return res.status(400).json({ hata: 'Yeni şifre en az 8 karakter olmalı' });
    const k = db.prepare('SELECT * FROM kullanicilar WHERE eposta = ? COLLATE NOCASE AND eposta_dogrulandi = 1').get(eposta);
    const sonuc = k ? kodKontrol(k.id, 'sifre', req.body.kod) : { hata: 'Kod yanlış ya da süresi dolmuş' };
    if (sonuc.hata) { hataKaydet('ip:' + ip); return res.status(400).json(sonuc); }

    const { hash, tuz } = await sifreHashle(yeni);
    db.prepare('UPDATE kullanicilar SET sifre_hash = ?, tuz = ?, sifre_degismeli = 0 WHERE id = ?').run(hash, tuz, k.id);
    db.prepare('DELETE FROM oturumlar WHERE kullanici_id = ?').run(k.id);       // tüm cihazlardan çıkış
    log('hesap', 'Şifresini e-posta koduyla sıfırladı', { k, ip });
    olaylar.emit('kullanici-kapat', { id: k.id, sebep: 'Şifren değiştirildi, yeniden giriş yap.' });
    res.json({ ok: true, ad: k.ad });
  });

  // ----- Diğer -----
  r.get('/ice', aktifGerekli, async (req, res) => {
    res.set('Cache-Control', 'no-store').json({ iceServers: await iceSunuculari(req.kullanici.id) });
  });

  r.post('/sifre', girisGerekli, async (req, res) => {
    const eski = String(req.body.eski || '');
    const yeni = String(req.body.yeni || '');
    if (yeni.length < 8 || yeni.length > 100) return res.status(400).json({ hata: 'Yeni şifre en az 8 karakter olmalı' });
    if (yeni === eski) return res.status(400).json({ hata: 'Yeni şifre eskisiyle aynı olamaz' });
    const k = db.prepare('SELECT sifre_hash, tuz FROM kullanicilar WHERE id = ?').get(req.kullanici.id);
    if (!(await sifreDogrula(eski, k.tuz, k.sifre_hash))) {
      log('hesap', 'Şifre değiştirme: mevcut şifre yanlış girildi', { k: req.kullanici, ip: req.ip, seviye: 'uyari' });
      return res.status(401).json({ hata: 'Mevcut şifre yanlış' });
    }

    const { hash, tuz } = await sifreHashle(yeni);
    db.prepare('UPDATE kullanicilar SET sifre_hash = ?, tuz = ?, sifre_degismeli = 0 WHERE id = ?').run(hash, tuz, req.kullanici.id);
    // Bu cihaz dışındaki tüm oturumları kapat
    db.prepare('DELETE FROM oturumlar WHERE kullanici_id = ? AND token != ?').run(req.kullanici.id, req.kullanici.token);
    log('hesap', 'Şifresini değiştirdi', { k: req.kullanici, ip: req.ip });
    res.json({ ok: true });
  });

  return r;
}

module.exports = { authRouter, kullaniciBul, adminGerekli, sifreHashle, asama };
