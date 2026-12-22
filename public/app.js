'use strict';

// ======================================================================
//  Yardımcılar
// ======================================================================
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mobil = () => matchMedia('(max-width: 700px)').matches;

// Sunucu TURN ayarlıysa /api/ice geçici TURN şifresiyle birlikte döner
let ICE = { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] };
async function iceYenile() {
  try { const r = await fetch('/api/ice'); if (r.ok) ICE = await r.json(); } catch {}
}
// Sunucuda ses aktarma (TURN) var mı? "IP adresimi gizle" ancak onunla çalışır
const turnVar = () => (ICE.iceServers || []).some((s) => [].concat(s.urls || []).some((u) => /^turns?:/i.test(u)));

const ayar = {
  oku(k, v) { try { const x = localStorage.getItem('ss_' + k); return x == null ? v : JSON.parse(x); } catch { return v; } },
  yaz(k, v) { try { localStorage.setItem('ss_' + k, JSON.stringify(v)); } catch {} },
};

// Feather tarzı ikonlar (SVG)
const YOL = {
  mik: '<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/>',
  mikKapali: '<line x1="1" y1="1" x2="23" y2="23"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"/><path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/>',
  kulaklik: '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>',
  kulaklikKapali: '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/><line x1="2" y1="2" x2="22" y2="22"/>',
  ayar: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  kapat: '<path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"/><line x1="23" y1="1" x2="1" y2="23"/>',
  hoparlor: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/>',
  kilit: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  kilitAcik: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
  anahtar: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="M21 2l-9.6 9.6"/><path d="M15.5 7.5l3 3L22 7l-3-3"/>',
  kalkan: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  engel: '<circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>',
  kullanicilar: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  cop: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  arti: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  mesaj: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  gonder: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
  geri: '<polyline points="15 18 9 12 15 6"/>',
  diyez: '<line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/>',
  indir: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  veritabani: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
  cikis: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  panel: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  sohbetGizle: '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="15" x2="21" y2="15"/>',
};
const ikon = (ad, b = 20) =>
  `<svg width="${b}" height="${b}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${YOL[ad]}</svg>`;

// Bağlantı kalitesi çubukları: seviye 3 iyi, 2 orta, 1 zayıf, null bilinmiyor
function sinyal(seviye, b = 14) {
  const renk = seviye == null ? 'var(--yazi-soluk)' : seviye >= 3 ? 'var(--yesil)' : seviye === 2 ? 'var(--sari)' : 'var(--kirmizi)';
  const cubuk = [0, 1, 2].map((i) => {
    const dolu = seviye != null && i < seviye;
    return `<rect x="${1 + i * 6}" y="${11 - i * 5}" width="4" height="${5 + i * 5}" rx="1" fill="${dolu ? renk : 'currentColor'}" opacity="${dolu ? 1 : 0.25}"/>`;
  }).join('');
  return `<svg class="sinyal" width="${b}" height="${b}" viewBox="0 0 18 16">${cubuk}</svg>`;
}

const dmKanali = (a, b) => `d:${Math.min(a, b)}-${Math.max(a, b)}`;
const odaKanali = (id) => 'o:' + id;

// ======================================================================
//  Durum
// ======================================================================
// Eski "gürültü engelleme açık/kapalı" ayarını yeni seçeneğe çevir
const eskiGurultu = ayar.oku('gurultu', true);
const S = {
  ben: null,
  uygulama: 'Palantíri',
  surum: null,
  durum: { kullanicilar: [], odalar: [] },
  odaId: null,
  kopanOda: null,                   // bağlantı koparken bulunduğumuz oda (geri bağlanınca yeniden katıl)
  baglaniyor: false,
  yerelAkis: null,
  yerelAnaliz: null,
  ekranKilidi: null,                // telefonda ekran kararmasın
  peers: new Map(),                 // socketId -> { pc, kullaniciId, ses, analiz, kuyruk, ping, istat }
  konusanlar: new Set(),            // kullaniciId
  sonKonusma: new Map(),            // kullaniciId -> zaman (kısa sessizliklerde halka sönmesin)
  ctx: null,
  susturuldu: ayar.oku('susturuldu', false),
  sagir: ayar.oku('sagir', false),
  mikrofonId: ayar.oku('mikrofonId', ''),
  cikisId: ayar.oku('cikisId', ''),
  gurultuModu: ayar.oku('gurultuModu', eskiGurultu ? 'tarayici' : 'kapali'),   // kapali | tarayici | rnnoise
  efektler: ayar.oku('efektler', true),
  ipGizle: ayar.oku('ipGizle', false),         // sesi her zaman TURN üzerinden geçir, IP'ni kimse görmesin
  seviyeler: ayar.oku('seviyeler', {}),          // kullaniciId -> 0..100
  yerelSustur: new Set(ayar.oku('yerelSustur', [])),
  // Mesajlaşma
  gorunum: null,                    // açık sohbet: 'o:3' ya da 'd:1-4'
  sohbetler: new Map(),             // kanal -> { mesajlar, dahaVar, yuklendi, yukleniyor, yeniSinir }
  okunmamis: {},                    // kanal -> sayı
  dmler: [],                        // [{ kanal, diger, ad, zaman }]
  taslaklar: new Map(),             // kanal -> yazılıp gönderilmemiş metin
  yaziyor: new Map(),               // kanal -> Map(kullaniciId -> zaman)
  sohbetGizli: ayar.oku('sohbetGizli', false),
  dekor: { klima: false, tabela: '' },        // sağ sütundaki klima ve tabela (herkeste aynı)
  bekleyen: 0,
};

const kullanici = (id) => S.durum.kullanicilar.find((k) => k.id === id);
const oda = (id) => S.durum.odalar.find((o) => o.id === id);
const odadakiler = (odaId) => S.durum.kullanicilar.filter((k) => k.cevrimici && k.odaId === odaId);

function uygulamaAdiUygula(ad) {
  if (!ad) return;
  S.uygulama = ad;
  if ($('uygAd')) {
    $('uygAd').textContent = ad;
    // Başlık büyük harfle yazılır: Türkçe harf içeren adlarda Türkçe kural (i → İ), diğerlerinde genel kural
    $('uygAd').lang = /[çğıöşüÇĞİÖŞÜ]/.test(ad) ? 'tr' : 'en';
  }
  basligiGuncelle();
}

// Sekme başlığı: okunmamış mesaj sayısı + uygulama adı
function basligiGuncelle() {
  const toplam = Object.values(S.okunmamis).reduce((a, b) => a + b, 0);
  document.title = (toplam ? `(${toplam > 99 ? '99+' : toplam}) ` : '') + S.uygulama;
}

// ======================================================================
//  Sunucu bağlantısı
// ======================================================================
const socket = io({ autoConnect: false });

fetch('/api/ayarlar').then((r) => r.json()).then((a) => uygulamaAdiUygula(a.ad)).catch(() => {});
fetch('/api/ben').then((r) => {
  if (r.status === 401) { location.replace('/giris.html'); return null; }
  return r.json();
}).then(async (k) => {
  if (!k) return;
  if (k.asama !== 'aktif') { location.replace('/giris.html'); return; }
  S.ben = k;
  if (k.sifreDegismeli) await zorunluSifreDegistir();
  socket.connect();
});

socket.on('connect_error', (e) => {
  if (e.message === 'yetkisiz' || e.message === 'aktif-degil') location.replace('/giris.html');
});

function tamEkranUyari(baslik, yazi, dugme, eylem) {
  $('katman').innerHTML = `<div class="tam-ekran-uyari"><h2>${esc(baslik)}</h2>
    <p style="color:var(--yazi-soluk)">${esc(yazi)}</p>
    <button class="btn" data-eylem="${eylem}">${esc(dugme)}</button></div>`;
}

// Oturum sunucu tarafından kapatıldı (engellendi, silindi, şifre sıfırlandı, başka yerden çıkış)
socket.on('oturum-sonlandi', (sebep) => {
  sesiKapat();
  if (!sebep) { location.replace('/giris.html'); return; }
  tamEkranUyari('Oturum kapandı', sebep, 'Giriş sayfasına git', 'giris');
});
socket.on('yeniden-yukle', () => location.reload());

// Admin: onay bekleyen başvurular
socket.on('bekleyen-sayisi', (n) => { S.bekleyen = n; yonetimRozetiCiz(); });
socket.on('yeni-basvuru', (ad) => { efekt('gelen'); bildir(`${ad} katılmak istiyor, onayını bekliyor`, 'basari'); });
socket.on('uygulama', (u) => {
  uygulamaAdiUygula(u.ad);
  if (S.surum && u.surum && u.surum !== S.surum) guncellemeyeGec();
});

socket.on('ben', (b) => {
  const ilk = !S.surum;
  // Sunucu yeni sürüme geçtiyse sayfayı yenile (bağlantı koparken bulunduğumuz odaya geri dönmeyi teklif ederiz)
  if (S.surum && b.surum && b.surum !== S.surum) { guncellemeyeGec(); return; }
  S.surum = b.surum;
  S.ben = { ...S.ben, ...b };
  uygulamaAdiUygula(b.uygulama);
  sesDurumuGonder();
  if (ilk) guncellemeSonrasi();
  // Kısa bir kopmadan sonra aynı odaya otomatik geri dön
  if (!ilk && S.kopanOda != null) {
    const o = S.kopanOda;
    S.kopanOda = null;
    if (oda(o)) setTimeout(() => odayaKatil(o), 300);
  }
});

function guncellemeyeGec() {
  try {
    sessionStorage.setItem('ss_guncelleme', JSON.stringify({ oda: S.kopanOda ?? S.odaId, onceki: S.surum }));
    const t = $('mesajYaz')?.value;
    if (t && S.gorunum) sessionStorage.setItem('ss_taslak', JSON.stringify([S.gorunum, t]));
  } catch {}
  location.reload();
}

function guncellemeSonrasi() {
  let g = null, taslak = null;
  try {
    g = JSON.parse(sessionStorage.getItem('ss_guncelleme') || 'null');
    taslak = JSON.parse(sessionStorage.getItem('ss_taslak') || 'null');
    sessionStorage.removeItem('ss_guncelleme');
    sessionStorage.removeItem('ss_taslak');
  } catch {}
  if (taslak) S.taslaklar.set(taslak[0], taslak[1]);
  if (!g) return;
  if (g.oda != null) {
    duyuru(`Uygulama ${S.surum} sürümüne güncellendi. Güncelleme sırasında sesli sohbetten düştün.`, 'Odaya geri dön', () => odayaKatil(g.oda));
  } else {
    bildir(`Uygulama ${S.surum} sürümüne güncellendi`, 'basari');
  }
}

socket.on('durum', (d) => {
  const onceki = S.durum;
  S.durum = d;
  for (const [sid, p] of S.peers) {
    const k = d.kullanicilar.find((x) => x.socketId === sid);
    if (p.kullaniciId == null) p.kullaniciId = k?.id ?? null;
    if (!k || k.odaId !== S.odaId) peerKapat(sid);   // yedek temizlik: odada olmayanla bağlantı kalmasın
  }
  gelenGidenSesi(onceki, d);
  // Açık olan oda silindiyse başka bir sohbete geç
  if (!S.gorunum || (S.gorunum.startsWith('o:') && !oda(+S.gorunum.slice(2)))) {
    const kayitli = ayar.oku('gorunum', null);
    const gecerli = kayitli && (kayitli.startsWith('d:') || oda(+kayitli.slice(2)));
    const hedef = gecerli ? kayitli : d.odalar[0] ? odaKanali(d.odalar[0].id) : null;
    if (hedef) gorunumAc(hedef, { mobilAc: false });
    else { S.gorunum = null; ortaKur(); }
  }
  ciz();
});
socket.on('connect', () => ciz());
socket.on('disconnect', (sebep) => {
  if (S.odaId != null) {
    // Sunucu yeniden başlıyorsa ya da internet koptuysa: geri bağlanınca aynı odaya dön
    if (sebep === 'transport close' || sebep === 'transport error' || sebep === 'ping timeout') S.kopanOda = S.odaId;
    sesiKapat();
  }
  ciz();
  if (sebep !== 'io server disconnect') bildir('Sunucu bağlantısı koptu, yeniden bağlanılıyor…', 'hata');
});
socket.on('baska-yerde', () => {
  sesiKapat();
  tamEkranUyari('Hesabın başka bir yerde açıldı', 'Aynı hesap aynı anda tek bir sekmede/cihazda kullanılabilir.', 'Burada devam et', 'yenile');
});
socket.on('odadan-cikarildin', (sebep) => { sesiKapat(); efekt('ayril'); bildir(sebep, 'hata'); ciz(); });
socket.on('peer:gitti', (sid) => { peerKapat(sid); ciz(); });

socket.on('signal', ({ kaynak, veri }) => {
  let p = S.peers.get(kaynak);
  if (!p) {
    // Yalnızca yeni gelenin "offer"ı yeni bağlantı başlatır
    if (!veri?.sdp || veri.sdp.type !== 'offer' || S.odaId == null || !S.yerelAkis) return;
    p = peerOlustur(kaynak, S.durum.kullanicilar.find((k) => k.socketId === kaynak)?.id ?? null, false);
  }
  // Sinyalleri sırayla işle: ICE adayı, uzak açıklama ayarlanmadan işlenmesin
  p.kuyruk = p.kuyruk.then(() => sinyalIsle(p, kaynak, veri)).catch((e) => console.warn('sinyal', e));
});

function sesDurumuGonder() {
  if (socket.connected) socket.emit('ses:durum', { susturuldu: S.susturuldu, sagir: S.sagir });
}

// ======================================================================
//  Ses: mikrofon (isteğe bağlı RNNoise), WebRTC bağlantıları
// ======================================================================
function ctxAl() {
  if (!S.ctx) S.ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (S.ctx.state === 'suspended') S.ctx.resume();
  return S.ctx;
}

function analizOlustur(akis) {
  const a = ctxAl().createAnalyser();
  a.fftSize = 512;
  ctxAl().createMediaStreamSource(akis).connect(a);
  return a;
}

function mikHatasi(e) {
  if (!window.isSecureContext) return 'Mikrofon için sayfanın HTTPS (veya localhost) üzerinden açılması gerekir';
  if (e.name === 'NotAllowedError') return 'Mikrofon izni reddedildi. Adres çubuğundaki kilit simgesinden izin ver.';
  if (e.name === 'NotFoundError') return 'Mikrofon bulunamadı';
  if (e.name === 'NotReadableError') return 'Mikrofon başka bir uygulama tarafından kullanılıyor olabilir';
  return 'Mikrofona erişilemedi: ' + e.message;
}

// RNNoise: yapay zekâ tabanlı gürültü engelleme. Tamamen tarayıcıda çalışır (sunucuya yük bindirmez),
// dosyaları sadece bu seçenek açılınca indirilir.
const RNN = { ctx: null, modul: null, wasm: null };
async function rnnoiseHazirla() {
  if (!RNN.ctx) RNN.ctx = new AudioContext({ sampleRate: 48000 });   // RNNoise 48 kHz ile çalışır
  if (RNN.ctx.state === 'suspended') await RNN.ctx.resume();
  if (!RNN.modul) {
    const modul = await import('/vendor/rnnoise/index.js');
    RNN.wasm = await modul.loadRnnoise({ url: '/vendor/rnnoise/rnnoise.wasm', simdUrl: '/vendor/rnnoise/rnnoise_simd.wasm' });
    await RNN.ctx.audioWorklet.addModule('/vendor/rnnoise/worklet.js');
    RNN.modul = modul;
  }
}

function akisKapat(akis) {
  if (!akis) return;
  akis.getTracks().forEach((t) => t.stop());
  akis._temizle?.();
}

async function hamMikrofon(cihazId, tarayiciEngeli) {
  const ses = { echoCancellation: true, noiseSuppression: tarayiciEngeli, autoGainControl: true };
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: cihazId ? { ...ses, deviceId: { exact: cihazId } } : ses });
  } catch (e) {
    if (cihazId && e.name === 'OverconstrainedError') return navigator.mediaDevices.getUserMedia({ audio: ses }); // seçili cihaz takılı değil
    throw e;
  }
}

async function mikrofonAkisiAl(cihazId) {
  const mod = S.gurultuModu;
  if (mod !== 'rnnoise') return hamMikrofon(cihazId, mod === 'tarayici');
  const ham = await hamMikrofon(cihazId, false);
  try {
    await rnnoiseHazirla();
  } catch (e) {
    console.warn('RNNoise', e);
    akisKapat(ham);
    bildir('RNNoise bu tarayıcıda açılamadı, tarayıcının kendi gürültü engellemesi kullanılıyor', 'hata');
    return hamMikrofon(cihazId, true);
  }
  const kaynak = RNN.ctx.createMediaStreamSource(ham);
  const dugum = new RNN.modul.RnnoiseWorkletNode(RNN.ctx, { wasmBinary: RNN.wasm, maxChannels: 1 });
  const hedef = RNN.ctx.createMediaStreamDestination();
  kaynak.connect(dugum).connect(hedef);
  const akis = hedef.stream;
  akis._temizle = () => {
    try { kaynak.disconnect(); dugum.disconnect(); dugum.destroy(); } catch {}
    ham.getTracks().forEach((t) => t.stop());
  };
  return akis;
}

async function mikrofonAc() {
  S.yerelAkis = await mikrofonAkisiAl(S.mikrofonId);
  S.yerelAnaliz = analizOlustur(S.yerelAkis);
  mikrofonDurumunuUygula();
}

function mikrofonKapat() {
  akisKapat(S.yerelAkis);
  S.yerelAkis = null;
  S.yerelAnaliz = null;
}

// Mikrofonu ya da gürültü engellemeyi görüşme sırasında değiştir (kimse bağlantıdan düşmeden)
async function mikrofonDegistir() {
  if (!S.yerelAkis) return;
  const yeni = await mikrofonAkisiAl(S.mikrofonId);
  const iz = yeni.getAudioTracks()[0];
  for (const p of S.peers.values()) {
    const gonderici = p.pc.getSenders().find((s) => s.track?.kind === 'audio');
    if (gonderici) await gonderici.replaceTrack(iz);
  }
  akisKapat(S.yerelAkis);
  S.yerelAkis = yeni;
  S.yerelAnaliz = analizOlustur(yeni);
  mikrofonDurumunuUygula();
}

function mikrofonDurumunuUygula() {
  S.yerelAkis?.getAudioTracks().forEach((t) => (t.enabled = !(S.susturuldu || S.sagir)));
}

function peerSesiniUygula(p) {
  if (!p.ses) return;
  p.ses.volume = (S.seviyeler[p.kullaniciId] ?? 100) / 100;
  p.ses.muted = S.sagir || S.yerelSustur.has(p.kullaniciId);
}

function peerOlustur(sid, kullaniciId, teklifci) {
  // IP gizliyken tarayıcı sadece aktarma sunucusunun adresini paylaşır; kendi IP'n karşı tarafa hiç gönderilmez
  const pc = new RTCPeerConnection({ ...ICE, iceTransportPolicy: S.ipGizle ? 'relay' : 'all' });
  const p = { pc, kullaniciId, ses: null, analiz: null, kuyruk: Promise.resolve(), ping: null, istat: null, teklifci };
  S.peers.set(sid, p);

  S.yerelAkis.getTracks().forEach((t) => pc.addTrack(t, S.yerelAkis));
  pc.onicecandidate = (e) => e.candidate && socket.emit('signal', { hedef: sid, veri: { candidate: e.candidate } });
  pc.ontrack = (e) => {
    const a = new Audio();
    a.autoplay = true;
    a.srcObject = e.streams[0];
    if (S.cikisId && a.setSinkId) a.setSinkId(S.cikisId).catch(() => {});
    $('sesler').appendChild(a);
    p.ses = a;
    peerSesiniUygula(p);
    a.play().catch(() => {});
    p.analiz = analizOlustur(e.streams[0]);
  };
  pc.onconnectionstatechange = () => {
    // Bağlantı koparsa teklifi gönderen taraf ICE'ı yeniden başlatır
    if (pc.connectionState === 'failed' && p.teklifci) p.kuyruk = p.kuyruk.then(() => teklifGonder(p, sid, true));
    ciz();
  };

  if (teklifci) p.kuyruk = p.kuyruk.then(() => teklifGonder(p, sid, false));
  return p;
}

async function teklifGonder(p, sid, iceRestart) {
  const teklif = await p.pc.createOffer({ iceRestart });
  await p.pc.setLocalDescription(teklif);
  socket.emit('signal', { hedef: sid, veri: { sdp: p.pc.localDescription } });
}

async function sinyalIsle(p, sid, { sdp, candidate }) {
  if (sdp) {
    await p.pc.setRemoteDescription(sdp);
    if (sdp.type === 'offer') {
      await p.pc.setLocalDescription(await p.pc.createAnswer());
      socket.emit('signal', { hedef: sid, veri: { sdp: p.pc.localDescription } });
    }
  } else if (candidate) {
    await p.pc.addIceCandidate(candidate).catch(() => {});
  }
}

function peerKapat(sid) {
  const p = S.peers.get(sid);
  if (!p) return;
  p.pc.close();
  if (p.ses) { p.ses.srcObject = null; p.ses.remove(); }
  S.peers.delete(sid);
}

function tumPeerlariKapat() { for (const sid of [...S.peers.keys()]) peerKapat(sid); }

async function ekranAcikTut() {
  try { if ('wakeLock' in navigator && !S.ekranKilidi) S.ekranKilidi = await navigator.wakeLock.request('screen'); } catch {}
  S.ekranKilidi?.addEventListener('release', () => (S.ekranKilidi = null));
}

function sesiKapat() {
  tumPeerlariKapat();
  mikrofonKapat();
  S.ekranKilidi?.release().catch(() => {});
  S.ekranKilidi = null;
  S.odaId = null;
  S.baglaniyor = false;
}

// ======================================================================
//  Ses kanalı işlemleri
// ======================================================================
async function odayaKatil(odaId) {
  if (S.odaId === odaId || S.baglaniyor || !socket.connected) return;
  const o = oda(odaId);
  if (!o) return;
  S.baglaniyor = true;
  ctxAl();   // tarayıcı, sesi kullanıcı tıklamasıyla başlatmamızı istiyor
  if (!S.yerelAkis) {
    try { await mikrofonAc(); } catch (e) { S.baglaniyor = false; bildir(mikHatasi(e), 'hata'); return; }
  }
  await iceYenile();
  if (S.ipGizle && !turnVar()) {
    // IP'yi açığa çıkarmaktansa hiç bağlanma
    S.baglaniyor = false;
    mikrofonKapat();
    bildir('IP adresini gizleyerek bağlanmak için sunucuda ses aktarma (TURN) ayarlı olmalı. Ayarlardan "IP adresimi gizle"yi kapatabilirsin.', 'hata');
    return;
  }
  socket.emit('oda:katil', odaId, (r) => {
    S.baglaniyor = false;
    if (r.hata) {
      bildir(r.hata, 'hata');
      if (S.odaId == null) mikrofonKapat();
      return;
    }
    tumPeerlariKapat();          // oda değiştiriyorsak eskilerini kapat
    S.odaId = r.odaId;
    efekt('katil');
    ekranAcikTut();
    for (const p of r.peers) peerOlustur(p.socketId, p.kullaniciId, true);
    ciz();
  });
}

function odadanAyril() {
  if (S.odaId == null) return;
  socket.emit('oda:ayril');
  sesiKapat();
  efekt('ayril');
  ciz();
}

function susturDegistir() {
  if (S.sagir) { S.sagir = false; S.susturuldu = false; }
  else S.susturuldu = !S.susturuldu;
  efekt(S.susturuldu ? 'kapali' : 'acik');
  sesAyarlariniUygula();
}

function sagirDegistir() {
  S.sagir = !S.sagir;
  efekt(S.sagir ? 'kapali' : 'acik');
  sesAyarlariniUygula();
}

function sesAyarlariniUygula() {
  mikrofonDurumunuUygula();
  S.peers.forEach(peerSesiniUygula);
  ayar.yaz('susturuldu', S.susturuldu);
  ayar.yaz('sagir', S.sagir);
  sesDurumuGonder();
  ciz();
}

function odaKilitle(odaId) {
  socket.emit('oda:kilit', odaId, (r) => r.hata && bildir(r.hata, 'hata'));
}

async function odaSil(odaId) {
  const o = oda(odaId);
  const kisi = odadakiler(odaId).length;
  const evet = await onayla('Odayı sil', `<b>${esc(o.ad)}</b> odası ve yazılı sohbet geçmişi silinecek.${kisi ? ` İçerideki ${kisi} kişi çıkarılacak.` : ''} Bu işlem geri alınamaz.`, 'Sil');
  if (evet) socket.emit('oda:sil', odaId, (r) => (r.hata ? bildir(r.hata, 'hata') : bildir('Oda silindi', 'basari')));
}

// Klavye kısayolları
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { menuKapat(); return; }
  if (!(e.ctrlKey && e.shiftKey)) return;
  if (e.code === 'KeyM') { e.preventDefault(); susturDegistir(); }
  if (e.code === 'KeyD') { e.preventDefault(); sagirDegistir(); }
});

// ======================================================================
//  Ses efektleri (dosya gerekmez, tarayıcı üretir)
// ======================================================================
function efekt(tur) {
  if (!S.efektler) return;
  const notalar = { katil: [523, 784], ayril: [784, 523], gelen: [659, 880], giden: [880, 659], kapali: [392], acik: [587], mesaj: [988, 1319] }[tur];
  if (!notalar) return;
  const ctx = ctxAl();
  let t = ctx.currentTime;
  for (const f of notalar) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(tur === 'mesaj' ? 0.06 : 0.12, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.15);
    t += 0.09;
  }
}

function gelenGidenSesi(onceki, yeni) {
  if (S.odaId == null || !S.ben) return;
  const kume = (d) => new Set(d.kullanicilar.filter((k) => k.cevrimici && k.odaId === S.odaId && k.id !== S.ben.id).map((k) => k.id));
  const a = kume(onceki), b = kume(yeni);
  if ([...b].some((id) => !a.has(id))) efekt('gelen');
  else if ([...a].some((id) => !b.has(id))) efekt('giden');
}

// ======================================================================
//  Konuşma algılama + bağlantı kalitesi
// ======================================================================
const tampon = new Float32Array(512);
function seviyeOlc(analiz) {
  analiz.getFloatTimeDomainData(tampon);
  let t = 0;
  for (let i = 0; i < tampon.length; i++) t += tampon[i] * tampon[i];
  return Math.sqrt(t / tampon.length);
}

setInterval(() => {
  if (S.odaId == null && !S.konusanlar.size) return;
  const simdi = performance.now();
  const olc = (kid, analiz, aktif) => {
    if (kid == null || !analiz) return;
    if (aktif && seviyeOlc(analiz) > 0.015) S.sonKonusma.set(kid, simdi);
  };
  if (S.ben) olc(S.ben.id, S.yerelAnaliz, !(S.susturuldu || S.sagir));
  for (const p of S.peers.values()) olc(p.kullaniciId, p.analiz, true);

  const yeni = new Set();
  for (const [kid, t] of S.sonKonusma) if (simdi - t < 300 && S.odaId != null) yeni.add(kid);
  S.konusanlar = yeni;
  document.querySelectorAll('[data-uid]').forEach((el) => el.classList.toggle('konusuyor', yeni.has(+el.dataset.uid)));
}, 80);

// Ping, paket kaybı, titreşim (jitter) ve bağlantı türü: tarayıcının WebRTC istatistiklerinden
function kalite(st) {
  if (!st || st.rtt == null) return null;
  if (st.rtt < 150 && st.kayip < 2 && (st.jitter ?? 0) < 30) return 3;
  if (st.rtt < 300 && st.kayip < 8) return 2;
  return 1;
}

setInterval(async () => {
  if (!S.peers.size) return;
  for (const p of S.peers.values()) {
    if (p.pc.connectionState !== 'connected') { p.istat = null; p.ping = null; continue; }
    let rapor;
    try { rapor = await p.pc.getStats(); } catch { continue; }
    let cift = null, gelen = null, giden = null;
    rapor.forEach((r) => {
      if (r.type === 'transport' && r.selectedCandidatePairId) cift = rapor.get(r.selectedCandidatePairId) || cift;
      else if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded' && !cift) cift = r;
      else if (r.type === 'inbound-rtp' && r.kind === 'audio') gelen = r;
      else if (r.type === 'outbound-rtp' && r.kind === 'audio') giden = r;
    });
    const simdi = performance.now();
    const once = p.oncekiStat;
    const st = { rtt: null, kayip: 0, jitter: null, aktarma: false, gelenKbps: null, gidenKbps: null };
    if (cift) {
      if (cift.currentRoundTripTime != null) st.rtt = Math.round(cift.currentRoundTripTime * 1000);
      const yerel = rapor.get(cift.localCandidateId), uzak = rapor.get(cift.remoteCandidateId);
      st.aktarma = yerel?.candidateType === 'relay' || uzak?.candidateType === 'relay';
    }
    if (gelen) {
      st.jitter = gelen.jitter != null ? Math.round(gelen.jitter * 1000) : null;
      if (once) {
        const dk = (gelen.packetsLost ?? 0) - once.kayip, da = (gelen.packetsReceived ?? 0) - once.alinan;
        st.kayip = dk + da > 0 ? Math.max(0, Math.round((dk * 1000) / (dk + da)) / 10) : 0;
        const sn = (simdi - once.t) / 1000;
        st.gelenKbps = Math.round(((gelen.bytesReceived - once.alinanBayt) * 8) / sn / 1000);
        if (giden && once.gidenBayt != null) st.gidenKbps = Math.round(((giden.bytesSent - once.gidenBayt) * 8) / sn / 1000);
      }
      p.oncekiStat = { kayip: gelen.packetsLost ?? 0, alinan: gelen.packetsReceived ?? 0, alinanBayt: gelen.bytesReceived ?? 0, gidenBayt: giden?.bytesSent, t: simdi };
    }
    st.seviye = kalite(st);
    p.istat = st;
    p.ping = st.rtt;
  }
  kaliteGoster();
}, 2000);

function enKotuKalite() {
  let en = null;
  for (const p of S.peers.values()) {
    const s = p.istat?.seviye;
    if (s != null && (en == null || s < en)) en = s;
  }
  return en;
}

function kaliteGoster() {
  for (const p of S.peers.values()) {
    const el = document.querySelector(`[data-ping="${p.kullaniciId}"]`);
    if (el && p.istat?.rtt != null) el.innerHTML = `${sinyal(p.istat.seviye, 12)} ${p.istat.rtt} ms${p.istat.aktarma ? ' · aktarma' : ''}`;
  }
  const g = $('sesKalite');
  if (g) {
    const s = enKotuKalite();
    g.innerHTML = sinyal(s, 16);
    g.title = s == null ? 'Bağlantı ölçülüyor' : `Bağlantı ${['', 'zayıf', 'orta', 'iyi'][s]} · ayrıntılar için tıkla`;
  }
}

// ======================================================================
//  Arayüz çizimi
// ======================================================================
function avatar(k, boyut, nokta = false) {
  const bilinmiyor = k?.id == null;
  return `<div class="avatar ${boyut}" style="background:${bilinmiyor ? '#3a4252' : `var(--av${k.id % 6})`}">${esc(bilinmiyor ? '?' : (k.ad || '?')[0].toLocaleUpperCase('tr'))}${
    nokta ? `<span class="nokta ${k.cevrimici ? 'acik' : ''}"></span>` : ''}</div>`;
}

function durumIkonu(k, b = 14) {
  if (k.sagir) return `<span style="color:var(--kirmizi)" title="Sağırlaştırıldı">${ikon('kulaklikKapali', b)}</span>`;
  if (k.susturuldu) return `<span style="color:var(--kirmizi)" title="Mikrofon kapalı">${ikon('mikKapali', b)}</span>`;
  return '';
}

const rozet = (n) => (n ? `<span class="okunmamis">${n > 99 ? '99+' : n}</span>` : '');

function ciz() {
  if (!S.ben) return;
  yonetimRozetiCiz();
  kanallariCiz();
  ortayiCiz();
  uyeleriCiz();
  dekorCiz();
  paneliCiz();
  basligiGuncelle();
}

function kanallariCiz() {
  const html = S.durum.odalar.map((o) => {
    const uyeler = odadakiler(o.id);
    const yetkili = S.ben.admin || o.olusturan_id === S.ben.id;
    const dolu = uyeler.length >= o.kapasite;
    const kanal = odaKanali(o.id);
    const n = S.okunmamis[kanal] || 0;
    return `
      <div class="kanal ${o.id === S.odaId ? 'secili' : ''} ${S.gorunum === kanal ? 'bakiliyor' : ''}" data-oda="${o.id}"
           title="${o.kilitli ? 'Kilitli oda' : dolu ? 'Oda dolu' : 'Sesli sohbete katılmak için tıkla'}">
        ${ikon(o.kilitli ? 'kilit' : 'hoparlor', 18)}
        <span class="ad">${esc(o.ad)}</span>
        ${yetkili ? `<span class="islemler">
          <button data-kilit="${o.id}" title="${o.kilitli ? 'Kilidi aç' : 'Kilitle'}">${ikon(o.kilitli ? 'kilitAcik' : 'kilit', 14)}</button>
          <button data-sil="${o.id}" title="Odayı sil">${ikon('cop', 14)}</button>
        </span>` : ''}
        <button class="sohbet-btn ${n ? 'var' : ''}" data-sohbet="${kanal}" title="Yazılı sohbeti aç">${n ? rozet(n) : ikon('mesaj', 15)}</button>
        <span class="sayac">${uyeler.length}/${o.kapasite}</span>
      </div>
      <div class="kanal-uyeleri">${uyeler.map((u) => `
        <div class="kanal-uye" data-uid="${u.id}" data-menu="${u.id}">
          ${avatar(u, 'k')}<span class="ad">${esc(u.ad)}</span><span class="ikonlar">${durumIkonu(u)}</span>
        </div>`).join('')}
      </div>`;
  }).join('');

  const dmHtml = S.dmler.map((d) => {
    const k = kullanici(d.diger);
    const n = S.okunmamis[d.kanal] || 0;
    return `
      <div class="dm-satir ${S.gorunum === d.kanal ? 'bakiliyor' : ''} ${n ? 'okunmamis-var' : ''}" data-sohbet="${d.kanal}">
        ${avatar({ id: d.diger, ad: k?.ad || d.ad, cevrimici: k?.cevrimici }, 'k', true)}
        <span class="ad">${esc(k?.ad || d.ad)}</span>${rozet(n)}
      </div>`;
  }).join('');

  $('kanallar').innerHTML = `
    <div class="kategori"><span>Ses kanalları</span><button id="odaEkle" title="Oda oluştur">${ikon('arti', 16)}</button></div>
    ${html || '<div class="bos-yazi">Henüz oda yok</div>'}
    <div class="kategori"><span>Özel mesajlar</span><button id="dmEkle" title="Yeni özel mesaj">${ikon('arti', 16)}</button></div>
    ${dmHtml || '<div class="bos-yazi">Bir kişiye mesaj atmak için + ya da kişinin adına tıkla.</div>'}
    <div class="sadece-mobil uyeler-paneli">${uyeListesiHtml()}</div>`;
}

// ---------- Orta alan: başlık + (sesteysen) sahne + yazılı sohbet ----------
// Sohbet kısmı her durum değişikliğinde yeniden çizilmez (yazılan metin ve kaydırma yeri kaybolmasın)
let listeAltta = true;
function ortaKur() {
  if (!S.gorunum) {
    $('orta').innerHTML = `
      <div class="orta-baslik"><button class="ikon-btn sadece-mobil-ib" data-eylem="geri">${ikon('geri', 20)}</button>${ikon('hoparlor', 20)} ${esc(S.uygulama)}</div>
      <div class="bos-sahne">
        <div class="buyuk-isaret"></div>
        <h2>Merhaba ${esc(S.ben?.ad || '')}!</h2>
        <p>Henüz oda yok. Soldaki <b>+</b> ile yeni bir oda aç.</p>
      </div>`;
    return;
  }
  if (!$('mesajListe')) {
    $('orta').innerHTML = `
      <div class="orta-baslik" id="ortaBaslik"></div>
      <div id="sahneAlan" class="sahne-alan"></div>
      <div class="sohbet" id="sohbet">
        <div class="mesaj-listesi" id="mesajListe"></div>
        <div class="yaziyor-satiri" id="yaziyorSatiri"></div>
        <form class="mesaj-yaz" id="mesajForm">
          <textarea id="mesajYaz" rows="1" maxlength="2000" autocomplete="off"></textarea>
          <button class="ikon-btn gonder-btn" type="submit" title="Gönder (Enter)">${ikon('gonder', 18)}</button>
        </form>
      </div>`;
    mesajKutusunuBagla();
    const liste = $('mesajListe');
    liste.addEventListener('scroll', () => {
      listeAltta = altta();
      if (liste.scrollTop < 80) eskiMesajlariYukle();
      if (listeAltta) okunduIsaretle();
    });
    // Sese katılınca üstte konuşanlar alanı açılıp liste küçülür: en alttaysak altta kalalım
    if ('ResizeObserver' in window) new ResizeObserver(() => { if (listeAltta) liste.scrollTop = liste.scrollHeight; }).observe(liste);
  }
}

function ortayiCiz() {
  ortaKur();
  if (!S.gorunum) return;
  baslikCiz();
  sahneCiz();
}

function baslikCiz() {
  const el = $('ortaBaslik');
  if (!el) return;
  const geri = `<button class="ikon-btn sadece-mobil-ib" data-eylem="geri" title="Geri">${ikon('geri', 20)}</button>`;
  if (S.gorunum.startsWith('o:')) {
    const o = oda(+S.gorunum.slice(2));
    if (!o) return;
    const uyeler = odadakiler(o.id);
    const sesteyim = S.odaId === o.id;
    el.innerHTML = `${geri}${ikon(o.kilitli ? 'kilit' : 'hoparlor', 20)} <span class="baslik-ad">${esc(o.ad)}</span>
      <span class="etiket">· ${uyeler.length}/${o.kapasite} kişi seste${o.kilitli ? ' · kilitli' : ''}</span>
      <span class="bosluk"></span>
      ${sesteyim
        ? `<button class="ikon-btn ${S.sohbetGizli ? 'aktif' : ''}" data-eylem="sohbet-gizle" title="${S.sohbetGizli ? 'Yazılı sohbeti göster' : 'Yazılı sohbeti gizle'}">${ikon(S.sohbetGizli ? 'mesaj' : 'sohbetGizle', 18)}</button>`
        : `<button class="btn kucuk" data-eylem="sese-katil" data-oda-id="${o.id}">${ikon('hoparlor', 14)} Sese katıl</button>`}`;
  } else {
    const d = dmBilgi(S.gorunum);
    const k = kullanici(d.diger);
    el.innerHTML = `${geri}${avatar({ id: d.diger, ad: k?.ad || d.ad, cevrimici: k?.cevrimici }, 'k', true)}
      <span class="baslik-ad">${esc(k?.ad || d.ad)}</span>
      <span class="etiket">· ${k ? (k.cevrimici ? (k.odaId != null ? 'seste: ' + esc(oda(k.odaId)?.ad || '') : 'çevrimiçi') : 'çevrimdışı') : 'hesap aktif değil'}</span>`;
  }
}

function sahneCiz() {
  const alan = $('sahneAlan');
  if (!alan) return;
  const o = S.gorunum?.startsWith('o:') ? oda(+S.gorunum.slice(2)) : null;
  const goster = o && S.odaId === o.id;
  $('orta').classList.toggle('sahne-var', !!goster);
  $('orta').classList.toggle('sohbet-gizli', !!goster && S.sohbetGizli);
  if (!goster) { alan.innerHTML = ''; return; }
  const uyeler = odadakiler(o.id);
  const peerBy = new Map([...S.peers.values()].map((p) => [p.kullaniciId, p]));
  const karolar = uyeler.map((u) => {
    const benim = u.id === S.ben.id;
    const p = peerBy.get(u.id);
    const baglanti = benim ? '' : !p ? 'bekleniyor'
      : p.pc.connectionState === 'connected' ? (p.istat?.rtt != null ? `${sinyal(p.istat.seviye, 12)} ${p.istat.rtt} ms${p.istat.aktarma ? ' · aktarma' : ''}` : '')
      : 'bağlanıyor…';
    return `
      <div class="karo ${S.konusanlar.has(u.id) ? 'konusuyor' : ''}" data-uid="${u.id}" data-menu="${u.id}">
        ${avatar(u, 'b')}
        <span class="baglanti" data-ping="${u.id}">${baglanti}</span>
        <span class="etiket">${esc(u.ad)}${benim ? ' (sen)' : ''}</span>
        ${durumIkonu(u) ? `<span class="durum-ikon">${durumIkonu(u)}</span>` : ''}
      </div>`;
  }).join('');
  alan.innerHTML = `
    <div class="sahne">${karolar}</div>
    <div class="alt-kontroller">
      <button class="yuvarlak ${S.susturuldu || S.sagir ? 'kapali' : ''}" id="btnMik2" title="Mikrofon (Ctrl+Shift+M)">${ikon(S.susturuldu || S.sagir ? 'mikKapali' : 'mik', 22)}</button>
      <button class="yuvarlak ${S.sagir ? 'kapali' : ''}" id="btnKul2" title="Kulaklık (Ctrl+Shift+D)">${ikon(S.sagir ? 'kulaklikKapali' : 'kulaklik', 22)}</button>
      <button class="yuvarlak kirmizi" id="btnAyril2" title="Bağlantıyı kes">${ikon('kapat', 22)}</button>
    </div>`;
}

function uyeListesiHtml() {
  const acik = S.durum.kullanicilar.filter((k) => k.cevrimici);
  const kapali = S.durum.kullanicilar.filter((k) => !k.cevrimici);
  const satir = (k) => {
    const o = k.odaId != null ? oda(k.odaId) : null;
    return `
      <div class="uye ${k.cevrimici ? '' : 'cevrimdisi'}" data-uid="${k.id}" data-menu="${k.id}">
        ${avatar(k, 'o', true)}
        <div style="min-width:0;flex:1">
          <div class="ad">${esc(k.ad)}${k.admin ? '<span class="rozet">ADMİN</span>' : ''}</div>
          ${o ? `<div class="alt alt-oda">${ikon('hoparlor', 12)} ${esc(o.ad)}</div>` : ''}
        </div>
        ${durumIkonu(k)}
      </div>`;
  };
  return `
    <h3>Çevrimiçi — ${acik.length}</h3>${acik.map(satir).join('')}
    ${kapali.length ? `<h3>Çevrimdışı — ${kapali.length}</h3>${kapali.map(satir).join('')}` : ''}`;
}
function uyeleriCiz() { $('uyeler').innerHTML = uyeListesiHtml(); }

// ======================================================================
//  Klima ve tabela: herkes görür, sadece admin değiştirir, değişiklik herkese anında gider
// ======================================================================
const KLIMA_SVG = `
  <svg class="klima-svg" viewBox="0 0 300 190" role="img" aria-label="Klima">
    <g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <rect x="20" y="18" width="260" height="82" rx="16"/>
      <path d="M34 30 H266" opacity=".5"/>
      <path d="M20 78 H280"/>
      <path d="M196 40 l10 -6 M208 40 l10 -6 M220 40 l10 -6 M232 40 l10 -6 M244 40 l10 -6" opacity=".6"/>
      <circle cx="258" cy="64" r="3" class="klima-led"/>
      <g class="klima-ekran">
        <rect x="44" y="50" width="38" height="18" rx="3"/>
        <text x="63" y="63.5" text-anchor="middle" fill="currentColor" stroke="none" font-size="12">24°</text>
      </g>
      <g class="klima-kanat">
        <path d="M40 92 Q150 100 260 92"/>
        <path d="M40 92 V88 M260 92 V88" opacity=".6"/>
      </g>
      <g class="klima-hava" stroke-width="2">
        <path d="M70 112 C 64 132, 78 150, 70 176"/>
        <path d="M110 112 C 104 134, 118 152, 110 180" style="animation-delay:-.3s"/>
        <path d="M150 112 C 144 134, 158 152, 150 182" style="animation-delay:-.7s"/>
        <path d="M190 112 C 184 134, 198 152, 190 180" style="animation-delay:-.45s"/>
        <path d="M230 112 C 224 132, 238 150, 230 176" style="animation-delay:-1s"/>
      </g>
    </g>
  </svg>`;

socket.on('dekor', (d) => {
  const onceki = S.dekor.klima;
  S.dekor = { klima: !!d.klima, tabela: d.tabela || '' };
  dekorCiz();
  if (d.kim && d.kim !== S.ben?.ad && onceki !== S.dekor.klima) bildir(`${d.kim} klimayı ${S.dekor.klima ? 'açtı' : 'kapattı'}`);
});

function dekorCiz() {
  const alan = $('klimaAlan');
  if (!alan || !S.ben) return;
  // Çizim bir kez kurulur; sonra sadece sınıf değişir (animasyon her güncellemede baştan başlamasın)
  if (!alan.querySelector('.klima-svg')) alan.innerHTML = KLIMA_SVG + '<div id="klimaDugme"></div>';
  alan.querySelector('.klima-svg').classList.toggle('acik', S.dekor.klima);
  alan.querySelector('.klima-svg').setAttribute('aria-label', S.dekor.klima ? 'Klima çalışıyor' : 'Klima kapalı');
  $('klimaDugme').innerHTML = S.ben.admin
    ? `<button class="klima-btn ${S.dekor.klima ? 'acik' : ''}" data-eylem="klima">${S.dekor.klima ? 'Klimayı kapat' : 'Klimayı çalıştır'}</button>`
    : '';

  const t = S.dekor.tabela;
  const tabela = (icerik, ek = '') => `
    <div class="tabela ${ek}">
      ${S.ben.admin ? `<button class="tabela-cerceve" data-eylem="tabela" title="Tabelayı düzenle">${icerik}</button>` : `<div class="tabela-cerceve">${icerik}</div>`}
      <div class="tabela-ayak"></div><div class="tabela-taban"></div>
    </div>`;
  $('tabelaAlan').innerHTML = t ? tabela(esc(t)) : S.ben.admin ? tabela('+ Tabela', 'bos') : '';
}

function klimaDegistir() {
  socket.emit('dekor:klima', !S.dekor.klima, (r) => r?.hata && bildir(r.hata, 'hata'));
}

function tabelaDuzenle() {
  const m = modalAc(`
    <form class="ic" id="tbForm">
      <h2>Tabela</h2>
      <p class="alt">Sağ alttaki tabelada yazacak metin. Herkes görür, değişiklik herkese anında yansır. Boş bırakırsan tabela kaldırılır.</p>
      <div class="alan"><label>Yazı (en fazla 40 karakter, 3 satır)</label>
        <textarea id="tbMetin" rows="3" maxlength="40" class="tabela-girdi"></textarea></div>
      <div class="hata-yazi" id="tbHata"></div>
    </form>
    <div class="ayak"><button class="btn bos" id="tbVazgec">Vazgeç</button><button class="btn" id="tbKaydet">Kaydet</button></div>`);
  const q = (s) => m.el.querySelector(s);
  q('#tbMetin').value = S.dekor.tabela;
  q('#tbMetin').focus();
  const kaydet = (e) => {
    e?.preventDefault();
    socket.emit('dekor:tabela', q('#tbMetin').value, (r) => {
      if (r?.hata) q('#tbHata').textContent = r.hata;
      else m.kapat();
    });
  };
  q('#tbForm').onsubmit = kaydet;
  q('#tbKaydet').onclick = kaydet;
  q('#tbVazgec').onclick = m.kapat;
}

function paneliCiz() {
  const o = oda(S.odaId);
  if (o) {
    const bekleyen = [...S.peers.values()].some((p) => p.pc.connectionState !== 'connected');
    $('sesBaglanti').innerHTML = `
      <div class="ses-baglanti">
        <button class="kalite-btn" id="sesKalite" data-eylem="kalite">${sinyal(enKotuKalite(), 16)}</button>
        <div class="bilgi" data-sohbet="${odaKanali(o.id)}" title="Odayı aç">
          <div class="baslik ${bekleyen ? 'bekliyor' : ''}">${bekleyen ? 'Bağlanıyor…' : 'Ses Bağlandı'}</div>
          <div class="oda">${esc(o.ad)}</div>
        </div>
        <button class="ikon-btn" id="btnAyril" title="Bağlantıyı kes">${ikon('kapat', 18)}</button>
      </div>`;
  } else $('sesBaglanti').innerHTML = '';

  const mikKapali = S.susturuldu || S.sagir;
  $('kullaniciPanel').innerHTML = `
    ${avatar({ ...S.ben, cevrimici: socket.connected }, 'o', true)}
    <div class="isim"><b>${esc(S.ben.ad)}</b><span>${socket.connected ? 'Çevrimiçi' : 'Bağlantı yok'}</span></div>
    <button class="ikon-btn ${mikKapali ? 'kapali' : ''}" id="btnMik" title="Mikrofon (Ctrl+Shift+M)">${ikon(mikKapali ? 'mikKapali' : 'mik', 18)}</button>
    <button class="ikon-btn ${S.sagir ? 'kapali' : ''}" id="btnKul" title="Kulaklık (Ctrl+Shift+D)">${ikon(S.sagir ? 'kulaklikKapali' : 'kulaklik', 18)}</button>
    <button class="ikon-btn" id="btnAyarlar" title="Ayarlar">${ikon('ayar', 18)}</button>`;
}

// ======================================================================
//  Yazılı mesajlar
// ======================================================================
socket.on('okunmamis', (o) => {
  S.okunmamis = o || {};
  // Açık sohbetin mesajları okunmuş sayılır
  if (S.gorunum && S.okunmamis[S.gorunum] && gorunuyor()) okunduIsaretle();
  ciz();
});
socket.on('dm-listesi', (liste) => { S.dmler = liste || []; ciz(); });

// Yeniden bağlanınca (sunucu yeniden başladı vb.) kaçırılan mesajlar için açık sohbeti tazele
socket.on('connect', () => {
  for (const [kanal, s] of S.sohbetler) if (kanal !== S.gorunum) s.yuklendi = false;
  if (S.gorunum && S.sohbetler.get(S.gorunum)?.yuklendi) {
    S.sohbetler.get(S.gorunum).yuklendi = false;
    gecmisYukle(S.gorunum);
  }
});

socket.on('mesaj', (m) => {
  const s = S.sohbetler.get(m.kanal);
  if (s?.yuklendi && !s.mesajlar.some((x) => x.id === m.id)) s.mesajlar.push(m);
  // Yazıyor göstergesini kaldır
  S.yaziyor.get(m.kanal)?.delete(m.gonderen);

  if (m.kanal.startsWith('d:') && !S.dmler.some((d) => d.kanal === m.kanal)) {
    const diger = m.gonderen === S.ben.id ? dmBilgi(m.kanal).diger : m.gonderen;
    S.dmler.unshift({ kanal: m.kanal, diger, ad: kullanici(diger)?.ad || m.ad, zaman: m.zaman });
  } else if (m.kanal.startsWith('d:')) {
    // En son konuşulan en üste
    const i = S.dmler.findIndex((d) => d.kanal === m.kanal);
    S.dmler.unshift(...S.dmler.splice(i, 1));
  }

  const benim = m.gonderen === S.ben.id;
  if (m.kanal === S.gorunum) {
    mesajlariCiz({ altaKaydir: benim });
    if (!benim && gorunuyor() && altta()) okunduIsaretle();
    else if (!benim) { S.okunmamis[m.kanal] = (S.okunmamis[m.kanal] || 0) + 1; if (m.kanal.startsWith('d:')) efekt('mesaj'); }
  } else if (!benim) {
    S.okunmamis[m.kanal] = (S.okunmamis[m.kanal] || 0) + 1;
    if (m.kanal.startsWith('d:')) { efekt('mesaj'); bildir(`${m.ad}: ${m.metin.slice(0, 80)}`, '', () => gorunumAc(m.kanal)); }
  }
  yaziyorCiz();
  kanallariCiz();
  basligiGuncelle();
});

socket.on('yaziyor', ({ kanal, id }) => {
  if (!S.yaziyor.has(kanal)) S.yaziyor.set(kanal, new Map());
  S.yaziyor.get(kanal).set(id, Date.now());
  yaziyorCiz();
  setTimeout(yaziyorCiz, 5000);
});

function dmBilgi(kanal) {
  const [a, b] = kanal.slice(2).split('-').map(Number);
  const diger = a === S.ben.id ? b : a;
  return S.dmler.find((d) => d.kanal === kanal) || { kanal, diger, ad: kullanici(diger)?.ad || 'Bilinmeyen' };
}

const gorunuyor = () => document.visibilityState === 'visible' && (!mobil() || $('uygulama').classList.contains('orta-acik'));
const altta = () => { const el = $('mesajListe'); return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 60; };

function gorunumAc(kanal, { mobilAc = true } = {}) {
  // Açık sohbetteki taslağı sakla
  const kutu = $('mesajYaz');
  if (kutu && S.gorunum) S.taslaklar.set(S.gorunum, kutu.value);
  const degisti = S.gorunum !== kanal;
  S.gorunum = kanal;
  ayar.yaz('gorunum', kanal);
  if (kanal.startsWith('d:') && !S.dmler.some((d) => d.kanal === kanal)) {
    const d = dmBilgi(kanal);
    S.dmler.unshift({ kanal, diger: d.diger, ad: d.ad, zaman: Date.now() });
  }
  if (mobilAc && mobil()) $('uygulama').classList.add('orta-acik');
  ortaKur();
  if (degisti) {
    const yeni = $('mesajYaz');
    yeni.value = S.taslaklar.get(kanal) || '';
    kutuBoyutla();
    const d = kanal.startsWith('d:') ? dmBilgi(kanal) : null;
    yeni.placeholder = d ? `${d.ad} adlı kişiye mesaj gönder` : `#${oda(+kanal.slice(2))?.ad || ''} odasına mesaj gönder`;
    $('mesajListe').innerHTML = '';
  }
  const s = S.sohbetler.get(kanal);
  // Okunmamış varsa "Yeni mesajlar" çizgisi için sınırı hatırla
  if (s) s.yeniSinir = null;
  if (!s?.yuklendi) gecmisYukle(kanal);
  else { yeniSiniriBelirle(s, kanal); mesajlariCiz({ altaKaydir: true }); okunduIsaretle(); }
  ciz();
  yaziyorCiz();
  if (!mobil() && degisti) $('mesajYaz')?.focus();
}

function yeniSiniriBelirle(s, kanal) {
  const n = S.okunmamis[kanal] || 0;
  if (!n) return;
  const digerlerinin = s.mesajlar.filter((m) => m.gonderen !== S.ben.id);
  s.yeniSinir = digerlerinin[Math.max(0, digerlerinin.length - n)]?.id ?? null;
}

function gecmisYukle(kanal) {
  const s = S.sohbetler.get(kanal) || { mesajlar: [], dahaVar: false, yuklendi: false, yukleniyor: false, yeniSinir: null };
  S.sohbetler.set(kanal, s);
  if (s.yukleniyor) return;
  s.yukleniyor = true;
  if (kanal === S.gorunum && !s.mesajlar.length) $('mesajListe').innerHTML = '<div class="bos-yazi ortali">Yükleniyor…</div>';
  socket.emit('mesaj:gecmis', { kanal }, (r) => {
    s.yukleniyor = false;
    if (r.hata) { bildir(r.hata, 'hata'); return; }
    s.mesajlar = r.mesajlar;
    s.dahaVar = r.dahaVar;
    s.yuklendi = true;
    if (kanal === S.gorunum) {
      yeniSiniriBelirle(s, kanal);
      mesajlariCiz({ altaKaydir: true });
      okunduIsaretle();
    }
  });
}

function eskiMesajlariYukle() {
  const s = S.sohbetler.get(S.gorunum);
  if (!s?.yuklendi || !s.dahaVar || s.yukleniyor || !s.mesajlar.length) return;
  s.yukleniyor = true;
  const kanal = S.gorunum;
  socket.emit('mesaj:gecmis', { kanal, onceId: s.mesajlar[0].id }, (r) => {
    s.yukleniyor = false;
    if (r.hata) return;
    s.mesajlar = [...r.mesajlar, ...s.mesajlar];
    s.dahaVar = r.dahaVar;
    if (kanal === S.gorunum) mesajlariCiz({ basaEklendi: true });
  });
}

let okunduZamanlayici = null;
function okunduIsaretle() {
  const kanal = S.gorunum;
  const s = S.sohbetler.get(kanal);
  if (!kanal || !s?.yuklendi || !gorunuyor()) return;
  if (S.okunmamis[kanal]) {
    delete S.okunmamis[kanal];
    kanallariCiz();
    basligiGuncelle();
  }
  const son = s.mesajlar[s.mesajlar.length - 1];
  if (!son || s.sonBildirilen >= son.id) return;
  clearTimeout(okunduZamanlayici);
  okunduZamanlayici = setTimeout(() => {
    s.sonBildirilen = son.id;
    socket.emit('mesaj:okundu', { kanal, id: son.id });
  }, 400);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    if (S.odaId != null) ekranAcikTut();
    if (altta()) okunduIsaretle();
  }
});

// ---------- Mesajların görünümü ----------
const iki = (n) => String(n).padStart(2, '0');
const saatYazi = (t) => { const d = new Date(t); return `${iki(d.getHours())}:${iki(d.getMinutes())}`; };
function gunYazi(t) {
  const d = new Date(t), bugun = new Date();
  const dun = new Date(); dun.setDate(dun.getDate() - 1);
  if (d.toDateString() === bugun.toDateString()) return 'Bugün';
  if (d.toDateString() === dun.toDateString()) return 'Dün';
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: d.getFullYear() === bugun.getFullYear() ? undefined : 'numeric', weekday: 'long' });
}
function zamanYazi(t) {
  const g = gunYazi(t);
  return (g === 'Bugün' ? '' : g === 'Dün' ? 'Dün ' : new Date(t).toLocaleDateString('tr-TR') + ' ') + saatYazi(t);
}

// Metni güvenli HTML'e çevir: önce kaçış, sonra bağlantıları tıklanabilir yap
function metinHtml(metin) {
  return esc(metin).replace(/\bhttps?:\/\/[^\s<]+/g, (url) => {
    const son = url.match(/[.,!?;:)\]'"]+$/)?.[0] || '';
    const temiz = son ? url.slice(0, -son.length) : url;
    return `<a href="${temiz}" target="_blank" rel="noopener noreferrer nofollow">${temiz}</a>${son}`;
  });
}

function mesajlariCiz({ altaKaydir = false, basaEklendi = false } = {}) {
  const el = $('mesajListe');
  const s = S.sohbetler.get(S.gorunum);
  if (!el || !s?.yuklendi) return;
  const alttaydi = altta();
  const alttanUzaklik = el.scrollHeight - el.scrollTop;

  let html = '';
  if (!s.dahaVar) {
    const d = S.gorunum.startsWith('d:') ? dmBilgi(S.gorunum) : null;
    html += `<div class="sohbet-basi"><div class="buyuk-isaret"></div>
      <h3>${d ? esc(d.ad) : '#' + esc(oda(+S.gorunum.slice(2))?.ad || '')}</h3>
      <p>${d ? `${esc(d.ad)} ile özel sohbetinin başlangıcı. Mesajları sadece ikiniz görebilirsiniz.` : 'Bu odanın yazılı sohbetinin başlangıcı. Tüm üyeler görebilir.'}</p></div>`;
  } else {
    html += '<div class="bos-yazi ortali">Daha eski mesajlar yükleniyor…</div>';
  }
  let onceki = null, oncekiGun = '';
  for (const m of s.mesajlar) {
    const gun = new Date(m.zaman).toDateString();
    if (gun !== oncekiGun) { html += `<div class="ayrac"><span>${gunYazi(m.zaman)}</span></div>`; oncekiGun = gun; onceki = null; }
    if (m.id === s.yeniSinir) { html += '<div class="ayrac yeni"><span>Yeni mesajlar</span></div>'; onceki = null; }
    const devam = onceki && onceki.gonderen === m.gonderen && m.zaman - onceki.zaman < 5 * 60_000;
    const k = { id: m.gonderen, ad: m.ad || 'Silinmiş kullanıcı' };
    html += devam
      ? `<div class="mesaj devam"><time title="${new Date(m.zaman).toLocaleString('tr-TR')}">${saatYazi(m.zaman)}</time><div class="m-metin">${metinHtml(m.metin)}</div></div>`
      : `<div class="mesaj">${avatar(k, 'o')}<div class="m-govde">
          <div class="m-ust"><b class="m-ad" ${m.gonderen != null ? `data-menu="${m.gonderen}"` : ''}>${esc(k.ad)}</b><time title="${new Date(m.zaman).toLocaleString('tr-TR')}">${zamanYazi(m.zaman)}</time></div>
          <div class="m-metin">${metinHtml(m.metin)}</div></div></div>`;
    onceki = m;
  }
  el.innerHTML = html;
  if (basaEklendi) el.scrollTop = el.scrollHeight - alttanUzaklik;
  else if (altaKaydir || alttaydi) { el.scrollTop = el.scrollHeight; listeAltta = true; }
}

function yaziyorCiz() {
  const el = $('yaziyorSatiri');
  if (!el) return;
  const harita = S.yaziyor.get(S.gorunum);
  const simdi = Date.now();
  const adlar = harita ? [...harita].filter(([id, t]) => simdi - t < 4500 && id !== S.ben.id).map(([id]) => kullanici(id)?.ad).filter(Boolean) : [];
  el.innerHTML = adlar.length ? `<span class="nokta-anim"><i></i><i></i><i></i></span> <b>${esc(adlar.slice(0, 3).join(', '))}</b> yazıyor…` : '';
}

// ---------- Mesaj yazma kutusu ----------
function kutuBoyutla() {
  const k = $('mesajYaz');
  if (!k) return;
  k.style.height = 'auto';
  k.style.height = Math.min(k.scrollHeight, 160) + 'px';
}

let sonYaziyor = 0;
function mesajKutusunuBagla() {
  const kutu = $('mesajYaz');
  kutu.addEventListener('input', () => {
    kutuBoyutla();
    if (kutu.value.trim() && Date.now() - sonYaziyor > 3000 && S.gorunum) {
      sonYaziyor = Date.now();
      socket.emit('mesaj:yaziyor', S.gorunum);
    }
  });
  kutu.addEventListener('keydown', (e) => {
    // Enter: gönder · Shift+Enter: yeni satır (telefonda Enter yeni satır, gönder düğmesiyle gönderilir)
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !mobil()) { e.preventDefault(); mesajGonder(); }
  });
  $('mesajForm').addEventListener('submit', (e) => { e.preventDefault(); mesajGonder(); kutu.focus(); });
}

function mesajGonder() {
  const kutu = $('mesajYaz');
  const metin = kutu.value.trim();
  if (!metin || !S.gorunum) return;
  if (!socket.connected) { bildir('Sunucu bağlantısı yok, mesaj gönderilemedi', 'hata'); return; }
  const kanal = S.gorunum;
  kutu.value = '';
  kutuBoyutla();
  S.taslaklar.delete(kanal);
  sonYaziyor = 0;
  socket.emit('mesaj:gonder', { kanal, metin }, (r) => {
    if (r?.hata) {
      bildir(r.hata, 'hata');
      if (!kutu.value && S.gorunum === kanal) { kutu.value = metin; kutuBoyutla(); }   // yazılanı geri koy
    }
  });
}

// ======================================================================
//  Tıklamalar (olay devri: her çizimde yeniden bağlamaya gerek yok)
// ======================================================================
document.addEventListener('click', (e) => {
  const t = e.target.closest('button, [data-oda], [data-menu], [data-sohbet]');
  if (!t) return;
  if (t.closest('.menu')) return;
  if (t.closest('.perde')) return;     // modal kendi düğmelerini yönetir
  menuKapat();

  if (t.dataset.kilit) { e.stopPropagation(); return odaKilitle(+t.dataset.kilit); }
  if (t.dataset.sil) { e.stopPropagation(); return odaSil(+t.dataset.sil); }
  if (t.dataset.sohbet) { e.stopPropagation(); return gorunumAc(t.dataset.sohbet); }
  switch (t.dataset.eylem) {
    case 'giris': return location.replace('/giris.html');
    case 'yenile': return location.reload();
    case 'geri': $('uygulama').classList.remove('orta-acik'); return;
    case 'sese-katil': return odayaKatil(+t.dataset.odaId);
    case 'kalite': return baglantiAyrintilari();
    case 'klima': return klimaDegistir();
    case 'tabela': return tabelaDuzenle();
    case 'sohbet-gizle':
      S.sohbetGizli = !S.sohbetGizli; ayar.yaz('sohbetGizli', S.sohbetGizli);
      ortayiCiz();
      if (!S.sohbetGizli) mesajlariCiz({ altaKaydir: true });
      return;
  }
  switch (t.id) {
    case 'odaEkle': return odaOlusturModal();
    case 'dmEkle': return yeniDmModal();
    case 'btnMik': case 'btnMik2': return susturDegistir();
    case 'btnKul': case 'btnKul2': return sagirDegistir();
    case 'btnAyril': case 'btnAyril2': return odadanAyril();
    case 'btnAyarlar': return ayarlarModal();
    case 'btnYonetim': return yonetimPaneli();
  }
  if (t.dataset.oda) {
    // Ses kanalına tıklamak: sese katıl ve (bilgisayarda) odanın sohbetini aç
    const id = +t.dataset.oda;
    if (!mobil()) gorunumAc(odaKanali(id), { mobilAc: false });
    return odayaKatil(id);
  }
  if (t.dataset.menu) return kullaniciMenu(+t.dataset.menu, e.clientX, e.clientY);
});

document.addEventListener('contextmenu', (e) => {
  const t = e.target.closest('[data-menu]');
  if (!t) return;
  e.preventDefault();
  kullaniciMenu(+t.dataset.menu, e.clientX, e.clientY);
});

// ======================================================================
//  Sağ tık menüsü: mesaj, ses seviyesi, yerel susturma, admin işlemleri
// ======================================================================
function menuKapat() { document.querySelector('.menu')?.remove(); }

function kullaniciMenu(kid, x, y) {
  menuKapat();
  const k = kullanici(kid);
  if (!k) return;
  const benim = kid === S.ben.id;
  const ayniOdada = S.odaId != null && k.odaId === S.odaId && !benim;
  const parcalar = [`<div class="baslik">${esc(k.ad)}${k.admin ? ' · admin' : ''} · ${k.cevrimici ? (k.odaId != null ? 'seste' : 'çevrimiçi') : 'çevrimdışı'}</div>`];

  if (!benim) parcalar.push('<button id="mMesaj">Mesaj gönder</button>');
  if (ayniOdada) {
    const sev = S.seviyeler[kid] ?? 100;
    parcalar.push(`
      <div class="ses-satir"><div><span>Kullanıcı ses seviyesi</span><span id="sevYazi">${sev}%</span></div>
      <input type="range" min="0" max="100" value="${sev}" id="sevAyar"></div>
      <button id="mYerelSustur">${S.yerelSustur.has(kid) ? '✓ ' : ''}Sustur (sadece benim için)</button>`);
  }
  if (benim) parcalar.push('<button id="mAyarlar">Ayarlar</button>');
  if (S.ben.admin && !benim && k.odaId != null) parcalar.push('<button class="tehlike" id="mAt">Ses kanalından çıkar</button>');

  const m = document.createElement('div');
  m.className = 'menu';
  m.innerHTML = parcalar.join('');
  document.body.appendChild(m);
  m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8)) + 'px';
  m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8)) + 'px';

  m.querySelector('#mMesaj')?.addEventListener('click', () => { menuKapat(); gorunumAc(dmKanali(S.ben.id, kid)); });
  m.querySelector('#sevAyar')?.addEventListener('input', (e) => {
    S.seviyeler[kid] = +e.target.value;
    m.querySelector('#sevYazi').textContent = e.target.value + '%';
    ayar.yaz('seviyeler', S.seviyeler);
    S.peers.forEach(peerSesiniUygula);
  });
  m.querySelector('#mYerelSustur')?.addEventListener('click', () => {
    S.yerelSustur.has(kid) ? S.yerelSustur.delete(kid) : S.yerelSustur.add(kid);
    ayar.yaz('yerelSustur', [...S.yerelSustur]);
    S.peers.forEach(peerSesiniUygula);
    menuKapat();
  });
  m.querySelector('#mAyarlar')?.addEventListener('click', () => { menuKapat(); ayarlarModal(); });
  m.querySelector('#mAt')?.addEventListener('click', () => {
    menuKapat();
    socket.emit('admin:at', kid, (r) => (r.hata ? bildir(r.hata, 'hata') : bildir(`${k.ad} kanaldan çıkarıldı`, 'basari')));
  });
}
document.addEventListener('mousedown', (e) => { if (!e.target.closest('.menu')) menuKapat(); });

// ======================================================================
//  Modallar
// ======================================================================
function modalAc(html, kapaninca, { kapatilamaz = false, genis = false } = {}) {
  const perde = document.createElement('div');
  perde.className = 'perde';
  perde.innerHTML = `<div class="modal ${genis ? 'genis' : ''}">${html}</div>`;
  const kapat = () => { perde.remove(); kapaninca?.(); };
  if (!kapatilamaz) {
    perde.addEventListener('mousedown', (e) => { if (e.target === perde) kapat(); });
    perde.addEventListener('keydown', (e) => { if (e.key === 'Escape') kapat(); });
  }
  $('katman').appendChild(perde);
  perde.querySelector('input, button')?.focus();
  return { el: perde, kapat };
}

function onayla(baslik, mesaj, buton) {
  return new Promise((coz) => {
    const m = modalAc(`
      <div class="ic"><h2>${esc(baslik)}</h2><p class="alt">${mesaj}</p></div>
      <div class="ayak"><button class="btn bos" id="hayir">Vazgeç</button><button class="btn kirmizi" id="evet">${esc(buton)}</button></div>`,
      () => coz(false));
    m.el.querySelector('#hayir').onclick = () => m.kapat();
    m.el.querySelector('#evet').onclick = () => { m.el.remove(); coz(true); };
  });
}

function odaOlusturModal() {
  const m = modalAc(`
    <form class="ic" id="odaForm">
      <h2>Oda oluştur</h2>
      <p class="alt">Her odanın bir sesli kanalı ve bir yazılı sohbeti olur. Odayı açan kişi onu kilitleyebilir veya silebilir.</p>
      <div class="alan"><label>Oda adı</label><input id="odaAd" maxlength="32" placeholder="ör. Oyun gecesi" required></div>
      <div class="alan"><label>Sesli kanal kişi sınırı</label>
        <select id="odaKap">${[2, 3, 4, 5, 6, 8, 10].map((n) => `<option ${n === 6 ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="hata-yazi" id="odaHata"></div>
    </form>
    <div class="ayak"><button class="btn bos" id="vazgec">Vazgeç</button><button class="btn" id="olustur">Oluştur</button></div>`);
  const gonder = (e) => {
    e?.preventDefault();
    socket.emit('oda:olustur', { ad: m.el.querySelector('#odaAd').value, kapasite: m.el.querySelector('#odaKap').value }, (r) => {
      if (r.hata) m.el.querySelector('#odaHata').textContent = r.hata;
      else { m.kapat(); bildir('Oda oluşturuldu', 'basari'); }
    });
  };
  m.el.querySelector('#odaForm').onsubmit = gonder;
  m.el.querySelector('#olustur').onclick = gonder;
  m.el.querySelector('#vazgec').onclick = m.kapat;
}

function yeniDmModal() {
  const kisiler = S.durum.kullanicilar.filter((k) => k.id !== S.ben.id);
  const m = modalAc(`
    <div class="ic">
      <h2>Özel mesaj</h2>
      <p class="alt">Kime yazmak istiyorsun?</p>
      <div class="alan"><input id="dmAra" placeholder="Ara…" autocomplete="off"></div>
      <div id="dmKisiler" class="secim-listesi"></div>
    </div>
    <div class="ayak"><button class="btn bos" id="dmKapat">Kapat</button></div>`);
  const q = (s) => m.el.querySelector(s);
  const listele = () => {
    const ara = q('#dmAra').value.trim().toLocaleLowerCase('tr');
    const liste = kisiler.filter((k) => k.ad.toLocaleLowerCase('tr').includes(ara));
    q('#dmKisiler').innerHTML = liste.map((k) => `
      <button class="secim" data-kid="${k.id}">${avatar(k, 'o', true)}<span>${esc(k.ad)}</span><small>${k.cevrimici ? 'çevrimiçi' : 'çevrimdışı'}</small></button>`).join('')
      || '<p class="bos-yazi">Kimse bulunamadı.</p>';
  };
  listele();
  q('#dmAra').addEventListener('input', listele);
  q('#dmKisiler').addEventListener('click', (e) => {
    const b = e.target.closest('[data-kid]');
    if (!b) return;
    m.kapat();
    gorunumAc(dmKanali(S.ben.id, +b.dataset.kid));
  });
  q('#dmKapat').onclick = m.kapat;
  q('#dmAra').focus();
}

// Ses bağlantısının ayrıntıları: kişi başına ping, kayıp, titreşim, bağlantı türü
function baglantiAyrintilari() {
  const m = modalAc(`
    <div class="ic"><h2>Bağlantı durumu</h2>
      <p class="alt">Değerler 2 saniyede bir güncellenir. <b>Aktarma</b>: ses doğrudan değil, TURN sunucusu üzerinden geçiyor.
        ${S.ipGizle ? '<br><b style="color:var(--yesil)">IP adresin gizli:</b> karşı taraf sadece aktarma sunucusunun adresini görüyor.' : ''}</p>
      <div id="baAyrinti"></div></div>
    <div class="ayak"><button class="btn" id="baKapat">Kapat</button></div>`, () => clearInterval(z));
  const ciz = () => {
    const satirlar = [...S.peers.values()].map((p) => {
      const k = kullanici(p.kullaniciId) || { id: p.kullaniciId, ad: '?' };
      const s = p.istat;
      return `<tr><td>${avatar(k, 'k')} ${esc(k.ad)}</td>
        <td>${s ? sinyal(s.seviye, 14) + ' ' + ['—', 'Zayıf', 'Orta', 'İyi'][s.seviye ?? 0] : esc(p.pc.connectionState)}</td>
        <td>${s?.rtt != null ? s.rtt + ' ms' : '—'}</td><td>${s ? s.kayip + '%' : '—'}</td>
        <td>${s?.jitter != null ? s.jitter + ' ms' : '—'}</td>
        <td>${s ? (s.aktarma ? 'Aktarma' : 'Doğrudan') : '—'}</td>
        <td>${s?.gelenKbps != null ? `↓${s.gelenKbps} ↑${s.gidenKbps ?? '—'}` : '—'}</td></tr>`;
    }).join('');
    m.el.querySelector('#baAyrinti').innerHTML = satirlar
      ? `<div class="tablo-kap"><table class="tablo"><thead><tr><th>Kişi</th><th>Kalite</th><th>Ping</th><th>Kayıp</th><th>Titreşim</th><th>Yol</th><th>kbit/s</th></tr></thead><tbody>${satirlar}</tbody></table></div>`
      : '<p class="bos-yazi">Odada senden başka kimse yok.</p>';
  };
  ciz();
  const z = setInterval(ciz, 2000);
  m.el.querySelector('#baKapat').onclick = m.kapat;
}

async function ayarlarModal() {
  let testAkis = null, testAnaliz = null, dongu = null;

  const m = modalAc(`
    <div class="ic">
      <h2>Ayarlar</h2>
      <p class="alt">${esc(S.ben.ad)}${S.ben.admin ? ' · admin' : ''}${S.ben.eposta ? ' · ' + esc(S.ben.eposta) : ''}</p>

      <div class="alan"><label>Mikrofon</label><select id="aMik"><option value="">Varsayılan</option></select></div>
      <div class="alan" id="aCikisAlan"><label>Hoparlör / kulaklık</label><select id="aCikis"><option value="">Varsayılan</option></select></div>
      <div class="alan"><label>Mikrofon testi — konuş, çubuk dolsun</label><div class="mikrofon-test"><div id="aSeviye"></div></div></div>
      <div class="alan"><label>Gürültü engelleme</label>
        <select id="aGurultu">
          <option value="tarayici">Tarayıcının kendi engellemesi (önerilen)</option>
          <option value="rnnoise">RNNoise — yapay zekâ ile (deneysel)</option>
          <option value="kapali">Kapalı</option>
        </select>
        <div class="ipucu" id="aGurultuIpucu"></div></div>
      <label class="onay-kutusu"><span>Ses efektleri (giriş/çıkış, özel mesaj)</span><input type="checkbox" id="aEfekt" ${S.efektler ? 'checked' : ''}></label>
      <label class="onay-kutusu"><span>IP adresimi gizle</span><input type="checkbox" id="aIpGizle" ${S.ipGizle ? 'checked' : ''}></label>
      <div class="ipucu" id="aIpIpucu">Sesin her zaman aktarma sunucusu (TURN) üzerinden geçer; sohbetteki diğer kişiler senin IP adresini göremez.
        Ses biraz daha gecikebilir. Sesin şifreli olduğu için aktarma sunucusu da konuşmayı duyamaz.</div>

      <hr>
      <form id="sifreForm">
        <div class="alan"><label>Mevcut şifre</label><input type="password" id="aEski" autocomplete="current-password"></div>
        <div class="alan"><label>Yeni şifre (en az 8 karakter)</label><input type="password" id="aYeni" autocomplete="new-password"></div>
        <div class="alan"><label>Yeni şifre (tekrar)</label><input type="password" id="aYeni2" autocomplete="new-password"></div>
        <div class="hata-yazi" id="aSifreHata"></div>
        <button class="btn gri" type="submit">Şifreyi değiştir</button>
      </form>
      <p class="surum-yazi">${esc(S.uygulama)} · sürüm ${esc(S.surum || '?')}</p>
    </div>
    <div class="ayak"><button class="btn kirmizi" id="aCikis2">Çıkış yap</button><button class="btn" id="aKapat">Tamam</button></div>`,
    () => { clearInterval(dongu); if (testAkis !== S.yerelAkis) akisKapat(testAkis); });

  const q = (s) => m.el.querySelector(s);
  q('#aKapat').onclick = m.kapat;

  const ipucu = {
    tarayici: 'Hafif ve her tarayıcıda çalışır. Çoğu ortam için yeterli.',
    rnnoise: 'Klavye, fan, köpek havlaması gibi sesleri daha iyi bastırır. İşlemciyi biraz daha fazla kullanır. Beğenmezsen buradan geri alabilirsin.',
    kapali: 'Ses hiç işlenmez. Sessiz ortamda ve iyi bir mikrofonla en doğal sesi verir.',
  };
  q('#aGurultu').value = S.gurultuModu;
  q('#aGurultuIpucu').textContent = ipucu[S.gurultuModu];

  // Mikrofon testi: görüşmedeysen mevcut akışı, değilsen geçici bir akış kullan
  async function testBaslat() {
    if (testAkis && testAkis !== S.yerelAkis) akisKapat(testAkis);
    try {
      testAkis = S.yerelAkis || (await mikrofonAkisiAl(S.mikrofonId));
      testAnaliz = S.yerelAkis ? S.yerelAnaliz : analizOlustur(testAkis);
    } catch (e) { bildir(mikHatasi(e), 'hata'); }
  }
  await testBaslat();
  dongu = setInterval(() => {
    if (!testAnaliz) return;
    const kapali = testAkis === S.yerelAkis && (S.susturuldu || S.sagir);
    q('#aSeviye').style.width = kapali ? '0' : Math.min(100, seviyeOlc(testAnaliz) * 600) + '%';
  }, 60);

  // Cihaz listesi (izin verildikten sonra isimler görünür)
  const cihazlar = await navigator.mediaDevices.enumerateDevices();
  for (const c of cihazlar) {
    const hedef = c.kind === 'audioinput' ? q('#aMik') : c.kind === 'audiooutput' ? q('#aCikis') : null;
    if (!hedef || c.deviceId === 'default' || !c.deviceId) continue;
    hedef.insertAdjacentHTML('beforeend', `<option value="${esc(c.deviceId)}">${esc(c.label || 'Cihaz')}</option>`);
  }
  q('#aMik').value = S.mikrofonId;
  q('#aCikis').value = S.cikisId;
  if (!('setSinkId' in HTMLMediaElement.prototype)) q('#aCikisAlan').classList.add('gizli');

  q('#aMik').onchange = async (e) => {
    S.mikrofonId = e.target.value;
    ayar.yaz('mikrofonId', S.mikrofonId);
    try { await mikrofonDegistir(); } catch (err) { bildir(mikHatasi(err), 'hata'); }
    await testBaslat();
  };
  q('#aCikis').onchange = (e) => {
    S.cikisId = e.target.value;
    ayar.yaz('cikisId', S.cikisId);
    S.peers.forEach((p) => p.ses?.setSinkId?.(S.cikisId).catch(() => {}));
  };
  q('#aGurultu').onchange = async (e) => {
    S.gurultuModu = e.target.value;
    ayar.yaz('gurultuModu', S.gurultuModu);
    q('#aGurultuIpucu').textContent = ipucu[S.gurultuModu];
    e.target.disabled = true;
    try { await mikrofonDegistir(); } catch (err) { bildir(mikHatasi(err), 'hata'); }
    await testBaslat();
    e.target.disabled = false;
    if (S.gurultuModu === 'rnnoise' && RNN.modul) bildir('RNNoise açık. Arkadaşına sesinin nasıl geldiğini sor.', 'basari');
  };
  q('#aEfekt').onchange = (e) => { S.efektler = e.target.checked; ayar.yaz('efektler', S.efektler); };
  await iceYenile();
  if (!turnVar() && !S.ipGizle) {
    q('#aIpGizle').disabled = true;
    q('#aIpIpucu').textContent = 'Bu sunucuda ses aktarma (TURN) ayarlı olmadığı için IP gizleme kullanılamıyor.';
  }
  q('#aIpGizle').onchange = (e) => {
    S.ipGizle = e.target.checked;
    ayar.yaz('ipGizle', S.ipGizle);
    // Görüşmedeysek bağlantıları yeni ayarla yeniden kur
    if (S.odaId != null) {
      const o = S.odaId;
      odadanAyril();
      setTimeout(() => odayaKatil(o), 500);
      bildir(S.ipGizle ? 'IP adresin gizlenerek yeniden bağlanılıyor…' : 'Yeniden bağlanılıyor…', 'basari');
    }
  };

  q('#sifreForm').onsubmit = async (e) => {
    e.preventDefault();
    const hata = q('#aSifreHata');
    hata.textContent = '';
    if (q('#aYeni').value !== q('#aYeni2').value) { hata.textContent = 'Yeni şifreler eşleşmiyor'; return; }
    const r = await fetch('/api/sifre', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eski: q('#aEski').value, yeni: q('#aYeni').value }),
    });
    const v = await r.json();
    if (!r.ok) { hata.textContent = v.hata; return; }
    q('#sifreForm').reset();
    bildir('Şifre değiştirildi. Diğer cihazlardaki oturumların kapatıldı.', 'basari');
  };

  q('#aCikis2').onclick = async () => {
    sesiKapat();
    await fetch('/api/cikis', { method: 'POST' });
    location.replace('/giris.html');
  };
}

// ======================================================================
//  Bildirimler
// ======================================================================
function bildir(mesaj, tur = '', tiklaninca) {
  const el = document.createElement('div');
  el.className = 'bildirim ' + tur;
  el.textContent = mesaj;
  if (tiklaninca) { el.classList.add('tiklanir'); el.onclick = () => { el.remove(); tiklaninca(); }; }
  $('bildirimler').appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

// Kendiliğinden kaybolmayan, düğmeli bildirim
function duyuru(mesaj, dugme, eylem) {
  const el = document.createElement('div');
  el.className = 'bildirim duyuru';
  el.innerHTML = `<span>${esc(mesaj)}</span><button class="btn kucuk">${esc(dugme)}</button><button class="ikon-btn kapat-x" title="Kapat">×</button>`;
  el.querySelector('.btn').onclick = () => { el.remove(); eylem(); };
  el.querySelector('.kapat-x').onclick = () => el.remove();
  $('bildirimler').appendChild(el);
}

// ======================================================================
//  Geçici şifreyle girenlerden yeni şifre iste (kapatılamaz pencere)
// ======================================================================
function zorunluSifreDegistir() {
  return new Promise((coz) => {
    const m = modalAc(`
      <form class="ic" id="zsForm">
        <h2>Yeni şifre belirle</h2>
        <p class="alt">Şifren bir admin tarafından sıfırlandı. Devam etmek için kendi şifreni belirle.</p>
        <div class="alan"><label>Geçici şifre</label><input type="password" id="zsEski" autocomplete="current-password" required></div>
        <div class="alan"><label>Yeni şifre (en az 8 karakter)</label><input type="password" id="zsYeni" autocomplete="new-password" required></div>
        <div class="alan"><label>Yeni şifre (tekrar)</label><input type="password" id="zsYeni2" autocomplete="new-password" required></div>
        <div class="hata-yazi" id="zsHata"></div>
      </form>
      <div class="ayak"><button class="btn bos" id="zsCikis">Çıkış yap</button><button class="btn" id="zsKaydet">Kaydet</button></div>`,
      null, { kapatilamaz: true });
    const q = (x) => m.el.querySelector(x);
    q('#zsCikis').onclick = async () => { await fetch('/api/cikis', { method: 'POST' }); location.replace('/giris.html'); };
    const gonder = async (e) => {
      e?.preventDefault();
      q('#zsHata').textContent = '';
      if (q('#zsYeni').value !== q('#zsYeni2').value) { q('#zsHata').textContent = 'Yeni şifreler eşleşmiyor'; return; }
      const r = await fetch('/api/sifre', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eski: q('#zsEski').value, yeni: q('#zsYeni').value }) });
      const v = await r.json();
      if (!r.ok) { q('#zsHata').textContent = v.hata; return; }
      m.el.remove();
      bildir('Yeni şifren kaydedildi', 'basari');
      coz();
    };
    q('#zsForm').onsubmit = gonder;
    q('#zsKaydet').onclick = gonder;
  });
}

// ======================================================================
//  Yönetim paneli (sadece admin): genel bakış, kullanıcılar, kayıtlar, ayarlar
// ======================================================================
function yonetimRozetiCiz() {
  const b = $('btnYonetim');
  if (!b || !S.ben) return;
  b.classList.toggle('gizli', !S.ben.admin);
  if (!b.dataset.hazir) { b.innerHTML = ikon('panel', 18) + '<span class="sayi-rozet gizli">0</span>'; b.dataset.hazir = '1'; }
  const n = S.bekleyen || 0;
  b.querySelector('.sayi-rozet').textContent = n;
  b.querySelector('.sayi-rozet').classList.toggle('gizli', !n);
  b.title = n ? `Yönetim paneli · ${n} başvuru onay bekliyor` : 'Yönetim paneli';
}

const tarih = (t) => (t ? new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
const boyutYazi = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
function sureYazi(ms) {
  const dk = Math.floor(ms / 60000), sa = Math.floor(dk / 60), gun = Math.floor(sa / 24);
  return gun ? `${gun} gün ${sa % 24} sa` : sa ? `${sa} sa ${dk % 60} dk` : `${dk} dk`;
}

async function api(yol, yontem = 'GET', govde) {
  try {
    const r = await fetch('/api/admin/' + yol, {
      method: yontem,
      headers: govde ? { 'Content-Type': 'application/json' } : {},
      body: govde ? JSON.stringify(govde) : undefined,
    });
    const v = await r.json().catch(() => ({}));
    if (!r.ok) { bildir(v.hata || 'İşlem yapılamadı', 'hata'); return null; }
    return v;
  } catch { bildir('Sunucuya ulaşılamadı', 'hata'); return null; }
}

function yonetimPaneli(sekme = S.bekleyen ? 'kullanicilar' : 'genel') {
  const SEKMELER = [['genel', 'Genel bakış'], ['kullanicilar', 'Kullanıcılar'], ['kayitlar', 'Kayıtlar'], ['ayarlar', 'Ayarlar']];
  const m = modalAc(`
    <div class="panel-ust"><h2>Yönetim paneli</h2>
      <div class="sekmeler">${SEKMELER.map(([k, ad]) => `<button class="sekme" data-sekme="${k}">${ad}</button>`).join('')}</div></div>
    <div class="ic" id="pnIc"></div>
    <div class="ayak"><button class="btn" id="pnKapat">Kapat</button></div>`, null, { genis: true });
  const q = (s) => m.el.querySelector(s);
  q('#pnKapat').onclick = m.kapat;
  const ac = (s) => {
    m.el.querySelectorAll('.sekme').forEach((b) => b.classList.toggle('secili', b.dataset.sekme === s));
    q('#pnIc').onclick = null;
    q('#pnIc').innerHTML = '<p class="bos-yazi">Yükleniyor…</p>';
    ({ genel: panelGenel, kullanicilar: panelKullanicilar, kayitlar: panelKayitlar, ayarlar: panelAyarlar })[s](q('#pnIc'), ac);
  };
  m.el.querySelector('.sekmeler').addEventListener('click', (e) => { const b = e.target.closest('[data-sekme]'); if (b) ac(b.dataset.sekme); });
  ac(sekme);
}

async function panelGenel(el, ac) {
  const o = await api('ozet');
  if (!o) { el.innerHTML = '<p class="bos-yazi">Bilgi alınamadı.</p>'; return; }
  const kart = (baslik, deger, alt = '', eylem = '') => `<div class="kart ${eylem ? 'tiklanir' : ''}" ${eylem ? `data-git="${eylem}"` : ''}><span>${baslik}</span><b>${deger}</b><small>${alt}</small></div>`;
  const k = o.kullanicilar;
  el.innerHTML = `
    <div class="kartlar">
      ${kart('Çevrimiçi', o.cevrimici, `${o.seste} kişi seste`)}
      ${kart('Kullanıcılar', k.aktif, [k.onay && `${k.onay} onay bekliyor`, k.eposta && `${k.eposta} e-posta bekliyor`, k.engelli && `${k.engelli} engelli`].filter(Boolean).join(' · ') || 'bekleyen yok', 'kullanicilar')}
      ${kart('Mesajlar', o.mesajlar.toplam.toLocaleString('tr-TR'), `bugün ${o.mesajlar.bugun}`)}
      ${kart('Odalar', o.odalar)}
      ${kart('Uyarı / hata', o.uyarilar24s, 'son 24 saat', 'kayitlar')}
      ${kart('Çalışma süresi', sureYazi(Date.now() - o.baslangic), 'son yeniden başlatmadan beri')}
      ${kart('Bellek', boyutYazi(o.bellek), 'uygulamanın kullandığı')}
      ${kart('Veritabanı', boyutYazi(o.veritabani), `${o.yedekSayisi} yedek saklanıyor`)}
    </div>
    <div class="bilgi-tablo">
      <div><span>Sürüm</span><b>${esc(o.surum)}</b></div>
      <div><span>Node.js</span><b>${esc(o.node)}</b></div>
      <div><span>Ses aktarma (TURN)</span><b>${esc(o.ses)}</b></div>
      <div><span>E-posta</span><b>${esc(o.eposta)}</b></div>
      <div><span>Son yedek</span><b>${o.sonYedek ? `${tarih(o.sonYedek.zaman)} · ${boyutYazi(o.sonYedek.boyut)}` : 'yok'}</b></div>
    </div>
    <div class="dugme-satiri">
      <button class="btn gri kucuk" id="pgYedek">${ikon('veritabani', 14)} Şimdi yedek al</button>
      <a class="btn gri kucuk" href="/api/admin/yedek/indir" download>${ikon('indir', 14)} Yedeği bilgisayara indir</a>
    </div>
    <p class="ipucu">Veritabanı her gün kendiliğinden yedeklenir (son 7 gün saklanır). Güncelleme betiği de güncellemeden önce yedek alır.</p>`;
  el.querySelectorAll('[data-git]').forEach((b) => (b.onclick = () => ac(b.dataset.git)));
  el.querySelector('#pgYedek').onclick = async () => {
    const v = await api('yedek', 'POST');
    if (v) { bildir(`Yedek alındı (${boyutYazi(v.boyut)})`, 'basari'); panelGenel(el, ac); }
  };
}

async function panelKullanicilar(el) {
  const liste = await api('kullanicilar');
  if (!liste) { el.innerHTML = '<p class="bos-yazi">Liste alınamadı.</p>'; return; }
  const bekleyen = liste.filter((k) => k.asama === 'onay');
  const eposta = liste.filter((k) => k.asama === 'eposta');
  const digerleri = liste.filter((k) => k.asama === 'aktif' || k.asama === 'engelli');
  const etiket = { aktif: '', engelli: '<span class="durum-etiket kirmizi">ENGELLİ</span>' };

  const satir = (k, dugmeler) => `
    <div class="yn-satir" data-id="${k.id}" data-ad="${esc(k.ad)}">
      ${avatar(k, 'o', k.asama === 'aktif')}
      <div class="yn-bilgi"><b>${esc(k.ad)}${k.admin ? '<span class="rozet">ADMİN</span>' : ''}${etiket[k.asama] || ''}</b>
        <span>${k.eposta ? esc(k.eposta) + (k.epostaDogrulandi ? '' : ' (doğrulanmadı)') + ' · ' : ''}kayıt ${tarih(k.olusturma)}${k.sonGiris ? ' · son giriş ' + tarih(k.sonGiris) : ''}</span></div>
      <div class="yn-islem">${dugmeler}</div>
    </div>`;

  let html = `<div class="grup-baslik">Onay bekleyenler — ${bekleyen.length}</div>`;
  html += bekleyen.length ? bekleyen.map((k) => satir(k, `
      <button class="btn kucuk" data-is="onayla">Onayla</button>
      <button class="btn kucuk kirmizi" data-is="reddet">Reddet</button>`)).join('')
    : '<p class="bos-yazi">Bekleyen başvuru yok.</p>';
  if (eposta.length) {
    html += `<div class="grup-baslik">E-postasını doğrulamadı — ${eposta.length}</div>`;
    html += eposta.map((k) => satir(k, `
      <button class="btn kucuk gri" data-is="eposta-onayla" title="Kod gelmediyse e-postayı elle onayla">E-postayı onayla</button>
      <button class="btn kucuk kirmizi" data-is="sil">Sil</button>`)).join('');
  }
  html += `<div class="grup-baslik">Kullanıcılar — ${digerleri.length}</div>`;
  html += digerleri.map((k) => satir(k, k.id === S.ben.id ? '<span class="bos-yazi">sen</span>' : `
      <button class="ikon-btn" data-is="sifre-sifirla" title="Şifresini sıfırla">${ikon('anahtar', 16)}</button>
      <button class="ikon-btn" data-is="oturumlari-kapat" title="Tüm cihazlardan çıkış yaptır">${ikon('cikis', 16)}</button>
      <button class="ikon-btn" data-is="admin" title="${k.admin ? 'Adminliği al' : 'Admin yap'}">${ikon('kalkan', 16)}</button>
      <button class="ikon-btn" data-is="engelle" title="${k.asama === 'engelli' ? 'Engeli kaldır' : 'Engelle'}">${ikon('engel', 16)}</button>
      <button class="ikon-btn" data-is="sil" title="Hesabı sil">${ikon('cop', 16)}</button>`)).join('');
  el.innerHTML = html;

  el.onclick = async (e) => {
    const b = e.target.closest('[data-is]');
    if (!b) return;
    const satirEl = b.closest('.yn-satir');
    const id = +satirEl.dataset.id;
    const ad = satirEl.dataset.ad;
    const is = b.dataset.is;
    const sorular = {
      reddet: ['Başvuruyu reddet', `<b>${esc(ad)}</b> adlı başvuru silinecek.`, 'Reddet'],
      sil: ['Hesabı sil', `<b>${esc(ad)}</b> hesabı ve özel mesajları kalıcı olarak silinecek. Oda sohbetlerindeki mesajları "silinmiş kullanıcı" olarak kalır.`, 'Sil'],
      admin: ['Adminlik', `<b>${esc(ad)}</b> için adminlik durumu değiştirilecek.`, 'Değiştir'],
      'sifre-sifirla': ['Şifre sıfırla', `<b>${esc(ad)}</b> için geçici bir şifre üretilecek ve tüm oturumları kapanacak.`, 'Sıfırla'],
      'oturumlari-kapat': ['Çıkış yaptır', `<b>${esc(ad)}</b> tüm cihazlarda oturumdan çıkarılacak. Şifresiyle tekrar girebilir.`, 'Çıkış yaptır'],
      engelle: ['Engelle / engeli kaldır', `<b>${esc(ad)}</b> için engel durumu değiştirilecek. Engellenen kişi giriş yapamaz.`, 'Değiştir'],
    };
    if (sorular[is] && !(await onayla(...sorular[is]))) return;

    const yol = is === 'sil' ? `kullanicilar/${id}` : `kullanicilar/${id}/${is}`;
    const v = await api(yol, is === 'sil' ? 'DELETE' : 'POST');
    if (!v) return;
    if (is === 'sifre-sifirla') {
      const g = modalAc(`
        <div class="ic"><h2>Geçici şifre</h2>
          <p class="alt"><b>${esc(ad)}</b> bu şifreyle giriş yapınca kendi şifresini belirlemesi istenecek. Bu pencereyi kapatınca şifre bir daha gösterilmez.</p>
          <div class="gecici-sifre">${esc(v.geciciSifre)}</div></div>
        <div class="ayak"><button class="btn gri" id="gsKopyala">Kopyala</button><button class="btn" id="gsKapat">Tamam</button></div>`);
      g.el.querySelector('#gsKapat').onclick = g.kapat;
      g.el.querySelector('#gsKopyala').onclick = () => navigator.clipboard?.writeText(v.geciciSifre).then(() => bildir('Kopyalandı', 'basari'));
    } else {
      bildir({ onayla: `${ad} onaylandı`, reddet: 'Başvuru reddedildi', sil: 'Hesap silindi', engelle: 'Engel durumu değişti',
        admin: 'Adminlik değişti', 'eposta-onayla': 'E-posta onaylandı', 'oturumlari-kapat': `${ad} tüm cihazlardan çıkarıldı` }[is], 'basari');
    }
    panelKullanicilar(el);
  };
}

async function panelKayitlar(el) {
  el.innerHTML = `
    <div class="filtreler">
      <select id="kyTur">
        <option value="">Tüm kayıtlar</option><option value="giris">Giriş / çıkış</option><option value="hesap">Hesap</option>
        <option value="admin">Admin işlemleri</option><option value="oda">Odalar</option><option value="ses">Sesli sohbet</option><option value="sistem">Sistem</option>
      </select>
      <input id="kyAra" placeholder="Ara: kullanıcı, IP, metin…" autocomplete="off">
      <label class="kucuk-onay"><input type="checkbox" id="kySorun"> Sadece uyarı/hata</label>
    </div>
    <div class="tablo-kap"><table class="tablo kayit-tablo"><thead><tr><th>Zaman</th><th></th><th>Tür</th><th>Kullanıcı</th><th>Olay</th><th>IP</th></tr></thead><tbody id="kyListe"></tbody></table></div>
    <div class="dugme-satiri"><button class="btn gri kucuk gizli" id="kyDaha">Daha eski kayıtlar</button></div>`;
  const q = (s) => el.querySelector(s);
  const TUR = { giris: 'Giriş', hesap: 'Hesap', admin: 'Admin', oda: 'Oda', ses: 'Ses', sistem: 'Sistem' };
  let sonId = 0;
  async function yukle(ekle = false) {
    const p = new URLSearchParams({ tur: q('#kyTur').value, ara: q('#kyAra').value, seviye: q('#kySorun').checked ? 'sorun' : '' });
    if (ekle && sonId) p.set('once', sonId);
    const v = await api('kayitlar?' + p);
    if (!v) return;
    const html = v.kayitlar.map((k) => `
      <tr class="sv-${k.seviye}"><td class="zaman">${new Date(k.zaman).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</td>
        <td><span class="sv-nokta" title="${k.seviye}"></span></td><td><span class="tur-etiket">${TUR[k.tur] || esc(k.tur)}</span></td>
        <td>${esc(k.kullanici_ad || '—')}</td><td class="olay">${esc(k.mesaj)}</td><td class="ip">${esc(k.ip || '')}</td></tr>`).join('');
    if (ekle) q('#kyListe').insertAdjacentHTML('beforeend', html);
    else q('#kyListe').innerHTML = html || '<tr><td colspan="6" class="bos-yazi">Kayıt yok.</td></tr>';
    sonId = v.kayitlar.at(-1)?.id || sonId;
    q('#kyDaha').classList.toggle('gizli', !v.dahaVar);
  }
  let z;
  q('#kyAra').addEventListener('input', () => { clearTimeout(z); z = setTimeout(() => yukle(), 300); });
  q('#kyTur').onchange = () => yukle();
  q('#kySorun').onchange = () => yukle();
  q('#kyDaha').onclick = () => yukle(true);
  yukle();
}

async function panelAyarlar(el) {
  const a = await api('ayarlar');
  if (!a) { el.innerHTML = '<p class="bos-yazi">Ayarlar alınamadı.</p>'; return; }
  const secenek = (liste, deger) => liste.map(([v, ad]) => `<option value="${v}" ${v === deger ? 'selected' : ''}>${ad}</option>`).join('');
  el.innerHTML = `
    <form id="pAyar">
      <div class="alan"><label>Uygulamanın adı</label><input id="paAd" maxlength="32" value="${esc(a.uygulamaAdi)}" required>
        <div class="ipucu">Başlıkta, giriş sayfasında ve e-postalarda görünür.</div></div>
      <label class="onay-kutusu"><span>Yeni kayıtlar açık</span><input type="checkbox" id="paKayit" ${a.kayitAcik ? 'checked' : ''}></label>
      <div class="ipucu" style="margin-bottom:16px">Kapalıyken kimse yeni hesap açamaz (davet ettiğin herkes kaydolduysa kapatabilirsin).</div>
      <div class="alan"><label>Kayıt kodu</label>
        <div class="satir-ici"><input id="paKod" maxlength="40" value="${esc(a.kayitKodu)}" placeholder="Boş: kod sorulmaz (önerilen)" autocomplete="off">
        <button type="button" class="btn gri kucuk" id="paKodUret">Yeni üret</button></div>
        <div class="ipucu">İsteğe bağlı ek kilit. Boşken kayıtta kod sorulmaz: kişi e-postasını doğrular, başvurusu senin onayına düşer.
          Doldurursan kayıt olurken bu kod da istenir.</div></div>
      <div class="alan"><label>Mesaj geçmişi ne kadar saklansın?</label>
        <select id="paMesaj">${secenek([[0, 'Sınırsız'], [30, '30 gün'], [90, '90 gün'], [180, '6 ay'], [365, '1 yıl']], a.mesajSaklamaGun)}</select></div>
      <div class="alan"><label>Kayıtlar (log) ne kadar saklansın?</label>
        <select id="paLog">${secenek([[7, '7 gün'], [30, '30 gün'], [90, '90 gün'], [365, '1 yıl']], a.logSaklamaGun)}</select></div>
      <button class="btn" type="submit">Kaydet</button>
    </form>`;
  const q = (s) => el.querySelector(s);
  q('#paKodUret').onclick = () => {
    const h = 'abcdefghjkmnpqrstuvwxyz23456789';
    q('#paKod').value = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => h[b % h.length]).join('');
  };
  q('#pAyar').onsubmit = async (e) => {
    e.preventDefault();
    const v = await api('ayarlar', 'POST', {
      uygulamaAdi: q('#paAd').value, kayitAcik: q('#paKayit').checked, kayitKodu: q('#paKod').value,
      mesajSaklamaGun: +q('#paMesaj').value, logSaklamaGun: +q('#paLog').value,
    });
    if (v) bildir('Ayarlar kaydedildi', 'basari');
  };
}
