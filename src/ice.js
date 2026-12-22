// WebRTC'nin bağlantı kurmak için kullandığı STUN/TURN sunucuları.
//
// Öncelik sırası:
//   1) Cloudflare Realtime TURN (CF_TURN_KEY_ID + CF_TURN_API_TOKEN): internetteki herkes için,
//      ayda 1000 GB'a kadar ücretsiz. Link ile gelen arkadaşlar için en sağlam seçenek.
//   2) Metered Open Relay (METERED_URL): kredi kartı istemez, ayda 20 GB ücretsiz.
//   3) Kendi coturn sunucun (TURN_URL + TURN_SECRET): Tailscale içindeki cihazlar için.
//   4) Sadece STUN: iki taraf doğrudan bağlanabiliyorsa yeterli.
//
// Kalıcı anahtarlar tarayıcıya hiç gönderilmez; tarayıcı sadece geçici kimlik bilgisi alır.
const crypto = require('crypto');

const { CF_TURN_KEY_ID, CF_TURN_API_TOKEN, TURN_URL, TURN_SECRET, METERED_URL } = process.env;
const VARSAYILAN_STUN = { urls: process.env.STUN_URL || 'stun:stun.cloudflare.com:3478' };

// Cloudflare'den alınan bilgiler 24 saat geçerli; 12 saat önbellekte tutup herkese aynısını veriyoruz
let cfOnbellek = { bitis: 0, sunucular: null };
let cfHataZamani = 0;

async function cloudflareSunuculari() {
  if (!CF_TURN_KEY_ID || !CF_TURN_API_TOKEN) return null;
  if (cfOnbellek.sunucular && cfOnbellek.bitis > Date.now()) return cfOnbellek.sunucular;
  if (Date.now() - cfHataZamani < 60_000) return null;   // hata sonrası 1 dk API'yi yorma
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${CF_TURN_KEY_ID}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${CF_TURN_API_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: 86400 }),
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const { iceServers } = await r.json();
    if (!Array.isArray(iceServers) || !iceServers.length) throw new Error('boş yanıt');
    cfOnbellek = { bitis: Date.now() + 12 * 3600 * 1000, sunucular: iceServers };
    return iceServers;
  } catch (e) {
    cfHataZamani = Date.now();
    require('./log').log('sistem', 'Cloudflare TURN bilgisi alınamadı: ' + e.message, { seviye: 'uyari' });
    return null;
  }
}

// Metered: https://<uygulama>.metered.live/api/v1/turn/credentials?apiKey=... adresi iceServers dizisi döner
let meteredOnbellek = { bitis: 0, sunucular: null };
let meteredHataZamani = 0;
async function meteredSunuculari() {
  if (!METERED_URL) return null;
  if (meteredOnbellek.sunucular && meteredOnbellek.bitis > Date.now()) return meteredOnbellek.sunucular;
  if (Date.now() - meteredHataZamani < 60_000) return null;
  try {
    const r = await fetch(METERED_URL, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const sunucular = await r.json();
    if (!Array.isArray(sunucular) || !sunucular.length) throw new Error('boş yanıt');
    meteredOnbellek = { bitis: Date.now() + 6 * 3600 * 1000, sunucular };
    return sunucular;
  } catch (e) {
    meteredHataZamani = Date.now();
    require('./log').log('sistem', 'Metered TURN bilgisi alınamadı: ' + e.message, { seviye: 'uyari' });
    return null;
  }
}

function coturnSunucusu(kullaniciId) {
  if (!TURN_URL || !TURN_SECRET) return null;
  const username = `${Math.floor(Date.now() / 1000) + 24 * 3600}:${kullaniciId}`;
  const credential = crypto.createHmac('sha1', TURN_SECRET).update(username).digest('base64');
  return { urls: TURN_URL.split(',').map((s) => s.trim()).filter(Boolean), username, credential };
}

async function iceSunuculari(kullaniciId) {
  const sunucular = (await cloudflareSunuculari()) || (await meteredSunuculari()) || [VARSAYILAN_STUN];
  const coturn = coturnSunucusu(kullaniciId);
  return coturn ? [...sunucular, coturn] : sunucular;
}

function iceDurumu() {
  return [CF_TURN_KEY_ID && CF_TURN_API_TOKEN ? 'Cloudflare TURN' : null, METERED_URL ? 'Metered TURN' : null, TURN_URL && TURN_SECRET ? 'coturn' : null]
    .filter(Boolean).join(' + ') || 'sadece STUN';
}

module.exports = { iceSunuculari, iceDurumu };
