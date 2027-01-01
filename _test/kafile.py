"""Kafile uygulamasını (kafile/) telefon boyutunda uçtan uca test eder; gerçek veritabanına dokunmaz.
Kafile verisi sahte bir RPC yanıtıyla verilir; saat window.__SIMDI ile sabitlenir.
Kullanım: önce repo kökünde `python3 -m http.server 8765`, sonra `python3 _test/kafile.py`."""
from urllib.parse import unquote
import json, os, re, subprocess, sys
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); KOK = os.path.dirname(HERE)
URL = 'http://localhost:8765/kafile/'
SIMDI = '2026-11-12T11:00:00+03:00'  # kafilenin 3. günü, Mekke saatiyle 11:00
KAFILE = {
  'kod': 'TEST-ABCDE', 'ad': 'Kasım 2026 Umre Kafilesi', 'baslangic': '2026-11-10', 'bitis': '2026-11-23',
  'rehber_ad': "Ali O'Hoca", 'rehber_tel': '0533 000 00 00',
  'oteller': [{'sehir': 'Mekke', 'ad': 'Test Otel <b>kalin</b>', 'adres': 'İbrahim Halil Cd.', 'adres_ar': 'شارع إبراهيم الخليل', 'tel': '+966 12 000 0000', 'konum': 'https://maps.google.com/?q=21.42,39.82'},
              {'sehir': 'Medine', 'ad': 'Medine Oteli', 'adres': '', 'adres_ar': '', 'tel': '', 'konum': ''}],
  'program': [{'tarih': '2026-11-12', 'saat': '05:00', 'baslik': 'Sabah namazı', 'yer': 'Harem'},
              {'tarih': '2026-11-12', 'saat': '14:30', 'baslik': 'Mekke ziyaretleri', 'yer': 'Otel lobisi', 'konum': 'javascript:alert(1)'},
              {'tarih': '2026-11-13', 'saat': '08:00', 'baslik': "Medine'ye hareket", 'yer': 'Lobi'}],
  'duyurular': [{'id': 5, 'baslik': "Medine'ye hareket", 'metin': 'Yarın 08:00 <img src=x onerror=window.__xss=1>', 'onemli': True, 'yazan': 'Ali', 'olusturma': '2026-11-12T07:05:00Z'},
                {'id': 4, 'baslik': 'Saat değişikliği', 'metin': 'Buluşma 14:30\'a alındı.', 'onemli': False, 'yazan': None, 'olusturma': '2026-11-11T18:00:00Z'}]
}

hata = 0
def kontrol(ok, ad, ayrinti=''):
    global hata
    hata += not ok
    print('✓' if ok else '✗', ad, ayrinti)

# Statik dosyalar
r = subprocess.run(['node', '--check', os.path.join(KOK, 'kafile', 'sw.js')], capture_output=True, text=True)
kontrol(r.returncode == 0, 'sw.js sözdizimi', r.stderr.strip()[-150:])
man = json.load(open(os.path.join(KOK, 'kafile', 'manifest.webmanifest'), encoding='utf-8'))
kontrol(man['start_url'] == '/kafile/' and man['scope'] == '/kafile/' and all(os.path.exists(os.path.join(KOK, 'kafile', i['src'])) for i in man['icons'])
        and {'192x192', '512x512'} <= {i['sizes'] for i in man['icons']}, 'manifest: kapsam /kafile/, 192 ve 512 ikonlar mevcut')
from PIL import Image as _Img
_ek = man.get('screenshots', [])
kontrol(len(_ek) >= 2 and man.get('categories') and all(os.path.exists(os.path.join(KOK, 'kafile', e['src'])) and e.get('label')
        and '%dx%d' % _Img.open(os.path.join(KOK, 'kafile', e['src'])).size == e['sizes'] for e in _ek),
        'manifest: kategori ve ekran görüntüleri var; dosyalar mevcut, ölçüler doğru (Play paketi ve kurulum ekranı için)', [e.get('src') for e in _ek])

def baglam(b, rpc='veri', konum=None):
    """rpc: 'veri' | 'yok' (kafile bulunamadı) | 'kopuk' (internet yok)"""
    c = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', locale='tr-TR',
                      permissions=['geolocation'] if konum else [], geolocation=konum)
    c.add_init_script(f"window.__SIMDI = '{SIMDI}'; window.confirm = function(){{ return true; }};")
    c.__rpc = rpc; c.__istek = []; c.__wa = []
    def rpc_yanit(route, req):
        c.__istek.append(json.loads(req.post_data or '{}'))
        if c.__rpc == 'kopuk': return route.abort()
        kod = (json.loads(req.post_data or '{}').get('p_kod') or '')
        body = json.dumps(KAFILE) if (c.__rpc == 'veri' and kod == 'TEST-ABCDE') else 'null'
        route.fulfill(status=200, body=body, headers={'content-type': 'application/json', 'access-control-allow-origin': '*'})
    c.route('**/rest/v1/rpc/kafile_getir', rpc_yanit)
    # Tur sonrası modu (grup pasif): c.__sonra doluysa hatıra bilgisi, boşsa grup silinmiş gibi (null)
    c.__sonra = None; c.__sonra_istek = []
    def sonra_yanit(route, req):
        c.__sonra_istek.append(json.loads(req.post_data or '{}'))
        if c.__rpc == 'kopuk': return route.abort()
        route.fulfill(status=200, body=json.dumps(c.__sonra), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'})
    c.route('**/rest/v1/rpc/misafir_tur_sonrasi', sonra_yanit)
    c.route('https://wa.me/**', lambda route, req: (c.__wa.append(req.url), route.fulfill(status=200, body='ok')))
    c.route(re.compile(r'^https?://(?!localhost)(?!wa\.me)(?!wpkjxwbvewwgdclbsdya)'), lambda route, req: route.abort())
    return c

def sayfa(c, errs, adres=URL, karsilama=False):
    pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
    if not karsilama:  # karşılama ekranı yalnızca kendi testinde; diğer testler doğrudan Bugün ile başlasın
        pg.add_init_script("try{['TEST-ABCDE','TEST-KULTR'].forEach(function(k){localStorage.setItem('kafile-karsilandi-'+k,'true')})}catch(e){}")
    pg.goto(adres, wait_until='domcontentloaded'); pg.wait_for_timeout(500)
    return pg

def duyuru_ac(pg):
    """Duyurular alt menüde değil; Bugün ekranındaki zilden açılır."""
    pg.click('.alt-menu [data-sekme="bugun"]'); pg.wait_for_timeout(150); pg.click('#ekran .zil'); pg.wait_for_timeout(250)

def tasma(pg):
    return pg.evaluate('document.documentElement.scrollWidth > window.innerWidth + 1')

with sync_playwright() as p:
    b = p.chromium.launch()

    # ── Giriş ──
    c = baglam(b); errs = []; pg = sayfa(c, errs, karsilama=True)
    kontrol(pg.is_visible('#giris') and not pg.is_visible('#uygulama'), 'Giriş: kod ekranı açılıyor', errs)
    kontrol(pg.evaluate("(()=>{const i=document.querySelector('#giris .giris-marka img');return !!i&&i.complete&&i.naturalWidth>0})()"), 'Giriş: şirket logosu görünüyor')
    pg.click('#girisBtn'); pg.wait_for_timeout(200)
    kontrol(pg.is_visible('#girisHata') and 'kodunuzu girin' in pg.inner_text('#girisHata'), 'Giriş: boş kodla uyarı veriyor')
    pg.fill('#kodKutu', 'YANLIS-KOD'); pg.click('#girisBtn'); pg.wait_for_timeout(400)
    kontrol('bulunamadı' in pg.inner_text('#girisHata') and not pg.is_visible('#uygulama'), 'Giriş: yanlış kodla "bulunamadı" diyor')
    c.__rpc = 'kopuk'; pg.click('#girisBtn'); pg.wait_for_timeout(400)
    kontrol('Bağlantı kurulamadı' in pg.inner_text('#girisHata'), 'Giriş: internet yokken bağlantı uyarısı veriyor')
    c.__rpc = 'veri'; pg.fill('#kodKutu', ' test-abcde '); pg.click('#girisBtn'); pg.wait_for_timeout(500)
    kontrol(pg.is_visible('#uygulama') and c.__istek[-1].get('p_kod') == 'TEST-ABCDE', 'Giriş: küçük harf/boşluklu kod düzeltilip kabul ediliyor', errs)

    # ── Karşılama (yalnızca ilk girişte) ──
    k = pg.inner_text('#ekran') if pg.locator('#karsilama').count() else ''
    kontrol('Hoş geldiniz' in k and pg.locator('#adimBildirim').count() == 1 and pg.locator('#adimKur').count() == 1 and not pg.is_visible('.alt-menu'),
            'Karşılama: ilk girişte "Hoş geldiniz", 2 adım (bildirim, kurulum); alt menü gizli', k[:100].replace('\n', ' | '))
    kontrol('REHBERİNİZ' in k.upper() and pg.locator('#ekran header.bas .marka img').count() == 1, 'Karşılama: rehber bilgisi ve logo var')
    kontrol(not tasma(pg), 'Karşılama: telefonda yatay taşma yok')
    pg.click('[data-eylem="karsilama-bitti"]'); pg.wait_for_timeout(200)
    kontrol(pg.locator('#karsilama').count() == 0 and pg.is_visible('.alt-menu') and '3. Gün' in pg.inner_text('#ekran'), 'Karşılama: "Başla" ile Bugün ekranına geçiyor')
    pg.reload(wait_until='domcontentloaded'); pg.wait_for_timeout(500)
    kontrol(pg.locator('#karsilama').count() == 0 and '3. Gün' in pg.inner_text('#ekran'), 'Karşılama: ikinci açılışta tekrar çıkmıyor')

    # ── Bugün ──
    m = pg.inner_text('#ekran')
    kontrol('3. Gün' in m and 'Dönüşe 11 gün' in m, 'Bugün: kafilenin kaçıncı günü ve dönüşe kalan gün doğru', m[:120].replace('\n', ' | '))
    kart = pg.locator('section[aria-label="Sıradaki buluşma"]')
    kontrol(kart.count() == 1 and '14:30' in kart.inner_text() and 'Otel lobisi' in kart.inner_text(), 'Bugün: sıradaki buluşma 14:30 Otel lobisi')
    kontrol(kart.locator('a', has_text='Konumu aç').count() == 0, 'Güvenlik: "javascript:" konum bağlantısı gösterilmiyor')
    kontrol(kart.locator('a', has_text='Rehberi ara').get_attribute('href') == 'tel:+905330000000', 'Bugün: Rehberi ara → tel:+905330000000')
    kontrol(pg.locator('.icerik > .zaman-cizelge .zc-satir.gecti', has_text='Sabah namazı').count() == 1 and pg.locator('.icerik > .zaman-cizelge .zc-satir.simdi', has_text='Mekke ziyaretleri').count() == 1,
            'Bugün: geçen etkinlik soluk, sıradaki vurgulu')
    # Programı paylaş
    pg.evaluate("window.__pv = null; navigator.share = function(v){ window.__pv = v; return Promise.resolve(); }")
    pg.click('[data-eylem="program-paylas"]'); pg.wait_for_timeout(200)
    kontrol(pg.is_visible('#paylasPerde') and pg.locator('[data-kapsam="gun"]').count() == 1 and pg.locator('[data-kapsam="tum"]').count() == 1, 'Program paylaş: "Bugünün programı" ve "Tüm program" seçenekleri açılıyor')
    pg.click('[data-kapsam="gun"]'); pg.wait_for_timeout(200)
    pt = (pg.evaluate('window.__pv') or {}).get('text', '')
    kontrol('Bugün · 3. Gün' in pt and '✅' in pt and any(l.startswith('✅') and 'Sabah namazı' in l for l in pt.split('\n')) and any(l.startswith('▫️') and 'Mekke ziyaretleri' in l for l in pt.split('\n'))
            and pg.locator('#paylasPerde').count() == 0, 'Program paylaş: bugünün programı; geçen etkinlik ✅, sıradakiler ▫️', pt[:200])
    pg.click('[data-eylem="program-paylas"]'); pg.wait_for_timeout(200); pg.click('[data-kapsam="tum"]'); pg.wait_for_timeout(200)
    pt = (pg.evaluate('window.__pv') or {}).get('text', '')
    kontrol('– Program*' in pt and '📍 *3. Gün' in pt and '\n*4. Gün' in pt and '▫️ 08:00' in pt and '(bugün)' in pt and 'ismailcosarturizm.com.tr' in pt and 'TEST-ABCDE' not in pt,
            'Program paylaş: tüm program gün gün; bugün 📍, gelecek günler işaretsiz; grup kodu metinde yok', pt[:400].replace('\n', ' | '))
    pg.evaluate("delete navigator.share; navigator.share = undefined; window.__sonPaylasim = null")
    pg.click('[data-eylem="program-paylas"]'); pg.wait_for_timeout(200); pg.click('[data-kapsam="gun"]'); pg.wait_for_timeout(400)
    kontrol(pg.evaluate('window.__sonPaylasim') and 'kopyalandı' in pg.inner_text('#bildirim') and not errs, 'Program paylaş: paylaş menüsü olmayan cihazda kopyalayıp haber veriyor', errs)
    kontrol('📢 DUYURU' in m.upper() and 'SON DUYURU' not in m.upper() and pg.is_visible('#ekran .zil .nokta'), 'Bugün: "📢 Duyuru" kartı (eski "Son duyuru" değil) ve zilde okunmamış duyuru işareti var')
    am = pg.evaluate("(()=>{const n=document.querySelector('.alt-menu');const c=[...n.children].filter(e=>getComputedStyle(e).display!=='none');return {say:c.length,ust:[...new Set(c.map(e=>Math.round(e.getBoundingClientRect().top)))].length}})()")
    kontrol(am == {'say': 5, 'ust': 1}, 'Alt menü: okunmamış duyuru varken de 5 düğme tek satırda (boş hücre yok)', am)
    pg.click('details.tum summary'); pg.wait_for_timeout(200)
    kontrol(pg.locator('details.tum .gun-baslik').count() == 2 and '4. GÜN' in pg.inner_text('details.tum').upper(), 'Bugün: "Tüm program" 2 günü gün numarasıyla listeliyor')
    kontrol(not tasma(pg), 'Bugün: telefonda yatay taşma yok')
    kontrol(pg.locator('#yorumKart').count() == 0, 'Google yorumu: tur devam ederken Bugün ekranında yorum kartı yok')
    kontrol(pg.locator('#anketKart').count() == 0, 'Anket: tur devam ederken anket kartı yok')

    # ── Duyurular ──
    duyuru_ac(pg)
    d = pg.locator('article.duyuru')
    kontrol(d.count() == 2 and 'ÖNEMLİ' in d.nth(0).inner_text() and 'Saat değişikliği' in d.nth(1).inner_text(), 'Duyurular: önemli duyuru en üstte, ikisi de listede')
    kontrol(pg.evaluate('!window.__xss') and '<img' in d.nth(0).inner_text(), 'Güvenlik: duyurudaki HTML çalışmıyor, düz yazı gösteriliyor')
    kontrol(pg.locator('#ekran .zil .nokta').count() == 0, 'Duyurular: açılınca zildeki okunmamış işareti kalkıyor')

    # ── Logo: her ekranın üstünde ──
    for sk in ['bugun', 'duyurular', 'eglence', 'rehber', 'vakitler', 'acil']:
        if sk == 'duyurular': duyuru_ac(pg)
        else: pg.click(f'.alt-menu [data-sekme="{sk}"]'); pg.wait_for_timeout(250)
        kontrol(pg.evaluate("(()=>{const i=document.querySelector('#ekran header.bas .marka img');return !!i&&i.complete&&i.naturalWidth>0})()"), f'Logo: {sk} ekranında şirket logosu var')
        st = pg.locator('#ekran header.bas .marka-satir')
        kontrol(st.count() == 1 and st.locator('.marka-tur').inner_text().replace('İ', 'I').upper() == KAFILE['ad'].upper() and st.locator('.zil').count() == 1 and pg.locator('#ekran .bas-etiket').count() == 0
                and (sk != 'duyurular' or st.locator('.zil[aria-current="page"]').count() == 1),
                f'Üst satır: {sk} ekranında logo, sağında tur adı ve duyuru zili (tur adı başlıkta tekrar etmiyor)', [st.count(), st.locator('.marka-tur').inner_text() if st.count() else '', pg.locator('#ekran .bas-etiket').count()])

    # ── Rehber: sayaç ve valiz ──
    pg.click('.alt-menu [data-sekme="rehber"]'); pg.wait_for_timeout(300)
    kontrol(pg.locator('#gecmisBos').count() == 1 and pg.locator('#gecmisPaylas').count() == 0, 'Geçmiş: hiç sayım yokken paylaş butonu yok, açıklama var')
    for _ in range(3): pg.click('[data-eylem="arttir"]')
    kontrol(pg.inner_text('#sayacSayi') == '3', 'Sayaç: tavaf 3 oldu')
    pg.check('input[data-valiz="Pasaport"]'); pg.wait_for_timeout(100)
    pg.reload(wait_until='domcontentloaded'); pg.wait_for_timeout(500)
    kontrol(pg.is_visible('#uygulama'), 'Kayıt: sayfa yenilenince kafile kodu hatırlanıyor (tekrar kod istemiyor)')
    pg.click('.alt-menu [data-sekme="rehber"]'); pg.wait_for_timeout(300)
    kontrol(pg.inner_text('#sayacSayi') == '3' and pg.is_checked('input[data-valiz="Pasaport"]'), 'Kayıt: sayaç ve valiz işaretleri kapanıp açılınca korunuyor')
    pg.click('[data-eylem="mod-say"]'); pg.wait_for_timeout(100)
    kontrol(pg.inner_text('#sayacSayi') == '0' and 'tur' in pg.inner_text('.halka'), "Sayaç: Sa'y ayrı sayılıyor")
    wa0 = unquote((pg.get_attribute('#gecmisPaylas', 'href') or '').split('text=', 1)[-1]) if pg.locator('#gecmisPaylas').count() else ''
    kontrol('tavaf 3/7' in (pg.inner_text('#gecmisDevam') if pg.locator('#gecmisDevam').count() else '') and 'Devam eden: tavaf 3/7 şavt' in wa0 and 'Henüz tamamlanan' in wa0,
            'Paylaş: 7 tamamlanmadan da paylaşılabiliyor (devam eden 3/7 şavt)', wa0.replace('\n', ' | ')[:140])
    for _ in range(7): pg.click('[data-eylem="arttir"]')
    kontrol(pg.inner_text('#sayacSayi') == '7' and pg.locator('[data-eylem="arttir"]').count() == 0 and 'Yeni' in pg.inner_text('[data-eylem="yeni"]'),
            "Sayaç: 7'de tamamlanıyor, büyük buton 'Yeni sa'ye başla' oluyor")
    g = pg.inner_text('#gecmisListe') if pg.locator('#gecmisListe').count() else ''
    kontrol('Bugün' in g and "1 sa'y" in g and '11:00' in g, "Geçmiş: tamamlanan sa'y bugünün altında saatiyle kaydediliyor", g.replace('\n', ' | ')[:120])
    pg.click('[data-eylem="yeni"]')
    kontrol(pg.inner_text('#sayacSayi') == '0' and "1 sa'y" in pg.inner_text('#gecmisListe'), 'Sayaç: "Yeni" ile sıfırdan başlıyor, geçmiş korunuyor')
    for _ in range(7): pg.click('[data-eylem="arttir"]')
    kontrol("2 sa'y" in pg.inner_text('#gecmisListe'), "Geçmiş: ikinci sa'y eklendi")
    pg.click('[data-eylem="azalt"]'); s1 = pg.inner_text('#sayacSayi')
    kontrol(s1 == '6' and "1 sa'y" in pg.inner_text('#gecmisListe'), 'Geçmiş: 7\'den geri alınca kayıt da geri alınıyor')
    pg.click('[data-eylem="sifirla"]')
    kontrol(pg.inner_text('#sayacSayi') == '0', 'Sayaç: geri al ve sıfırla çalışıyor')
    pg.click('[data-eylem="mod-tavaf"]'); pg.click('[data-eylem="arttir"]'); pg.click('[data-eylem="arttir"]'); pg.click('[data-eylem="arttir"]'); pg.click('[data-eylem="arttir"]')
    pg.reload(wait_until='domcontentloaded'); pg.wait_for_timeout(400); pg.click('.alt-menu [data-sekme="rehber"]'); pg.wait_for_timeout(200)
    kontrol(pg.inner_text('#sayacSayi') == '7' and "1 tavaf, 1 sa'y" in pg.inner_text('#gecmisListe') and "Toplam: 1 tavaf, 1 sa'y" in pg.inner_text('#gecmisToplam'),
            'Geçmiş: tavaf da kaydediliyor, sayfa yenilenince geçmiş ve özet korunuyor')
    wa = unquote((pg.get_attribute('#gecmisPaylas', 'href') or '').split('text=', 1)[-1])
    kontrol(wa and (pg.get_attribute('#gecmisPaylas', 'href') or '').startswith('https://wa.me/?text=') and 'Umre geçmişim – Kasım 2026 Umre Kafilesi' in wa
            and "12 Kasım Perşembe: 1 tavaf (11:00), 1 sa'y (11:00)" in wa and "Toplam: 1 tavaf, 1 sa'y" in wa,
            'Geçmiş: "WhatsApp\'ta paylaş" tarihli ve saatli özet metniyle açılıyor', wa.replace('\n', ' | ')[:140])
    pg.click('[data-eylem="yeni"]'); pg.click('[data-eylem="arttir"]'); pg.click('[data-eylem="arttir"]'); pg.click('[data-eylem="arttir"]')
    pg.click('[data-eylem="mod-say"]')
    pg.click('[data-eylem="mod-tavaf"]')
    kontrol(pg.inner_text('#sayacSayi') == '3', 'Sayaç: tavaf sayısı sa\'y\'dan etkilenmiyor')
    pg.click('[data-eylem="gecmis-temizle"]'); pg.wait_for_timeout(100)
    kontrol(pg.locator('#gecmisListe').count() == 0 and 'tavaf 3/7' in pg.inner_text('#gecmisDevam') and pg.locator('#gecmisPaylas').count() == 1, 'Geçmiş: "Geçmişi temizle" çalışıyor, devam eden sayaç paylaşılabilir kalıyor')
    for _ in range(4): pg.click('[data-eylem="arttir"]')
    kontrol(pg.locator('#saygec').count() == 1 and pg.locator('[data-eylem="yeni"]').count() == 1, "Sayaç: tavaf bitince \"Sa'y sayacına geç\" ve \"Yeni tavafa başla\" çıkıyor")
    pg.click('#saygec'); pg.wait_for_timeout(150)
    kontrol(pg.get_attribute('.secim [data-eylem="mod-say"]', 'aria-pressed') == 'true' and pg.inner_text('#sayacSayi') == '0' and 'tur' in pg.inner_text('.halka'), "Sayaç: \"Sa'y sayacına geç\" sa'y sayacını 0'dan açıyor")
    kontrol(not tasma(pg), 'Rehber: telefonda yatay taşma yok')
    kontrol(pg.get_attribute('.yorum-satir', 'href') == 'https://maps.app.goo.gl/kcsyZAUVKr1JB5UH9', 'Google yorumu: bağlantı girilmemişse işletmenin Google Haritalar sayfası')

    # ── Vakitler ──
    pg.click('.alt-menu [data-sekme="vakitler"]'); pg.wait_for_timeout(300)
    def vakitler():
        return [re.findall(r'\d\d:\d\d', s)[0] for s in pg.locator('#vakitListesi .vakit-satir').all_inner_texts()]
    mk = vakitler()
    dk = [int(x[:2]) * 60 + int(x[3:]) for x in mk]
    kontrol(len(mk) == 6 and dk == sorted(dk) and '04:45' <= mk[0] <= '05:30' and '11:55' <= mk[2] <= '12:15' and '17:30' <= mk[4] <= '18:00', 'Vakitler: Mekke 6 vakit sıralı ve makul', ' '.join(mk))
    kontrol('Öğle' in pg.inner_text('#siradakiVakit'), 'Vakitler: 11:00\'de sıradaki vakit Öğle')
    # Bağımsız kontrol: aynı gün için Ümmü'l-Kurâ değerleriyle (timesprayer.com, 30 Ekim 2026 Mekke: 05:05 06:23 12:04 15:20 17:46 19:16) ±2 dk
    ref = pg.evaluate("(() => { const v = window.__namazVakitleri({y:2026,m:10,g:30}, 21.4225, 39.8262, 3, false); return ['imsak','gunes','ogle','ikindi','aksam','yatsi'].map(k => Math.round(v[k]*60)); })()")
    beklenen = [5*60+5, 6*60+23, 12*60+4, 15*60+20, 17*60+46, 19*60+16]
    kontrol(all(abs(a - e) <= 2 for a, e in zip(ref, beklenen)), 'Vakitler: hesap Ümmü\'l-Kurâ referansıyla ±2 dk içinde', str(ref))
    pg.click('[data-eylem="sehir-medine"]'); pg.wait_for_timeout(200)
    kontrol(vakitler() != mk and len(vakitler()) == 6, 'Vakitler: Medine seçilince saatler değişiyor')
    kontrol(not tasma(pg), 'Vakitler: telefonda yatay taşma yok')

    # ── Acil ──
    pg.click('.alt-menu [data-sekme="acil"]'); pg.wait_for_timeout(300)
    hrefler = pg.eval_on_selector_all('#ekran a[href^="tel:"]', 'els => els.map(e => e.getAttribute("href"))')
    kontrol({'tel:+905330000000', 'tel:+96612000000' + '0', 'tel:+905331980781', 'tel:911', 'tel:997', 'tel:+903122922929'} <= set(hrefler), 'Acil: rehber, otel, ofis, 911, 997, konsolosluk numaraları doğru', str(hrefler))
    kontrol('Test Otel <b>kalin</b>' in pg.inner_text('.otel-karti') and 'شارع' in pg.inner_text('.otel-karti'), 'Acil: otel kartı (Arapça adres dahil) düz yazı olarak gösteriliyor')
    kontrol(pg.locator('.otel-karti').count() == 2, 'Acil: iki otel kartı var')
    kontrol(not tasma(pg), 'Acil: telefonda yatay taşma yok')
    kontrol(not errs, 'Hiçbir ekranda JavaScript hatası yok', errs)
    c.close()

    # ── Konum gönder ve kıble (konum izni verilmiş, İstanbul) ──
    c = baglam(b, konum={'latitude': 41.0082, 'longitude': 28.9784}); errs = []
    pg = sayfa(c, errs, URL + '#TEST-ABCDE')
    kontrol(pg.is_visible('#uygulama') and '#' not in pg.url, 'Paylaşılan bağlantı: #KOD ile doğrudan kafile açılıyor, kod adresten siliniyor', errs)
    pg.click('.alt-menu [data-sekme="acil"]'); pg.wait_for_timeout(200)
    pg.click('[data-eylem="konum-gonder"]'); pg.wait_for_timeout(1200)
    kontrol(c.__wa and 'wa.me/905330000000' in c.__wa[-1] and 'maps.google.com%2F%3Fq%3D41.0082' in c.__wa[-1], 'Acil: "Konumumu gönder" rehberin WhatsApp\'ına harita bağlantısıyla gidiyor', (c.__wa or [''])[-1][:120])
    pg.goto(URL, wait_until='domcontentloaded'); pg.wait_for_timeout(400)
    pg.click('.alt-menu [data-sekme="vakitler"]'); pg.wait_for_timeout(900)
    t = pg.inner_text('#kibleYazi'); aci = re.search(r'(\d+)°', t)
    kontrol(aci is not None and 145 <= int(aci.group(1)) <= 158 and pg.locator('#kibleYazi button').count() == 0, 'Kıble: Vakitler açılınca butona basmadan kendiliğinden başlıyor; İstanbul\'dan yön ~152°', t[:90])
    kontrol(pg.locator('#pusulaOkGrup path').count() == 1 and pg.get_attribute('#pusulaOkGrup path', 'fill') == '#E4B84A', 'Kıble: pusulada yalnızca sarı ok var (karıştıran arka uç yok)')
    kontrol(not errs, 'Konum/kıble sırasında JavaScript hatası yok', errs)
    c.close()
    # iPhone: pusula izni dokunuşla istenir → önce derece, "Pusulayı aç" ile canlı ok
    c = baglam(b, konum={'latitude': 41.0082, 'longitude': 28.9784}); errs = []
    c.add_init_script("""window.__izin = 0; window.DeviceOrientationEvent = window.DeviceOrientationEvent || function(){};
      DeviceOrientationEvent.requestPermission = function(){ window.__izin++; setTimeout(function(){ ['deviceorientation', 'deviceorientationabsolute'].forEach(function(a){ var e = new Event(a); e.webkitCompassHeading = 90; window.dispatchEvent(e); }); }, 50); return Promise.resolve('granted'); };""")
    pg = sayfa(c, errs, URL + '#TEST-ABCDE'); pg.click('.alt-menu [data-sekme="vakitler"]'); pg.wait_for_timeout(2200)
    t = pg.inner_text('#kibleYazi')
    kontrol(re.search(r'1[45]\d°', t) and 'Pusulayı aç' in t and pg.evaluate('window.__izin') == 0, 'Kıble (iPhone): açılınca yön derece olarak çıkıyor, pusula izni sormadan "Pusulayı aç" butonu', t[:120])
    pg.click('#kibleYazi button'); pg.wait_for_timeout(1200)
    t = pg.inner_text('#kibleYazi')
    kontrol(pg.evaluate('window.__izin') == 1 and 'sarı ok kıbleyi' in t and 'rotate(6' in (pg.get_attribute('#pusulaOkGrup', 'transform') or ''), 'Kıble (iPhone): "Pusulayı aç" izni istiyor, ok canlı dönüyor', t[:120])
    kontrol(not errs, 'Kıble (iPhone): JavaScript hatası yok', errs)
    c.close()

    # Kıble konum hataları: izin kapalıysa ayar yolu anlatılıyor; konum bulunamazsa (Play uygulaması, kapalı alan) daha az hassas konumla yeniden deneniyor
    for kod, ikinci_basarili, beklenen in [(1, False, 'Konum izni kapalı'), (3, True, '°'), (3, False, 'Konum bulunamadı')]:
        c = baglam(b); c.add_init_script("""(function(){ var n = 0; window.__konumDeneme = [];
          Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { watchPosition: function(){ return 1; }, clearWatch: function(){},
            getCurrentPosition: function(ok, hata, o){ n++; window.__konumDeneme.push(!!(o && o.enableHighAccuracy));
              setTimeout(function(){ if (n > 1 && %s) ok({ coords: { latitude: 41.0082, longitude: 28.9784, accuracy: 500 } }); else hata({ code: %d, message: 'x' }); }, 50); } } });
          if (navigator.permissions) navigator.permissions.query = function(){ return Promise.resolve({ state: 'prompt' }); }; })();""" % ('true' if ikinci_basarili else 'false', kod))
        errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE')
        pg.click('.alt-menu [data-sekme="vakitler"]'); pg.wait_for_timeout(900)
        yz = pg.inner_text('#kibleYazi'); deneme = pg.evaluate('window.__konumDeneme')
        if kod == 1:  # "Tekrar dene": basınca "Konumunuz alınıyor…" görünür, sonra mesaj geri gelir
            pg.click('#kibleYazi button'); pg.wait_for_timeout(150); ara = pg.inner_text('#kibleYazi'); pg.wait_for_timeout(1200)
            yz2 = pg.inner_text('#kibleYazi')
            kontrol('Konumunuz alınıyor' in ara and 'Site ayarları' in yz2 and '0°' not in ara, 'Kıble: "Tekrar dene" basınca "Konumunuz alınıyor…" görünüyor, izin kapalıysa ayar yolu yeniden çıkıyor', [ara[:60], yz2[:80]])
            deneme = deneme[:1]
        kontrol(beklenen in yz and (deneme == [True] if kod == 1 else deneme[:2] == [True, False]) and not errs,
                f'Kıble: konum hatası {kod}' + (' → ikinci (daha az hassas) denemede bulundu' if ikinci_basarili else f' → "{beklenen}" mesajı'), [yz[:80], deneme, errs])
        c.close()

    # ── Kültür turu (Saraybosna): sayaç yok, yerel saat, yerel vakitler, yerel acil numara ──
    KULTUR = dict(KAFILE, kod='TEST-KULTR', ad='Balkan Turu', tur_turu='kultur', acil_tel='112', baslangic='2026-11-10', bitis='2026-11-16',
                  oteller=[{'sehir': 'Saraybosna', 'ad': 'Test Otel Saraybosna', 'adres': 'Ferhadija 1', 'adres_ar': '', 'tel': '+387 33 000 000', 'konum': ''}],
                  program=[{'tarih': '2026-11-12', 'saat': '09:00', 'baslik': 'Kahvaltı', 'yer': 'Otel'},
                           {'tarih': '2026-11-12', 'saat': '12:30', 'baslik': 'Başçarşı gezisi', 'yer': 'Otel lobisi'}], duyurular=[])
    c = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', locale='tr-TR', timezone_id='Europe/Sarajevo',
                      permissions=['geolocation'], geolocation={'latitude': 43.8563, 'longitude': 18.4131})
    c.add_init_script("window.__SIMDI = '2026-11-12T11:00:00+01:00';")
    c.route('**/rest/v1/rpc/kafile_getir', lambda route, req: route.fulfill(status=200, body=json.dumps(KULTUR), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'}))
    c.route(re.compile(r'^https?://(?!localhost)(?!wpkjxwbvewwgdclbsdya)'), lambda route, req: route.abort())
    MEKANLAR = [{'id': 1, 'sehir': 'Saraybosna', 'diger_adlar': ['Sarajevo', 'Bosna'], 'tur': 'gezi', 'ad': 'Sarı Tabya', 'aciklama': 'Gün batımı manzarası.', 'harita': 'https://www.google.com/maps/search/?api=1&query=Zuta%20Tabija', 'sira': 100},
                {'id': 2, 'sehir': 'Saraybosna', 'diger_adlar': ['Sarajevo', 'Bosna'], 'tur': 'yemek', 'ad': 'Ćevabdžinica Željo', 'aciklama': '<img src=x onerror=window.__xss=1>', 'harita': None, 'sira': 90},
                {'id': 3, 'sehir': 'Mostar', 'diger_adlar': [], 'tur': 'gezi', 'ad': 'Mostar Köprüsü', 'aciklama': '', 'harita': 'javascript:alert(1)', 'sira': 80}]
    c.__mekan_istek = []
    def mekan_yanit(route, req):
        c.__mekan_istek.append(req.url); route.fulfill(status=200, body=json.dumps(MEKANLAR), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'})
    c.route('**/rest/v1/sehir_rehberi**', mekan_yanit)
    c.__il = []; c.__il_ad = ('Saraybosna', 'Bosna-Hersek')
    def il_yanit(route, req):
        c.__il.append(req.url); route.fulfill(status=200, body=json.dumps({'city': c.__il_ad[0], 'countryName': c.__il_ad[1]}), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'})
    c.route('https://api.bigdatacloud.net/**', il_yanit)
    c.add_init_script("""window.__paylas = []; navigator.share = function(d){ window.__paylas.push({ text: d.text, files: (d.files || []).map(function(f){ return f.type + ':' + f.size; }) }); return Promise.resolve(); };
      navigator.canShare = function(d){ return true; };""")
    errs = []; pg = sayfa(c, errs, URL + '#TEST-KULTR')
    kart = pg.locator('section[aria-label="Sıradaki buluşma"]')
    kontrol(kart.count() == 1 and '12:30' in kart.inner_text() and pg.locator('.icerik > .zaman-cizelge .zc-satir.gecti', has_text='Kahvaltı').count() == 1,
            'Kültür turu: program yerel saate göre (Saraybosna 11:00 → sıradaki 12:30)', errs)
    pg.click('.alt-menu [data-sekme="rehber"]'); pg.wait_for_timeout(200)
    m = pg.inner_text('#ekran')
    kontrol(pg.locator('#sayacSayi').count() == 0 and 'Yolculuk Rehberi' in m and 'powerbank' in m and 'Zemzem' not in m and 'Riyali' not in m,
            'Kültür turu: tavaf sayacı ve umreye özel valiz maddeleri yok')
    pg.wait_for_timeout(300); m = pg.inner_text('#ekran')
    kontrol(c.__mekan_istek and 'yayinda=eq.true' in c.__mekan_istek[0] and 'Şehir rehberi' in m and 'Sarı Tabya' in m and 'Željo' in m and 'Mostar Köprüsü' not in m
            and m.index('Sarı Tabya') < m.index('powerbank'), 'Şehir rehberi: kültür turunda en üstte; otel şehri (Saraybosna) mekanları, başka şehir yok', errs)
    kontrol(pg.locator('.sehir-sec').count() == 0 and pg.locator('.mekan').count() == 2, 'Şehir rehberi: tek şehirde şehir seçici yok, 2 mekan')
    kontrol(pg.get_attribute('[data-eylem="doviz-birim"][data-birim="EUR"]', 'aria-pressed') == 'true' and pg.locator('details.dua').count() == 0 and 'Dualar' not in pg.inner_text('#ekran'),
            'Kültür turu: döviz hesaplayıcı Euro seçili geliyor; dualar bölümü yok')
    h1 = pg.get_attribute('.mekan[data-mekan="1"] a', 'href'); h2 = pg.get_attribute('.mekan[data-mekan="2"] a', 'href')
    kontrol(h1.endswith('Zuta%20Tabija') and h2.startswith('https://www.google.com/maps/search/?api=1&query=') and 'Saraybosna' in unquote(h2), 'Şehir rehberi: "Haritada aç" Google Haritalar bağlantısı (yoksa ad+şehirle arama)')
    kontrol(pg.evaluate('!window.__xss') and '<img' in pg.inner_text('.mekan[data-mekan="2"]'), 'Güvenlik: mekan açıklamasındaki HTML çalışmıyor')
    pg.click('.mekan[data-mekan="2"] [data-eylem="mekan-paylas"]'); pg.wait_for_timeout(300)
    kontrol(pg.is_visible('#paylasPerde') and 'Željo' in pg.inner_text('#paylasPerde') and pg.locator('#paylasPerde [data-eylem="yazi-paylas"]').count() == 0
            and pg.locator('#paylasPerde label.btn-dolu[for="paylasFoto"]').count() == 1 and pg.get_attribute('#paylasKamera', 'capture') == 'environment' and pg.locator('#paylasPerde label[for="paylasKamera"]').count() == 1
            and pg.locator('#paylasOnizleme img').count() == 0,
            'Paylaş: panel açılıyor; "Fotoğraf çek" (kamera) ve "Galeriden seç" öne çıkıyor, "Yazıyla paylaş" yok')
    from PIL import Image as _I; import io as _io
    _b = _io.BytesIO(); _I.new('RGB', (800, 600), (40, 120, 200)).save(_b, 'JPEG')
    pg.set_input_files('#paylasFoto', files=[{'name': 'f.jpg', 'mimeType': 'image/jpeg', 'buffer': _b.getvalue()}]); pg.wait_for_timeout(1200)
    kontrol(pg.locator('#paylasOnizleme img').count() == 1 and pg.evaluate("(() => { const i = document.querySelector('#paylasOnizleme img'); return i.naturalWidth === 1080 && i.naturalHeight === 1350; })()"),
            'Paylaş: seçilen fotoğraftan logolu 1080×1350 görsel hazırlanıyor', errs)
    pg.click('#paylasPerde [data-eylem="foto-gonder"]'); pg.wait_for_timeout(300)
    py = pg.evaluate('window.__paylas')
    kontrol(len(py) == 1 and len(py[-1]['files']) == 1 and py[-1]['files'][0].startswith('image/jpeg:') and '📍 Ćevabdžinica Željo, Saraybosna' in py[-1]['text'] and 'İsmail Coşar Turizm' in py[-1]['text'],
            'Paylaş: fotoğraflı görsel, mekan ve firma adıyla paylaşıma gidiyor', str(py)[:140])
    ilk = pg.get_attribute('#paylasOnizleme img', 'src')
    pg.set_input_files('#paylasKamera', files=[{'name': 'k.jpg', 'mimeType': 'image/jpeg', 'buffer': _b.getvalue()}]); pg.wait_for_timeout(1200)
    kontrol(pg.get_attribute('#paylasOnizleme img', 'src') != ilk, 'Paylaş: kamerayla çekilen fotoğraftan da görsel hazırlanıyor', errs)
    ilk = pg.get_attribute('#paylasOnizleme img', 'src')
    pg.click('#paylasPerde [data-eylem="hazir-gorsel"]'); pg.wait_for_timeout(1200)
    kontrol(pg.locator('#paylasOnizleme img').count() == 1 and pg.get_attribute('#paylasOnizleme img', 'src') != ilk and pg.evaluate("document.querySelector('#paylasOnizleme img').naturalWidth") == 1080,
            'Paylaş: alternatif olarak fotoğrafsız hazır görsel hazırlanıyor', errs)
    pg.click('#paylasPerde [data-eylem="foto-gonder"]'); pg.wait_for_timeout(300)
    py = pg.evaluate('window.__paylas')
    kontrol(len(py) == 2 and len(py[-1]['files']) == 1 and py[-1]['files'][0].startswith('image/jpeg:'), 'Paylaş: hazır görsel paylaşıma gidiyor', str(py[-1])[:120])
    pg.click('#paylasPerde [data-eylem="paylas-kapat"]'); pg.wait_for_timeout(100)
    kontrol(pg.locator('#paylasPerde').count() == 0 and not tasma(pg), 'Paylaş: panel kapanıyor, taşma yok')
    pg.click('.alt-menu [data-sekme="vakitler"]'); pg.wait_for_timeout(200)
    kontrol(pg.locator('[data-eylem="sehir-mekke"]').count() == 0 and pg.locator('#ekran [data-eylem="konum-vakit"]').count() >= 1, 'Kültür turu: Mekke/Medine yerine "Konumumu kullan" çıkıyor')
    if pg.locator('#ekran .btn-dolu[data-eylem="konum-vakit"]').count(): pg.click('#ekran .btn-dolu[data-eylem="konum-vakit"]')
    else: print('  (konum izni zaten verili: açılışta kendiliğinden alındı)')
    pg.wait_for_timeout(600)
    mk = [re.findall(r'\d\d:\d\d', x)[0] for x in pg.locator('#vakitListesi .vakit-satir').all_inner_texts()]
    kontrol(len(mk) == 6 and '06:30' <= mk[1] <= '07:10' and '11:30' <= mk[2] <= '11:55' and '16:05' <= mk[4] <= '16:40' and 'Öğle' in pg.inner_text('#siradakiVakit'),
            'Kültür turu: Saraybosna vakitleri yerel saatle makul, sıradaki Öğle', ' '.join(mk))
    pg.reload(wait_until='domcontentloaded'); pg.wait_for_timeout(400); pg.click('.alt-menu [data-sekme="vakitler"]'); pg.wait_for_timeout(200)
    kontrol(pg.locator('#vakitListesi .vakit-satir').count() == 6, 'Kültür turu: konum hatırlanıyor, tekrar sorulmuyor')
    kontrol('Saraybosna, Bosna-Hersek' in pg.inner_text('#konumIl') and 'alındı: ' in pg.inner_text('#konumIl') and c.__il and 'latitude=43.86' in c.__il[0] and 'longitude=18.41' in c.__il[0],
            'Kültür turu: namaz ekranında konumun il/ülke adı ve alınma saati görünüyor (yalnızca yaklaşık konum soruluyor)', (pg.inner_text('#konumIl'), c.__il[:1]))
    n_il = len(c.__il)
    pg.reload(wait_until='domcontentloaded'); pg.wait_for_timeout(600)
    kontrol(len(c.__il) == n_il, 'Kültür turu: 30 dakikadan yeni konum açılışta yeniden alınmıyor')
    # 30 dakikadan eski konum + yeni şehir (Mostar) → açılışta kendiliğinden yenilenir
    pg.evaluate("(() => { const k = JSON.parse(localStorage.getItem('kafile-konum')); k.zaman = Date.now() - 31 * 60 * 1000; localStorage.setItem('kafile-konum', JSON.stringify(k)); })()")
    c.set_geolocation({'latitude': 43.3438, 'longitude': 17.8078}); c.__il_ad = ('Mostar', 'Bosna-Hersek')
    pg.reload(wait_until='domcontentloaded'); pg.wait_for_timeout(900); pg.click('.alt-menu [data-sekme="vakitler"]'); pg.wait_for_timeout(300)
    k = pg.evaluate("JSON.parse(localStorage.getItem('kafile-konum'))")
    kontrol(abs(k['enlem'] - 43.3438) < 0.001 and 'Mostar' in pg.inner_text('#konumIl'), 'Kültür turu: açılışta 30 dakikadan eski konum kendiliğinden yenileniyor (Mostar)', pg.inner_text('#konumIl'))
    # konum alınamazsa eski konum kullanılır
    pg.evaluate("(() => { const k = JSON.parse(localStorage.getItem('kafile-konum')); k.zaman = Date.now() - 31 * 60 * 1000; localStorage.setItem('kafile-konum', JSON.stringify(k)); })()")
    c.clear_permissions()
    pg.reload(wait_until='domcontentloaded'); pg.wait_for_timeout(900); pg.click('.alt-menu [data-sekme="vakitler"]'); pg.wait_for_timeout(300)
    kontrol(pg.locator('#vakitListesi .vakit-satir').count() == 6 and 'Mostar' in pg.inner_text('#konumIl') and not errs, 'Kültür turu: konum alınamazsa eski konumla vakitler gösteriliyor, izin penceresi açılmıyor', errs)
    c.grant_permissions(['geolocation'])
    pg.click('.alt-menu [data-sekme="acil"]'); pg.wait_for_timeout(200)
    hrefler = pg.eval_on_selector_all('#ekran a[href^="tel:"]', 'els => els.map(e => e.getAttribute("href"))')
    kontrol('tel:112' in hrefler and 'tel:911' not in hrefler and 'tel:997' not in hrefler and 'tel:+903122922929' in hrefler and 'tel:+38733000000' in hrefler,
            'Kültür turu: acil ekranında yerel 112 ve konsolosluk var, Suudi numaraları yok', str(hrefler))
    kontrol(not tasma(pg) and not errs, 'Kültür turu: taşma ve JavaScript hatası yok', errs)
    c.close()
    # Şehir rehberi: iki şehir (Bosna yazılmış otel → Saraybosna, Mostar), şehir seçici, çevrimdışı açılış
    K2 = dict(KULTUR, oteller=[{'sehir': 'Bosna', 'ad': 'Otel A'}, {'sehir': 'Mostar', 'ad': 'Otel B'}], bitis='2026-11-12', yorum_link='https://g.page/r/TEST/review')
    c = b.new_context(viewport={'width': 360, 'height': 760}, service_workers='block', locale='tr-TR', timezone_id='Europe/Sarajevo')
    c.add_init_script("window.__SIMDI = '2026-11-12T11:00:00+01:00';")
    c.route('**/rest/v1/rpc/kafile_getir', lambda route, req: route.fulfill(status=200, body=json.dumps(K2), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'}))
    c.route(re.compile(r'^https?://(?!localhost)(?!wpkjxwbvewwgdclbsdya)'), lambda route, req: route.abort())
    c.route('**/rest/v1/sehir_rehberi**', lambda route, req: route.fulfill(status=200, body=json.dumps(MEKANLAR), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'}))
    errs = []; pg = sayfa(c, errs, URL + '#TEST-KULTR'); pg.click('.alt-menu [data-sekme="rehber"]'); pg.wait_for_timeout(400)
    kontrol(pg.get_attribute('.yorum-satir', 'href') == 'https://g.page/r/TEST/review', 'Google yorumu: Rehber ekranında grubun yorum bağlantısı')
    pg.click('.alt-menu [data-sekme="bugun"]'); pg.wait_for_timeout(200)
    kontrol(pg.locator('#yorumKart a').get_attribute('href') == 'https://g.page/r/TEST/review' and 'Google' in pg.inner_text('#yorumKart'), 'Google yorumu: dönüş günü Bugün ekranında "Google\'da yorum yap" kartı')
    # Tur sonu anketi (dönüş günü)
    anketler = []
    c.route('**/rest/v1/rpc/anket_gonder', lambda route, req: (anketler.append(json.loads(req.post_data)), route.fulfill(status=200, body='true', headers={'content-type': 'application/json', 'access-control-allow-origin': '*'})))
    kontrol(pg.locator('#anketKart .yildiz').count() == 15 and 'isimsiz' in pg.inner_text('#anketKart'), 'Anket: dönüş günü Bugün ekranında 3 soru × 5 yıldız')
    pg.click('#anketKart [data-eylem="anket-gonder"]'); pg.wait_for_timeout(200)
    kontrol(not anketler and 'yıldız verin' in pg.inner_text('#bildirim'), 'Anket: yıldız verilmeden gönderilmiyor, uyarı çıkıyor')
    pg.fill('#anketYorum', 'Her şey güzeldi'); pg.evaluate("document.getElementById('anketYorum').focus()")
    for soru, puan in [('rehber', 5), ('otel', 3), ('genel', 4)]: pg.click(f'.yildiz[data-soru="{soru}"][data-puan="{puan}"]')
    kontrol(pg.locator('.yildiz.dolu').count() == 12 and pg.input_value('#anketYorum') == 'Her şey güzeldi', 'Anket: yıldızlar işaretleniyor, yazılan yorum kaybolmuyor')
    pg.click('#anketKart [data-eylem="anket-gonder"]'); pg.wait_for_timeout(400)
    a0 = anketler[0] if anketler else {}
    kontrol(len(anketler) == 1 and a0.get('p_kod') == 'TEST-KULTR' and (a0.get('p_rehber'), a0.get('p_otel'), a0.get('p_genel')) == (5, 3, 4) and a0.get('p_yorum') == 'Her şey güzeldi' and len(a0.get('p_cihaz', '')) >= 8
            and 'teşekkür' in pg.inner_text('#anketKart').lower() and pg.locator('#anketKart .yildiz').count() == 0, 'Anket: gönderiliyor (kod, puanlar, yorum, isimsiz cihaz kimliği); teşekkür mesajı çıkıyor', a0)
    kontrol(pg.locator('#yorumKart').count() == 1, 'Anket: Google yorum kartı puandan bağımsız herkese görünüyor')
    pg.reload(wait_until='domcontentloaded'); pg.wait_for_timeout(500)
    kontrol(pg.locator('#anketKart .yildiz').count() == 0 and 'ulaştı' in pg.inner_text('#anketKart'), 'Anket: uygulama yeniden açılınca tekrar sorulmuyor')
    pg.click('[data-eylem="anket-duzelt"]'); pg.wait_for_timeout(200)
    kontrol(pg.locator('.yildiz.dolu').count() == 12 and not errs, 'Anket: "Değiştir" ile önceki yanıt düzenlenebiliyor', errs)
    pg.click('.alt-menu [data-sekme="rehber"]'); pg.wait_for_timeout(300)
    kontrol(pg.locator('.sehir-sec button').all_inner_texts() == ['Saraybosna', 'Mostar'] and 'Sarı Tabya' in pg.inner_text('#ekran'), 'Şehir rehberi: "Bosna" yazılan otel Saraybosna ile eşleşiyor; iki şehir seçilebiliyor', errs)
    pg.click('.sehir-sec button:has-text("Mostar")'); pg.wait_for_timeout(200)
    m = pg.inner_text('#ekran'); hm = pg.get_attribute('.mekan[data-mekan="3"] a', 'href') or ''
    kontrol('Mostar Köprüsü' in m and 'Sarı Tabya' not in m and hm.startswith('https://www.google.com/maps/'), 'Şehir rehberi: Mostar seçilince Mostar mekanları; "javascript:" bağlantısı yerine harita araması')
    pg.click('.alt-menu [data-sekme="vakitler"]'); pg.wait_for_timeout(300)
    kontrol(pg.locator('#ekran .btn-dolu[data-eylem="konum-vakit"]').count() == 1 and pg.locator('#vakitListesi').count() == 0, 'Kültür turu: konum izni yokken açılışta izin istenmiyor, "Konumumu kullan" butonu çıkıyor')
    pg.click('.alt-menu [data-sekme="rehber"]'); pg.wait_for_timeout(200)
    c.unroute('**/rest/v1/sehir_rehberi**'); c.route('**/rest/v1/**', lambda route, req: route.abort())
    pg.reload(wait_until='domcontentloaded'); pg.wait_for_timeout(500); pg.click('.alt-menu [data-sekme="rehber"]'); pg.wait_for_timeout(300)
    kontrol('Sarı Tabya' in pg.inner_text('#ekran') and not tasma(pg) and not errs, 'Şehir rehberi: internet yokken de son kaydedilen mekanlar görünüyor', errs)
    c.close()

    # ── Haritalar (OpenStreetMap + kendi sunucumuzdaki Leaflet; harita karoları testte engelli) ──
    HK = dict(KAFILE, oteller=[
        {'sehir': 'Mekke', 'ad': 'Samama Test', 'giris': '2026-11-10', 'cikis': '2026-11-18', 'lat': 21.4173938, 'lng': 39.8294624, 'konum': 'https://maps.app.goo.gl/x'},
        {'sehir': 'Medine', 'ad': 'Harmony Test', 'giris': '2026-11-18', 'cikis': '2026-11-23', 'lat': 24.4737104, 'lng': 39.6102317, 'konum': ''}])
    def harita_baglam(veri, leaflet=True):
        c = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', locale='tr-TR')
        c.add_init_script(f"window.__SIMDI = '{SIMDI}';")
        c.route('**/rest/v1/rpc/kafile_getir', lambda route, req: route.fulfill(status=200, body=json.dumps(veri), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'}))
        c.route(re.compile(r'^https?://(?!localhost)(?!wpkjxwbvewwgdclbsdya)'), lambda route, req: route.abort())
        if not leaflet: c.route('**/vendor/leaflet/leaflet.js', lambda route, req: route.abort())
        return c
    c = harita_baglam(HK); errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE')
    kontrol(pg.evaluate("!document.querySelector('script[src*=leaflet]')"), 'Harita: Leaflet yalnızca harita gereken ekranda yükleniyor (Bugün ekranında yok)')
    pg.click('.alt-menu [data-sekme="acil"]'); pg.wait_for_timeout(900)
    kart = pg.locator('#otelHaritaKart')
    kontrol(kart.count() == 1 and pg.locator('#otelHaritaKart .leaflet-marker-icon').count() == 2 and pg.locator('#otelHaritaKart .imlec-otel').count() == 1 and pg.locator('#otelHaritaKart .imlec-harem').count() == 1,
            'Harita: Acil ekranında "Otelim nerede?" haritası; otel ve Harem işaretli', errs)
    yazi = kart.inner_text() if kart.count() else ''
    kontrol('Samama Test' in yazi and re.search(r"Harem'e kuş uçuşu yaklaşık (6|7)\d0 m", yazi) and 'yürüyerek' in yazi, "Harita: bugünkü otel (Mekke) seçili; Harem'e uzaklık yazıyor", yazi[:200])
    hr = pg.eval_on_selector_all('#otelHaritaKart .ikili a', 'els => els.map(e => e.getAttribute("href"))')
    kontrol(len(hr) == 2 and 'destination=21.417394,39.829462' in hr[0] and 'travelmode=walking' in hr[0] and 'destination=21.422500,39.826200' in hr[1], 'Harita: otele ve Harem\'e yürüyerek yol tarifi bağlantıları', str(hr))
    pg.locator('#otelHaritaKart .imlec-otel').click(); pg.wait_for_timeout(300)
    kontrol('Samama Test' in pg.inner_text('.leaflet-popup') and 'destination=21.417394' in (pg.get_attribute('.leaflet-popup a[target=_blank]', 'href') or ''), 'Harita: işarete dokununca ad ve yol tarifi çıkıyor')
    pg.evaluate("document.querySelector('#otelHaritaKart .harita').__isaret = 1")
    pg.click('.alt-menu [data-sekme="bugun"]'); pg.wait_for_timeout(200); pg.click('.alt-menu [data-sekme="acil"]'); pg.wait_for_timeout(300)
    kontrol(pg.evaluate("document.querySelector('#otelHaritaKart .harita').__isaret === 1") and pg.locator('#otelHaritaKart .leaflet-marker-icon').count() == 2, 'Harita: ekranlar arasında gidip gelince harita baştan kurulmuyor')
    pg.click('#otelHaritaKart [data-eylem="harita-otel"][data-i="1"]'); pg.wait_for_timeout(900)
    yazi = pg.inner_text('#otelHaritaKart')
    kontrol('Harmony Test' in yazi and "Mescid-i Nebevi'ye" in yazi and pg.get_attribute('#otelHaritaKart [data-i="1"]', 'aria-pressed') == 'true' and pg.locator('#otelHaritaKart .imlec-harem').count() == 1,
            'Harita: Medine oteline geçilince Mescid-i Nebevi uzaklığı ve işareti', yazi[:200])
    kontrol(not tasma(pg) and not errs, 'Harita: taşma ve JavaScript hatası yok', errs)
    c.close()
    c = harita_baglam(HK, leaflet=False); errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE')
    pg.click('.alt-menu [data-sekme="acil"]'); pg.wait_for_timeout(700)
    kontrol('internet bağlantısı gerekiyor' in pg.inner_text('#otelHaritaKart') and pg.locator('#otelHaritaKart .ikili a').count() == 2 and not errs, 'Harita: yüklenemezse not çıkıyor, yol tarifi butonları duruyor', errs)
    c.close()
    c = harita_baglam(KAFILE); errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE')
    pg.click('.alt-menu [data-sekme="acil"]'); pg.wait_for_timeout(500)
    kontrol(pg.locator('#otelHaritaKart').count() == 0 and pg.evaluate("!document.querySelector('script[src*=leaflet]')") and not errs, 'Harita: otellerin konumu yoksa harita kartı çıkmıyor')
    c.close()
    HM = [dict(MEKANLAR[0], lat=43.8592, lng=18.4366), dict(MEKANLAR[1], lat=43.8597, lng=18.4313), {'id': 4, 'sehir': 'Saraybosna', 'diger_adlar': [], 'tur': 'gezi', 'ad': 'Konumsuz Yer', 'aciklama': '', 'harita': None, 'sira': 70, 'lat': None, 'lng': None}]
    c = harita_baglam(KULTUR); c.route('**/rest/v1/sehir_rehberi**', lambda route, req: route.fulfill(status=200, body=json.dumps(HM), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'}))
    errs = []; pg = sayfa(c, errs, URL + '#TEST-KULTR'); pg.click('.alt-menu [data-sekme="rehber"]'); pg.wait_for_timeout(1000)
    kontrol(pg.locator('.harita-rehber .leaflet-marker-icon').count() == 2 and pg.locator('.harita-rehber .imlec-gezi').count() == 1 and pg.locator('.harita-rehber .imlec-yemek').count() == 1
            and 'Konumsuz Yer' in pg.inner_text('#ekran') and not errs, 'Harita: şehir rehberinde konumu olan mekanlar haritada (gezi/yemek ayrı), konumsuz olan listede', errs)
    c.close()

    # ── Duyuru bildirimleri (Web Push) — tarayıcının bildirim/servis-çalışanı arayüzü taklit edilir ──
    PUSH_TAKLIT = """
      window.__olaylar = [];
      const kayitli = () => { try { return JSON.parse(localStorage.getItem('test-abone')); } catch (e) { return null; } };
      const abone = (j) => j && ({ toJSON: () => j, unsubscribe: () => { localStorage.removeItem('test-abone'); window.__olaylar.push('unsubscribe'); return Promise.resolve(true); } });
      const kayit = { pushManager: {
        getSubscription: () => Promise.resolve(abone(kayitli())),
        subscribe: (o) => { window.__olaylar.push('subscribe:' + o.userVisibleOnly + ':' + o.applicationServerKey.length);
          const j = { endpoint: 'https://fcm.googleapis.com/fcm/send/TEST', keys: { p256dh: 'B' + 'x'.repeat(86), auth: 'a'.repeat(22) } };
          localStorage.setItem('test-abone', JSON.stringify(j)); return Promise.resolve(abone(j)); } } };
      Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register: () => Promise.resolve(kayit), ready: Promise.resolve(kayit), addEventListener() {} } });
      window.PushManager = function () {};
      const izin = { deger: localStorage.getItem('test-izin') || 'default' };
      window.Notification = { get permission() { return izin.deger; },
        requestPermission: () => { izin.deger = window.__IZIN_YANIT || 'granted'; localStorage.setItem('test-izin', izin.deger); return Promise.resolve(izin.deger); } };
    """
    def push_baglam(izin_yanit='granted', ua=None, push_var=True):
        c = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', locale='tr-TR', **({'user_agent': ua} if ua else {}))
        c.add_init_script(f"window.__SIMDI = '{SIMDI}'; window.confirm = function(){{ return true; }}; window.__IZIN_YANIT = '{izin_yanit}';")
        if push_var: c.add_init_script(PUSH_TAKLIT)
        c.__rpc = []
        def rpc(route, req):
            ad = req.url.split('/rpc/')[1]; govde = json.loads(req.post_data or '{}'); c.__rpc.append((ad, govde))
            body = json.dumps(KAFILE) if ad == 'kafile_getir' else 'true'
            route.fulfill(status=200, body=body, headers={'content-type': 'application/json', 'access-control-allow-origin': '*'})
        c.route('**/rest/v1/rpc/**', rpc)
        c.route(re.compile(r'^https?://(?!localhost)(?!wpkjxwbvewwgdclbsdya)'), lambda route, req: route.abort())
        return c
    c = push_baglam(); errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE', karsilama=True); pg.wait_for_timeout(300)
    kontrol(pg.locator('#adimBildirim [data-eylem="bildirim-ac"]').count() == 1, 'Karşılama: "Bildirimleri aç" butonu var', errs)
    pg.click('#adimBildirim [data-eylem="bildirim-ac"]'); pg.wait_for_timeout(500)
    kontrol('Bildirimler açık' in pg.inner_text('#adimBildirim') and pg.locator('#adimBildirim .adim-no.tamam').count() == 1, 'Karşılama: bildirim açılınca adım ✓ oluyor')
    pg.evaluate("localStorage.removeItem('test-abone'); localStorage.removeItem('test-izin')"); pg.close()
    errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE'); pg.wait_for_timeout(300)
    kontrol(pg.locator('#ekran [data-eylem="bildirim-ac"]').count() == 1, 'Bildirim: Bugün ekranında "Bildirimleri aç" kartı var', errs)
    pg.click('#ekran [data-eylem="bildirim-ac"]'); pg.wait_for_timeout(500)
    ab = [g for a_, g in c.__rpc if a_ == 'bildirim_abone_ol']
    kontrol(ab and ab[-1]['p_kod'] == 'TEST-ABCDE' and ab[-1]['p_endpoint'].startswith('https://fcm.googleapis.com/') and ab[-1]['p_p256dh'] and ab[-1]['p_auth']
            and 'subscribe:true:65' in pg.evaluate('window.__olaylar'), 'Bildirim: izin → abonelik (65 baytlık anahtarla) → grup koduyla sunucuya kaydediliyor', str(ab[-1:])[:120])
    kontrol(pg.locator('#ekran [data-eylem="bildirim-ac"]').count() == 0, 'Bildirim: açıldıktan sonra kart kayboluyor')
    duyuru_ac(pg)
    kontrol('Bildirimler açık' in pg.inner_text('#ekran'), 'Bildirim: Duyurular ekranında "Bildirimler açık" yazıyor')
    pg.goto(URL + '?sekme=duyurular', wait_until='domcontentloaded'); pg.wait_for_timeout(500)
    kontrol(pg.locator('.alt-menu [data-sekme="bugun"][aria-current="page"]').count() == 1 and pg.locator('#ekran h1', has_text='Duyurular').count() == 1 and 'sekme=' not in pg.url and 'Bildirimler açık' in pg.inner_text('#ekran'),
            'Bildirim: bildirime dokununca (?sekme=duyurular) uygulama Duyurular\'da açılıyor, abonelik hatırlanıyor')
    pg.click('[data-eylem="bildirim-kapat"]'); pg.wait_for_timeout(400)
    kontrol([g for a_, g in c.__rpc if a_ == 'bildirim_abonelik_sil'] and 'unsubscribe' in pg.evaluate('window.__olaylar') and pg.locator('#ekran [data-eylem="bildirim-ac"]').count() == 1,
            'Bildirim: "Kapat" aboneliği telefondan ve sunucudan siliyor')
    pg.click('#ekran [data-eylem="bildirim-ac"]'); pg.wait_for_timeout(400); n_sil = len([1 for a_, _ in c.__rpc if a_ == 'bildirim_abonelik_sil'])
    pg.click('.alt-menu [data-sekme="bugun"]'); pg.click('[data-eylem="cikis"]'); pg.wait_for_timeout(400)
    kontrol(len([1 for a_, _ in c.__rpc if a_ == 'bildirim_abonelik_sil']) == n_sil + 1, 'Bildirim: "Gruptan çık" aboneliği de siliyor')
    kontrol(not errs, 'Bildirim akışında JavaScript hatası yok', errs)
    c.close()
    c = push_baglam(izin_yanit='denied'); errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE'); pg.wait_for_timeout(300)
    pg.click('#ekran [data-eylem="bildirim-ac"]'); pg.wait_for_timeout(300); duyuru_ac(pg)
    kontrol('izin verilmemiş' in pg.inner_text('#ekran') and not [1 for a_, _ in c.__rpc if a_ == 'bildirim_abone_ol'], 'Bildirim: izin reddedilince açıklama çıkıyor, sunucuya kayıt yapılmıyor', errs)
    c.close()
    c = push_baglam(ua='Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', push_var=False)
    c.add_init_script("delete window.PushManager;")
    errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE'); pg.wait_for_timeout(300); duyuru_ac(pg)
    kontrol('Ana Ekrana Ekle' in pg.inner_text('#ekran') and pg.locator('#ekran [data-eylem="bildirim-ac"]').count() == 0, 'Bildirim: ana ekrana kurulmamış iPhone\'da önce kurulum anlatılıyor', errs)
    pg.click('.alt-menu [data-sekme="bugun"]'); pg.wait_for_timeout(200)
    _k = pg.locator('#ekran .ios-kart')
    _kapali = _k.count() == 1 and not _k.locator('.ios-adim').is_visible() and _k.bounding_box()['height'] < 90
    _k.locator('summary').click(); pg.wait_for_timeout(150)
    kontrol(_kapali and _k.locator('.ios-adim').is_visible() and _k.locator('.ios-adim li').count() == 3 and _k.locator('svg.ios-ikon').count() == 2 and not tasma(pg),
            'Kurulum (iPhone): Bugün\'deki bant tek satır; "Nasıl?"a dokununca 3 adım ve Paylaş/Ekle simgeleri açılıyor, taşma yok', errs)
    pg.click('#ekran .ios-kart [data-eylem="ios-kapat"]'); pg.wait_for_timeout(200)
    kontrol(pg.locator('#ekran .ios-kart').count() == 0, 'Kurulum (iPhone): × ile bant kapanıyor', errs)
    c.close()
    _I = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
    for _ad, _ua, _var in [('iPhone Chrome', _I + ' CriOS/131.0 Mobile/15E148 Safari/604.1', 'Adres çubuğunun sağındaki'),
                           ('iPhone Firefox', _I + ' FxiOS/133.0 Mobile/15E148 Safari/605.1.15', 'Sağ alttaki ≡'),
                           ('iPhone Instagram içi', _I + ' Mobile/15E148 Instagram 350.0', "Safari'de aç"),
                           ('Android Samsung', 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0 Mobile Safari/537.36', 'yenile düğmesinin solundaki'),
                           ('Android Firefox', 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0', 'Ana ekrana ekle'),
                           ('Android Facebook içi', 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 [FBAN/EMA;FBAV/450.0]', 'Tarayıcıda aç')]:
        c = push_baglam(ua=_ua, push_var=False); errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE')
        _t = pg.text_content('#ekran .ios-kart') if pg.locator('#ekran .ios-kart').count() else ''
        kontrol(_var in _t and not tasma(pg), f'Kurulum ({_ad}): tarayıcıya uygun anlatım çıkıyor', (errs, _t[:90]))
        c.close()
    c = push_baglam(); errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE')
    kontrol(pg.locator('#ekran .ios-kart').count() == 0, 'Kurulum: bilgisayarda telefon kurulum bandı çıkmıyor', errs)
    c.close()
    # Servis çalışanı: gelen bildirimi gösterme ve dokununca uygulamayı açma (node ile)
    sw_test = r"""
      const fs = require('fs'), vm = require('vm'); const dinle = {}; const kayit = [];
      const self = { addEventListener: (a, f) => dinle[a] = f, registration: { scope: 'https://ismailcosarturizm.com.tr/kafile/', showNotification: (b, o) => { kayit.push(['goster', b, o]); return Promise.resolve(); } },
        clients: { matchAll: () => Promise.resolve([]), openWindow: (u) => { kayit.push(['ac', u]); return Promise.resolve(); } }, skipWaiting() {} };
      vm.runInNewContext(fs.readFileSync(process.argv[1], 'utf8'), { self, caches: {}, fetch() {}, URL, location: { origin: 'https://ismailcosarturizm.com.tr' }, console });
      const bekle = []; const olay = (o) => Object.assign(o, { waitUntil: (p) => bekle.push(p) });
      dinle.push(olay({ data: { json: () => ({ baslik: "Medine'ye hareket", metin: 'Yarın 08:00', etiket: 'duyuru-5', url: '/kafile/?sekme=duyurular' }) } }));
      dinle.notificationclick(olay({ notification: { close() {}, data: { url: '/kafile/?sekme=duyurular' } } }));
      Promise.all(bekle).then(() => console.log(JSON.stringify(kayit)));
    """
    r = subprocess.run(['node', '-e', sw_test, os.path.join(KOK, 'kafile', 'sw.js')], capture_output=True, text=True)
    try: k_ = json.loads(r.stdout.strip().splitlines()[-1])
    except Exception: k_ = []
    kontrol(len(k_) == 2 and k_[0][1] == "Medine'ye hareket" and k_[0][2]['body'] == 'Yarın 08:00' and k_[0][2]['tag'] == 'duyuru-5'
            and k_[1] == ['ac', 'https://ismailcosarturizm.com.tr/kafile/?sekme=duyurular'], 'Servis çalışanı: bildirimi başlık/metinle gösteriyor, dokununca Duyurular\'ı açıyor', (r.stderr or r.stdout)[-160:])

    # ── Bilgi & Eğlence (bilgi yarışması) ──
    SORU = lambda i, d: {'id': i, 'soru': f'Deneme sorusu {i}?', 'siklar': ['Şık A', 'Şık B', 'Şık C', 'Şık D'], 'dogru': d, 'aciklama': f'Açıklama {i}.'}
    YR = {'konu': 'umre', 'sorular': [SORU(i, i % 4) for i in range(1, 7)], 'tablo': [{'ad': 'Ayşe K.', 'puan': 20, 'son': '2026-11-12T08:00:00+03:00', 'ben': False}, {'ad': 'Mehmet <b>D.</b>', 'puan': 10, 'son': '2026-11-12T09:00:00+03:00', 'ben': False}], 'cevaplar': []}
    KY = dict(KAFILE, baslangic='2026-11-12')  # turun 1. günü: 6 sorunun 5'i açık
    def yr_baglam(yr=YR, kafile=KY, cevap_ok=True):
        c = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', locale='tr-TR')
        c.add_init_script(f"window.__SIMDI = '{SIMDI}'; window.confirm = function(){{ return true; }};")
        c.__gonderilen = []; c.__cevap_ok = cevap_ok
        J = {'content-type': 'application/json', 'access-control-allow-origin': '*'}
        c.route(re.compile(r'^https?://(?!localhost)(?!wpkjxwbvewwgdclbsdya)'), lambda route, req: route.abort())
        c.route('**/rest/v1/rpc/**', lambda route, req: route.fulfill(status=200, body='null', headers=J))
        c.route('**/rest/v1/rpc/kafile_getir', lambda route, req: route.fulfill(status=200, body=json.dumps(kafile), headers=J))
        c.route('**/rest/v1/rpc/yarisma_getir', lambda route, req: route.fulfill(status=200, body=json.dumps(yr), headers=J))
        def cevap(route, req):
            if not c.__cevap_ok: return route.abort()
            c.__gonderilen.append(json.loads(req.post_data)); route.fulfill(status=200, body='true', headers=J)
        c.route('**/rest/v1/rpc/yarisma_cevap', cevap)
        return c
    # Şehre göre sıra: önce Medine'de kalan grup ilk gün Medine sorusunu görür; Medine soruları bitip Mekke'ye geçince Mekke sorusu gelir
    def SS(i, sehir): return dict(SORU(i, 0), sehir=sehir, soru=f'{sehir or "Genel"} sorusu {i}?')
    ky_s = dict(KAFILE, baslangic='2026-11-12', bitis='2026-11-16', oteller=[{'sehir': 'Medine', 'ad': 'M1', 'giris': '2026-11-12', 'cikis': '2026-11-13'}, {'sehir': 'Mekke Oteli Bölgesi', 'ad': 'M2', 'giris': '2026-11-13', 'cikis': '2026-11-16'}])
    sorular_s = [SS(i, 'Mekke') for i in range(1, 8)] + [SS(i, 'Medine') for i in range(8, 13)] + [SS(i, None) for i in range(13, 16)]
    sonuc = []
    for simdi, cevaplar in [('2026-11-12T11:00:00+03:00', []), ('2026-11-13T11:00:00+03:00', [{'id': i, 'secim': 0, 'gun': '2026-11-12'} for i in range(8, 13)])]:
        c = yr_baglam(yr={'konu': 'umre', 'sorular': sorular_s, 'tablo': [], 'cevaplar': cevaplar}, kafile=ky_s); c.add_init_script(f"window.__SIMDI = '{simdi}';")
        errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE'); pg.wait_for_timeout(700)
        sonuc.append((pg.inner_text('#gununSorusu') if pg.locator('#gununSorusu').count() else '', errs)); c.close()
    kontrol('Medine sorusu 8?' in sonuc[0][0] and 'Mekke sorusu 1?' in sonuc[1][0] and not sonuc[0][1] and not sonuc[1][1],
            'Eğlence: şehir etiketli sorular grubun o gün kaldığı şehre göre geliyor (önce Medine, sonra Mekke)', [s[0][:60] for s in sonuc])
    # Vakitler: şehir otel tarihlerine göre kendiliğinden seçiliyor; elle seçim yalnızca o gün geçerli
    ky_v = dict(KAFILE, baslangic='2026-11-10', bitis='2026-11-15', oteller=[{'sehir': 'Mekke', 'ad': 'A', 'giris': '2026-11-10', 'cikis': '2026-11-12'}, {'sehir': 'Medine', 'ad': 'B', 'giris': '2026-11-12', 'cikis': '2026-11-15'}])
    def vk_sehir(simdi, kafile=ky_v, onceki=None):
        c = yr_baglam(kafile=kafile); c.add_init_script(f"window.__SIMDI = '{simdi}';" + (f"try{{localStorage.setItem('kafile-sehir', '{onceki}')}}catch(e){{}}" if onceki else ''))
        errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE'); pg.click('.alt-menu [data-sekme="vakitler"]'); pg.wait_for_timeout(250)
        return c, pg, errs
    def secili(pg): return 'medine' if pg.get_attribute('[data-eylem="sehir-medine"]', 'aria-pressed') == 'true' else 'mekke'
    c, pg, errs = vk_sehir('2026-11-11T11:00:00+03:00'); s1 = secili(pg); c.close()
    c, pg, errs = vk_sehir('2026-11-13T11:00:00+03:00'); s2 = secili(pg)
    pg.click('[data-eylem="sehir-mekke"]'); pg.wait_for_timeout(150); pg.reload(wait_until='domcontentloaded'); pg.wait_for_timeout(400)
    pg.click('.alt-menu [data-sekme="vakitler"]'); pg.wait_for_timeout(250); s3 = secili(pg); kayit = pg.evaluate("localStorage.getItem('kafile-sehir')"); c.close()
    c, pg, errs = vk_sehir('2026-11-14T11:00:00+03:00', onceki=kayit.replace("'", "")); s4 = secili(pg); c.close()
    c, pg, errs = vk_sehir('2026-11-08T11:00:00+03:00', kafile=dict(ky_v, oteller=list(reversed(ky_v['oteller'])), baslangic='2026-11-10')); s5 = secili(pg); c.close()
    kontrol((s1, s2, s3, s4) == ('mekke', 'medine', 'mekke', 'medine') and not errs,
            'Vakitler: şehir otel tarihlerine göre seçili geliyor (Mekke günü Mekke, Medine günü Medine); elle seçim o gün kalıyor, ertesi gün otele dönüyor', (s1, s2, s3, s4))
    c = yr_baglam(kafile=dict(KAFILE, baslangic='2026-11-20', bitis='2026-11-30')); errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE'); pg.wait_for_timeout(500)
    _gs0 = pg.locator('#gununSorusu').count(); pg.click('.alt-menu [data-sekme="eglence"]'); pg.wait_for_timeout(400)
    kontrol(_gs0 == 0 and pg.locator('#yrBekle').count() == 1 and "20 Kasım'da, yolculuğun ilk günü" in pg.inner_text('#yrBekle') and 'şehir' not in pg.inner_text('#yrBekle') and not any(ch.isdigit() for ch in pg.inner_text('#yrBekle').split('günü')[1]) and pg.locator('[data-eylem="yarisma-ad"]').count() == 0 and pg.locator('#yrBasla').count() == 0 and pg.locator('#yrPuan').count() == 0 and 'yolculuk başlayınca' in pg.inner_text('#ekran') and 'İlk siz başlayın' not in pg.inner_text('#ekran') and not errs,
            'Eğlence: yolculuk başlamadan soru açılmıyor; Bugün\'de kart yok, Eğlence\'de "ilk günü açılacak" notu, puan kutusu yok, sıralama "yolculuk başlayınca"', errs)
    c.close()
    c = yr_baglam(); errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE'); pg.wait_for_timeout(500)
    # Kullanıcı adıyla girmiş misafir: ad sorulmaz, cevaplar kişiye bağlı gider
    _cg = yr_baglam(); _cg.add_init_script("try{localStorage.setItem('kafile-kisi-TEST-ABCDE', JSON.stringify(['0123456789abcdef'])); localStorage.setItem('kafile-bilet-TEST-ABCDE', JSON.stringify({liste:[{erisim:'0123456789abcdef', ad:'Deneme Giriş', biletler:[], odalar:{}}], zaman: 1}))}catch(e){}")
    _cg.route('**/rest/v1/rpc/biletlerim', lambda route, req: route.fulfill(status=200, body=json.dumps([{'erisim': '0123456789abcdef', 'ad': 'Deneme Giriş', 'biletler': [], 'odalar': {}}]), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'}))
    _gq = []; _cg.on('request', lambda r: _gq.append(json.loads(r.post_data or '{}')) if r.url.endswith('/rpc/yarisma_getir') else None)
    e3 = []; p3 = sayfa(_cg, e3, URL + '#TEST-ABCDE'); p3.wait_for_timeout(600)
    p3.click('.alt-menu [data-sekme="eglence"]'); p3.wait_for_timeout(300); p3.click('#yrBasla'); p3.wait_for_timeout(300)
    _adsor = p3.locator('#yrAd').count()
    p3.locator('[data-eylem="yarisma-cevap"]').first.click(); p3.wait_for_timeout(700)
    _g = _cg.__gonderilen
    kontrol(_adsor == 0 and _g and _g[-1].get('p_erisim') == '0123456789abcdef' and _g[-1].get('p_ad') == 'Deneme Giriş' and _gq and _gq[-1].get('p_erisim') == '0123456789abcdef'
            and (p3.click('.alt-menu [data-sekme="eglence"]') or p3.wait_for_timeout(300) or True) and p3.locator('[data-eylem="yarisma-ad"]').count() == 0 and 'Puanınız kaydınıza işlenir' in p3.inner_text('#ekran') and not e3,
            'Bilgi yarışması: kullanıcı adıyla girmiş misafire ad sorulmuyor; cevaplar ve puan kişinin kaydına gidiyor', (_adsor, _g[-1:] if _g else None, e3))
    _cg.close()
    kontrol(pg.locator('.alt-menu [data-sekme="eglence"]').count() == 1 and pg.inner_text('.alt-menu [data-sekme="eglence"]').strip() == 'Bilgi' and 'Eğlence' not in pg.content() and pg.locator('.alt-menu [data-sekme="duyurular"]').count() == 0, 'Bilgi yarışması: alt menüde "Bilgi" sekmesi (Eğlence adı yok), Duyurular alt menüde değil')
    gs = pg.inner_text('#gununSorusu') if pg.locator('#gununSorusu').count() else ''
    kontrol('Deneme sorusu 1?' in gs and '1. sırada: Ayşe K.' in gs, 'Eğlence: Bugün ekranında "Günün sorusu" kartı (sıradaki soru ve grup lideri)', gs)
    pg.click('.alt-menu [data-sekme="eglence"]'); pg.wait_for_timeout(400)
    kontrol(pg.inner_text('#yrPuan').startswith('0') and pg.locator('#yrTablo .sira').count() == 2 and '<b>' in pg.inner_text('#yrTablo') and '5 soru' in pg.inner_text('#yrBasla').lower(),
            'Eğlence: puan 0, grup sıralaması (adlar düz yazı), bugün 5 soru açık', errs)
    pg.click('#yrBasla'); pg.wait_for_timeout(300)
    kontrol(pg.locator('#yrAd').count() == 1, 'Eğlence: ilk oyunda sıralamada görünecek ad soruluyor')
    pg.click('#yrAdForm button[type=submit]'); pg.wait_for_timeout(200)
    kontrol(pg.locator('#yrAd').count() == 1 and not c.__gonderilen, 'Eğlence: ad boşken başlamıyor')
    pg.fill('#yrAd', '  Deneme   K. '); pg.click('#yrAdForm button[type=submit]'); pg.wait_for_timeout(400)
    kontrol('Soru 1 / 6' in pg.inner_text('#ekran h1') and pg.locator('.secenek').count() == 4 and c.__gonderilen and c.__gonderilen[0]['p_ad'] == 'Deneme K.', 'Eğlence: ad kaydedilip 1. soru açılıyor', str(c.__gonderilen)[:150])
    pg.click('.secenek[data-j="0"]'); pg.wait_for_timeout(400)   # 1. sorunun doğrusu B (1)
    kontrol(pg.locator('.secenek.yanlis[data-j="0"]').count() == 1 and pg.locator('.secenek.dogru[data-j="1"]').count() == 1 and 'Doğru cevap: Şık B' in pg.inner_text('.yr-aciklama') and 'Açıklama 1.' in pg.inner_text('.yr-aciklama'),
            'Eğlence: yanlış cevapta yanlış şık kırmızı, doğrusu yeşil, açıklama çıkıyor')
    son = c.__gonderilen[-1] if c.__gonderilen else {}
    kontrol(son.get('p_kod') == 'TEST-ABCDE' and son.get('p_cevaplar') == [{'id': 1, 'secim': 0}] and len(son.get('p_oyuncu', '')) >= 8, 'Eğlence: cevap grup koduyla sunucuya gidiyor', str(son)[:150])
    pg.click('.secenek[data-j="1"]', force=True); pg.wait_for_timeout(200)
    kontrol(pg.evaluate("JSON.parse(localStorage.getItem('kafile-yr-cevap-TEST-ABCDE'))['1'].s") == 0, 'Eğlence: cevap verildikten sonra değiştirilemiyor')
    pg.click('[data-eylem="yarisma-basla"]'); pg.wait_for_timeout(300); pg.click('.secenek[data-j="2"]'); pg.wait_for_timeout(300)  # 2. soru doğrusu C
    kontrol('Soru 2 / 6' in pg.inner_text('#ekran h1') and 'Doğru! +10 puan' in pg.inner_text('.yr-aciklama'), 'Eğlence: doğru cevapta +10 puan')
    pg.click('#ekran .geri'); pg.wait_for_timeout(300)
    t = pg.locator('#yrTablo .sira').all_inner_texts()
    kontrol(pg.inner_text('#yrPuan').startswith('10') and len(t) == 3 and 'Deneme K. (siz)' in t[2] and t[1].startswith('🥈') and t[2].startswith('🥈') and pg.locator('#yrTablo .sira.ben').count() == 1 and '2.' in pg.inner_text('#yrPuan'),
            'Eğlence: eşit puanda ikisi de 2. (🥈); o puana önce ulaşan üstte, "(siz)" kendini öne almıyor', t)
    for j in [3, 0, 1]:   # 3., 4., 5. sorular (doğruları D, A, B)
        pg.click('[data-eylem="yarisma-basla"]'); pg.wait_for_timeout(250); pg.click(f'.secenek[data-j="{j}"]'); pg.wait_for_timeout(250)
    kontrol('Bugünlük bu kadar' in pg.inner_text('#ekran') and pg.locator('.secenek').count() == 4, 'Eğlence: günün 5 sorusu bitince "Bugünlük bu kadar"')
    pg.click('#ekran .btn-dolu[data-eylem="yarisma-cik"]'); pg.wait_for_timeout(300)
    kontrol(pg.locator('#yrYarin').count() == 1 and 'Yarın 1 yeni soru' in pg.inner_text('#yrYarin') and pg.inner_text('#yrPuan').startswith('40') and '5' in pg.locator('#yrPuan > div').nth(2).inner_text(),
            'Eğlence: bugünkü sorular bitti, yarın açılacak soru sayısı yazıyor; puan 40, bugün 5 çözüldü')
    pg.click('.alt-menu [data-sekme="bugun"]'); pg.wait_for_timeout(250)
    kontrol(pg.locator('#gununSorusu').count() == 0, 'Eğlence: o günün soruları bitince Bugün\'deki kart kalkıyor')
    pg.reload(wait_until='domcontentloaded'); pg.wait_for_timeout(600); pg.click('.alt-menu [data-sekme="eglence"]'); pg.wait_for_timeout(300)
    kontrol(pg.inner_text('#yrPuan').startswith('40') and 'Deneme K.' in pg.inner_text('#ekran'), 'Eğlence: sayfa yenilenince puan ve ad korunuyor')
    pg.click('[data-eylem="yarisma-ad"]'); pg.wait_for_timeout(200); pg.fill('#yrAd', 'Yeni Ad'); pg.click('#yrAdForm button[type=submit]'); pg.wait_for_timeout(400)
    kontrol('Yeni Ad (siz)' in pg.inner_text('#yrTablo') and c.__gonderilen[-1]['p_ad'] == 'Yeni Ad', 'Eğlence: "Adımı değiştir" adı güncelliyor')
    duyuru_ac(pg)
    kontrol(pg.locator('article.duyuru').count() == 2 and pg.locator('.alt-menu [data-sekme="bugun"][aria-current="page"]').count() == 1, 'Duyurular: Bugün ekranındaki zilden açılıyor')
    pg.click('#ekran .geri'); pg.wait_for_timeout(250)
    kontrol(pg.locator('#ekran .zil').count() == 1 and not tasma(pg) and not errs, 'Duyurular: "← Bugün" ile geri dönülüyor; taşma ve hata yok', errs)
    c.close()
    # internet yokken cevaplar telefonda bekliyor, bağlantı gelince gidiyor
    c = yr_baglam(kafile=KAFILE, cevap_ok=False); errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE')
    pg.evaluate("localStorage.setItem('kafile-yr-ad-TEST-ABCDE', JSON.stringify('Çevrimdışı K.'))")
    pg.click('#gununSorusu'); pg.wait_for_timeout(300); pg.click('.secenek[data-j="1"]'); pg.wait_for_timeout(400)
    kontrol('Doğru! +10 puan' in pg.inner_text('.yr-aciklama') and pg.evaluate("JSON.parse(localStorage.getItem('kafile-yr-kuyruk-TEST-ABCDE')).length") == 1, 'Eğlence: internet yokken de cevaplanıyor, cevap telefonda bekliyor')
    c.__cevap_ok = True; pg.evaluate("window.dispatchEvent(new Event('online'))"); pg.wait_for_timeout(700)
    kontrol(c.__gonderilen and c.__gonderilen[-1]['p_cevaplar'] == [{'id': 1, 'secim': 1}] and pg.evaluate("JSON.parse(localStorage.getItem('kafile-yr-kuyruk-TEST-ABCDE')).length") == 0 and not errs,
            'Eğlence: internet gelince bekleyen cevap gönderiliyor, kuyruk boşalıyor', errs)
    c.close()
    # Faydalı bilgiler: hac grubuna umreye özel yazılar gösterilmez
    for tt, var_mi in [('umre', True), ('hac', False)]:
        c = yr_baglam(kafile=dict(KAFILE, tur_turu=tt)); errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE')
        pg.click('.alt-menu [data-sekme="rehber"]'); pg.wait_for_timeout(300)
        hr = pg.eval_on_selector_all('#ekran .liste a', 'l => l.map(a => a.getAttribute("href") + " " + a.textContent)')
        umreye_ozel = [x for x in hr if 'rehber-ilk-umre' in x or 'rehber-umre-valiz-listesi' in x]
        kontrol(bool(umreye_ozel) == var_mi and any('rehber-ravza-ziyareti' in x for x in hr) and (var_mi or sum('rehber-hac-' in x for x in hr) == 3) and (var_mi or not any('umre' in x.split(' ', 1)[1].lower() for x in hr)) and not errs,
                f'Faydalı bilgiler ({tt}): ' + ('umre yazıları listede' if var_mi else 'hac grubunda "umre" başlıklı yazı yok, Ravza var'), hr)
        c.close()
    c = b.new_context(viewport={'width': 390, 'height': 844}); pg = c.new_page()
    pg.goto(URL.split('/kafile/')[0] + '/hac.html', wait_until='domcontentloaded'); pg.wait_for_timeout(300)
    hr = pg.eval_on_selector_all('.rehber-kart', 'l => l.map(a => a.getAttribute("href"))')
    kontrol(len(hr) == 6 and all(os.path.exists(os.path.join(KOK, h)) for h in hr) and hr[0] == 'rehber-hac-nasil-yapilir.html' and not tasma(pg), 'Hac sayfası: Faydalı Bilgiler kartları var, bağlantılar çalışıyor', hr)
    c.close()

    # Kültür turu: Faydalı bilgilerde valiz listesi; Balkan yazısı yalnızca Balkan grubunda
    for ad, balkan in [('Balkan Turu', True), ('Endülüs Turu', False)]:
        c = yr_baglam(kafile=dict(KAFILE, tur_turu='kultur', ad=ad, oteller=[{'sehir': 'Granada', 'ad': 'Otel'}] if not balkan else KAFILE.get('oteller'))); errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE')
        pg.click('.alt-menu [data-sekme="rehber"]'); pg.wait_for_timeout(300)
        hr = pg.eval_on_selector_all('#ekran .liste a', 'l => l.map(a => a.getAttribute("href"))')
        kontrol(any('rehber-kultur-turu-valiz-listesi' in x for x in hr) and any('rehber-balkan-turu' in x for x in hr) == balkan and not any('umre' in x or 'rehber-hac' in x for x in hr) and not errs,
                f'Faydalı bilgiler (kültür, {ad}): valiz listesi var, Balkan yazısı ' + ('var' if balkan else 'yok'), hr)
        c.close()
    c = b.new_context(viewport={'width': 390, 'height': 844}); pg = c.new_page()
    pg.goto(URL.split('/kafile/')[0] + '/turlar.html', wait_until='domcontentloaded'); pg.wait_for_timeout(300)
    hr = pg.eval_on_selector_all('#rehber .rehber-kart', 'l => l.map(a => a.getAttribute("href"))')
    kontrol(hr == ['rehber-balkan-turu.html', 'rehber-kultur-turu-valiz-listesi.html', 'sss.html'] and all(os.path.exists(os.path.join(KOK, h)) for h in hr) and not tasma(pg), 'Kültür turları sayfası: Faydalı Bilgiler kartları var, bağlantılar çalışıyor', hr)
    pg.goto(URL.split('/kafile/')[0] + '/rehber-balkan-turu.html', wait_until='domcontentloaded'); pg.wait_for_timeout(300)
    kontrol(pg.locator('.yazi table tr').count() == 7 and 'Karadağ' in pg.inner_text('.uyari') and not tasma(pg), 'Balkan yazısı: ülke tablosu telefonda taşmıyor, Karadağ uyarısı var')
    c.close()

    # grubun konusu yoksa (ör. kültür turu, konu seçilmemiş)
    c = yr_baglam(yr={'konu': None, 'sorular': [], 'tablo': []}, kafile=KAFILE); errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE')
    kontrol(pg.locator('#gununSorusu').count() == 0, 'Eğlence: soru yoksa Bugün\'de Günün sorusu kartı çıkmıyor')
    pg.click('.alt-menu [data-sekme="eglence"]'); pg.wait_for_timeout(300)
    kontrol('henüz soru eklenmedi' in pg.inner_text('#yrBos') and not errs, 'Eğlence: soru yoksa açıklama yazıyor', errs)
    c.close()

    # ── Kafile pasife alınmış ──
    c = baglam(b); errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE')
    c.__rpc = 'yok'; pg.reload(wait_until='domcontentloaded'); pg.wait_for_timeout(700)
    kontrol(pg.is_visible('#giris') and 'artık aktif değil' in pg.inner_text('#girisHata'), 'Silinmiş grup (tur sonrası bilgisi de yok): telefonda kayıtlıysa bile çıkış yapıp bilgi veriyor', errs)
    c.close()

    # ── İnternet yok ama daha önce girilmiş ──
    c = baglam(b); errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE')
    c.__rpc = 'kopuk'; pg.reload(wait_until='domcontentloaded'); pg.wait_for_timeout(700)
    kontrol(pg.is_visible('#uygulama') and 'İnternet yok' in pg.inner_text('#ekran') and 'Mekke ziyaretleri' in pg.inner_text('#ekran'),
            'Çevrimdışı: son kaydedilen program gösteriliyor, uyarı şeridi var', errs)
    kontrol(pg.locator('#ekran a.yonetici-giris[href="/admin.html"]').count() == 1, 'Bugün ekranının altında "Rehber / yönetici girişi" bağlantısı')
    pg.click('[data-eylem="cikis"]'); pg.wait_for_timeout(300)
    kontrol(pg.is_visible('#giris'), 'Kafileden çık: kod ekranına dönüyor')
    kontrol(pg.is_visible('#giris a.yonetici-giris') and pg.get_attribute('#giris a.yonetici-giris', 'href') == '/admin.html', 'Kod ekranında "Rehber / yönetici girişi" bağlantısı admin paneline gidiyor')
    c.close()

    # ── Biletlerim: kişisel link (#KOD~erisim) ile yalnızca o kişinin biletleri; QR okunabilir; çevrimdışı açılır ──
    ER1, ER2 = '0123456789abcdef', 'fedcba9876543210'
    QR_METIN = 'HHR|03152|2026-12-20|C013|S385|TEST'
    RESIM = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    BILETLER = {ER1: {'erisim': ER1, 'ad': 'Deneme Kişi Bir', 'ekleyebilir': True, 'odalar': {'Mekke': {'no': '256', 'tip': '2 kişilik'}, 'Medine': '301'}, 'biletler': [{'id': 9, 'tur': 'vize', 'baslik': 'Vize', 'tarih': '2026-11-01', 'saat': None, 'qr': None, 'resim': RESIM}, {'id': 1, 'tur': 'tren', 'baslik': 'Haremeyn treni · Mekke → Medine', 'tarih': '2026-11-14', 'saat': '15:20', 'qr': QR_METIN, 'resim': RESIM}]},
                ER2: {'erisim': ER2, 'ad': 'Deneme Kişi İki', 'biletler': [{'id': 2, 'tur': 'tren', 'baslik': 'Haremeyn treni · Mekke → Medine', 'tarih': '2026-11-14', 'saat': '15:20', 'qr': None, 'resim': RESIM}]}}
    BILETLER['aaaaaaaaaaaaaaaa'] = {'erisim': 'aaaaaaaaaaaaaaaa', 'ad': 'Deneme Biletsiz', 'odalar': {'Mekke': '205'}, 'biletler': []}
    def bilet_baglam(kafile=None):
        c = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', locale='tr-TR')
        c.add_init_script(f"window.__SIMDI = '{SIMDI}'; window.confirm = function(){{ return true; }}; try{{localStorage.setItem('kafile-karsilandi-TEST-ABCDE','true')}}catch(e){{}}")
        c.__bilet = []; c.__kopuk = False
        J = {'content-type': 'application/json', 'access-control-allow-origin': '*'}
        c.route(re.compile(r'^https?://(?!localhost)(?!wpkjxwbvewwgdclbsdya)'), lambda route, req: route.abort())
        c.route('**/rest/v1/rpc/**', lambda route, req: route.abort() if c.__kopuk else route.fulfill(status=200, body='null', headers=J))
        c.route('**/rest/v1/rpc/kafile_getir', lambda route, req: route.abort() if c.__kopuk else route.fulfill(status=200, body=json.dumps(kafile or KAFILE), headers=J))
        def bil(route, req):
            if c.__kopuk: return route.abort()
            g = json.loads(req.post_data or '{}'); c.__bilet.append(g)
            l = []
            for e in (g.get('p_erisim') or []):
                if e in BILETLER and g.get('p_kod') == 'TEST-ABCDE':
                    l.append(BILETLER[e])
                    if e == ER1: l.append({'erisim': ER1, 'ad': 'Deneme Çocuk', 'cocuk': True, 'biletler': [{'id': 3, 'tur': 'tren', 'baslik': 'Haremeyn treni · Mekke → Medine', 'tarih': '2026-11-14', 'saat': '15:20', 'qr': 'COCUK-QR', 'resim': None}]})
            route.fulfill(status=200, body=json.dumps(l), headers=J)
        c.route('**/rest/v1/rpc/biletlerim', bil)
        def giris(route, req):
            g = json.loads(req.post_data or '{}'); c.__giris = getattr(c, '_giris_say', 0)
            ok = g.get('p_kod') == 'TEST-ABCDE' and g.get('p_kullanici') == 'denemei' and g.get('p_sifre') == 'denemei123'
            route.fulfill(status=200, body=json.dumps({'erisim': ER2, 'ad': 'Deneme Kişi İki'} if ok else {'hata': 'yanlis'}), headers=J)
        c.route('**/rest/v1/rpc/misafir_giris', giris)
        def giris2(route, req):
            g = json.loads(req.post_data or '{}'); ok = g.get('p_kullanici') == 'denemei' and g.get('p_sifre') == 'denemei123'
            route.fulfill(status=200, body=json.dumps({'kod': 'TEST-ABCDE', 'erisim': ER2, 'ad': 'Deneme Kişi İki'} if ok else {'hata': 'yanlis'}), headers=J)
        c.route('**/rest/v1/rpc/misafir_giris_kodsuz', giris2)
        def ekle(route, req):
            g = json.loads(req.post_data or '{}'); c.__ekle = g
            r = {'hata': 'oda'} if g.get('p_kullanici') == 'baskaoda' else {'erisim': ER2, 'ad': 'Deneme Kişi İki'} if g.get('p_kullanici') == 'denemei' and g.get('p_sifre') == 'denemei123' else {'hata': 'yanlis'}
            route.fulfill(status=200, body=json.dumps(r), headers=J)
        c.route('**/rest/v1/rpc/misafir_ekle', ekle)
        return c
    # Yalnızca grup koduyla: bilet istenmiyor, kart yok
    c = bilet_baglam(); errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE'); pg.wait_for_timeout(300)
    kontrol(pg.locator('#ekran #kisiIkon').count() == 0 and pg.locator('#ekran .hos-geldin').count() == 0, 'Giriş yapmadan: kullanıcı simgesi ve "Hoş geldiniz" yok')
    kontrol(pg.locator('#biletKarti').count() == 1 and 'giriş yapın' in pg.inner_text('#biletKarti') and not c.__bilet and not errs, 'Biletlerim: yalnızca grup koduyla girene "Biletlerim · giriş yapın" kartı; bilet istenmiyor', errs)
    pg.click('#biletKarti'); pg.wait_for_timeout(300)
    kontrol(pg.locator('#misafirGiris #grKullanici').count() == 1 and pg.locator('.bilet').count() == 0 and not tasma(pg), 'Biletlerim: giriş yapılmadan bilet yok, kullanıcı adı / şifre formu çıkıyor')
    pg.fill('#grKullanici', 'denemei'); pg.fill('#grSifre', 'yanlis'); pg.click('#grGiris'); pg.wait_for_timeout(400)
    kontrol(pg.is_visible('#grHata') and 'hatalı' in pg.inner_text('#grHata') and pg.locator('.bilet').count() == 0, 'Biletlerim: yanlış şifrede uyarı, bilet açılmıyor')
    pg.fill('#grSifre', 'denemei123'); pg.click('#grGiris'); pg.wait_for_timeout(700)
    kontrol(pg.locator('.bilet').count() == 1 and 'Deneme Kişi İki' in pg.inner_text('#ekran') and pg.evaluate("JSON.parse(localStorage.getItem('kafile-kisi-TEST-ABCDE'))") == [ER2] and not errs,
            'Biletlerim: doğru kullanıcı adı / şifreyle kişinin biletleri açılıyor ve telefonda hatırlanıyor', errs)
    pg.evaluate("localStorage.removeItem('kafile-kisi-TEST-ABCDE'); localStorage.removeItem('kafile-bilet-TEST-ABCDE')"); c.__bilet.clear()
    # Kişisel linkle
    pg.goto(URL + '#TEST-ABCDE~' + ER1, wait_until='domcontentloaded'); pg.wait_for_timeout(800)
    pg.click('.alt-menu [data-sekme="bugun"]'); pg.wait_for_timeout(200)
    kontrol(c.__bilet and c.__bilet[-1].get('p_erisim') == [ER1] and 'TEST-ABCDE~' not in pg.url and pg.locator('#biletKarti').count() == 1 and 'Haremeyn' in pg.inner_text('#biletKarti'),
            'Biletlerim: kişisel link erişim kodunu saklıyor, adres çubuğundan siliyor; Bugün\'de "Biletlerim" kartı sıradaki bileti gösteriyor', (c.__bilet[-1:] , errs))
    kontrol(pg.locator('#ekran #kisiIkon').count() == 1 and 'Hoş geldiniz, Deneme Kişi Bir' in (pg.text_content('#ekran .hos-geldin') or ''), 'Giriş yapınca: sağ üstte kullanıcı simgesi ve "Hoş geldiniz, Ad Soyad"')
    _kt = pg.text_content('#biletKarti') or ''
    kontrol('Oda 256' in _kt and 'Deneme Kişi Bir' in _kt and 'Haremeyn' in _kt and '14 Kas 15:20' in _kt and 'Cumartesi' not in _kt, 'Odam ve biletlerim: giriş yapan kişinin Bugün kartında adı, oda numarası ve sıradaki bileti görünüyor', _kt)
    _yer = pg.evaluate("[...document.querySelectorAll('#biletKarti > span')].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top + r.height / 2)]; })")
    kontrol(len(_yer) == 3 and _yer[0][1] <= _yer[1][0] and _yer[1][1] <= _yer[2][0] and abs(_yer[0][2] - _yer[2][2]) < 4, 'Biletlerim: Bugün\'deki kart yan yana düzende (simge solda, yazı ortada, ok sağda)', _yer)
    pg.click('#kisiIkon'); pg.wait_for_timeout(200)
    kontrol(pg.is_visible('#profilMenu') and 'Deneme Kişi Bir' in pg.inner_text('#profilMenu') and 'Odam ve biletlerim' in pg.inner_text('#profilMenu') and pg.is_visible('#pmCikis'),
            'Profil menüsü: simgeye dokununca ad, "Odam ve biletlerim" ve "Çıkış yap" çıkıyor')
    pg.mouse.click(20, 700); pg.wait_for_timeout(200)
    kontrol(pg.locator('#profilMenu').count() == 0, 'Profil menüsü: dışarı dokununca kapanıyor')
    pg.click('#kisiIkon'); pg.wait_for_timeout(150); pg.click('#profilMenu [data-sekme="biletler"]'); pg.wait_for_timeout(300)
    kontrol(pg.locator('.bilet-kisi').count() == 2 and pg.locator('.bilet-qr svg').count() == 2 and 'Deneme Kişi Bir' in pg.inner_text('#ekran') and 'Deneme Kişi İki' not in pg.inner_text('#ekran') and not tasma(pg),
            'Biletlerim: yalnızca linki açılan kişinin ve 15 yaş altı çocuğunun biletleri, QR kodlar çiziliyor, taşma yok', errs)
    kontrol(pg.locator('#kisiEkleAc #misafirGiris').count() == 1, 'Odam ve biletlerim: ekleme izni olan kişide "Başka bir kişi ekle" çıkıyor')
    _vz = pg.locator('.bilet[data-bilet="9"]')
    kontrol(_vz.count() == 1 and '🛂 Vize' in _vz.text_content() and (_vz.get_attribute('style') or '').find('opacity') < 0 and 'Vize' in (_vz.locator('img').get_attribute('alt') or ''),
            'Vize: misafir vizesini 🛂 Vize etiketiyle görüyor; tarihi geçmiş olsa da soluklaşmıyor, Bugün kartında "sıradaki bilet" sayılmıyor', _vz.text_content()[:80] if _vz.count() else None)
    pg.click('#kisiEkleAc summary'); pg.fill('#grKullanici', 'baskaoda'); pg.fill('#grSifre', 'baskaoda123'); pg.click('#grGiris'); pg.wait_for_timeout(400)
    kontrol('aynı odada' in pg.inner_text('#grHata') and c.__ekle.get('p_erisim') == [ER1] and pg.locator('.bilet-kisi').count() == 2,
            'Odam ve biletlerim: başka odadaki kişi eklenmek istenince uyarı çıkıyor, eklenmiyor (sunucuya telefondaki kişiler gidiyor)', getattr(c, '_BrowserContext__ekle', None) or c.__ekle)
    pg.evaluate("document.getElementById('grHata').hidden = true; 0")
    _od = pg.locator('.bilet-kisi').first.locator('.kisi-oda')
    kontrol(_od.count() == 1 and '256' in _od.inner_text() and '2 kişilik' in _od.inner_text() and '301' in _od.inner_text() and '<b>kalin</b>' in _od.inner_text() and pg.locator('.bilet-kisi').nth(1).locator('.kisi-oda').count() == 0,
            'Odam ve biletlerim: kişinin otel ve oda numaraları (tip dahil) görünüyor; odası girilmemiş kişide oda kutusu yok', _od.inner_text() if _od.count() else '')
    _qk = pg.locator('.bilet-qr svg').first.bounding_box() or {}
    kontrol(_qk.get('width', 0) >= 250 and abs(_qk.get('width', 0) - _qk.get('height', 0)) < 2, 'Biletlerim: QR kod ekranda büyük ve kare görünüyor (okutulabilir boyut)', _qk)
    kontrol(pg.locator('.bilet-kisi').nth(1).locator('[data-eylem="kisi-kaldir"]').count() == 0 and 'Sizinle birlikte' in pg.locator('.bilet-kisi').nth(1).inner_text(),
            'Biletlerim: çocuk velinin altında "Çocuk" etiketiyle, ayrı kaldırma düğmesi yok')
    pg.add_script_tag(url='http://localhost:8765/jsqr.min.js')
    okunan = pg.evaluate('''() => new Promise(ok => { const s = document.querySelector('.bilet-qr svg'); const x = new XMLSerializer().serializeToString(s);
        const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 400; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 400); g.drawImage(im, 0, 0, 400, 400);
          const r = jsQR(g.getImageData(0, 0, 400, 400).data, 400, 400); ok(r ? r.data : null); }; im.onerror = () => ok('resim-hata');
        im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(x.indexOf('xmlns=') < 0 ? x.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"') : x); })''')
    kontrol(okunan == QR_METIN, 'Biletlerim: ekrandaki QR okutulunca biletteki kodu veriyor', okunan)
    # Eşin linki aynı telefonda: iki kişi birlikte
    pg.goto(URL + '#TEST-ABCDE~' + ER2, wait_until='domcontentloaded'); pg.wait_for_timeout(800)
    pg.click('.alt-menu [data-sekme="bugun"]'); pg.wait_for_timeout(200); pg.click('#biletKarti'); pg.wait_for_timeout(300)
    kontrol(c.__bilet[-1].get('p_erisim') == [ER1, ER2] and pg.locator('.bilet-kisi').count() == 3 and pg.locator('.bilet').count() == 4 and pg.locator('.bilet .bilet-resim').count() >= 1,
            'Biletlerim: eşin linki aynı telefonda açılınca iki kişinin biletleri birlikte; QR\'ı okunamayan bilet resimle gösteriliyor', c.__bilet[-1:])
    pg.locator('img.bilet-resim:visible').first.click(); pg.wait_for_timeout(200)
    _ok = pg.is_visible('#resimBuyuk img') and (pg.locator('#resimBuyuk img').bounding_box() or {}).get('width', 0) >= 380
    pg.click('#resimKapat'); pg.wait_for_timeout(150)
    kontrol(_ok and pg.locator('#resimBuyuk').count() == 0, 'Biletlerim: bilet resmine dokununca tam ekran büyüyor, × ile kapanıyor')
    # Çevrimdışı
    c.__kopuk = True; pg.reload(wait_until='domcontentloaded'); pg.wait_for_timeout(800)
    pg.click('#biletKarti'); pg.wait_for_timeout(300)
    kontrol(pg.locator('.bilet').count() == 4 and pg.locator('.bilet-qr svg').count() == 2 and 'İnternet yok' in pg.inner_text('#ekran'), 'Biletlerim: internet yokken kaydedilen biletler ve QR açılıyor', errs)
    c.__kopuk = False
    # Bu telefondan kaldır
    pg.locator('[data-eylem="kisi-kaldir"]').first.click(); pg.wait_for_timeout(300)
    kontrol(pg.locator('[data-eylem="kisi-kaldir"]').count() == 0, 'Odam ve biletlerim: telefonda tek kişi kalınca "Bu telefondan kaldır" gizleniyor (Çıkış yap yeterli)')
    kontrol(pg.locator('#kisiEkleAc').count() == 0, 'Odam ve biletlerim: ekleme izni olmayan kişide "ekle" satırı çıkmıyor')
    kontrol(pg.locator('.bilet-kisi').count() == 1 and 'Deneme Kişi İki' in pg.inner_text('#ekran'), 'Biletlerim: "Bu telefondan kaldır" kişiyi ve biletlerini telefondan siliyor')
    _bp = c.new_page(); _bp.add_init_script("try{localStorage.setItem('kafile-karsilandi-TEST-ABCDE','true')}catch(e){}")
    _bp.goto(URL + '#TEST-ABCDE~aaaaaaaaaaaaaaaa', wait_until='domcontentloaded'); _bp.wait_for_timeout(800)
    _bp.evaluate("localStorage.setItem('kafile-kisi-TEST-ABCDE', JSON.stringify(['aaaaaaaaaaaaaaaa'])); 0"); _bp.reload(wait_until='domcontentloaded'); _bp.wait_for_timeout(800)
    _bp.click('#biletKarti'); _bp.wait_for_timeout(300); _bt = _bp.inner_text('#ekran')
    kontrol('205' in _bt and 'Gişede QR' not in _bt and 'internet yokken de açılır' not in _bt and 'Oda ve bilet bilgileriniz' in _bt, 'Odam ve biletlerim: bileti olmayan kişide QR ve "kaydedildi" notları çıkmıyor', _bt[:160])
    _bp.close(); pg.bring_to_front()
    # Programda tren satırında "Biletimi göster"
    KP = dict(KAFILE, program=KAFILE['program'] + [{'tarih': '2026-11-14', 'saat': '13:00', 'baslik': 'MEKKE TREN GARI HAREKET', 'yer': 'OTEL LOBİSİ'},
                                                    {'tarih': '2026-11-14', 'saat': '16:00', 'baslik': 'MEDİNEYE HAREKET', 'yer': 'TREN GARI'},
                                                    {'tarih': '2026-11-14', 'saat': '17:10', 'baslik': 'MEDİNEYE VARIŞ', 'yer': 'TREN GARI'}])
    c2 = bilet_baglam(KP); e2 = []; p2 = sayfa(c2, e2, URL + '#TEST-ABCDE~' + ER1); p2.wait_for_timeout(800)
    p2.evaluate("document.querySelector('details.tum') && (document.querySelector('details.tum').open = true); 0"); p2.wait_for_timeout(200)
    _bs = p2.locator('.zc-satir:has(.bilet-goster)')
    _bt = [_bs.nth(i).inner_text() for i in range(_bs.count())]
    kontrol(_bs.count() == 2 and any('MEKKE TREN GARI' in x for x in _bt) and any('MEDİNEYE HAREKET' in x for x in _bt) and not any('VARIŞ' in x for x in _bt) and not e2,
            'Program: "Biletimi göster" binişe en yakın satırda ve öncesindeki gar/havalimanı buluşmasında var; varış satırında yok', [x[:40] for x in _bt])
    _bs.nth(1).locator('.bilet-goster').click(); p2.wait_for_timeout(400)
    kontrol(p2.locator('.bilet[data-bilet="1"]').count() == 1 and p2.evaluate("(() => { const r = document.querySelector('.bilet[data-bilet=\"1\"]').getBoundingClientRect(); return r.top >= -5 && r.top < innerHeight; })()"),
            'Program: "Biletimi göster" bileti açıp o bilete kaydırıyor')
    c2.close()
    # Giriş belgesi (Ravza) ofisin bağladığı program satırında çıkıyor (saat sonradan değişse de başlıktan bulunuyor)
    KR = dict(KAFILE, program=KAFILE['program'] + [{'tarih': '2026-11-15', 'saat': '16:30', 'baslik': 'Bayanların Ravza randevusu', 'yer': 'OTEL LOBİSİ'},
                                                    {'tarih': '2026-11-15', 'saat': '22:20', 'baslik': 'ERKEKLERİN RAVZA RANDEVUSU', 'yer': 'OTEL LOBİSİ'}])
    _gir = {'id': 7, 'tur': 'giris', 'baslik': 'BAYANLARIN RAVZA RANDEVUSU', 'tarih': '2026-11-15', 'saat': '16:00', 'qr': QR_METIN, 'resim': RESIM,
            'etkinlik': {'tarih': '2026-11-15', 'saat': '16:00', 'baslik': 'BAYANLARIN RAVZA RANDEVUSU'}}
    BILETLER[ER1]['biletler'].append(_gir)
    c3 = bilet_baglam(KR); e3 = []; p3 = sayfa(c3, e3, URL + '#TEST-ABCDE~' + ER1); p3.wait_for_timeout(800)
    p3.evaluate("document.querySelector('details.tum') && (document.querySelector('details.tum').open = true); 0"); p3.wait_for_timeout(200)
    _bs = p3.locator('.zc-satir:has(.bilet-goster)'); _bt = [_bs.nth(i).inner_text() for i in range(_bs.count())]
    _rv = [x for x in _bt if 'Ravza' in x or 'RAVZA' in x]
    kontrol(len(_rv) == 1 and 'Bayanların' in _rv[0] and 'Giriş belgemi göster' in _rv[0] and not e3,
            'Giriş belgesi: düğme yalnızca ofisin bağladığı Ravza satırında ("Giriş belgemi göster"); saat değişmiş olsa da başlıktan bulunuyor', [x[:50] for x in _bt])
    p3.locator('.zc-satir:has-text("Bayanların") .bilet-goster').click(); p3.wait_for_timeout(400)
    kontrol(p3.locator('.bilet[data-bilet="7"]').count() == 1 and '🎟️ Giriş belgesi' in p3.locator('.bilet[data-bilet="7"]').text_content(),
            'Giriş belgesi: düğme belgeyi açıyor; kartta "🎟️ Giriş belgesi" yazıyor')
    c3.close(); BILETLER[ER1]['biletler'].remove(_gir)
    # Kişisel çıkış: grup açık kalır, kişisel bilgiler silinir
    pg.click('.alt-menu [data-sekme="bugun"]'); pg.wait_for_timeout(200); pg.click('#biletKarti'); pg.wait_for_timeout(300)
    pg.click('#kisiIkon'); pg.wait_for_timeout(150); pg.click('#pmCikis'); pg.wait_for_timeout(300)
    kontrol(pg.is_visible('#uygulama') and pg.evaluate("localStorage.getItem('kafile-kisi-TEST-ABCDE')") is None and 'giriş yapın' in pg.inner_text('#biletKarti') and 'Oda' not in pg.inner_text('#biletKarti').replace('Odam', ''),
            'Odam ve biletlerim: "Çıkış yap" kişisel bilgileri siliyor, grup programı açık kalıyor')
    pg.goto(URL + '#TEST-ABCDE~' + ER2, wait_until='domcontentloaded'); pg.wait_for_timeout(800)
    # Gruptan çıkınca kişisel bilgiler silinir
    pg.click('.alt-menu [data-sekme="bugun"]'); pg.wait_for_timeout(200); pg.click('[data-eylem="cikis"]'); pg.wait_for_timeout(300)
    kalan = pg.evaluate("Object.keys(localStorage).filter(k => /^kafile-(kisi|bilet)-/.test(k))")
    kontrol(kalan == [], 'Biletlerim: gruptan çıkınca erişim kodları ve biletler telefondan siliniyor', kalan)
    # Giriş ekranında grup kodu bilmeden kullanıcı adı + şifre
    kontrol(pg.is_visible('#giris') and pg.is_visible('#kisiGirisAc') and not pg.is_visible('#kisiGirisForm'), 'Giriş ekranı: "Kullanıcı adı ve şifreyle giriş" seçeneği var')
    pg.click('#kisiGirisAc'); pg.wait_for_timeout(150)
    kontrol(pg.is_visible('#kgKullanici') and not pg.is_visible('#kodKutu') and not tasma(pg), 'Giriş ekranı: seçenekle kullanıcı adı / şifre formu açılıyor')
    kontrol(pg.get_attribute('#kgKullanici', 'autocomplete') == 'off' and pg.get_attribute('#kgSifre', 'autocomplete') == 'off' and pg.is_checked('#kgHatirla'),
            'Giriş ekranı: kullanıcı adı ve şifrede tarayıcı önerisi kapalı; "Beni hatırla" işaretli geliyor')
    pg.fill('#kgSifre', 'abc'); pg.click('.sifre-goster[data-hedef="kgSifre"]'); _g1 = pg.get_attribute('#kgSifre', 'type'); _t1 = pg.inner_text('.sifre-goster[data-hedef="kgSifre"]')
    pg.click('.sifre-goster[data-hedef="kgSifre"]')
    kontrol(_g1 == 'text' and _t1 == 'Gizle' and pg.get_attribute('#kgSifre', 'type') == 'password', 'Giriş ekranı: "Göster" ile şifre görünüyor, "Gizle" ile tekrar gizleniyor')
    pg.fill('#kgKullanici', 'denemei'); pg.fill('#kgSifre', 'yanlis'); pg.click('#kgBtn'); pg.wait_for_timeout(400)
    kontrol(pg.is_visible('#kgHata') and 'hatalı' in pg.inner_text('#kgHata') and pg.is_visible('#giris'), 'Giriş ekranı: yanlış şifrede uyarı, içeri girilmiyor')
    pg.fill('#kgKullanici', 'DenemeI '); pg.fill('#kgSifre', 'denemei123'); pg.click('#kgBtn'); pg.wait_for_timeout(900)
    kontrol(pg.is_visible('#uygulama') and pg.evaluate("localStorage.getItem('kafile-kod')") == '"TEST-ABCDE"' and 'Haremeyn' in pg.inner_text('#biletKarti') and not errs,
            'Giriş ekranı: kullanıcı adı / şifreyle grup kodu yazmadan gruba ve kişinin biletlerine giriliyor', (pg.evaluate("localStorage.getItem('kafile-kod')"), errs))
    pg.click('[data-eylem="cikis"]'); pg.wait_for_timeout(300)
    kontrol(pg.is_visible('#kodKutu') and not pg.is_visible('#kisiGirisForm'), 'Giriş ekranı: çıkınca yine grup kodu ekranı geliyor')
    pg.click('#kisiGirisAc'); pg.wait_for_timeout(150)
    kontrol(pg.input_value('#kgKullanici') == 'denemei' and pg.input_value('#kgSifre') == 'denemei123', 'Giriş ekranı: "Beni hatırla" ile kullanıcı adı ve şifre tekrar dolu geliyor')
    pg.uncheck('#kgHatirla'); pg.click('#kgBtn'); pg.wait_for_timeout(900); pg.click('[data-eylem="cikis"]'); pg.wait_for_timeout(300); pg.click('#kisiGirisAc'); pg.wait_for_timeout(150)
    kontrol(pg.is_visible('#kgKullanici') and pg.input_value('#kgKullanici') == '' and pg.evaluate("localStorage.getItem('kafile-hatirla')") is None, 'Giriş ekranı: "Beni hatırla" kaldırılınca bilgiler telefonda tutulmuyor')
    _c = c.new_page(); _c.goto(URL + '#TEST-ABCDE', wait_until='domcontentloaded'); _c.wait_for_timeout(600); _c.click('#biletKarti'); _c.wait_for_timeout(300)
    _c.fill('#grSifre', 'x'); _c.click('.sifre-goster[data-hedef="grSifre"]')
    kontrol(_c.get_attribute('#grSifre', 'type') == 'text' and _c.get_attribute('#grKullanici', 'autocomplete') == 'off', 'Biletlerim formu: şifre göster çalışıyor, kullanıcı adında öneri kapalı'); _c.close()
    c.close()

    # ── Rehber: Dualar ve döviz hesaplayıcı (umre) ──
    DUALAR = [
      {'id': 1, 'kategori': 'tavaf', 'baslik': 'Tavafa başlarken', 'arapca': 'بِسْمِ اللّٰهِ', 'okunus': 'Bismillahi', 'anlam': 'Allah adıyla <img src=x onerror=window.__xss2=1>', 'aciklama': 'Hacerü\'l-Esved hizasında', 'tur_turleri': ['umre', 'hac'], 'sira': 10},
      {'id': 2, 'kategori': 'say', 'baslik': "Safa tepesinde", 'arapca': None, 'okunus': 'Okunuş', 'anlam': None, 'aciklama': None, 'tur_turleri': ['umre'], 'sira': 10},
      {'id': 3, 'kategori': 'hac', 'baslik': 'Arafat duası', 'arapca': None, 'okunus': None, 'anlam': 'Yalnız hac', 'aciklama': None, 'tur_turleri': ['hac'], 'sira': 10}]
    c = baglam(b); errs = []
    c.__dua_istek = []; c.__kur = {'ok': True}
    c.route('**/rest/v1/dualar**', lambda route, req: (c.__dua_istek.append(req.url), route.fulfill(status=200, body=json.dumps(DUALAR), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'})))
    c.route('https://api.frankfurter.dev/**', lambda route, req: route.fulfill(status=200, body=json.dumps({'base': 'USD', 'date': '2026-11-11', 'rates': {'TRY': 37.5, 'EUR': 0.9}}), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'}) if c.__kur['ok'] else route.abort())
    pg = sayfa(c, errs, URL + '#TEST-ABCDE')
    pg.click('.alt-menu [data-sekme="rehber"]'); pg.wait_for_timeout(600)
    m = pg.inner_text('#ekran')
    kontrol(c.__dua_istek and 'yayinda=eq.true' in c.__dua_istek[0] and pg.locator('details.dua').count() == 2 and 'Arafat duası' not in m and 'Tavaf' in m and "Sa'y" in m,
            'Dualar: yalnızca yayındaki ve bu tur tipindeki (umre) dualar, bölüm başlıklarıyla', m[:0])
    kontrol(m.index('Dualar') < m.index('Faydalı bilgiler') and pg.locator('details.dua[open]').count() == 0, 'Dualar: Faydalı bilgilerden önce, kapalı geliyor')
    pg.click('details.dua[data-dua="1"] summary'); pg.wait_for_timeout(150)
    ic = pg.inner_text('details.dua[data-dua="1"]')
    kontrol('بِسْمِ اللّٰهِ' in ic and 'Bismillahi' in ic and 'onerror' in ic and pg.locator('details.dua img').count() == 0 and not pg.evaluate('window.__xss2') and pg.get_attribute('.dua-ar', 'dir') == 'rtl',
            'Dualar: dokununca Arapça (sağdan sola), okunuş ve anlam açılıyor; HTML düz yazı', ic.replace('\n', ' | ')[:120])
    # döviz: umrede Riyal seçili, kur 37,5/3,75 = 10 TL
    kontrol(pg.get_attribute('[data-eylem="doviz-birim"][data-birim="SAR"]', 'aria-pressed') == 'true' and '= 1.000 TL' in pg.inner_text('#dvSonuc') and '1 Riyal ≈ 10 TL' in pg.inner_text('#dvNot'),
            'Döviz: umrede Riyal seçili, 100 Riyal = 1.000 TL (1 USD = 3,75 SAR)', pg.inner_text('#dvSonuc'))
    pg.click('#dvTutar'); pg.fill('#dvTutar', ''); pg.type('#dvTutar', '250,5'); pg.wait_for_timeout(100)
    kontrol(pg.evaluate("document.activeElement && document.activeElement.id") == 'dvTutar' and '= 2.505 TL' in pg.inner_text('#dvSonuc'), 'Döviz: yazarken sonuç anında değişiyor, klavye kapanmıyor', pg.inner_text('#dvSonuc'))
    pg.click('details.dua[data-dua="2"] summary'); pg.wait_for_timeout(100)
    pg.click('[data-eylem="doviz-birim"][data-birim="EUR"]'); pg.wait_for_timeout(150)
    kontrol('1 Euro ≈ 41,67 TL' in pg.inner_text('#dvNot') and pg.locator('details.dua[open]').count() == 2, 'Döviz: Euro seçilince kur değişiyor; açık dualar ekran yenilenince kapanmıyor', pg.inner_text('#dvNot'))
    pg.click('[data-eylem="doviz-birim"][data-birim="USD"]'); pg.fill('#dvTutar', '100'); pg.click('[data-eylem="doviz-yon"]'); pg.wait_for_timeout(150)
    kontrol(pg.input_value('#dvTutar') == '3750' and pg.inner_text('#dvBirimAd') == 'TL' and '= 100 Dolar' in pg.inner_text('#dvSonuc'), 'Döviz: "Yönü değiştir" TL → Dolar hesabına geçiyor, tutarı taşıyor', pg.inner_text('#dvSonuc'))
    kontrol(not tasma(pg) and not errs, 'Dualar/Döviz: telefonda taşma yok, hata yok', errs)
    c.close()
    # internet yok / kur alınamadı, dua yok: bölümler sessizce idare ediyor
    c = baglam(b); errs = []; pg = sayfa(c, errs, URL + '#TEST-ABCDE')
    pg.click('.alt-menu [data-sekme="rehber"]'); pg.wait_for_timeout(500)
    m = pg.inner_text('#ekran')
    kontrol(pg.locator('details.dua').count() == 0 and 'Dualar' not in m and 'Güncel kur alınıyor' in m and pg.locator('#dvTutar').count() == 0 and not errs,
            'Dualar/Döviz: dua yokken bölüm gizli; kur alınamazsa bekleme notu, hata yok', errs)
    c.close()

    # ── Tur sonrası modu: grup pasife alınınca uygulama kapanmıyor ──
    SONRA = {'ad': 'Test Umre Grubu', 'baslangic': '2026-11-01', 'bitis': '2026-11-14', 'tur_turu': 'umre', 'rehber_ad': 'Rehber Deneme', 'yorum_link': 'https://search.google.com/local/writereview?placeid=TEST', 'aktif': False, 'kisiler': ['Deneme Yolcu']}
    TURLAR = [{'id': 'tur-test-1', 'kategori': 'umre', 'baslik': 'Mart Umre Programı', 'tarih': '2027-03-15', 'donus_tarihi': '2027-03-28', 'sure': '13 gece 14 gün'}]
    c = baglam(b); errs = []
    c.__tur_istek = []
    c.route('**/rest/v1/turlar**', lambda route, req: (c.__tur_istek.append(req.url), route.fulfill(status=200, body=json.dumps(TURLAR), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'})))
    c.route('**/rest/v1/dualar**', lambda route, req: route.fulfill(status=200, body=json.dumps(DUALAR), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'}))
    pg = sayfa(c, errs, URL + '#TEST-ABCDE~0123456789abcdef'); pg.wait_for_timeout(300)
    kontrol(pg.is_visible('#uygulama') and pg.locator('#sonraHatira').count() == 0, 'Tur sonrası: grup aktifken normal uygulama')
    c.__rpc = 'yok'; c.__sonra = SONRA
    pg.reload(wait_until='domcontentloaded'); pg.wait_for_timeout(900)
    m = pg.text_content('#ekran')  # görünen yazı CSS ile büyük harfe çevriliyor; içerik kontrolü metin üzerinden
    gorunen = pg.evaluate("[...document.querySelectorAll('.alt-menu button')].filter(b=>!b.hidden).map(b=>b.getAttribute('data-sekme'))")
    kontrol(pg.is_visible('#uygulama') and 'Umreniz kabul olsun' in m and 'Test Umre Grubu' in m and 'Rehberiniz: Rehber Deneme' in m and 'Deneme · Yolculuk tamamlandı' in m,
            'Tur sonrası: grup pasif olunca uygulama kapanmıyor; hatıra kartı (ad, tarih, rehber, kişinin adı)', m[:160])
    kontrol(gorunen == ['bugun', 'vakitler'] and pg.locator('#ekran .zil').count() == 0 and 'Otel' not in m and pg.evaluate("localStorage.getItem('kafile-veri-TEST-ABCDE')") is None,
            'Tur sonrası: yalnız Ana sayfa ve Vakitler; otel, program, bilet, duyuru yok; grup bilgisi telefondan silindi', gorunen)
    kontrol(c.__sonra_istek and c.__sonra_istek[-1].get('p_kod') == 'TEST-ABCDE' and c.__sonra_istek[-1].get('p_erisim') == ['0123456789abcdef'],
            'Tur sonrası: sunucuya yalnız grup kodu ve kişisel bağlantı kodu gidiyor', c.__sonra_istek[-1:])
    kontrol(c.__tur_istek and 'aktif=eq.true' in c.__tur_istek[0] and 'tarih=gte.' in c.__tur_istek[0] and 'Mart Umre Programı' in m
            and pg.get_attribute('#sonraTurlar a.tur-satir', 'href') == '../tur/tur-test-1.html' and pg.locator('#sonraTurlar a[href^="https://wa.me/905331980781"]').count() == 1,
            'Tur sonrası: yaklaşan turlar (yayındaki, başlamamış) sitedeki sayfasına bağlı; WhatsApp ile bilgi al', c.__tur_istek[:1])
    kontrol(pg.locator('details.dua').count() == 2 and 'Arafat duası' not in m and pg.get_attribute('#ekran a.btn-dolu[href*="writereview"]', 'target') == '_blank',
            'Tur sonrası: dualar (umre) ve yorum bağlantısı', pg.locator('details.dua').count())
    for _ in range(3): pg.click('[data-eylem="tesbih-say"]'); pg.wait_for_timeout(60)
    pg.click('[data-eylem="tesbih-hedef"][data-h="99"]'); pg.wait_for_timeout(100)
    kontrol(pg.inner_text('#tesbihSayi') == '3' and '/ 99' in pg.inner_text('#tesbihKart'), 'Tur sonrası: tesbih sayıyor, hedef değişiyor', pg.inner_text('#tesbihKart').replace('\n', ' '))
    pg.reload(wait_until='domcontentloaded'); pg.wait_for_timeout(700)
    kontrol(pg.inner_text('#tesbihSayi') == '3' and 'Umreniz kabul olsun' in pg.inner_text('#ekran'), 'Tur sonrası: yeniden açılınca tesbih ve tur sonrası ekranı kalıyor')
    pg.click('.sonra-kisayol [data-sekme="vakitler"]'); pg.wait_for_timeout(300)
    v = pg.inner_text('#ekran')
    kontrol('Namaz Vakitleri' in v and pg.locator('[data-eylem="sehir-medine"]').count() == 0 and ('Konumumu kullan' in v or 'Bulunduğunuz yer' in v) and 'Kıble' in v,
            'Tur sonrası: namaz vakitleri bulunduğu yere göre (Mekke/Medine değil), kıble var', v[:120])
    kontrol(not tasma(pg) and not errs, 'Tur sonrası: telefonda taşma yok, hata yok', errs)
    c.__rpc = 'veri'; pg.reload(wait_until='domcontentloaded'); pg.wait_for_timeout(900)
    gorunen = pg.evaluate("[...document.querySelectorAll('.alt-menu button')].filter(b=>!b.hidden).length")
    kontrol(pg.locator('#sonraHatira').count() == 0 and gorunen == 5 and pg.evaluate("localStorage.getItem('kafile-sonra-TEST-ABCDE')") is None,
            'Tur sonrası: grup yeniden aktif edilirse normal uygulamaya dönüyor', gorunen)
    c.close()
    # Pasif grubun koduyla yeni giriş → tur sonrası ekranı; kültür turunda dilek ve dualar ona göre
    c = baglam(b, rpc='yok'); errs = []
    c.__sonra = dict(SONRA, ad='Kültür Turu Test', tur_turu='kultur', yorum_link=None, kisiler=[])
    c.route('**/rest/v1/dualar**', lambda route, req: route.fulfill(status=200, body=json.dumps(DUALAR), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'}))
    pg = sayfa(c, errs); pg.fill('#kodKutu', 'eski-kod'); pg.click('#girisBtn'); pg.wait_for_timeout(900)
    m = pg.inner_text('#ekran') if pg.is_visible('#uygulama') else ''
    kontrol('Bizimle yolculuk ettiğiniz için teşekkür ederiz' in m and 'Kültür Turu Test' in m and pg.locator('details.dua').count() == 0 and 'Yorum yaz' not in m and not errs,
            'Tur sonrası: pasif grubun koduyla giriş yapılabiliyor (kültür: dua yok, yorum linki yoksa kart yok)', m[:120] or pg.inner_text('#girisHata'))
    pg.click('[data-eylem="cikis"]'); pg.wait_for_timeout(300)
    kontrol(pg.is_visible('#giris') and pg.evaluate("localStorage.getItem('kafile-sonra-ESKI-KOD')") is None, 'Tur sonrası: "Yeni bir grupla giriş yap" çıkış yapıp kaydı siliyor')
    c.close()
    b.close()

print('\n=== KAFİLE UYGULAMASI TESTİ:', 'TEMİZ' if not hata else f'{hata} SORUN')
sys.exit(1 if hata else 0)
