"""Ziyaret sayacı (sayac.js): gerçek veritabanına hiçbir şey göndermez; istekler yakalanır.
Site gerçek alan adıyla taklit edilir (sayaç localhost'ta kendini kapatır), dosyalar yerelden verilir.
Kullanım: önce repo kökünde `python3 -m http.server 8765`, sonra `python3 _test/sayac.py`."""
import glob, json, os, re, sys, urllib.request
from playwright.sync_api import sync_playwright

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
YEREL = 'http://localhost:8765'
ALAN = 'https://ismailcosarturizm.com.tr'
MOCK = 'window.__DB=' + open(os.path.join(KOK, '_test', 'db.json'), encoding='utf-8').read() + ';\n' + open(os.path.join(KOK, '_test', 'mock.js'), encoding='utf-8').read()
hata = 0
def kontrol(ok, ad, ayrinti=''):
    global hata
    hata += not ok
    print('✓' if ok else '✗', ad, ayrinti)

# 1) Yayınlanan her sayfada sayaç var (admin hariç)
eksik = []
for f in sorted(glob.glob(os.path.join(KOK, '*.html'))) + [os.path.join(KOK, 'kafile', 'index.html')]:
    ad = os.path.relpath(f, KOK)
    t = open(f, encoding='utf-8').read()
    if (ad in ('admin.html', 'admin-finans.html', 'admin-finans-test.html', 'admin-finans-v2.html', 'admin-finans-v2-test.html')) == bool(re.search(r'<script[^>]+src="[^"]*sayac\.js"', t)): eksik.append(ad)
kontrol(not eksik, 'Sayaç: tüm site sayfalarında ve misafir uygulamasında var, admin panelinde yok', eksik)

# 1b) Her rehber yazısının admin "En çok bakılan sayfalar" ve haftalık mailde okunur bir adı var
adm = open(os.path.join(KOK, 'admin.html'), encoding='utf-8').read(); mail = open(os.path.join(KOK, '_supabase', 'functions', 'dogum-gunu-mail', 'index.ts'), encoding='utf-8').read()
adsiz = [os.path.basename(f) for f in sorted(glob.glob(os.path.join(KOK, 'rehber-*.html'))) if f"'/{os.path.basename(f)}':" not in adm or f'"/{os.path.basename(f)}":' not in mail]
kontrol(not adsiz, 'Ziyaretçi raporu: her rehber yazısının admin panelinde ve haftalık mailde adı var', adsiz)

# 1c) KVKK: misafir uygulaması bölümü (Google Play gizlilik politikası) uygulamanın topladığı her veriyi anlatıyor
kv = open(os.path.join(KOK, 'kvkk.html'), encoding='utf-8').read()
kontrol('id="uygulama"' in kv and 'id="bildirim"' in kv and all(k in kv for k in ['Konum:', 'Bilgi yarışması:', 'Tur sonu anketi:', 'Bildirimler:', 'Ziyaret sayısı:', 'üçüncü kişilerle paylaşmaz']),
        'KVKK: misafir uygulaması bölümü konum, yarışma, anket, bildirim ve sayaç verisini anlatıyor')
kontrol('puanlarınız adınızla kaydedilir' in kv and 'anketi her durumda isimsiz' in kv, 'KVKK: giriş yapınca yarışma puanının adla kaydedildiği, anketin isimsiz kaldığı yazıyor')
kontrol('id="biletler"' in kv and 'Biletler ve vize:' in kv and 'vizenizi yalnızca siz' in kv and 'kullanıcı adı ve şifrenizle' in kv and 'birlikte görünmesini eşleştirdiği' in kv and '15 yaşından küçük' not in kv,
        'KVKK: biletler ve vize (kişisel bağlantı / kullanıcı adı-şifre, birlikte görünen kişiler) anlatılıyor')

# 1d) Android uygulaması (Play Store) siteyi doğrulayabiliyor: assetlinks.json geçerli ve Jekyll onu yayınlıyor
try:
    al = json.load(open(os.path.join(KOK, '.well-known', 'assetlinks.json'), encoding='utf-8'))
    al_ok = al[0]['target']['package_name'] == 'com.ismailcosarturizm.app' and all(re.fullmatch(r'([0-9A-F]{2}:){31}[0-9A-F]{2}', f) for f in al[0]['target']['sha256_cert_fingerprints'])
except Exception as e:
    al_ok = False
kontrol(al_ok and '.well-known' in open(os.path.join(KOK, '_config.yml'), encoding='utf-8').read(),
        'Android uygulaması: .well-known/assetlinks.json geçerli (paket adı, imza parmak izi) ve _config.yml onu yayınlıyor')

# 1e) Sayfa bulunamadı (404): yanlış yazılan adresler doğru sayfaya gidiyor, #KOD korunuyor
import re as _re
_kod404 = open(os.path.join(KOK, '404.html'), encoding='utf-8').read()
_kurallar = _re.search(r'var KURALLAR = (\[.*?\]);', _kod404, _re.S).group(1)
_hedef = lambda yol: next((h for d, h in _re.findall(r"\[/(.*?)/, '(.*?)'\]", _kurallar) if _re.search(d, yol.lower())), None)
_beklenen = {'/aadmin': '/admin.html', '/yonetim': '/admin.html', '/kafle': '/kafile/', '/misafir': '/kafile/', '/umre-turlari': '/umre.html', '/iletisim-sayfasi': '/iletisim.html', '/hac': '/hac.html'}
_yanlis = {y: _hedef(y) for y, h in _beklenen.items() if _hedef(y) != h}
kontrol(not _yanlis and 'location.hash' in _kod404, '404: yanlış yazılan adresler doğru sayfaya gidiyor (/Aadmin → admin, /kafle → misafir uygulaması), #KOD korunuyor', _yanlis)

# 2) Arama motoru / yapay zekâ etiketleri
sys.path.insert(0, os.path.join(KOK, '_araclar'))
import sss_ld
sss = open(os.path.join(KOK, 'sss.html'), encoding='utf-8').read()
m = re.search(r'<!-- SSS-LD:BAS -->\s*<script type="application/ld\+json">(.*?)</script>', sss, re.S)
kontrol(m is not None and json.loads(m.group(1)) == sss_ld.ld(sss) and len(sss_ld.sorular(sss)) > 100,
        'SSS: soru-cevap etiketi (FAQPage) sayfadaki sorularla birebir aynı (soru değişince: python3 _araclar/sss_ld.py)')
bozuk = []
for f in sorted(glob.glob(os.path.join(KOK, '*.html'))):
    for j in re.findall(r'<script type="application/ld\+json">(.*?)</script>', open(f, encoding='utf-8').read(), re.S):
        try: json.loads(j)
        except Exception: bozuk.append(os.path.basename(f))
kontrol(not bozuk, 'Yapısal veri (JSON-LD) tüm sayfalarda geçerli', bozuk)
ana = open(os.path.join(KOK, 'index.html'), encoding='utf-8').read()
bt = re.search(r'<title>(.*?)</title>', ana, re.S).group(1); ac_ = re.search(r'<meta name="description" content="(.*?)"', ana).group(1)
kontrol(30 <= len(bt) <= 65 and 50 <= len(ac_) <= 170, 'Ana sayfa: başlık 30–65, açıklama 50–170 karakter', (len(bt), len(ac_)))
import html as _h
uzun = [(os.path.basename(f), len(_h.unescape(re.search(r'<title>(.*?)</title>', open(f, encoding='utf-8').read(), re.S).group(1))))
        for f in sorted(glob.glob(os.path.join(KOK, '*.html')))]
kontrol(all(n <= 65 for _, n in uzun), 'Tüm sayfa başlıkları 65 karakteri geçmiyor (Google\'da kesilmesin)', [x for x in uzun if x[1] > 65])

# 3) Tur paylaşım sayfaları (t/<id>.html): önizleme etiketleri ve doğru tura yönlendirme
import xml.dom.minidom
tsay = sorted(glob.glob(os.path.join(KOK, 't', '*.html'))); kotu = []
for f in tsay:
    i = os.path.basename(f)[:-5]; s = open(f, encoding='utf-8').read(); hedef = f'https://ismailcosarturizm.com.tr/tur/{i}.html'
    gerek = ['property="og:title"', 'property="og:description"', 'property="og:image" content="https://ismailcosarturizm.com.tr/', 'name="robots" content="noindex',
             f'<link rel="canonical" href="{hedef}">', f'url={hedef}"', f'location.replace("{hedef}"']
    if any(g not in s for g in gerek): kotu.append(i)
kontrol(len(tsay) >= 1 and not kotu, f'Tur paylaşım sayfaları ({len(tsay)} adet): önizleme etiketleri var, doğru tura yönlendiriyor', kotu)
try:
    sm = xml.dom.minidom.parse(os.path.join(KOK, 'sitemap.xml')); locs = [n.firstChild.data for n in sm.getElementsByTagName('loc')]
    kontrol(all(f'https://ismailcosarturizm.com.tr/tur/{os.path.basename(f)[:-5]}.html' in locs for f in tsay) and not any('?' in l for l in locs) and len(locs) == len(set(locs)),
            'Site haritası geçerli; her yayındaki tur içinde, tekrar yok', len(locs))
except Exception as e: kontrol(False, 'Site haritası geçerli XML', e)
# 3b) Tur detay sayfaları (tur/<id>.html): Google her turu ayrı sayfa görsün (kopya sayılmasın)
dsay = sorted(glob.glob(os.path.join(KOK, 'tur', '*.html'))); kotu = []; basliklar = []
for f in dsay:
    i = os.path.basename(f)[:-5]; s_ = open(f, encoding='utf-8').read(); adres = f'https://ismailcosarturizm.com.tr/tur/{i}.html'
    gerek = ['<base href="/">', f'<link rel="canonical" href="{adres}">', f'property="og:url" content="{adres}"', 'name="description" content="',
             f'const turId = "{i}";', '<h1 class="tur-baslik">']
    if any(g not in s_ for g in gerek) or 'Tur Detayı –' in s_: kotu.append(i)
    basliklar.append(re.search(r'<title>(.*?)</title>', s_).group(1))
kontrol({os.path.basename(f) for f in dsay} == {os.path.basename(f) for f in tsay} and not kotu and len(set(basliklar)) == len(basliklar),
        f'Tur detay sayfaları ({len(dsay)} adet): her turun kendi başlığı, açıklaması ve canonical adresi HTML\'de hazır', kotu)

MASA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
def ac(b, yol, ua=MASA, referrer=None, webdriver_gizle=True, yerel=False):
    ctx = b.new_context(user_agent=ua)
    pg = ctx.new_page(); giden = []; errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
    if webdriver_gizle: pg.add_init_script("Object.defineProperty(navigator, 'webdriver', { get: () => false })")
    def site(r, q):
        u = q.url.replace(ALAN, YEREL)
        try:
            with urllib.request.urlopen(u) as y: r.fulfill(status=y.status, body=y.read(), headers={'content-type': y.headers.get('content-type', 'text/html')})
        except Exception: r.fulfill(status=404, body='')
    def kayit(r, q):
        giden.append(json.loads(q.post_data or '{}'))
        r.fulfill(status=204, body='', headers={'access-control-allow-origin': '*'})
    pg.route(re.compile(r'^https?://(?!localhost|ismailcosarturizm\.com\.tr)'), lambda r, q: r.abort())
    pg.route('**cdn.jsdelivr.net/npm/@supabase/**', lambda r, q: r.fulfill(status=200, body=MOCK, headers={'content-type': 'application/javascript'}))
    pg.route('**/rest/v1/rpc/ziyaret_kaydet', kayit)
    pg.route('**/rest/v1/**', lambda r, q: r.fulfill(status=200, body='[]', headers={'content-type': 'application/json', 'access-control-allow-origin': '*'}) if 'ziyaret_kaydet' not in q.url else r.fallback())
    if not yerel: pg.route(ALAN + '/**', site)
    pg.goto((YEREL if yerel else ALAN) + yol, referer=referrer, wait_until='domcontentloaded'); pg.wait_for_timeout(900)
    return ctx, pg, giden, errs

TEL = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36'
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx, pg, g, errs = ac(b, '/index.html', ua=TEL, referrer='https://www.google.com/')
    kontrol(len(g) == 1 and g[0] == {'p_sayfa': '/', 'p_kaynak': 'google.com', 'p_cihaz': 'telefon'} and not errs,
            'Sayaç: ana sayfa bir kez sayılıyor (sayfa "/", kaynak google.com, telefon)', [g, errs])
    kontrol(pg.evaluate('document.cookie') == '' and pg.evaluate('localStorage.length') == 0, 'Sayaç: çerez ve tarayıcı hafızası kullanmıyor')
    ctx.close()
    ctx, pg, g, errs = ac(b, '/tur-detay.html?id=balkan&fbclid=abc')
    kontrol(len(g) == 1 and g[0]['p_sayfa'] == '/tur-detay.html?id=balkan' and g[0]['p_cihaz'] == 'bilgisayar' and g[0]['p_kaynak'] == '',
            'Sayaç: tur detayında hangi tur olduğu kaydediliyor, diğer adres parçaları atılıyor', g)
    ctx.close()
    ctx, pg, g, errs = ac(b, '/umre.html?utm_source=instagram')
    kontrol(len(g) == 1 and g[0]['p_kaynak'] == 'instagram', 'Sayaç: utm_source ile gelen kaynak (instagram) kaydediliyor', g)
    ctx.close()
    ctx, pg, g, errs = ac(b, '/kafile/')
    kontrol(len(g) == 1 and g[0]['p_sayfa'] == '/kafile/', 'Sayaç: misafir uygulamasının açılışı sayılıyor', g)
    ctx.close()
    ctx, pg, g, errs = ac(b, '/index.html', ua='Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')
    kontrol(not g, 'Sayaç: Google botu sayılmıyor', g)
    ctx.close()
    ctx, pg, g, errs = ac(b, '/index.html', webdriver_gizle=False)
    kontrol(not g, 'Sayaç: otomatik tarayıcı (test, bot) sayılmıyor', g)
    ctx.close()
    ctx, pg, g, errs = ac(b, '/index.html', yerel=True)
    kontrol(not g, 'Sayaç: bilgisayardaki denemelerde (localhost) çalışmıyor', g)
    ctx.close()
    # Tur detayında "Bu turu paylaş": t/<id>.html bağlantısı
    tid = json.load(open(os.path.join(KOK, '_test', 'db.json'), encoding='utf-8'))['turlar'][0]['id']
    ctx, pg, g, errs = ac(b, '/tur-detay.html?id=' + tid)
    pg.evaluate("window.__pv = null; navigator.share = function(v){ window.__pv = v; return Promise.resolve(); }")
    pg.click('#turPaylas'); pg.wait_for_timeout(200)
    pv = pg.evaluate('window.__pv') or {}
    kontrol(pv.get('url') == f'https://ismailcosarturizm.com.tr/t/{tid}.html' and pv.get('title') and not errs, 'Tur detayı: "Bu turu paylaş" önizlemeli bağlantıyı (t/…html) paylaşıyor', [pv, errs])
    pg.evaluate("navigator.share = undefined"); pg.click('#turPaylas'); pg.wait_for_timeout(300)
    kontrol('kopyalandı' in pg.inner_text('#turPaylas'), 'Tur detayı: paylaş menüsü olmayan cihazda bağlantı kopyalanıyor')
    ctx.close()
    # Paylaşım sayfası açılınca tura geçiyor (utm korunuyor)
    ctx, pg, g, errs = ac(b, f'/t/{os.path.basename(tsay[0])[:-5]}.html?utm_source=instagram')
    pg.wait_for_timeout(800)
    _tid = os.path.basename(tsay[0])[:-5]  # t/ sayfası artık tur/<id>.html'e (yoksa tur-detay.html?id=) yönlendiriyor
    kontrol(('/tur/' + _tid + '.html' in pg.url or '/tur-detay.html?id=' + _tid in pg.url) and 'utm_source=instagram' in pg.url and any(x.get('p_kaynak') == 'instagram' for x in g), 'Paylaşım sayfası açılınca tur sayfasına geçiyor; Instagram kaynağı sayaca ulaşıyor', [pg.url, g])
    ctx.close()
    # Veritabanına ulaşılamazsa site etkilenmiyor
    ctx = b.new_context(user_agent=MASA); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
    pg.add_init_script("Object.defineProperty(navigator, 'webdriver', { get: () => false })")
    pg.route(re.compile(r'^https?://(?!localhost|ismailcosarturizm\.com\.tr)'), lambda r, q: r.abort())
    pg.route(ALAN + '/**', lambda r, q: r.fulfill(status=200, body=urllib.request.urlopen(q.url.replace(ALAN, YEREL)).read(), headers={'content-type': 'text/html' if q.url.endswith(('.html', '/')) else 'application/javascript' if q.url.endswith('.js') else 'application/octet-stream'}))
    pg.goto(ALAN + '/iletisim.html', wait_until='domcontentloaded'); pg.wait_for_timeout(900)
    kontrol(not errs and pg.locator('form').count() >= 1, 'Sayaç: veritabanına ulaşılamazsa sessizce vazgeçiyor, sayfa normal çalışıyor', errs)
    ctx.close()
    # SSS araması (telefon): sonuçlar kutunun hemen altında, kategori düğmeleri gizleniyor, Enter ilk sonuca götürüyor
    ctx = b.new_context(**p.devices['Pixel 7']); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
    pg.route(re.compile(r'^https?://(?!localhost)'), lambda r, q: r.abort())
    pg.goto(YEREL + '/sss.html', wait_until='domcontentloaded'); pg.wait_for_timeout(500)
    pg.tap('#sssAra'); pg.keyboard.type('bagaj', delay=30); pg.wait_for_timeout(700)
    gor = pg.evaluate("[...document.querySelectorAll('.sss-item')].filter(e => e.offsetParent).length")
    ilk = pg.evaluate("document.querySelector('.sss-item:not([style*=none])').getBoundingClientRect().top - document.getElementById('sssAra').getBoundingClientRect().bottom")
    kontrol(gor >= 3 and not pg.is_visible('.sss-kategoriler') and f'{gor} soru bulundu' in pg.inner_text('#sssSonucSay') and ilk < 200,
            'SSS araması: telefonda sonuçlar kutunun hemen altında, sayı yazıyor, kategori düğmeleri gizli', [gor, ilk])
    pg.keyboard.press('Enter'); pg.wait_for_timeout(900)
    y = pg.evaluate("document.querySelector('.sss-item:not([style*=none])').getBoundingClientRect().top")
    kontrol(0 <= y < 300 and pg.evaluate("document.activeElement.id") != 'sssAra', 'SSS araması: Enter/Ara tuşu klavyeyi kapatıp ilk sonuca götürüyor', y)
    pg.fill('#sssAra', ''); pg.wait_for_timeout(400)
    kontrol(pg.is_visible('.sss-kategoriler') and not pg.is_visible('#sssSonucSay') and pg.evaluate("[...document.querySelectorAll('.sss-item')].filter(e => e.offsetParent).length") > 100 and not errs,
            'SSS araması: kutu temizlenince tüm sorular ve kategoriler geri geliyor', errs)
    pg.fill('#sssAra', 'zzqqxx'); pg.wait_for_timeout(400)
    kontrol(pg.is_visible('#sssSonucYok') and not pg.is_visible('#sssSonucSay'), 'SSS araması: sonuç yoksa "bulamadık" ve WhatsApp yönlendirmesi')
    ctx.close()
    # Ana sayfa: videolar (YouTube'dan son 3) ve rehber yazıları
    YT = {'items': [{'snippet': {'title': t, 'thumbnails': {'high': {'url': 'http://localhost:8765/logo.png'}}}, 'contentDetails': {'videoId': f'vid{i}'}} for i, t in enumerate(['Private video', 'Kabe <b>önü</b>', 'Medine', 'Mostar', 'Fazla video'])]}
    for yt_ok in [True, False]:
        ctx = b.new_context(**p.devices['Pixel 7']); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
        pg.route(re.compile(r'^https?://(?!localhost)'), lambda r, q: r.abort())
        pg.route('**cdn.jsdelivr.net/npm/@supabase/**', lambda r, q: r.fulfill(status=200, body=MOCK, headers={'content-type': 'application/javascript'}))
        pg.route('**/youtube/v3/playlistItems**', (lambda r, q: r.fulfill(status=200, body=json.dumps(YT), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'})) if yt_ok else (lambda r, q: r.fulfill(status=403, body='{}')))
        pg.goto(YEREL + '/', wait_until='domcontentloaded'); pg.wait_for_timeout(800)
        if yt_ok:
            v = pg.locator('#anaVideoGrid .ana-video')
            kontrol(v.count() == 3 and '<b>' in v.nth(0).inner_text() and 'Private' not in pg.inner_text('#anaVideoGrid') and pg.evaluate("document.querySelector('.ana-video-resim').getBoundingClientRect().height") > 120, 'Ana sayfa: son 3 video kartı (kapak resmi görünür boyutta) (gizli videolar atlanıyor, başlık düz yazı)')
            v.nth(1).click(); pg.wait_for_timeout(300)
            kontrol(pg.is_visible('#ytModal') and 'embed/vid2' in (pg.get_attribute('#ytFrame iframe', 'src') or ''), 'Ana sayfa: videoya dokununca sayfada oynatıcı açılıyor')
            pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
            kontrol(not pg.is_visible('#ytModal') and pg.locator('#ytFrame iframe').count() == 0, 'Ana sayfa: oynatıcı kapanıyor, video duruyor')
            hr = pg.eval_on_selector_all('#anaRehber .rehber-kart', 'l => l.map(a => a.getAttribute("href"))')
            dg = pg.eval_on_selector_all('#anaRehber .ana-dugme', 'l => l.map(a => [a.getAttribute("href"), a.textContent.trim()])')
            kontrol(len(hr) == 6 and all(os.path.exists(os.path.join(KOK, h)) for h in hr) and not errs, 'Ana sayfa: 6 rehber yazısı kartı, bağlantılar çalışıyor', [hr, errs])
            kontrol(dg == [['umre.html#rehber', 'Umre yazıları'], ['hac.html#rehber', 'Hac yazıları'], ['turlar.html#rehber', 'Tur yazıları']] and 'rehber-balkan-turu.html' in hr and all('id="rehber"' in open(os.path.join(KOK, u.split('#')[0]), encoding='utf-8').read() for u, _ in dg),
                    'Ana sayfa: rehber bölümünün altında "Umre yazıları", "Hac yazıları" ve "Tur yazıları" (hepsi yazılar bölümüne gidiyor), Balkan kartı var', dg)
        else:
            kontrol(not pg.is_visible('#anaVideoGrid') and pg.is_visible('#anaVideolar a[href="galeri.html"]') and not errs, 'Ana sayfa: videolar yüklenemezse yalnızca "Tüm fotoğraf ve videolar" bağlantısı kalıyor', errs)
        ctx.close()
    # Ana sayfa: kayıt adımları, tur kartlarında hicri tarih (yalnızca umre/hac); tur detayında "Programı PDF olarak indir"
    ctx = b.new_context(**p.devices['Pixel 7']); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
    pg.route(re.compile(r'^https?://(?!localhost)'), lambda r, q: r.abort())
    pg.route('**cdn.jsdelivr.net/npm/@supabase/**', lambda r, q: r.fulfill(status=200, body=MOCK, headers={'content-type': 'application/javascript'}))
    pg.goto(YEREL + '/', wait_until='domcontentloaded'); pg.wait_for_timeout(1200)
    ad = pg.locator('#kayitAdimlari .adimlar li'); dg = pg.eval_on_selector_all('#kayitAdimlari .ana-dugme', 'l => l.map(a => a.getAttribute("href"))')
    kontrol(ad.count() == 5 and 'ofisimize' in ad.nth(0).inner_text() and dg[0].startswith('https://wa.me/') and dg[1:] == ['iletisim.html', '#iletisim']
            and pg.evaluate('document.documentElement.scrollWidth <= innerWidth') and not errs, 'Ana sayfa: 5 kayıt adımı; WhatsApp, Ofis adresi ve Formu doldurun düğmeleri; telefonda taşma yok', [dg, errs])
    hic = pg.evaluate("Array.from(document.querySelectorAll('#programlar .tour-card')).map(k => [k.querySelector('h3').innerText, /🌙/.test(k.innerText)])")
    hk = pg.evaluate("[hicriAraligi({kategori:'umre',tarih:'2026-12-10',donus_tarihi:'2026-12-23'}), hicriAraligi({kategori:'diger',tarih:'2026-12-10'}), hicriAraligi({kategori:'hac',tarih:'bozuk'}), hicriAraligi({kategori:'umre',tarih:'2027-01-25',donus_tarihi:'2027-02-07'})]")
    kontrol(any(h for _, h in hic) and hk[0] == '1–14 Recep 1448' and hk[1] == '' and hk[2] == '' and hk[3] == '17–30 Şaban 1448' and not errs,
            'Tur kartları: umre/hac turlarında hicri tarih (Ümmü\'l-Kurâ: 10–23 Aralık 2026 = 1–14 Recep 1448; ay adları tarayıcı dilinden bağımsız Türkçe, ör. Şaban); kültür turunda ve hatalı tarihte yok', [hk, hic[:3]])
    pg.goto(YEREL + '/tur-detay.html?id=umre-aralik', wait_until='domcontentloaded'); pg.wait_for_timeout(1200)
    pg.evaluate("window.__yazdir = 0; window.print = function(){ window.__yazdir++; window.__baslik = document.title; }; 0")
    pg.click('#turPdf'); pg.wait_for_timeout(200)
    yz = pg.evaluate('[window.__yazdir, window.__baslik]'); pg.emulate_media(media='print'); pg.wait_for_timeout(200)
    gizli = pg.evaluate("['.navbar','footer','.floating-wa','.btn-kayit','.btn-whatsapp','#turPdf'].every(s => { const e = document.querySelector(s); return !e || getComputedStyle(e).display === 'none'; })")
    ust = pg.evaluate("getComputedStyle(document.querySelector('.yazdir-ust')).display")
    kontrol(yz[0] == 1 and yz[1].startswith('ARALIK AYI UMRE') and gizli and ust == 'flex' and not errs,
            'Tur detayı: "Programı PDF olarak indir" yazdırmayı açıyor, dosya adı turun adı; çıktıda menü/düğmeler yok, logo ve iletişim satırı var', [yz, gizli, ust, errs])
    ctx.close()
    # Sayfa içi bağlantı (#rehber): içerik sonradan yüklenip üstte yer kaplasa da ziyaretçi bölümün başında kalır (capa.js)
    for sayfa_ in ['umre.html', 'hac.html', 'turlar.html']:
        ctx = b.new_context(**p.devices['Pixel 7']); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
        pg.route(re.compile(r'^https?://(?!localhost)'), lambda r, q: r.abort())
        pg.route('**cdn.jsdelivr.net/npm/@supabase/**', lambda r, q: r.fulfill(status=200, body=MOCK, headers={'content-type': 'application/javascript'}))
        # geç yüklenen içerik taklidi: 1,2 sn sonra en üste 1500px'lik blok eklenir; iPhone Safari gibi kaydırma sabitleme (scroll anchoring) kapalı
        pg.add_init_script("document.addEventListener('DOMContentLoaded',function(){document.documentElement.style.overflowAnchor='none';document.body.style.overflowAnchor='none'});setTimeout(function(){var d=document.createElement('div');d.style.height='1500px';d.id='gecIcerik';document.body.insertBefore(d,document.body.firstChild)},1200)")
        pg.goto(YEREL + '/' + sayfa_ + '#rehber', wait_until='domcontentloaded'); pg.wait_for_timeout(2200)
        ust = pg.evaluate("document.getElementById('rehber').getBoundingClientRect().top")
        kontrol(pg.locator('#gecIcerik').count() == 1 and 0 <= ust <= 120 and not errs, f'{sayfa_}#rehber: içerik geç yüklense de Faydalı Bilgiler bölümü ekranın başında', [ust, errs])
        ctx.close()
    b.close()

print('\n=== SAYAÇ TESTİ:', 'TEMİZ' if not hata else f'{hata} SORUN')
sys.exit(1 if hata else 0)
