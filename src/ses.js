// Gerçek zamanlı kısım: çevrimiçi durum, odalar, WebRTC sinyalleri, yazılı mesajlar
const db = require('./db');
const { kullaniciBul } = require('./auth');
const { log } = require('./log');
const { uygulamaAdi, ayarOku, ayarYaz } = require('./ayarlar');
const { cevrimici, SURUM } = require('./canli');
const M = require('./mesajlar');

const bekleyenSayisi = () => db.prepare("SELECT COUNT(*) AS n FROM kullanicilar WHERE durum = 'bekliyor' AND (eposta_dogrulandi = 1 OR eposta IS NULL)").get().n;

const ODA_ADI_DESENI = /^.{1,32}$/u;
const TABELA_MAKS = 40;

// Sağ sütundaki süsler: klima ve tabela. Herkes görür, sadece admin değiştirir.
const dekor = () => ({ klima: ayarOku('klima_acik') === '1', tabela: ayarOku('tabela_metni') });
const MAKS_ODA = 50;

// Basit jeton kovası: kapasite kadar ani istek, sonra saniyede `hiz` kadar
function kova(kapasite, hiz) {
  let jeton = kapasite, son = Date.now();
  return () => {
    const simdi = Date.now();
    jeton = Math.min(kapasite, jeton + ((simdi - son) / 1000) * hiz);
    son = simdi;
    if (jeton < 1) return false;
    jeton--;
    return true;
  };
}

function sesKur(io, olaylar) {
  // ---------- Yardımcılar ----------
  const odaGetir = (id) => db.prepare('SELECT * FROM odalar WHERE id = ?').get(id);
  const odaUyeleri = (odaId) => [...cevrimici.entries()].filter(([, d]) => d.odaId === odaId);
  const yetkiliMi = (k, oda) => k.admin || oda.olusturan_id === k.id;
  const soketi = (kullaniciId) => { const d = cevrimici.get(kullaniciId); return d ? io.sockets.sockets.get(d.socketId) : null; };
  const kullaniciyaGonder = (kullaniciId, olay, veri) => soketi(kullaniciId)?.emit(olay, veri);

  // Herkese güncel tabloyu gönder (küçük ölçek için en basit ve en sağlam yol)
  function durumYayinla() {
    const kullanicilar = db.prepare("SELECT id, ad, admin, renk FROM kullanicilar WHERE durum = 'aktif' ORDER BY ad COLLATE NOCASE").all()
      .map((k) => {
        const d = cevrimici.get(k.id);
        return {
          id: k.id, ad: k.ad, admin: !!k.admin, renk: k.renk,
          cevrimici: !!d,
          socketId: d ? d.socketId : null,
          odaId: d ? d.odaId : null,
          susturuldu: d ? d.susturuldu : false,
          sagir: d ? d.sagir : false,
        };
      });
    const odalar = db.prepare('SELECT id, ad, olusturan_id, kilitli, kapasite FROM odalar ORDER BY olusturma').all()
      .map((o) => ({ ...o, kilitli: !!o.kilitli }));
    io.emit('durum', { kullanicilar, odalar });
  }

  // Kullanıcıyı bulunduğu odadan çıkar; sebep verilirse ona bildirilir
  function odadanCikar(kullaniciId, sebep) {
    const d = cevrimici.get(kullaniciId);
    if (!d || d.odaId == null) return;
    const odaAdi = 'oda:' + d.odaId;
    const s = io.sockets.sockets.get(d.socketId);   // bağlantı koptuysa artık bulunamaz
    if (s) {
      s.leave(odaAdi);
      if (sebep) s.emit('odadan-cikarildin', sebep);
    }
    io.to(odaAdi).emit('peer:gitti', d.socketId);
    d.odaId = null;
  }

  // Çevrimiçi adminlere bildirim
  function adminlereBildir(olay, veri) {
    for (const d of cevrimici.values()) {
      const s = io.sockets.sockets.get(d.socketId);
      if (s?.data.k.admin) s.emit(olay, veri);
    }
  }
  const bekleyenleriBildir = () => adminlereBildir('bekleyen-sayisi', bekleyenSayisi());

  // Bir kullanıcının bağlantısını sebep göstererek kapat
  function baglantiKapat(kullaniciId, olay, sebep) {
    const s = soketi(kullaniciId);
    if (!s) return;
    s.emit(olay, sebep);
    s.disconnect(true);
  }

  // HTTP tarafından gelen olaylar
  olaylar.on('kullanicilar-degisti', () => { durumYayinla(); bekleyenleriBildir(); });
  olaylar.on('yeni-basvuru', (ad) => { adminlereBildir('yeni-basvuru', ad); bekleyenleriBildir(); });
  olaylar.on('oturum-kapandi', (kullaniciId) => baglantiKapat(kullaniciId, 'oturum-sonlandi', null));
  olaylar.on('kullanici-kapat', ({ id, sebep }) => baglantiKapat(id, 'oturum-sonlandi', sebep));
  olaylar.on('yeniden-yukle', (id) => baglantiKapat(id, 'yeniden-yukle', null));
  olaylar.on('ayarlar-degisti', () => io.emit('uygulama', { ad: uygulamaAdi(), surum: SURUM }));

  // ---------- Bağlantı doğrulama ----------
  io.use((socket, next) => {
    const k = kullaniciBul(socket.handshake.headers.cookie);
    if (!k) return next(new Error('yetkisiz'));
    if (k.asama !== 'aktif') return next(new Error('aktif-degil'));
    socket.data.k = k;
    next();
  });

  io.on('connection', (socket) => {
    const k = socket.data.k;
    const ip = socket.handshake.address;

    // ----- Hız sınırı: kötü niyetli ya da bozuk bir istemci sunucuyu yormasın -----
    const genelKova = kova(60, 20);
    const sinyalKova = kova(400, 100);     // WebRTC bağlantısı kurulurken kısa süreli çok sinyal gider
    const mesajKova = kova(5, 1);          // en fazla 5 ani mesaj, sonra saniyede 1
    let ihlal = 0;
    socket.use(([olay], next) => {
      if ((olay === 'signal' ? sinyalKova : genelKova)()) return next();
      if (++ihlal === 200) {
        log('sistem', 'Çok fazla istek gönderdiği için bağlantısı kesildi', { k, ip, seviye: 'uyari' });
        socket.disconnect(true);
      }
      next(new Error('hiz-siniri'));
    });
    socket.on('error', () => {});   // hız sınırı hataları sessizce yutulur

    // Aynı kullanıcı başka sekmede/cihazda açıksa eskisini kapat
    const eski = cevrimici.get(k.id);
    if (eski) {
      odadanCikar(k.id);
      const eskiSoket = io.sockets.sockets.get(eski.socketId);
      eskiSoket?.emit('baska-yerde');
      eskiSoket?.disconnect(true);
    }
    cevrimici.set(k.id, { socketId: socket.id, odaId: null, susturuldu: false, sagir: false });
    socket.emit('ben', { id: k.id, ad: k.ad, admin: k.admin, renk: k.renk, socketId: socket.id, surum: SURUM, uygulama: uygulamaAdi() });
    socket.emit('dekor', dekor());
    socket.emit('okunmamis', M.okunmamislar(k.id));
    socket.emit('dm-listesi', M.dmListesi(k.id));
    durumYayinla();
    if (k.admin) socket.emit('bekleyen-sayisi', bekleyenSayisi());

    // ----- Oda oluştur -----
    socket.on('oda:olustur', ({ ad, kapasite } = {}, cb = () => {}) => {
      ad = String(ad || '').trim().replace(/\s+/g, ' ');
      kapasite = Math.min(10, Math.max(2, parseInt(kapasite, 10) || 6));
      if (!ODA_ADI_DESENI.test(ad)) return cb({ hata: 'Oda adı 1–32 karakter olmalı' });
      if (db.prepare('SELECT COUNT(*) AS n FROM odalar').get().n >= MAKS_ODA) return cb({ hata: 'Oda sınırına ulaşıldı' });
      try {
        db.prepare('INSERT INTO odalar (ad, olusturan_id, kapasite, olusturma) VALUES (?, ?, ?, ?)')
          .run(ad, k.id, kapasite, Date.now());
      } catch (e) {
        if (String(e.message).includes('UNIQUE')) return cb({ hata: 'Bu isimde bir oda zaten var' });
        throw e;
      }
      log('oda', `Oda oluşturdu: ${ad} (${kapasite} kişilik)`, { k });
      cb({ ok: true });
      durumYayinla();
    });

    // ----- Oda sil -----
    socket.on('oda:sil', (odaId, cb = () => {}) => {
      const oda = odaGetir(odaId);
      if (!oda) return cb({ hata: 'Oda bulunamadı' });
      if (!yetkiliMi(k, oda)) return cb({ hata: 'Bu odayı sadece açan kişi veya admin silebilir' });
      for (const [uid] of odaUyeleri(oda.id)) odadanCikar(uid, `"${oda.ad}" odası silindi`);
      db.prepare('DELETE FROM odalar WHERE id = ?').run(oda.id);
      M.odaMesajlariniSil(oda.id);
      log('oda', `Odayı sildi: ${oda.ad}`, { k });
      cb({ ok: true });
      durumYayinla();
    });

    // ----- Oda kilitle / aç -----
    socket.on('oda:kilit', (odaId, cb = () => {}) => {
      const oda = odaGetir(odaId);
      if (!oda) return cb({ hata: 'Oda bulunamadı' });
      if (!yetkiliMi(k, oda)) return cb({ hata: 'Bu odayı sadece açan kişi veya admin kilitleyebilir' });
      db.prepare('UPDATE odalar SET kilitli = ? WHERE id = ?').run(oda.kilitli ? 0 : 1, oda.id);
      log('oda', `Odayı ${oda.kilitli ? 'açtı' : 'kilitledi'}: ${oda.ad}`, { k });
      cb({ ok: true });
      durumYayinla();
    });

    // ----- Odaya katıl -----
    socket.on('oda:katil', (odaId, cb = () => {}) => {
      const oda = odaGetir(odaId);
      const ben = cevrimici.get(k.id);
      if (!oda) return cb({ hata: 'Oda bulunamadı' });
      if (ben.odaId === oda.id) return cb({ hata: 'Zaten bu odadasın' });
      if (oda.kilitli && !yetkiliMi(k, oda)) return cb({ hata: 'Oda kilitli 🔒' });
      const uyeler = odaUyeleri(oda.id);
      if (uyeler.length >= oda.kapasite) return cb({ hata: `Oda dolu (${oda.kapasite}/${oda.kapasite})` });

      odadanCikar(k.id);
      socket.join('oda:' + oda.id);
      ben.odaId = oda.id;
      log('ses', `Ses kanalına katıldı: ${oda.ad}`, { k });

      // Yeni gelen, odadaki herkese bağlantı teklifi (offer) gönderecek
      cb({ ok: true, odaId: oda.id, peers: uyeler.map(([uid, d]) => ({ socketId: d.socketId, kullaniciId: uid })) });
      durumYayinla();
    });

    socket.on('oda:ayril', () => {
      const d = cevrimici.get(k.id);
      if (d?.odaId != null) log('ses', `Ses kanalından ayrıldı: ${odaGetir(d.odaId)?.ad ?? '?'}`, { k });
      odadanCikar(k.id);
      durumYayinla();
    });

    // ----- Mikrofon / kulaklık durumu -----
    socket.on('ses:durum', ({ susturuldu, sagir } = {}) => {
      const d = cevrimici.get(k.id);
      if (!d) return;
      d.susturuldu = !!susturuldu;
      d.sagir = !!sagir;
      durumYayinla();
    });

    // ----- WebRTC sinyali: sadece aynı odadaki kişiye iletilir -----
    socket.on('signal', ({ hedef, veri } = {}) => {
      const ben = cevrimici.get(k.id);
      if (!ben || ben.odaId == null || typeof hedef !== 'string') return;
      const hedefSoket = io.sockets.sockets.get(hedef);
      if (!hedefSoket) return;
      const hedefDurum = cevrimici.get(hedefSoket.data.k.id);
      if (!hedefDurum || hedefDurum.odaId !== ben.odaId) return;
      hedefSoket.emit('signal', { kaynak: socket.id, veri });
    });

    // ----- Admin: birini kanaldan at -----
    socket.on('admin:at', (kullaniciId, cb = () => {}) => {
      if (!k.admin) return cb({ hata: 'Yetkin yok' });
      if (kullaniciId === k.id) return cb({ hata: 'Kendini atamazsın' });
      const hedefAd = db.prepare('SELECT ad FROM kullanicilar WHERE id = ?').get(kullaniciId)?.ad ?? '?';
      odadanCikar(kullaniciId, `${k.ad} seni kanaldan çıkardı`);
      log('admin', `${hedefAd} adlı kullanıcıyı ses kanalından çıkardı`, { k });
      cb({ ok: true });
      durumYayinla();
    });

    // ======================= Klima ve tabela (sadece admin) =======================
    socket.on('dekor:klima', (acik, cb = () => {}) => {
      if (!k.admin) return cb({ hata: 'Klimayı sadece admin açıp kapatabilir' });
      ayarYaz('klima_acik', acik ? '1' : '0');
      log('admin', `Klimayı ${acik ? 'açtı' : 'kapattı'}`, { k });
      io.emit('dekor', { ...dekor(), kim: k.ad });
      cb({ ok: true });
    });

    socket.on('dekor:tabela', (metin, cb = () => {}) => {
      if (!k.admin) return cb({ hata: 'Tabelayı sadece admin değiştirebilir' });
      metin = M.metinTemizle(metin).replace(/\n{2,}/g, '\n');
      if (metin.length > TABELA_MAKS) return cb({ hata: `Tabela yazısı en fazla ${TABELA_MAKS} karakter olabilir` });
      if (metin.split('\n').length > 3) return cb({ hata: 'Tabela en fazla 3 satır olabilir' });
      ayarYaz('tabela_metni', metin);
      log('admin', metin ? `Tabela yazısını değiştirdi: "${metin.replace(/\n/g, ' / ')}"` : 'Tabelayı kaldırdı', { k });
      io.emit('dekor', dekor());
      cb({ ok: true });
    });

    // ======================= Yazılı mesajlar =======================
    socket.on('mesaj:gecmis', ({ kanal, onceId } = {}, cb = () => {}) => {
      if (!M.erisim(k, kanal)) return cb({ hata: 'Bu sohbete erişimin yok' });
      cb({ ok: true, ...M.gecmis(kanal, Number(onceId) || 0) });
    });

    socket.on('mesaj:gonder', ({ kanal, metin } = {}, cb = () => {}) => {
      if (!mesajKova()) return cb({ hata: 'Çok hızlı yazıyorsun, biraz yavaşla' });
      metin = M.metinTemizle(metin);
      if (!metin) return cb({ hata: 'Boş mesaj gönderilemez' });
      if (metin.length > M.MAKS_UZUNLUK) return cb({ hata: `Mesaj en fazla ${M.MAKS_UZUNLUK} karakter olabilir` });
      const c = M.erisim(k, kanal);
      if (!c) return cb({ hata: 'Bu sohbete erişimin yok' });
      if (c.tur === 'dm') {
        if (c.diger === k.id) return cb({ hata: 'Kendine mesaj gönderemezsin' });
        const diger = db.prepare('SELECT durum FROM kullanicilar WHERE id = ?').get(c.diger);
        if (diger?.durum !== 'aktif') return cb({ hata: 'Bu kişiye şu an mesaj gönderilemiyor' });
      }
      const m = M.mesajEkle(kanal, k, metin);
      M.okunduIsaretle(k.id, kanal, m.id);
      if (c.tur === 'oda') io.emit('mesaj', m);
      else { kullaniciyaGonder(c.a, 'mesaj', m); kullaniciyaGonder(c.b, 'mesaj', m); }
      cb({ ok: true, mesaj: m });
    });

    socket.on('mesaj:okundu', ({ kanal, id } = {}) => {
      id = Number(id);
      if (Number.isInteger(id) && id > 0 && M.erisim(k, kanal)) M.okunduIsaretle(k.id, kanal, id);
    });

    // "yazıyor…" göstergesi: sadece o sohbete bakanlara anlamlı, sunucuda hiçbir şey saklanmaz
    socket.on('mesaj:yaziyor', (kanal) => {
      const c = M.erisim(k, kanal);
      if (!c) return;
      if (c.tur === 'oda') socket.broadcast.emit('yaziyor', { kanal, id: k.id });
      else kullaniciyaGonder(c.diger, 'yaziyor', { kanal, id: k.id });
    });

    socket.on('disconnect', () => {
      const d = cevrimici.get(k.id);
      if (d && d.socketId === socket.id) {
        if (d.odaId != null) log('ses', `Ses kanalından çıktı (bağlantı kapandı): ${odaGetir(d.odaId)?.ad ?? '?'}`, { k });
        odadanCikar(k.id);
        cevrimici.delete(k.id);
        durumYayinla();
      }
    });
  });
}

module.exports = { sesKur };
