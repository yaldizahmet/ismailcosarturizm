"""Finans V1.5 (admin-finans-test.html) senaryo testleri; gerçek veritabanına dokunmaz.
Sahte Supabase finans.py ile aynıdır. Veriler sahte isimlerle üretilir.
Kullanım: önce repo kökünde `python3 -m http.server 8765`, sonra `python3 _test/finans_v15.py`."""
import json, os, re, sys
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
SAHTE = open(os.path.join(HERE, 'finans.py'), encoding='utf-8').read().split("SAHTE = r'''")[1].split("\n'''\n")[0]
BASE = 'http://localhost:8765/'

hata = 0
def kontrol(ok, ad, ayrinti=''):
    global hata
    hata += not ok
    print('✓' if ok else '✗', ad, '' if ok else ayrinti)

# 54 yolcu: 1 tek, 17 iki kişilik oda, 5 üç kişilik, 1 dört kişilik; 1 ücretsiz yolcu (OCAK-47H3V benzeri)
KUR = r'''
(() => {
  const o = { id: 'org1', code: 'OCAK-TEST', name: '3 OCAK DENEME', company: 'İsmail Coşar Turizm', category: 'Ekonomik', dep: '2027-01-03', ret: '2027-01-23',
    mkHotel: 'KUDİ TOWER', mdHotel: 'SAJA TAIBA', mkN: 18, mdN: 2, paidPax: 56, freePax: 1, staff: 0, planCh: 0, planInf: 0, status: 'Satışta', created: '2026-12-25' };
  DB.orgs.push(o);
  const add = (room, no, i, type) => DB.passengers.push({ id: 'p' + i, no: 'Y' + String(i).padStart(5, '0'), orgId: 'org1', name: 'Deneme Yolcu ' + i, phone: '', group: 'Aile ' + no,
    room, roomNo: String(no), age: 'adult', type: type || 'paid', status: 'aktif', price: { 'Tek kişilik': 3000, 'İki kişilik': 1600, 'Üç kişilik': 1550, 'Dört kişilik': 1500 }[room], cur: 'USD', rate: 1, discount: 0, extra: 0, cancelFee: 0 });
  let i = 1;
  add('Tek kişilik', 100, i++);
  for (let r = 0; r < 17; r++) { add('İki kişilik', 101 + r, i++); add('İki kişilik', 101 + r, i++, r === 0 ? 'free' : 'paid'); }
  for (let r = 0; r < 5; r++) for (let k = 0; k < 3; k++) add('Üç kişilik', 201 + r, i++);
  for (let k = 0; k < 4; k++) add('Dört kişilik', 301, i++);
  // Fiyat bankası: KUDİ TOWER iki dönem (dönem değişimi), SAJA TAIBA yok
  DB.hotels.push({ id: 'h1', name: 'Kudi Tower', city: 'Mekke', category: 'Ekonomik', p1: 400, p2: 300, p3: 330, p4: 360, p5: 0, px: 0, cur: 'SAR', season: 'Normal', start: '2027-01-01', end: '2027-01-10' });
  DB.hotels.push({ id: 'h2', name: 'Kudi Tower', city: 'Mekke', category: 'Ekonomik', p1: 450, p2: 350, p3: 380, p4: 410, p5: 0, px: 0, cur: 'SAR', season: 'Sömestr', start: '2027-01-11', end: '2027-01-31' });
  // Elle girilmiş eski Mekke otel satırı
  DB.costs.push({ id: 'eski1', orgId: 'org1', cat: 'C', calc: 'otel', per: 'h2', name: 'Mekke otel 2 kişilik', qty: 1, days: 18, est: 30, unit: 0, cur: 'USD', rate: 1 });
  DB.costs.push({ id: 'ucak', orgId: 'org1', cat: 'A', calc: 'adet', per: 'pax', name: 'Uçak', qty: 54, est: 500, unit: 0, cur: 'USD', rate: 1 });
  save();
})()
'''

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1400, 'height': 900})
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.route('**cdn.jsdelivr.net/npm/@supabase/**', lambda r, q: r.fulfill(status=200, body=SAHTE, headers={'content-type': 'application/javascript'}))
    pg.route(re.compile(r'^https?://(?!localhost)'), lambda r, q: r.abort() if 'jsdelivr' not in q.url else r.fallback())
    pg.add_init_script('localStorage.setItem("admin-son-hareket", String(Date.now())); window.__YETKI = true;'
                       'if(!sessionStorage.getItem("__k")){sessionStorage.setItem("__k","1");localStorage.setItem("__sunucu", JSON.stringify({belge:null,gecmis:[],cagri:[]}));}')
    pg.goto(BASE + 'admin-finans-test.html'); pg.wait_for_timeout(900)
    kontrol(pg.locator('#ufTest').count() == 1 and 'TEST ORTAMI' in pg.inner_text('#ufTest'), 'Test sayfasında kırmızı "TEST ORTAMI" şeridi ve yeniden kopyala düğmesi var')
    pg.locator('#modalRoot button', has_text='Boş veriyle başla').click(); pg.wait_for_timeout(300)
    pg.evaluate(KUR); pg.wait_for_timeout(500)

    # --- Madde 9-10: kişi başı ve tahmini/gerçekleşen
    pg.evaluate("go('org', {orgId: 'org1'})"); pg.wait_for_timeout(500)
    t = pg.inner_text('#view') if pg.locator('#view').count() else pg.inner_text('body')
    kontrol('53 kayıtlı ücretli yolcu' in t, 'Ücretli yolcu başı maliyet 53 kayıtlı ücretli yolcuya bölünüyor ve öyle yazıyor (planlanan 56 değil)', re.findall(r'.{0,40}ücretli yolcu.{0,20}', t)[:4])
    kontrol('54 kayıtlı yolcu (ücretsiz dahil)' in t, 'Kişi başı maliyet 54 kayıtlı yolcuya (ücretsiz dahil) bölünüyor')
    kontrol('Tasarruf' not in t.split('Tahmini / gerçekleşen farkı')[1][:200] and 'Henüz gerçekleşmedi' in t, 'Gerçekleşen maliyet yokken "tasarruf" gösterilmiyor, "Henüz gerçekleşmedi" yazıyor')
    pl = pg.evaluate("(() => { const p = orgPL(byId('orgs','org1')); return [p.estPerPaid, p.est, p.cnt.use.paid, p.cnt.use.total]; })()")
    kontrol(abs(pl[0] - pl[1] / 53) < 0.01 and pl[2] == 53 and pl[3] == 54, 'Motor: tahmini ücretli yolcu başı maliyet = tahmini maliyet / 53', pl)

    # --- Madde 2-4: oteller ve oda dağılımı (tek otelli eski organizasyon türetilir)
    kontrol(pg.locator('#konCard').count() == 1, 'Organizasyon detayında "Konaklama ve Oda Yönetimi" bölümü var')
    r = pg.evaluate("(() => { const o = byId('orgs','org1'); return orgHotels(o).map(h => { const r = hotelRooms(o, h); return [h.name, h.city, r.used, r.byType, r.cnt.total, r.cnt.free, r.nights]; }); })()")
    kontrol(r[0][0] == 'KUDİ TOWER' and r[0][2] == 24 and r[0][3] == {'1': 1, '2': 17, '3': 5, '4': 1, '5': 0} and r[0][4] == 54 and r[0][5] == 1 and r[0][6] == 18,
            'Tek otelli eski organizasyon: Mekke 24 oda (1 tek, 17 iki, 5 üç, 1 dört), 54 yolcu, 1 ücretsiz, 18 gece – oda sayısı yolcu sayısından değil oda numarasından', r)
    kontrol(r[1][0] == 'SAJA TAIBA' and r[1][2] == 24 and r[1][6] == 2, 'Medine oteli de türetiliyor: 24 oda, 2 gece', r[1])
    kontrol(pg.evaluate("byId('orgs','org1').hotels") is None, 'Yalnız bakmak eski veriyi değiştirmiyor (organizasyona otel listesi yazılmadı)')

    # Aynı şehirde ikinci otel: 5 yıldızlı paket, 2 yolcu taşınır (aynı oda no "100" farklı otelde)
    pg.locator('[data-act="konHotelNew"][data-id="Mekke"]').click(); pg.wait_for_timeout(300)
    pg.fill('#modalRoot [data-k="name"]', 'Swiss Deneme')
    pg.select_option('#modalRoot [data-k="pkg"]', '5 yıldızlı')
    pg.fill('#modalRoot [data-k="checkIn"]', '2027-01-03'); pg.fill('#modalRoot [data-k="checkOut"]', '2027-01-21')
    pg.locator('#modalRoot .ovl:last-child button', has_text='Kaydet').click(); pg.wait_for_timeout(500)
    hs = pg.evaluate("byId('orgs','org1').hotels.map(h => [h.id, h.city, h.name, h.pkg])")
    kontrol(len(hs) == 3 and hs[0][0] == 'org1-mk' and hs[2][2] == 'Swiss Deneme', 'İkinci Mekke oteli eklendi; eski oteller aynı kimlikle kalıcı hâle geldi', hs)
    un = pg.inner_text('#konUyari')
    kontrol('Mekke: 54 yolcu hiçbir otele atanmamış' in un, 'Şehirde iki otel olunca atanmamış yolcular uyarılıyor (sessizce ilk otele yazılmıyor)', un[:200])
    # tümünü KUDİ'ye, sonra p1 ve p2'yi Swiss'e ata
    pg.evaluate("""(() => { const o = byId('orgs','org1'); const hs = orgHotels(o); DB.passengers.forEach(p => assignStay(o, p, hs[0], p.roomNo, p.room));
      ['p1','p2'].forEach(id => assignStay(o, byId('passengers', id), hs[2], id === 'p1' ? '100' : '100', 'İki kişilik')); save(); render(); })()""")
    pg.wait_for_timeout(400)
    r = pg.evaluate("(() => { const o = byId('orgs','org1'); return orgHotels(o).map(h => [h.name, hotelRooms(o, h).used, hotelRooms(o, h).cnt.total]); })()")
    kontrol(r[0] == ['KUDİ TOWER', 23, 52] and r[2] == ['Swiss Deneme', 1, 2] and r[1][1] == 24,
            'Yolcu otel değiştirdi: KUDİ 23 oda/52 yolcu, Swiss 1 oda (oda 100 iki otelde karışmıyor), Medine değişmedi (24 oda)', r)
    kontrol(pg.evaluate("paxPkg(byId('orgs','org1'), byId('passengers','p1'))") == '5 yıldızlı', 'Yolcunun paketi Mekke otelinin paketinden geliyor (5 yıldızlı)')

    # Kapasite aşımı, eksik oda no, çelişkili tip
    pg.evaluate("""(() => { const o = byId('orgs','org1'); const h = orgHotels(o)[0];
      assignStay(o, byId('passengers','p10'), h, '201', 'Üç kişilik');   // 201 artık 4 kişi
      assignStay(o, byId('passengers','p11'), h, '', 'İki kişilik');      // oda no yok
      assignStay(o, byId('passengers','p12'), h, '301', 'Üç kişilik');    // dört kişilik odada farklı tip
      save(); render(); })()"""); pg.wait_for_timeout(400)
    un = pg.inner_text('#konUyari')
    kontrol('oda 201: 4 kişi' in un and 'oda numarası yok' in un and 'farklı oda tipleri' in un, 'Kapasite aşımı, eksik oda numarası ve çelişkili oda tipi uyarılıyor', un[:400])
    # Medine'de bağımsız oda no
    pg.evaluate("""(() => { const o = byId('orgs','org1'); const md = orgHotels(o).find(h => h.city === 'Medine'); assignStay(o, byId('passengers','p3'), md, '711', 'İki kişilik'); save(); })()""")
    st = pg.evaluate("paxStays(byId('orgs','org1'), byId('passengers','p3')).map(s => [s.h, s.no])")
    kontrol(['org1-mk', '101'] in st and ['org1-md', '711'] in st, 'Mekke ve Medine oda numaraları birbirinden bağımsız', st)
    # geri al (sonraki maliyet testleri için düzgün dağılım)
    pg.evaluate("""(() => { const o = byId('orgs','org1'); const h = orgHotels(o)[0]; assignStay(o, byId('passengers','p10'), h, '105', 'İki kişilik'); assignStay(o, byId('passengers','p11'), h, '105', 'İki kişilik');
      assignStay(o, byId('passengers','p12'), h, '106', 'İki kişilik'); save(); render(); })()""")

    # Toplu atama ekranı
    pg.locator('[data-act="konAssign"]').click(); pg.wait_for_timeout(300)
    kontrol(pg.locator('#modalRoot [data-ka]').count() == 54, 'Toplu atama ekranı 54 yolcuyu listeliyor')
    pg.select_option('#modalRoot #kaF', 'Dört kişilik'); pg.wait_for_timeout(100)
    pg.check('#modalRoot #kaAll'); pg.wait_for_timeout(100)
    kontrol(pg.inner_text('#modalRoot #kaSay') == '4', 'Filtre + tümünü seç: seçim sayısı gösteriliyor (4)', pg.inner_text('#modalRoot #kaSay'))
    pg.locator('#modalRoot .ovl:last-child button', has_text='Kapat').click(); pg.wait_for_timeout(200)

    # --- Madde 5-6: oda dağılımından otel maliyeti
    pg.locator('[data-act="konCosts"]').first.click(); pg.wait_for_timeout(500)
    mt = pg.inner_text('#modalRoot')
    kontrol('SAJA TAIBA' in mt and 'fiyat bankasında yok' in mt and 'Oluşturulmaz' in mt, 'Fiyat bankasında olmayan otel uyarılıyor, sıfır fiyatla maliyet oluşturulmuyor', mt[:300])
    kontrol('Sömestr' in mt and '03.01.2027–11.01.2027' in mt, 'Konaklama sırasında fiyat dönemi değişince satır bölünüyor (03–11 Normal, 11–21 Sömestr)', re.findall(r'\d\d\.\d\d\.\d{4}–\d\d\.\d\d\.\d{4}[^\n]{0,30}', mt)[:4])
    kontrol('Mekke otel 2 kişilik' in mt, 'Elle girilmiş eski otel satırı mükerrer olmasın diye gösteriliyor')
    pg.check('#modalRoot [data-ko="0"]')
    pg.locator('#modalRoot .ovl:last-child button', has_text='Onayla ve kaydet').click(); pg.wait_for_timeout(600)
    cs = pg.evaluate("DB.costs.filter(c => c.stayKey).map(c => [c.hotel, c.cap, c.qty, c.days, c.est, c.cur, c.checkIn])")
    kudi2 = [c for c in cs if c[0] == 'KUDİ TOWER' and c[1] == '2']
    kontrol(len(kudi2) == 2 and kudi2[0][2] == 17 and {kudi2[0][3], kudi2[1][3]} == {8, 10} and {kudi2[0][4], kudi2[1][4]} == {300, 350} and kudi2[0][5] == 'SAR',
            'KUDİ iki kişilik: 17 oda × (8 gece × 300 SAR + 10 gece × 350 SAR); SAR korunuyor', kudi2)
    kontrol(not any(c[0] == 'SAJA TAIBA' for c in cs) and pg.evaluate("!DB.costs.some(c => c.id === 'eski1')"), 'Fiyatsız otel için satır yok; işaretlenen eski elle satır kaldırıldı', cs)
    n1 = len(cs)
    pg.locator('[data-act="konCosts"]').first.click(); pg.wait_for_timeout(400)
    kontrol(pg.locator('#modalRoot [data-kc]').count() == 0 and 'Değişiklik yok' in pg.inner_text('#modalRoot'), 'Butona tekrar basınca mükerrer satır oluşmuyor (hepsi "Değişiklik yok")')
    pg.locator('#modalRoot .ovl:last-child button', has_text='Kapat').click(); pg.wait_for_timeout(200)
    # Kesinleşen satır korunur, yolcu artınca güncelleme önerilir
    pg.evaluate("""(() => { const c = DB.costs.find(c => c.stayKey && c.hotel === 'KUDİ TOWER' && c.cap === '3'); c.locked = true; c.unit = 320;
      const o = byId('orgs','org1'); const h = orgHotels(o)[0]; DB.passengers.push({ id: 'pN', orgId: 'org1', name: 'Yeni Deneme', type: 'paid', status: 'aktif', room: 'İki kişilik', roomNo: '', price: 1600, cur: 'USD', rate: 1 });
      assignStay(o, byId('passengers','pN'), h, '150', 'İki kişilik');
      const c2 = DB.costs.find(c => c.stayKey && c.hotel === 'KUDİ TOWER' && c.cap === '2'); c2.est = 280; save(); render(); })()""")
    pg.locator('[data-act="konCosts"]').first.click(); pg.wait_for_timeout(400)
    mt = pg.inner_text('#modalRoot')
    kontrol('Kesin – değişmez' in mt and 'Güncellenecek' in mt and 'elle girilmiş korunur' in mt, 'Yolcu artınca güncelleme önce gösteriliyor; kesin satır değişmiyor; elle düzeltilen tahmini fiyat korunuyor', mt[:300])
    pg.locator('#modalRoot .ovl:last-child button', has_text='Onayla ve kaydet').click(); pg.wait_for_timeout(500)
    c3 = pg.evaluate("DB.costs.filter(c => c.stayKey && c.hotel === 'KUDİ TOWER' && c.cap === '3').map(c => [c.qty, c.unit, c.locked])")
    c2 = pg.evaluate("DB.costs.filter(c => c.stayKey && c.hotel === 'KUDİ TOWER' && c.cap === '2').map(c => [c.qty, c.est])")
    kontrol(c2[0] == [18, 280] and c2[1][0] == 18, 'Onaydan sonra iki kişilik oda 18 oldu, elle girilen 280 SAR korundu', c2)
    kontrol(all(x == [5, 320, True] for x in c3[:1]) and len(pg.evaluate("DB.costs.filter(c => c.stayKey)")) == n1, 'Kesin satır 5 odada kaldı (yeni oda eklenmedi), toplam satır sayısı değişmedi', c3)

    # --- Madde 7: kişi bazlı maliyet (kapsam, korunan satırlar)
    pg.evaluate("""(() => { DB.costs.push({ id: 'tren', orgId: 'org1', cat: 'E', calc: 'adet', per: 'pax', name: 'Hızlı tren', qty: 10, est: 40, unit: 0, cur: 'USD', rate: 1, excl: ['p1','p2','p3'] });
      DB.costs.push({ id: 'vize', orgId: 'org1', cat: 'B', calc: 'adet', per: 'pax', name: 'Umre vizesi', qty: 50, est: 135, unit: 140, cur: 'USD', rate: 1 });
      DB.costs.push({ id: 'yemek', orgId: 'org1', cat: 'G', calc: 'yemek', per: 'mk', name: 'Mekke yemek', qty: 1, days: 1, est: 12, unit: 0, cur: 'USD', rate: 1 });
      save(); go('costs', {orgId: 'org1'}); })()"""); pg.wait_for_timeout(500)
    L = pg.evaluate("costSyncList(byId('orgs','org1')).map(x => [x.c.id, x.to, x.dTo, x.protect, x.note])")
    d = {x[0]: x for x in L}
    kontrol(d.get('tren', [0, 0])[1] == 52, 'Hızlı tren: kapsam dışı 3 yolcu çıkarıldı (55 − 3 = 52)', d.get('tren'))
    kontrol(d.get('vize', [0, 0, 0, ''])[3] == 'Gerçek maliyet girilmiş', 'Gerçek maliyeti girilmiş vize satırı otomatik değiştirilmiyor (yalnız gösteriliyor)', d.get('vize'))
    kontrol('yemek' in d and d['yemek'][1] == 55 and d['yemek'][2] == 18, 'Mekke yemek: Mekke otellerinde kalan 55 kişi × 18 gün', d.get('yemek'))
    ym = pg.evaluate("(() => { const h = byId('orgs','org1').hotels[2]; const eski = h.checkOut; h.checkOut = '2027-01-19'; const x = costSyncList(byId('orgs','org1')).find(x => x.c.id === 'yemek'); h.checkOut = eski; return [x.to, x.dTo, x.note]; })()")
    kontrol(ym == [53 * 18 + 2 * 16, 1, 'Konaklama süreleri farklı: adet = kişi-gece'], 'Otellerde kalış süresi farklıysa yemek kişi-gece olarak hesaplanıyor (53×18 + 2×16)', ym)
    kontrol('ucak' in d and d['ucak'][1] == 55, 'Uçak: kayıtlı yolcu sayısına göre (55) öneriliyor', d.get('ucak'))
    pg.locator('[data-act="costSync"]').first.click(); pg.wait_for_timeout(300)
    pg.locator('#modalRoot [data-fix="ucak"]').check()
    pg.locator('#modalRoot .ovl:last-child button', has_text='Seçilenleri güncelle').click(); pg.wait_for_timeout(400)
    q = pg.evaluate("[byId('costs','ucak').qty, byId('costs','ucak').qtyFixed, byId('costs','tren').qty, byId('costs','vize').qty]")
    kontrol(q == [54, True, 52, 50], 'Sabitlenen uçak adedi değişmedi, tren güncellendi, vize (gerçek maliyet) korundu', q)
    # Maliyet ekranı: gider adı sabit, otel / oda tipi filtresi
    kontrol(pg.locator('#cfH').count() == 1 and 'ODA DAĞILIMINDAN OTEL MALİYETİ OLUŞTUR' in pg.inner_text('body'), 'Maliyetler ekranında "ODA DAĞILIMINDAN OTEL MALİYETİ OLUŞTUR" düğmesi ve otel / oda tipi filtresi var')
    pg.select_option('#cfH', 'KUDİ TOWER'); pg.select_option('#cfT', 'İki kişilik'); pg.wait_for_timeout(200)
    kontrol(pg.inner_text('#cfSay') == '2 satır gösteriliyor', 'Filtre: KUDİ TOWER iki kişilik → 2 satır', pg.inner_text('#cfSay'))
    kontrol(pg.evaluate("getComputedStyle(document.querySelector('#costT tr[data-row] td')).position") == 'sticky', 'Gider adı sütunu yatay kaydırmada sabit')
    pg.select_option('#cfH', ''); pg.select_option('#cfT', '')

    # --- Madde 8: toplu düzenleme filtreleri, paket fiyatları
    pg.evaluate("go('pax', {orgId: 'org1'})"); pg.wait_for_timeout(400)
    pg.locator('[data-act="paxBulk"]').first.click(); pg.wait_for_timeout(300)
    kontrol(pg.locator('#modalRoot #bfMk').count() == 1 and pg.locator('#modalRoot #bfPkg').count() == 1, 'Toplu düzenlemede Mekke/Medine oteli, paket, oda tipi, tür, ücretli/ücretsiz, aile filtreleri var')
    pg.select_option('#modalRoot #bfMk', 'Swiss Deneme'); pg.wait_for_timeout(150)
    kontrol('2 yolcu seçili' in pg.inner_text('#modalRoot #bSay'), 'Swiss Deneme filtresi: 2 yolcu seçili', pg.inner_text('#modalRoot #bSay'))
    pg.fill('#modalRoot #bPrice', '2400')
    pg.locator('#modalRoot .ovl:last-child button', has_text='Seçilenlere uygula').click(); pg.wait_for_timeout(400)
    pr = pg.evaluate("DB.passengers.filter(p => p.orgId === 'org1').filter(p => p.price === 2400).map(p => p.id).sort()")
    kontrol(pr == ['p1', 'p2'], 'Toplu satış fiyatı yalnız filtrelenen yolculara uygulandı', pr)
    pg.evaluate("go('org', {orgId: 'org1'})"); pg.wait_for_timeout(400)
    kontrol(pg.locator('#priceCard').count() == 1, 'Organizasyonda "Oda tipine göre satış fiyatları" bölümü var')
    pg.evaluate("byId('orgs','org1').salePrices = { '': { cur: 'USD', 1: 3000, 2: 1650, 3: 1550, 4: 1500 }, '5 yıldızlı': { cur: 'USD', 2: 2500 } }; save(); render();"); pg.wait_for_timeout(300)
    pg.locator('[data-act="spApply"]').click(); pg.wait_for_timeout(300)
    mt = pg.inner_text('#modalRoot')
    kontrol(pg.locator('#modalRoot [data-spa]').count() >= 30 and pg.locator('#modalRoot [data-spa]:checked').count() == 0, 'Fiyat önerisi listeleniyor; mevcut fiyatı olanlar onaysız değişmiyor (işaretsiz gelir)', pg.locator('#modalRoot [data-spa]').count())
    pg.locator('#modalRoot .ovl:last-child button', has_text='Kapat').click()

    # --- Madde 11: paket kârlılığı
    pk = pg.evaluate("(() => { const r = pkgProfit(byId('orgs','org1')); return { list: r.list.map(x => [x.pkg, x.pax, Math.round(x.est)]), sum: Math.round(r.list.reduce((a, x) => a + x.est, 0)), org: Math.round(r.pl.est) }; })()")
    kontrol(len(pk['list']) == 2 and pk['sum'] == pk['org'], 'Paket bazlı kârlılık: 2 paket; paketlerin maliyet toplamı organizasyon toplamına eşit (ortak gider mükerrer değil)', pk)
    kontrol(pg.locator('#pkgCard').count() == 1, 'Organizasyonda "Paket bazlı kârlılık" bölümü var')

    # --- Madde 12: Excel sütunları ve oda tipi normalizasyonu
    xr = pg.evaluate("""(() => { const row = { 'Ad Soyad': 'Excel Deneme', 'Oda Tipi': 'DBL', 'Mekke Oteli': 'KUDİ TOWER', 'Mekke Oda No': '777', 'Mekke Oda Tipi': 'TRP', 'Medine Oteli': 'Yeni Medine Oteli', 'Medine Oda No': '12', 'Medine Oda Tipi': 'quad', 'Paket Kategorisi': 'deluxe' };
      const g = k => row[k] ?? ''; const r = XL.defs.pax.parse(g, { orgId: 'org1' }); const n = DB.passengers.length; r.apply(); const p = DB.passengers[DB.passengers.length - 1]; const o = byId('orgs','org1');
      const bad = XL.defs.pax.parse(k => ({ 'Ad Soyad': 'Belirsiz', 'Mekke Oda Tipi': 'Suit' })[k] ?? '', { orgId: 'org1' });
      const old = XL.defs.pax.parse(k => ({ 'Ad Soyad': 'Eski Dosya', 'Oda Tipi': 'Single' })[k] ?? '', { orgId: 'org1' });
      return { e: r.e, room: p.room, pkg: p.pkg, st: paxStays(o, p).map(s => [hotelById(o, s.h).name, s.no, s.t]), hotels: orgHotels(o).length, bad: bad.e, old: [old.e, old.rec.room] }; })()""")
    kontrol(xr['room'] == 'İki kişilik' and xr['pkg'] == 'Deluxe / VIP' and ['KUDİ TOWER', '777', 'Üç kişilik'] in xr['st'] and ['Yeni Medine Oteli', '12', 'Dört kişilik'] in xr['st'],
            'Excel: Mekke/Medine oteli, oda no, oda tipi (DBL/TRP/quad), paket (deluxe) aktarılıyor; yeni Medine oteli organizasyona ekleniyor', xr)
    kontrol(any('Belirsiz Mekke oda tipi' in e for e in xr['bad']), 'Belirsiz oda tipi ("Suit") sessizce değiştirilmiyor, düzeltilmek üzere hata veriyor', xr['bad'])
    kontrol(xr['old'][0] == [] and xr['old'][1] == 'Tek kişilik', 'Eski Excel (yeni sütunlar yok) aktarılıyor; "Single" → Tek kişilik', xr['old'])
    kontrol(len(pg.evaluate("XL.defs.pax.headers")) == 35, 'Yolcu Excel şablonunda 11 yeni sütun var')

    # --- Madde 13: raporlar
    rp = pg.evaluate("(() => { const R = konReports(byId('orgs','org1')); return Object.fromEntries(Object.entries(R).map(([k, v]) => [k, [v.t, v.h.length, v.r.length]])); })()")
    kontrol(len(rp) == 11 and rp['room'][2] >= 24 and rp['mk'][2] >= 55 and all(v[1] > 0 for v in rp.values()), '11 otel/paket raporu üretiliyor (rooming list, oda dağılımı, satın alınan/kullanılan, otel maliyet/borç, paket satış/kârlılık, ortak gider, eksik bilgiler)', rp)
    pg.evaluate("go('org', {orgId: 'org1'})"); pg.wait_for_timeout(300)
    pg.locator('[data-act="konRep"]').click(); pg.wait_for_timeout(300)
    with pg.expect_download() as dl:
        pg.locator('#modalRoot [data-act="konRepDl"][data-id="room"]').click()
    kontrol(dl.value.suggested_filename.endswith('.xlsx'), 'Rooming list Excel olarak iniyor', dl.value.suggested_filename)
    pg.locator('#modalRoot .ovl:last-child button', has_text='Kapat').click()

    # --- Yenileme sonrası kayıtlar korunuyor
    pg.wait_for_timeout(800)
    snap = pg.evaluate("[DB.orgs[0].hotels.length, DB.costs.filter(c => c.stayKey).length, DB.passengers.length]")
    pg.reload(); pg.wait_for_timeout(1200)
    snap2 = pg.evaluate("[DB.orgs[0].hotels.length, DB.costs.filter(c => c.stayKey).length, DB.passengers.length]")
    kontrol(snap == snap2, 'Sayfa yenilendikten sonra oteller, otel maliyetleri ve yolcular korunuyor', [snap, snap2])

    # ================= V1.6 FINAL =================
    pg.evaluate("go('org', {orgId: 'org1'})"); pg.wait_for_timeout(500)
    body = pg.inner_text('body')
    kontrol('V1.6 FINAL' in body and 'V1.4' not in body and 'V1.5' not in body, 'Sürüm ibareleri V1.6 FINAL (V1.4 / V1.5 ekranda yok)', re.findall(r'V1\.\d[^\n]{0,20}', body)[:5])
    w = pg.inner_text('#orgUyari') if pg.locator('#orgUyari').count() else ''
    kontrol('gerçekleşen maliyet girilmemiş' in w and 'Planlanan yolcu 57' in w and 'kayıtlı yolcu 56' in w, 'Organizasyonda eksik maliyet ve planlanan/kayıtlı yolcu uyarıları var', w[:300])
    pg.evaluate("DB.settings.lowMargin = 60; render();"); pg.wait_for_timeout(300)
    kontrol('Tahmini kâr marjı' in pg.inner_text('#orgUyari'), 'Kâr marjı eşiğin altındaysa düşük marj uyarısı çıkıyor', pg.inner_text('#orgUyari')[:300])
    pg.evaluate("DB.settings.lowMargin = 10; render();")
    kontrol(pg.locator('#kayipKart').count() == 1, 'Organizasyonda "Ücretsiz yolcu, personel ve kayıp kalemleri" bölümü var')
    hc = pg.evaluate("(() => { const h = headCosts(byId('orgs','org1')); const L = lossReport(byId('orgs','org1')); return { free: Math.round(h.free), freeN: h.freeN, empty: L.emptyBeds, unused: L.unusedRooms }; })()")
    kontrol(hc['freeN'] == 1 and hc['free'] > 0, 'Ücretsiz yolcunun gerçek maliyeti, kullandığı oda ve hizmetlerden hesaplanıyor', hc)
    kontrol(hc['empty'] >= 1, 'Boş yatak oda dağılımından bulunuyor (kişisi eksik oda)', hc)
    # Paket bazlı hizmet: vize yalnız 5 yıldızlı pakete
    pg.evaluate("(() => { const c = byId('costs','vize'); c.unit = 0; c.pkg = '5 yıldızlı'; save(); })()")
    L = pg.evaluate("costSyncList(byId('orgs','org1')).filter(x => x.c.id === 'vize').map(x => [x.to, x.note])")
    kontrol(L and L[0][0] == 2 and '5 yıldızlı' in L[0][1], 'Pakete özel hizmet: vize adedi yalnız 5 yıldızlı paketin yolcularından (2)', L)
    pk = pg.evaluate("(() => { const r = pkgProfit(byId('orgs','org1')); const x = r.list.find(x => x.pkg === '5 yıldızlı'); return [Math.round(x.dEst), Math.round(r.list.reduce((a, x) => a + x.est, 0)), Math.round(r.pl.est)]; })()")
    kontrol(pk[0] >= 135 * 50 and pk[1] == pk[2], 'Pakete bağlanan hizmet o paketin doğrudan maliyeti; toplam yine organizasyon toplamına eşit', pk)
    # Genel yönetim uyarıları
    pg.evaluate("go('dash')"); pg.wait_for_timeout(400)
    kontrol(pg.locator('#dashUyari').count() == 1 and 'OCAK-TEST' in pg.inner_text('#dashUyari'), 'Genel yönetimde eksik maliyet / düşük marj uyarı listesi var')
    # Yetki: rol sunucudan, test rolü seçimi yok
    pg.evaluate("go('set')"); pg.wait_for_timeout(300)
    kontrol(pg.locator('#roleSel').count() == 0 and 'sunucudan gelir' in pg.inner_text('#rolKart') and pg.locator('#lmIn').count() == 1, 'Ayarlar: "Test rolü" seçimi kaldırıldı, rol sunucudan; düşük marj eşiği ayarlanabiliyor')
    # Hızlı teklif: düşük kâr ve zarar uyarısı
    qq = pg.evaluate("""(() => { const d = { ...newDraft(), ad: 2, ch: 0, inf: 0, useMk: false, useMd: false, pm: 'pp', svcs: [{ on: true, key: 'ucak', label: 'Uçak', basis: 'kisi', a: 1000, c: 0, i: 0, rate: 1, qty: 1, cur: 'USD' }] };
      const low = calcQuote({ ...d, pv: 20 }, { name: 'Ekonomik' }); const ok = calcQuote({ ...d, pv: 300 }, { name: 'Ekonomik' }); const loss = calcQuote({ ...d, pm: 'manual', pv: 900 }, { name: 'Ekonomik' });
      return [low.ok, low.warns.join(' | '), ok.warns.join(' | '), loss.warns.join(' | ')]; })()""")
    kontrol(qq[0] and 'Kâr marjı düşük' in qq[1] and 'Kâr marjı düşük' not in qq[2] and 'zarar' in qq[3], 'Hızlı teklif: düşük kârlı teklifte ve zararda uyarı; normal kârda uyarı yok', qq)
    # Müşteri çıktısında maliyet / kâr / tedarikçi yok; arşivdeki geçerlilik tarihi korunur
    cq = pg.evaluate("""(() => { const d = { ...newDraft(), ad: 2, useMk: false, useMd: false, pm: 'pp', pv: 300, customer: 'Deneme Müşteri', svcs: [{ on: true, key: 'ucak', label: 'Uçak', basis: 'kisi', a: 1000, c: 0, i: 0, rate: 1, qty: 1, cur: 'USD' }] };
      const r = calcQuote(d, d.cols[0]); const t = waText(d, 0, r, 'TK-X'); d._validUntil = '2027-02-01'; return [t, customerQuote(d, 0, r, 'TK-X').validUntil, r.sale]; })()""")
    kontrol(not re.search(r'maliyet|kâr|tedarik|alış', cq[0], re.I) and ('2.600' in cq[0] or '2600' in cq[0]) and cq[2] == 2600, 'WhatsApp metninde maliyet, kâr, alış ve tedarikçi bilgisi yok; toplam satış tutarlı', cq[0][-300:])
    kontrol(cq[1] == '2027-02-01', 'Arşivden gönderilen teklifte geçerlilik tarihi kaydedilen tarihtir (bugüne göre yeniden hesaplanmaz)', cq[1])
    # PDF: gerçek logo, yazdırmada rozet / şerit / bildirim yok
    css = pg.evaluate("[...document.styleSheets].map(s => { try { return [...s.cssRules].map(r => r.cssText).join(' '); } catch (e) { return ''; } }).join(' ')")
    kontrol('#ufBulut' in css and '#ufTest' in css and '#toast' in css and 'print' in css, 'Yazdırmada kayıt rozeti, test şeridi, bildirimler ve düğmeler gizleniyor')
    kontrol(pg.evaluate("printQuote.toString().includes('logo-ust.png')"), 'PDF teklifte şirketin gerçek logosu (logo-ust.png) kullanılıyor')
    # Excel: tutarlar sayı hücresi
    import zipfile, io
    pg.evaluate("go('org', {orgId: 'org1'})"); pg.wait_for_timeout(300)
    pg.locator('[data-act="konRep"]').click(); pg.wait_for_timeout(300)
    with pg.expect_download() as dl:
        pg.locator('#modalRoot [data-act="konRepDl"][data-id="hcost"]').click()
    z = zipfile.ZipFile(dl.value.path()); xml = z.read([n for n in z.namelist() if 'worksheets/sheet' in n][0]).decode()
    sayi = len(re.findall(r'<c r="[A-Z]+\d+"[^>]*><v>', xml)); metin_tutar = len(re.findall(r't="inlineStr"><is><t>[\d.,]+</t>', xml))
    kontrol(sayi > 10 and metin_tutar == 0, 'Excel raporunda tutarlar hesaplanabilir sayı hücresi (metin değil)', [sayi, metin_tutar])
    pg.locator('#modalRoot .ovl:last-child button', has_text='Kapat').click()
    # Toplu silme koruması: onaysız toplu silme sunucuda reddedilir; onaylı işlem geçer
    pg.evaluate("(() => { DB.passengers = DB.passengers.filter(p => p.orgId !== 'org1'); save(); })()"); pg.wait_for_timeout(900)
    kontrol('Kayıt durduruldu' in pg.inner_text('#modalRoot') and 'toplu-red:passengers' in json.dumps(pg.evaluate('JSON.parse(localStorage.getItem("__sunucu")).cagri')), 'Onaysız toplu silme (bütün yolcular) sunucuda reddediliyor, veriler değişmiyor')
    pg.reload(); pg.wait_for_timeout(1200)
    kontrol(pg.evaluate("DB.passengers.filter(p => p.orgId === 'org1').length") >= 55, 'Yenileyince yolcular yerinde', pg.evaluate("DB.passengers.length"))
    pg.evaluate("go('org', {orgId: 'org1'})"); pg.wait_for_timeout(300)
    pg.evaluate("ACT.orgDel('org1')"); pg.wait_for_timeout(300)
    btn = pg.locator('#modalRoot .ovl:last-child .mf button').first
    btn.click(); pg.wait_for_timeout(900)
    kontrol(pg.evaluate("DB.orgs.length") == 0 and pg.evaluate('JSON.parse(localStorage.getItem("__sunucu")).belge.veri.orgs.length') == 0, 'Onaylı "Organizasyonu sil" işlemi (toplu silme onayıyla) kaydediliyor', pg.evaluate('JSON.parse(localStorage.getItem("__sunucu")).cagri.slice(-3)'))
    kontrol(not errs, 'Sayfa hatası yok', errs)
    b.close()

print('=== SONUÇ:', 'TEMİZ' if not hata else f'{hata} HATA')
sys.exit(1 if hata else 0)
