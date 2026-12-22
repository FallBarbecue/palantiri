'use strict';
// Giriş sayfası adımları: giris → kayit → eposta (kod) → onay (bekleme) → uygulama
//                         unuttum → sifirla → giris
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let AYAR = { kayitKoduGerekli: false, eposta: false, kayitAcik: true, ad: '' };
let ben = null;               // giriş yapılmışsa /api/ben yanıtı
let unuttumEposta = '';
let beklemeZamanlayici = null;

async function api(yol, govde) {
  try {
    const r = await fetch('/api/' + yol, govde === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(govde),
    });
    const v = await r.json().catch(() => ({}));
    return { ok: r.ok, durum: r.status, ...v };
  } catch {
    return { ok: false, hata: 'Sunucuya ulaşılamadı' };
  }
}

// ---------- Ekranlar ----------
const EKRAN = {
  giris: () => `
    <h1>Giriş yap</h1><p class="alt">Hesabınla devam et</p>
    <form id="f">
      <div class="alan"><label for="ad">Kullanıcı adı${AYAR.eposta ? ' veya e-posta' : ''}</label>
        <input id="ad" name="username" autocomplete="username" required maxlength="120"></div>
      <div class="alan"><label for="sifre">Şifre</label>
        <input id="sifre" type="password" autocomplete="current-password" required maxlength="100"></div>
      <div class="hata-yazi" id="hata"></div>
      <button class="btn tam" id="gonder">Giriş yap</button>
    </form>
    <div class="baglantilar">${AYAR.kayitAcik ? '<span>Hesabın yok mu? <a data-git="kayit">Kayıt ol</a></span>' : '<span>Yeni kayıtlar şu an kapalı</span>'}
      ${AYAR.eposta ? '<a data-git="unuttum">Şifremi unuttum</a>' : '<span>Şifreni unuttuysan bir admin sıfırlayabilir</span>'}</div>`,

  kayit: () => !AYAR.kayitAcik ? `
    <h1>Kayıtlar kapalı</h1><p class="alt">Bu sunucu şu an yeni hesap kabul etmiyor. Sunucu sahibiyle konuş.</p>
    <div class="baglantilar"><span>Zaten hesabın var mı? <a data-git="giris">Giriş yap</a></span></div>` : `
    <h1>Hesap oluştur</h1><p class="alt">${AYAR.eposta ? 'E-postanı doğruladıktan sonra' : 'Kayıt olduktan sonra'} bir admin hesabını onaylayacak</p>
    <form id="f">
      <div class="alan"><label for="ad">Kullanıcı adı</label>
        <input id="ad" autocomplete="username" required maxlength="20" placeholder="3–20 karakter"></div>
      ${AYAR.eposta ? `<div class="alan"><label for="eposta">E-posta</label>
        <input id="eposta" type="email" autocomplete="email" required maxlength="120"></div>` : ''}
      <div class="alan"><label for="sifre">Şifre</label>
        <input id="sifre" type="password" autocomplete="new-password" required maxlength="100" placeholder="En az 8 karakter"></div>
      <div class="alan"><label for="sifre2">Şifre (tekrar)</label>
        <input id="sifre2" type="password" autocomplete="new-password" required maxlength="100"></div>
      ${AYAR.kayitKoduGerekli ? `<div class="alan"><label for="kod">Kayıt kodu</label>
        <input id="kod" autocomplete="off" required placeholder="Sunucu sahibinden al"></div>` : ''}
      <div class="hata-yazi" id="hata"></div>
      <button class="btn tam" id="gonder">Kayıt ol</button>
    </form>
    <div class="baglantilar"><span>Zaten hesabın var mı? <a data-git="giris">Giriş yap</a></span></div>`,

  eposta: () => ben && !ben.epostaVar ? `
    <h1>E-posta ekle</h1><p class="alt">Devam etmek için hesabına bir e-posta adresi ekle</p>
    <form id="f" data-is="ayarla">
      <div class="alan"><label for="eposta">E-posta</label><input id="eposta" type="email" autocomplete="email" required maxlength="120"></div>
      <div class="hata-yazi" id="hata"></div>
      <button class="btn tam" id="gonder">Kod gönder</button>
    </form>
    <div class="baglantilar"><a data-is="cikis">Çıkış yap</a></div>` : `
    <h1>E-postanı doğrula</h1>
    <div class="bilgi-kutu"><b>${esc(ben?.eposta)}</b> adresine 6 haneli bir kod gönderdik. Gelen kutunda yoksa <b>spam</b> klasörüne de bak.</div>
    <form id="f" data-is="dogrula">
      <div class="alan"><label for="kod">Doğrulama kodu</label>
        <input id="kod" class="kod-girisi" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required></div>
      <div class="hata-yazi" id="hata"></div><div class="basari-yazi" id="basari"></div>
      <button class="btn tam" id="gonder">Doğrula</button>
    </form>
    <div class="baglantilar"><a data-is="tekrar" id="tekrar">Kodu tekrar gönder</a>
      <a data-is="degistir">E-postayı değiştir</a><a data-is="cikis">Çıkış yap</a></div>`,

  onay: () => `
    <div class="bekle-isaret"></div>
    <h1 style="text-align:center">Onay bekleniyor</h1>
    <p class="alt" style="text-align:center">Hesabın oluşturuldu${AYAR.eposta ? ' ve e-postan doğrulandı' : ''}. Bir admin onayladığında bu sayfa kendiliğinden açılacak.</p>
    <div class="bilgi-kutu">Beklerken sayfayı kapatabilirsin. Daha sonra aynı kullanıcı adı ve şifreyle giriş yap.</div>
    <div class="baglantilar" style="justify-content:center"><a data-is="cikis">Çıkış yap</a></div>`,

  unuttum: () => `
    <h1>Şifremi unuttum</h1><p class="alt">Hesabına kayıtlı e-postayı yaz, sana bir sıfırlama kodu gönderelim</p>
    <form id="f">
      <div class="alan"><label for="eposta">E-posta</label><input id="eposta" type="email" autocomplete="email" required maxlength="120" value="${esc(unuttumEposta)}"></div>
      <div class="hata-yazi" id="hata"></div>
      <button class="btn tam" id="gonder">Kod gönder</button>
    </form>
    <div class="baglantilar"><a data-git="giris">Girişe dön</a></div>`,

  sifirla: () => `
    <h1>Yeni şifre</h1>
    <div class="bilgi-kutu">Bu e-posta bir hesaba kayıtlıysa <b>${esc(unuttumEposta)}</b> adresine bir kod gönderdik.</div>
    <form id="f">
      <div class="alan"><label for="kod">Sıfırlama kodu</label>
        <input id="kod" class="kod-girisi" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></div>
      <div class="alan"><label for="sifre">Yeni şifre</label><input id="sifre" type="password" autocomplete="new-password" required maxlength="100" placeholder="En az 8 karakter"></div>
      <div class="alan"><label for="sifre2">Yeni şifre (tekrar)</label><input id="sifre2" type="password" autocomplete="new-password" required maxlength="100"></div>
      <div class="hata-yazi" id="hata"></div>
      <button class="btn tam" id="gonder">Şifreyi değiştir</button>
    </form>
    <div class="baglantilar"><a data-git="unuttum">Kod gelmedi</a><a data-git="giris">Girişe dön</a></div>`,
};

let ekranAdi = 'giris';
function goster(ad, mesaj) {
  ekranAdi = ad;
  clearInterval(beklemeZamanlayici);
  $('kart').innerHTML = EKRAN[ad]();
  if (mesaj) $('hata').textContent = mesaj;
  $('kart').querySelector('input')?.focus();
  if (ad === 'onay') beklemeZamanlayici = setInterval(durumuYokla, 5000);
}

// Giriş yapılmışsa hesabın aşamasına göre doğru ekranı aç
async function durumuYokla() {
  const r = await api('ben');
  if (!r.ok) { ben = null; if (ekranAdi === 'onay' || ekranAdi === 'eposta') goster('giris', r.durum === 401 && ekranAdi === 'onay' ? 'Başvurun reddedildi ya da oturumun kapandı.' : ''); return false; }
  ben = r;
  if (r.asama === 'aktif') { location.replace('/'); return true; }
  if (r.asama === 'engelli') { await api('cikis', {}); goster('giris', 'Bu hesap engellendi.'); return true; }
  if (r.asama !== ekranAdi) goster(r.asama === 'onay' ? 'onay' : 'eposta');
  return true;
}

const hata = (m) => { const h = $('hata'); if (h) h.textContent = m || ''; };
const mesgul = (v) => { const b = $('gonder'); if (b) b.disabled = v; };

// ---------- Formlar ----------
document.addEventListener('submit', async (e) => {
  e.preventDefault();
  hata('');
  const deger = (id) => $(id)?.value ?? '';
  mesgul(true);

  if (ekranAdi === 'giris') {
    const r = await api('giris', { ad: deger('ad'), sifre: deger('sifre') });
    if (!r.ok) hata(r.hata);
    else if (r.asama === 'aktif') return location.replace('/');
    else await durumuYokla();
  }

  else if (ekranAdi === 'kayit') {
    if (deger('sifre') !== deger('sifre2')) hata('Şifreler eşleşmiyor');
    else {
      const r = await api('kayit', { ad: deger('ad'), eposta: deger('eposta'), sifre: deger('sifre'), kayitKodu: deger('kod') });
      if (!r.ok) hata(r.hata);
      else if (r.asama === 'aktif') return location.replace('/');
      else { await durumuYokla(); if (r.epostaHata) hata(r.epostaHata); }
    }
  }

  else if (ekranAdi === 'eposta' && e.target.dataset.is === 'ayarla') {
    const r = await api('eposta/ayarla', { eposta: deger('eposta') });
    if (!r.ok && r.durum !== 429) hata(r.hata);
    else { await durumuYokla(); goster('eposta', r.hata); }
  }

  else if (ekranAdi === 'eposta') {
    const r = await api('eposta/dogrula', { kod: deger('kod') });
    if (!r.ok) { hata(r.hata); $('kod').select(); }
    else await durumuYokla();
  }

  else if (ekranAdi === 'unuttum') {
    unuttumEposta = deger('eposta').trim();
    const r = await api('sifre-unuttum', { eposta: unuttumEposta });
    if (!r.ok) hata(r.hata); else goster('sifirla');
  }

  else if (ekranAdi === 'sifirla') {
    if (deger('sifre') !== deger('sifre2')) hata('Şifreler eşleşmiyor');
    else {
      const r = await api('sifre-sifirla', { eposta: unuttumEposta, kod: deger('kod'), yeni: deger('sifre') });
      if (!r.ok) hata(r.hata);
      else {
        goster('giris');
        $('ad').value = r.ad || unuttumEposta;
        $('sifre').focus();
        $('hata').style.color = 'var(--yesil)';
        $('hata').textContent = 'Şifren değişti, yeni şifrenle giriş yap.';
      }
    }
  }
  mesgul(false);
});

// ---------- Bağlantılar ----------
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-git], [data-is]');
  if (!a || a.tagName === 'FORM') return;
  if (a.dataset.git) return goster(a.dataset.git);
  const is = a.dataset.is;
  if (is === 'cikis') { await api('cikis', {}); ben = null; return goster('giris'); }
  if (is === 'degistir') { ben = { ...ben, epostaVar: false }; return goster('eposta'); }
  if (is === 'tekrar') {
    hata(''); $('basari').textContent = '';
    const r = await api('eposta/gonder', {});
    if (!r.ok) hata(r.hata);
    else {
      $('basari').textContent = 'Yeni kod gönderildi.';
      a.classList.add('pasif');
      let kalan = 60;
      const t = setInterval(() => {
        if (!document.body.contains(a)) return clearInterval(t);
        a.textContent = --kalan > 0 ? `Tekrar gönder (${kalan})` : 'Kodu tekrar gönder';
        if (kalan <= 0) { a.classList.remove('pasif'); clearInterval(t); }
      }, 1000);
    }
  }
});

// ---------- Başlangıç ----------
(async () => {
  AYAR = { ...AYAR, ...(await api('ayarlar')) };
  if (AYAR.ad) {
    $('logo').textContent = AYAR.ad.toLocaleUpperCase(/[çğıöşüÇĞİÖŞÜ]/.test(AYAR.ad) ? 'tr' : 'en');
    document.title = 'Giriş · ' + AYAR.ad;
  }
  if (!(await durumuYokla())) goster('giris');
})();
