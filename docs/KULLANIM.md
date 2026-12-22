# Palantíri

Discord benzeri, kendi Raspberry Pi'nde çalışan sesli ve yazılı sohbet. Arkadaşların sadece bir
linke tıklayarak katılır; veriler senin cihazında kalır. Uygulamanın adını yönetim panelinden
değiştirebilirsin. (Klasör, Docker konteyneri ve paket adı kurulumlar bozulmasın diye `sesli-sohbet` olarak kaldı.)

## Özellikler
- **Sesli sohbet:** odadaki herkes birbirine doğrudan bağlanır (mesh, 6–8 kişiye kadar rahat)
  - Mikrofon / kulaklık kapatma, konuşanın etrafında yeşil halka, kişi başı ses seviyesi, "sadece benim için sustur"
  - **Bağlantı göstergesi:** kişi başı ping, paket kaybı, titreşim, doğrudan mı TURN üzerinden mi (sol alttaki çubuklara tıkla)
  - **Gürültü engelleme:** tarayıcının kendi engellemesi, isteğe bağlı **RNNoise** (yapay zekâ, deneysel) ya da kapalı
  - **IP adresimi gizle** (Ayarlar): ses her zaman aktarma sunucusu (TURN) üzerinden geçer, diğer kişiler IP'ni göremez.
    TURN ayarlı değilse IP'yi açığa çıkarmak yerine bağlanmaz
  - Kopan bağlantıyı yeniden kurma; sunucu yeniden başlarsa aynı odaya kendiliğinden geri dönme
- **Yazılı sohbet:** her odanın kendi sohbeti + kişiler arası **özel mesajlar**
  - Geçmiş saklanır, yukarı kaydırdıkça eski mesajlar yüklenir
  - Okunmamış sayıları, "Yeni mesajlar" çizgisi, "yazıyor…" göstergesi, tıklanabilir bağlantılar
  - Mesaj başına en fazla 2000 karakter, kişi başı hız sınırı (art arda en fazla 5, sonra saniyede 1)
- **Hesaplar:** e-posta doğrulama, admin onayı, şifremi unuttum, kayıt kodu (ayrıntılar aşağıda)
- **Yönetim paneli** (sadece admin, sol üstteki ayar çubukları simgesi)
  - *Genel bakış:* çevrimiçi/seste sayısı, kullanıcılar, mesajlar, uyarılar, çalışma süresi, bellek, veritabanı boyutu, son yedek; tek tıkla yedek al / bilgisayara indir
  - *Kullanıcılar:* onayla, reddet, şifre sıfırla, tüm cihazlardan çıkış yaptır, admin yap, engelle, sil
  - *Kayıtlar:* girişler, hatalı denemeler, admin işlemleri, oda ve ses olayları, hatalar; filtre ve arama
  - *Ayarlar:* uygulamanın adı, yeni kayıtlar açık/kapalı, kayıt kodu, mesaj ve kayıt saklama süresi
- **Güncelleme:** `sudo ./guncelle.sh paket.zip` → yedek, kurulum, kontrol, sorun çıkarsa otomatik geri dönüş
- **Klima ve tabela:** sağ sütunda kırık beyaz çizgilerle bir klima ve en altta ayaklı bir tabela durur. Klimayı sadece admin
  çalıştırır (altındaki düğme), tabela yazısını sadece admin değiştirir (tabelaya tıkla). Değişiklik herkese anında yansır.
- **Telefonda** tek sütun düzen; sohbet açılınca tam ekran, geri düğmesiyle kanallara dönülür

Hafif tutuldu: Node.js'in yerleşik SQLite'ı (ek veritabanı sunucusu yok), sunucu sesi işlemez
(ses doğrudan kişiler arasında akar), RNNoise tamamen tarayıcıda çalışır ve sadece seçilince indirilir.
Pi'de boşta yaklaşık 60–100 MB bellek kullanır.

## Raspberry Pi'ye ilk kurulum

**1. Zip'i Pi'ye kopyala** (Windows PowerShell'den; zip'i Windows'ta açıp yeniden paketleme):

    scp sesli-sohbet.zip <kullanici>@<pi-adi>:~/

**2. Pi'de** (Tailscale SSH ile bağlanıp):

    sudo apt install -y unzip
    unzip -o sesli-sohbet.zip && cd sesli-sohbet
    chmod +x kurulum.sh
    sudo ./kurulum.sh

Betik bağlantı yöntemini sorar, gerekenleri `.env`'e yazar, her şeyi Docker'da başlatır,
sonunda adresi ve kayıt kodunu ekrana basar. Tekrar çalıştırmak güvenlidir.
Ayarları baştan girmek için: `sudo ./kurulum.sh --sifirla`

### Bağlantı yöntemleri

| | 1) Alan adı (Cloudflare) — önerilen | 2) Tailscale Funnel | 3) Sadece Tailscale |
|---|---|---|---|
| Link | `https://ses.alanadin.com` | `https://<pi>.<...>.ts.net` | `https://<pi>.<...>.ts.net` |
| Arkadaşın ne yapar | Linke tıklar | Linke tıklar | Tailscale kurar |
| Modemde port açma | Gerekmez | Gerekmez | Gerekmez |
| Ses her ağda bağlanır mı | Cloudflare TURN ile evet | Cloudflare TURN ile evet | Pi'deki TURN ile evet |

### Cloudflare tüneli Pi'de zaten kuruluysa (kurulumda 1. seçenek)
cloudflared'i Pi'ye sistem servisi olarak kendin kurduysan (`sudo cloudflared service install <jeton>`),
betik tünele dokunmaz. Cloudflare'de yayın adresinin hedefi: **HTTP → `localhost:3000`**.

### Cloudflare hazırlığı (betiğin tüneli kurması, kurulumda 2. seçenek)

1. **Alan adı:** cloudflare.com → *Add a domain* → Free plan. Verilen 2 nameserver'ı alan adını aldığın firmanın panelinde gir.
   Cloudflare alan adını *Active* gösterene kadar bekle (genelde 1 saatten kısa, en fazla 24 saat).
2. **Tünel:** Cloudflare panelinde *Networking → Tunnels* (eski arayüzde *Zero Trust → Networks → Tunnels*)
   → *Create a tunnel* → *Cloudflared* → bir isim ver.
   - Kurulum ekranındaki komutta `eyJ...` ile başlayan uzun metin **tünel jetonu**dur, kopyala (komutu çalıştırma, betik yapacak).
   - *Public hostname / Published application* adımında: Subdomain `ses`, Domain: alan adın, Service **HTTP**, URL **`sohbet:3000`**.
3. **TURN anahtarı:** *Realtime → TURN Server* → *Create* → **Turn Token ID** ve **API Token**'ı kopyala.
   Ayda 1000 GB'a kadar ücretsiz; sesli sohbet saatte yaklaşık 20–30 MB harcar.
4. Pi'de `sudo ./kurulum.sh` → **2** → jetonu, adresi ve TURN bilgilerini yapıştır.

Alan adı henüz aktif değilse yöntem **3** (Funnel) ile hemen başla; TURN anahtarını orada da kullanabilirsin.
Sonra `sudo ./kurulum.sh --sifirla` ile alan adı yöntemine geçersin, hesaplar ve odalar silinmez.

## Güncelleme (tek komut)

Yeni sürüm bir zip olarak gelir. Bilgisayarından Pi'ye kopyala, sonra Pi'de tek komut çalıştır:

    scp Downloads\sesli-sohbet-3.2.1.zip umut@rpb5:~/          # Windows cmd / PowerShell
    ssh umut@rpb5
    cd ~/sesli-sohbet && sudo ./guncelle.sh ~/sesli-sohbet-3.2.1.zip

> **2.x sürümünden ilk kez geçerken** Pi'de henüz `guncelle.sh` yok. Önce onu paketten çıkar:
>
>     unzip -oj ~/sesli-sohbet-3.2.1.zip sesli-sohbet/guncelle.sh -d ~/sesli-sohbet
>     cd ~/sesli-sohbet && sudo ./guncelle.sh ~/sesli-sohbet-3.2.1.zip

Betik sırayla:
1. Paketi açar, bu uygulamaya ait olduğunu ve sürümünü kontrol eder (eski bir sürümse ya da aynıysa sorar)
2. Veritabanının (`yedekler/` içine) ve uygulama dosyalarının (`~/sesli-sohbet-yedekler/`, son 5) yedeğini alır
3. Yeni dosyaları kopyalar; `.env` ayarların, hesaplar, odalar ve mesajlar korunur
4. Yeni sürümü derler. Bu sırada eski sürüm çalışmaya devam eder; derleme başarısız olursa hiçbir şey değişmez
5. Yeni sürümü başlatır ve gerçekten açıldığını kontrol eder; açılmazsa **otomatik olarak eski sürüme döner**

Açık olan sayfalar yeni sürümü kendiliğinden yükler. Sesli sohbetteki kişiler birkaç saniye düşer,
ekrana çıkan **Odaya geri dön** düğmesiyle geri girer. Yazılmakta olan mesaj kaybolmaz.

Güncellemeden memnun kalmazsan:

    sudo ./guncelle.sh --geri-al     # önceki sürüme döner; veritabanını da geri almak isteyip istemediğini sorar

### Faydalı komutlar (proje klasöründe)

    sudo docker compose logs -f sohbet     # uygulama kayıtları (aynıları yönetim panelinde de görünür)
    sudo docker compose logs -f tunel      # Cloudflare tüneli (betiğin kurduğu tünel kullanılıyorsa)
    sudo docker compose ps                 # durum

## Veriler ve yedekler

Tüm veriler `sesli-sohbet_veri` Docker biriminde, tek bir SQLite dosyasındadır
(Pi'de: `/var/lib/docker/volumes/sesli-sohbet_veri/_data/sohbet.db`). Konteyner silinse de kaybolmaz.

| Tablo | İçerik |
|---|---|
| `kullanicilar` | ad, e-posta, şifre özeti (scrypt + tuz), admin/durum, kayıt ve son giriş zamanı |
| `oturumlar` | oturum anahtarının **SHA-256 özeti** (anahtarın kendisi saklanmaz), bitiş zamanı |
| `odalar` | oda adı, kapasite, kilit, açan kişi |
| `mesajlar` / `okunma` | yazılı mesajlar ve kimin nereye kadar okuduğu |
| `loglar` | olay kayıtları (mesaj içerikleri yazılmaz), varsayılan 30 gün |
| `ayarlar` | yönetim panelinden değişen ayarlar |
| `kodlar` | e-posta doğrulama kodlarının özetleri (15 dk geçerli) |

**Yedekler:** her gün otomatik (son 7), elle (panelden, son 5) ve her güncellemeden önce (son 5) alınır,
`_data/yedekler/` içinde durur. Panelden **Yedeği bilgisayara indir** ile bir kopyayı kendi bilgisayarına da alabilirsin.

**Kayıtlar (log):** veritabanında en fazla 50.000 satır ve ayarlanan gün kadar; Docker'ın konsol kayıtları en fazla 3 × 5 MB.

## Hesaplar ve güvenlik

**Kayıt akışı**
1. Kişi linke tıklar, kullanıcı adı, e-posta ve şifre (en az 8 karakter) ile kayıt olur. Kayıt kodu sorulmaz (istersen panelden ek kilit olarak açabilirsin).
2. E-postasına gelen **6 haneli kodu** girer (kod 15 dk geçerli, 5 yanlış denemede iptal, dakikada en fazla 1 yeni kod).
3. Başvuru **admin onayına** düşer. Çevrimiçi adminlere bildirim gelir; panel simgesinde bekleyen sayısı görünür.
4. Admin onaylayınca kişinin bekleme ekranı kendiliğinden uygulamaya geçer.

İlk kayıt olan kişi admin olur ve onay beklemez. E-posta ayarlı değilse 2. adım atlanır.
Aynı e-postayla ikinci hesap açılamaz. Aynı bağlantıdan saatte en fazla 3 kayıt yapılabilir.
Doğrulanmayan başvurular 1 günde, onaylanmayanlar 7 günde silinir. Panelden yeni kayıtları tamamen kapatabilirsin.

**Şifremi unuttum:** giriş ekranındaki bağlantıdan e-postaya sıfırlama kodu gelir. Bu e-postanın bir
hesaba kayıtlı olup olmadığı belli edilmez. Şifre değişince tüm cihazlardaki oturumlar kapanır.

**Alınan önlemler**
- Şifreler `scrypt` + tuz ile, oturum anahtarları özet olarak saklanır; çerez `HttpOnly` + `SameSite=Strict` (+ HTTPS'te `Secure`)
- Kaba kuvvet: aynı IP'den 5 hatalı denemede kilit (30 sn, 1 dk, 2 dk… artar), aynı hesaba farklı yerlerden 10 hatalı denemede hesap kilidi
- "Kullanıcı adı veya şifre yanlış": hangisinin yanlış olduğu söylenmez, kullanıcı yoksa da aynı süre harcanır
- **İçerik Güvenlik Politikası (CSP):** sayfa sadece kendi sunucusundan betik yükler ve sadece kendisine bağlanır;
  ayrıca `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HTTPS'te `HSTS`
- Mesajlar ekrana basılmadan önce kaçışlanır (HTML/betik çalışmaz); özel mesajları sadece iki taraf okuyabilir
- Socket bağlantısında olay başına boyut (64 KB) ve hız sınırı; aşırı istek gönderen bağlantı kesilir
- Uygulama Docker içinde **root olmayan** kullanıcıyla çalışır; `.env` imaja kopyalanmaz
- Uygulama sadece `127.0.0.1`'de dinler; dışarıya sadece Cloudflare tüneli / Tailscale açar, modemde port açılmaz

**Sunucudan yönetim** (örneğin admin kendi şifresini unuttuysa), proje klasöründe:

    sudo docker compose exec -u node sohbet node yonet.js liste
    sudo docker compose exec -u node sohbet node yonet.js sifirla <kullanıcı-adı>    # geçici şifre verir
    sudo docker compose exec -u node sohbet node yonet.js admin <kullanıcı-adı>
    sudo docker compose exec -u node sohbet node yonet.js onayla <kullanıcı-adı>
    sudo docker compose exec -u node sohbet node yonet.js engel-kaldir <kullanıcı-adı>
    sudo docker compose exec -u node sohbet node yonet.js yedek

**E-posta servisi:** `kurulum.sh` ilk kurulumda sorar: Resend (önerilen), Brevo, Gmail ya da başka bir SMTP.
Elle ayarlamak için `.env` (örnek: Resend):

    SMTP_HOST=smtp.resend.com
    SMTP_PORT=465
    SMTP_USER=resend
    SMTP_PASS=re_...API_anahtarı
    SMTP_GONDEREN=noreply@alanadin.com

Uygulama açılışta `E-posta: SMTP (...)` ve `SMTP bağlantısı tamam` yazmalı (`docker compose logs sohbet`).
Servisi sonradan değiştirmek için `.env`'deki SMTP satırlarını düzenleyip `sudo ./kurulum.sh` çalıştır.

**Bilgisayarında e-postasız test:** kodlar terminale yazılır.

    # PowerShell
    $env:EPOSTA_KONSOL=1; npm start
    # cmd
    set EPOSTA_KONSOL=1 && npm start

## Çalıştırma (geliştirme / Windows'ta deneme)

    npm install
    npm start                 # http://localhost:3000

| Değişken     | Varsayılan          | Açıklama                                     |
|--------------|---------------------|----------------------------------------------|
| `PORT`       | 3000                |                                              |
| `UYGULAMA_ADI` | Sesli Sohbet      | Başlangıç adı (panelden değiştirince panel geçerli olur) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_GONDEREN` | (boş) | E-posta gönderimi |
| `EPOSTA_KONSOL` | (boş) | `1` ise e-posta yerine kodları terminale yazar (test) |
| `DB_YOLU`    | `./data/sohbet.db`  | Veritabanı dosyası                           |
| `TZ`         | Europe/Istanbul (Docker) | Saat dilimi (yedek dosya adları)        |
| `CF_TURN_KEY_ID` / `CF_TURN_API_TOKEN` | (boş) | Cloudflare Realtime TURN anahtarı |
| `METERED_URL` | (boş) | Metered Open Relay kimlik bilgisi adresi (kartsız, ayda 20 GB) |
| `TURN_URL` / `TURN_SECRET` | (boş) | Kendi coturn sunucun (Tailscale modu) |

## Kodun yapısı

    server.js            Express + Socket.io, güvenlik başlıkları, kapanış
    src/db.js            SQLite tabloları ve sürüm geçişleri
    src/auth.js          Kayıt/giriş/şifre, oturum, deneme sınırları
    src/eposta.js        E-posta gönderimi ve doğrulama kodları
    src/ice.js           STUN/TURN: Cloudflare, Metered ya da kendi coturn'un
    src/ses.js           Çevrimiçi durum, odalar, WebRTC sinyalleri, mesaj olayları
    src/mesajlar.js      Mesaj geçmişi, özel sohbetler, okunmamış sayıları
    src/yonetim.js       Yönetim paneli uç noktaları
    src/ayarlar.js       Panelden değişen ayarlar
    src/log.js           Olay kayıtları
    src/bakim.js         Saatlik temizlik, günlük yedek
    yonet.js             Sunucudan komut satırıyla yönetim
    kurulum.sh           İlk kurulum
    guncelle.sh          Tek komutla güncelleme / geri alma
    baslat.sh            Konteyner başlangıcı (root olmadan çalıştırır)
    public/index.html    Ana ekran        public/app.js   İstemci (arayüz, WebRTC, mesajlar, panel)
    public/giris.html    Giriş / kayıt    public/giris.js Giriş sayfası adımları
    public/style.css     Görünüm          public/fonts/   Yerel fontlar (Barlow)
    public/vendor/rnnoise/  RNNoise gürültü engelleme (MIT, @sapphi-red/web-noise-suppressor;
                            içindeki RNNoise derlemesi Apache-2.0 @shiguredo/rnnoise-wasm, RNNoise BSD)

## Telefonda
Telefonda tek sütun düzen açılır: kanallar, özel mesajlar ve çevrimiçi listesi. Bir sohbet açınca tam ekran
olur, sol üstteki ok ile geri dönülür. Oda satırındaki konuşma balonu odanın yazılı sohbetini açar.
Görüşme sırasında ekran kararmaz (Wake Lock). iPhone'da Safari'yi arka plana atınca mikrofon durur, uygulamayı önde tut.
