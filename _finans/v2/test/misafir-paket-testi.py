"""Misafir uygulaması (kafile/) – "Paketiniz" ve pakete göre program. Gerçek veritabanına dokunmaz: RPC yanıtları sahte.
Sunucu tarafındaki filtre (misafir_paketim) ayrıca sql-v2-testi.sh ve capraz-misafir-testi.py ile test edilir.
Kullanım: repo kökünde `python3 -m http.server 8765` açıkken `python3 _finans/v2/test/misafir-paket-testi.py`."""
import json, re, sys
from playwright.sync_api import sync_playwright
URL = 'http://localhost:8765/kafile/'
SIMDI = '2026-11-12T11:00:00+03:00'
KAFILE = {'kod': 'TEST-ABCDE', 'ad': 'Kasım 2026 Umre Kafilesi', 'baslangic': '2026-11-10', 'bitis': '2026-11-23', 'rehber_ad': 'Ali Hoca', 'rehber_tel': '0533 000 00 00',
          'oteller': [{'sehir': 'Mekke', 'ad': 'Mekke Test Oteli'}], 'program': [{'tarih': '2026-11-12', 'saat': '05:00', 'baslik': 'Sabah namazı', 'yer': 'Harem'}], 'duyurular': []}
ER1, ER2, ER3 = '1111aaaa2222bbbb', '3333cccc4444dddd', '5555eeee6666ffff'
BILET = {ER1: {'erisim': ER1, 'ad': 'Paket On Kişi', 'biletler': [], 'odalar': {}}, ER2: {'erisim': ER2, 'ad': 'Paket Yirmi Kişi', 'biletler': [], 'odalar': {}}, ER3: {'erisim': ER3, 'ad': 'Paketsiz Kişi', 'biletler': [], 'odalar': {}}}
ORTAK = {'tarih': '2026-11-12', 'saat': '09:00', 'baslik': 'Umre ibadeti (paket programı)', 'yer': 'Mescid-i Haram', 'konum': '', 'aciklama': ''}
TAIF = {'tarih': '2026-11-12', 'saat': '16:00', 'baslik': 'Taif ziyareti', 'yer': 'Taif', 'konum': '', 'aciklama': ''}
def paket(ad, sure, ek=None):
    return {'ad': ad, 'sure': sure, 'gidis': '2026-11-10', 'donus': '2026-11-23',
            'mekke': {'otel': {'ad': 'Mekke Test Oteli', 'adres': 'Test Cad. 1', 'adresAr': 'عنوان', 'telefon': '+966 12 000 0001', 'konum': 'https://maps.example/1'}, 'giris': '2026-11-10', 'cikis': '2026-11-16', 'odaNo': '512'},
            'medine': {'otel': {'ad': 'Medine Test Oteli', 'adres': '', 'adresAr': '', 'telefon': '', 'konum': ''}, 'giris': '2026-11-16', 'cikis': '2026-11-23', 'odaNo': ''},
            'gidisUcusu': {'no': 'TK 108', 'guzergah': 'IST–JED', 'tarih': '2026-11-10', 'kalkis': '08:30', 'varis': '12:15'}, 'donusUcusu': {'no': 'TK 109', 'guzergah': 'MED–IST', 'tarih': '2026-11-23', 'kalkis': '14:00', 'varis': '18:05'},
            'hizmetler': ['Vize'] + (ek or []), 'not': ''}
PAKET = {ER1: {'erisim': ER1, 'paket': paket('10 günlük', 10), 'program': [ORTAK]}, ER2: {'erisim': ER2, 'paket': paket('20 günlük', 20, ['Taif turu']), 'program': [ORTAK, TAIF]}, ER3: {'erisim': ER3, 'paket': None, 'program': [ORTAK]}}
J = {'content-type': 'application/json', 'access-control-allow-origin': '*'}
hata = 0
def kontrol(ok, ad, x=''):
    global hata; hata += not ok; print('✓' if ok else '✗', ad, '' if ok else str(x)[:300])
def baglam(b, paket_rpc='var'):
    c = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', locale='tr-TR')
    c.add_init_script(f"window.__SIMDI = '{SIMDI}'; window.confirm = function(){{ return true; }}; try{{localStorage.setItem('kafile-karsilandi-TEST-ABCDE','true')}}catch(e){{}}")
    c.paket_istek = []
    c.route(re.compile(r'^https?://(?!localhost)'), lambda r, q: r.abort())
    c.route('**/rest/v1/rpc/**', lambda r, q: r.fulfill(status=200, body='null', headers=J))
    c.route('**/rest/v1/rpc/kafile_getir', lambda r, q: r.fulfill(status=200, body=json.dumps(KAFILE), headers=J))
    c.route('**/rest/v1/rpc/biletlerim', lambda r, q: r.fulfill(status=200, body=json.dumps([BILET[e] for e in json.loads(q.post_data).get('p_erisim', []) if e in BILET]), headers=J))
    def pk(r, q):
        g = json.loads(q.post_data); c.paket_istek.append(g)
        if paket_rpc == 'yok': return r.fulfill(status=404, body='{"message":"function not found"}', headers=J)
        r.fulfill(status=200, body=json.dumps([PAKET[e] for e in g.get('p_erisim', []) if e in PAKET and g.get('p_kod') == 'TEST-ABCDE']), headers=J)
    c.route('**/rest/v1/rpc/misafir_paketim', pk)
    return c
def ac(c, errs, adres):
    pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
    pg.goto(adres, wait_until='domcontentloaded'); pg.wait_for_timeout(900); return pg
def tum_program(pg):
    pg.click('.alt-menu [data-sekme="bugun"]'); pg.wait_for_timeout(200)
    if pg.locator('details.tum').count(): pg.evaluate("document.querySelector('details.tum').open = true")
    return pg.inner_text('#ekran')
with sync_playwright() as p:
    b = p.chromium.launch()
    # 1) yalnız grup kodu: paket bilgisi istenmez, yalnız ortak program
    c = baglam(b); errs = []; pg = ac(c, errs, URL + '#TEST-ABCDE')
    t = tum_program(pg)
    kontrol(not c.paket_istek and 'Sabah namazı' in t and 'Umre ibadeti (paket programı)' not in t and not errs, 'Yalnız grup koduyla giren: paket bilgisi istenmez, yalnız grubun ortak programı', (c.paket_istek, errs))
    c.close()
    # 2) 10 günlük paketteki kişi
    c = baglam(b); errs = []; pg = ac(c, errs, URL + '#TEST-ABCDE~' + ER1)
    kontrol(c.paket_istek and c.paket_istek[-1] == {'p_kod': 'TEST-ABCDE', 'p_erisim': [ER1]}, 'Kişisel bağlantıyla: sunucudan yalnız kendi erişim koduyla paket bilgisi istenir', c.paket_istek)
    t = tum_program(pg)
    kontrol('Umre ibadeti (paket programı)' in t and 'Taif ziyareti' not in t and 'Sabah namazı' in t, '10 günlük: grup programı + kendi paket satırı; 20 günlüğün Taif satırı yok', t[:400])
    pg.click('#biletKarti'); pg.wait_for_timeout(400); e = pg.inner_text('#ekran')
    kontrol('Paketiniz' in e and '10 günlük' in e and 'Mekke Test Oteli' in e and 'Oda 512' in e and 'TK 108' in e and '08:30' in e and 'TK 109' in e and 'Haritada aç' in e, 'Odam ve biletlerim: “Paketiniz” kartında otel, tarih, oda, gidiş-dönüş uçuşu, harita', e[:500])
    kontrol(not re.search(r'USD|SAR|fiyat|maliyet', e, re.I) and not errs, 'Paket kartında fiyat/maliyet yok; sayfa hatası yok', errs)
    kontrol(not pg.evaluate('document.documentElement.scrollWidth > window.innerWidth + 1'), 'Telefonda taşma yok')
    pg.screenshot(path='/tmp/misafir-paket.png', full_page=True)
    # çıkış: paket bilgisi telefondan silinir
    pg.click('.alt-menu [data-sekme="bugun"]'); pg.wait_for_timeout(200); pg.click('#kisiIkon'); pg.wait_for_timeout(200); pg.click('#pmCikis'); pg.wait_for_timeout(400)
    kontrol(pg.evaluate("localStorage.getItem('kafile-paket-TEST-ABCDE')") is None, 'Çıkış yapınca paket bilgisi telefondan silinir')
    c.close()
    # 3) 20 günlük paketteki kişi
    c = baglam(b); errs = []; pg = ac(c, errs, URL + '#TEST-ABCDE~' + ER2)
    t = tum_program(pg)
    kontrol('Taif ziyareti' in t and 'Umre ibadeti (paket programı)' in t, '20 günlük: kendi paketinin Taif satırını görür', t[:400])
    c.close()
    # 4) paketi atanmamış kişi
    c = baglam(b); errs = []; pg = ac(c, errs, URL + '#TEST-ABCDE~' + ER3)
    pg.click('#biletKarti'); pg.wait_for_timeout(400)
    kontrol('Paketiniz' not in pg.inner_text('#ekran') and not errs, 'Paketi atanmamış kişide paket kartı yok, hata yok', errs)
    c.close()
    # 5) sunucu fonksiyonu henüz kurulmamış (404): uygulama eskisi gibi çalışır
    c = baglam(b, 'yok'); errs = []; pg = ac(c, errs, URL + '#TEST-ABCDE~' + ER1)
    t = tum_program(pg)
    kontrol('Sabah namazı' in t and 'Paketiniz' not in t and not errs, 'misafir_paketim yokken (geçiş uygulanmadan): hata yok, grup programı aynen', errs)
    c.close()
    b.close()
print('\n=== MİSAFİR PAKET TESTİ: ' + ('TEMİZ' if not hata else f'{hata} SORUN'))
sys.exit(1 if hata else 0)
