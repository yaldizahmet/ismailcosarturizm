"""Admin panelini (admin.html) uçtan uca test eder; gerçek veritabanına dokunmaz.
Oturum açılmış gibi davranan sahte bir Supabase kullanılır; yapılan ekle/güncelle/sil işlemleri kaydedilip kontrol edilir.
Kullanım: önce repo kökünde `python3 -m http.server 8765`, sonra `python3 _test/admin.py`."""
import json, os, re, sys
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = 'http://localhost:8765/'
VERI = json.load(open(os.path.join(HERE, 'db.json'), encoding='utf-8'))

SAHTE = 'window.__DB=' + json.dumps(VERI, ensure_ascii=False) + r''';
window.__islem = []; window.__fn = [];
window.__DB.kullanici_rolleri = [{ user_id: 'test-uid', rol: window.__ROL || 'admin', ad: 'Test' }];
(function(){
  function Q(t){
    var tum = (window.__DB[t] = window.__DB[t] || []), satir = tum.slice(), tek = false, mod = 'select', yuk = null, filtre = [];
    var q = {
      select: function(){ return q; },
      eq: function(c, v){ filtre.push([c, v]); satir = satir.filter(function(r){ return r[c] === v; }); return q; },
      neq: function(c, v){ satir = satir.filter(function(r){ return r[c] !== v; }); return q; },
      in: function(c, a){ filtre.push([c, a, 'in']); satir = satir.filter(function(r){ return a.indexOf(r[c]) >= 0; }); return q; },
      order: function(c){ satir.sort(function(a, b){ return a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0; }); return q; },
      gte: function(c, v){ satir = satir.filter(function(r){ return r[c] >= v; }); return q; },
      limit: function(){ return q; }, range: function(a, b){ satir = satir.slice(a, b + 1); return q; }, single: function(){ tek = true; return q; }, maybeSingle: function(){ tek = true; return q; },
      insert: function(v){ mod = 'insert'; yuk = v; return q; },
      update: function(v){ mod = 'update'; yuk = v; return q; },
      delete: function(){ mod = 'delete'; return q; },
      then: function(ok, hata){
        if (mod === 'insert') { var liste = Array.isArray(yuk) ? yuk : [yuk]; liste.forEach(function(x){ var y = JSON.parse(JSON.stringify(x)); if (y.id == null) { window.__sayac = (window.__sayac || 1000) + 1; y.id = t === 'kafileler' ? 'uuid-' + window.__sayac : window.__sayac; } /* gerçek DB: kafileler uuid (metin), diğerleri sayı */ if (!y.olusturma) y.olusturma = new Date().toISOString(); tum.push(y); }); window.__islem.push({tablo: t, tur: 'insert', veri: yuk}); }
        var uy = function(r){ return filtre.every(function(f){ return f[2] === 'in' ? f[1].indexOf(r[f[0]]) >= 0 : r[f[0]] === f[1]; }); };
        if (mod === 'update') { tum.forEach(function(r){ if (uy(r)) Object.assign(r, yuk); }); window.__islem.push({tablo: t, tur: 'update', veri: yuk, filtre: filtre}); }
        if (mod === 'delete') { window.__DB[t] = tum.filter(function(r){ return !uy(r); }); window.__islem.push({tablo: t, tur: 'delete', filtre: filtre}); }
        var d = mod === 'select' ? (tek ? (satir[0] || null) : satir.slice(0, 1000)) : null;   /* gerçek Supabase de bir istekte en çok 1000 satır döndürür */
        return Promise.resolve({ data: d, error: null }).then(ok, hata);
      }
    };
    return q;
  }
  window.supabase = { createClient: function(){ return {
    from: Q,
    rpc: function(ad, a){ (window.__rpc = window.__rpc || []).push({ ad: ad, args: a || null }); return Promise.resolve({ data: ad === 'finans_yetkili_mi' ? window.__FINANS === true : null, error: null }); },
    functions: { invoke: function(ad, o){ var g = o.body; window.__fn.push({ ad: ad, govde: g });
      if (g.islem === 'olustur') { var id = 'rehber-' + window.__fn.length; window.__DB.kullanici_rolleri.push({ user_id: id, rol: 'rehber', ad: g.ad, kullanici_adi: g.kullanici_adi }); return Promise.resolve({ data: { tamam: true, user_id: id }, error: null }); }
      if (g.islem === 'link') return Promise.resolve(/IYI/.test(g.url) ? { data: { lat: 21.4174, lng: 39.8295 }, error: null } : { data: null, error: { message: 'bulunamadı' } });
      if (g.islem === 'sil') window.__DB.kullanici_rolleri = window.__DB.kullanici_rolleri.filter(function(x){ return x.user_id !== g.user_id; });
      return Promise.resolve({ data: { tamam: true }, error: null }); } },
    auth: { getSession: function(){ return Promise.resolve({ data: { session: { user: { id: 'test-uid', email: 'test@test' } } } }); },
            getUser: function(){ return Promise.resolve({ data: { user: { id: 'test-uid', email: 'test@test' } } }); },
            signInWithPassword: function(){ return Promise.resolve({ error: null }); }, signOut: function(){ return Promise.resolve({}); },
            onAuthStateChange: function(){ return { data: { subscription: { unsubscribe: function(){} } } }; } },
    storage: { from: function(){ return { upload: function(){ return Promise.resolve({ error: null }); }, getPublicUrl: function(){ return { data: { publicUrl: '' } }; } }; } }
  }; } };
})();
'''

hata = 0
def kontrol(ok, ad, ayrinti=''):
    global hata
    hata += not ok
    print('✓' if ok else '✗', ad, ayrinti)

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 1300, 'height': 900}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
    pg.route('**cdn.jsdelivr.net/npm/@supabase/**', lambda r, q: r.fulfill(status=200, body=SAHTE, headers={'content-type': 'application/javascript'}))
    pg.route(re.compile(r'^https?://(?!localhost)'), lambda r, q: r.abort() if 'jsdelivr' not in q.url else r.fallback())
    pg.add_init_script('window.confirm = function(){ return true; };')
    pg.goto(BASE + 'admin.html', wait_until='domcontentloaded'); pg.wait_for_timeout(1000)
    kontrol(pg.is_visible('#appDiv'), 'Oturum açıkken panel açılıyor', errs)
    kontrol('Test · Yönetici' in pg.inner_text('#kullaniciBilgi'), 'Sağ üstte giriş yapan kullanıcı ve rolü görünüyor', pg.inner_text('#kullaniciBilgi'))
    kontrol(not pg.is_visible('#btn-finans'), 'Finans menüsü finans yetkisi olmayan hesapta görünmüyor')
    pg.evaluate("window.__FINANS = true; paneliAc()"); pg.wait_for_timeout(500)
    kontrol(pg.is_visible('#btn-finans') and pg.get_attribute('#btn-finans', 'href') == 'admin-finans-v2.html', 'Finans menüsü yetkili hesapta görünüyor ve finans sayfasına gidiyor')
    kontrol(pg.is_visible('#anaFinans'), 'Ana Sayfa: yetkili hesapta "Finans ve Maliyet" kutucuğu var (telefonda menü yerine bu kullanılıyor)')
    pg.evaluate("window.__DB.kafileler = (window.__DB.kafileler || []).concat([{ id: 'kf1', kod: 'FINANS-TEST', ad: 'Finans düğmesi testi', aktif: true, tur_turu: 'umre', oteller: [], program: [] }]); kafileDuzenle('kf1')"); pg.wait_for_timeout(900)
    kontrol(pg.locator('#k_finans').count() == 1 and pg.get_attribute('#k_finans', 'href') == 'admin-finans-v2.html?grup=kf1', 'Grup Düzenle: finans yetkilisinde "Paketler, program ve maliyetler" düğmesi o grubun finans ekranını açar')
    pg.evaluate("window.__FINANS = false; FINANS_YETKI = false; kafileDuzenle('kf1')"); pg.wait_for_timeout(500)
    kontrol(pg.locator('#k_finans').count() == 0, 'Grup Düzenle: finans yetkisi olmayanda (rehber dahil) düğme yok')
    pg.evaluate("window.__FINANS = true; window.__DB.kafileler = window.__DB.kafileler.filter(k => k.id !== 'kf1'); paneliAc()"); pg.wait_for_timeout(500)
    pg.set_viewport_size({'width': 390, 'height': 800}); pg.wait_for_timeout(200)
    kontrol(pg.is_visible('#anaFinans'), 'Telefon boyutunda Finans kutucuğu görünüyor')
    pg.set_viewport_size({'width': 1300, 'height': 900}); pg.wait_for_timeout(200)

    # Bütün sekmeler hatasız açılıyor
    kontrol(pg.is_visible('#sayfa-ana') and not pg.is_visible('#sayfa-basvuru') and 'Grup Yönetimi' in pg.inner_text('#sayfa-ana') and 'Site Yönetimi' in pg.inner_text('#sayfa-ana'),
            'Girişte Ana Sayfa açılıyor (Başvurular değil); Grup Yönetimi ve Site Yönetimi bölümleri var', errs)
    basliklar = pg.locator('.sidebar .nav-baslik, .sidebar .nav-item').evaluate_all("l => l.map(e => e.id || e.textContent.trim())")
    kontrol(basliklar[:8] == ['btn-ana', 'Grup Yönetimi', 'btn-kafile', 'btn-musteri', 'btn-rehber', 'btn-sehir', 'btn-yarisma', 'btn-dua'] and basliklar[8:10] == ['Finans', 'btn-finans'] and basliklar[10:15] == ['Site Yönetimi', 'btn-basvuru', 'btn-turlar', 'btn-duyuru', 'btn-yorum'],
            'Menü gruplu: Grup Yönetimi (Gruplar, Müşteriler, Rehber), Finans ve Site Yönetimi (Başvurular, Turlar, Duyurular, Yorumlar)', basliklar)
    pg.locator('#sayfa-ana button', has_text='Müşteriler').click(); pg.wait_for_timeout(300)
    kontrol(pg.is_visible('#sayfa-musteri'), 'Ana Sayfa: kutucuğa basınca ilgili sekme açılıyor')
    for sekme in ['ana', 'basvuru', 'turlar', 'ekle', 'duyuru', 'kafile', 'yorum', 'musteri', 'rehber', 'sehir']:
        errs.clear(); pg.evaluate(f"sekmeAc('{sekme}')"); pg.wait_for_timeout(400)
        kontrol(pg.is_visible(f'#sayfa-{sekme}') and not errs, f'Sekme açılıyor: {sekme}', errs)

    # Tur listesi
    pg.evaluate("sekmeAc('turlar')"); pg.wait_for_timeout(400)
    kontrol(pg.locator('#btn-ekle').count() == 0 and pg.locator('#yeniTurBtn').count() == 1, 'Tur Ekle menüden kalktı; Tur Listesi\'nde "Yeni Tur" butonu var')
    pg.click('#yeniTurBtn'); pg.wait_for_timeout(300)
    kontrol(pg.is_visible('#sayfa-ekle') and pg.is_visible('#n_baslik') and 'active' in (pg.get_attribute('#btn-turlar', 'class') or ''), 'Yeni Tur formu açılıyor, menüde Tur Listesi seçili kalıyor')
    pg.get_by_role('button', name=re.compile('Tur Listesi')).last.click(); pg.wait_for_timeout(400)
    kontrol(pg.is_visible('#sayfa-turlar'), 'Yeni Tur formundan "← Tur Listesi" ile geri dönülüyor')
    pg.click('#yeniTurBtn'); pg.wait_for_timeout(300); pg.evaluate("window.__islem = []")
    pg.fill('#n_baslik', 'Deneme Turu'); pg.get_by_role('button', name=re.compile('Tur Ekle')).click(); pg.wait_for_timeout(500)
    ek = [i for i in pg.evaluate('window.__islem') if i['tur'] == 'insert' and i['tablo'] == 'turlar']
    kontrol(len(ek) == 1 and ek[0]['veri'].get('baslik') == 'Deneme Turu' and pg.is_visible('#sayfa-turlar') and 'Deneme Turu' in pg.inner_text('#sayfa-turlar'), 'Yeni tur eklenince Tur Listesi\'ne dönülüyor ve yeni tur listede', errs)
    pg.evaluate("window.__DB.turlar = window.__DB.turlar.filter(function(x){ return x.baslik !== 'Deneme Turu'; })"); pg.evaluate("sekmeAc('turlar')"); pg.wait_for_timeout(300)
    n_tur = len(VERI['turlar'])
    kontrol(pg.locator('#sayfa-turlar .tur-item').count() == n_tur, 'Tur listesi tüm turları gösteriyor', f"({pg.locator('#sayfa-turlar .tur-item').count()}/{n_tur})")
    kontrol(pg.locator('#sayfa-turlar .tur-item').first.get_by_role('button', name='Sil').count() == 0, 'Tur listesi sade: silme kartta değil')

    # Düzenle -> Kaydet mevcut alanları koruyor
    hedef = VERI['turlar'][1]
    pg.evaluate("window.__islem = []")
    pg.evaluate(f"turDuzenle('{hedef['id']}')"); pg.wait_for_timeout(400)
    kontrol(pg.locator('#turSilBtn').count() == 1, 'Tur düzenleme ekranında "Turu sil" düğmesi var (listede değil)')
    pg.fill('#e_sure', '13 GECE 14 GÜN (test)'); pg.evaluate(f"turKaydet('{hedef['id']}')"); pg.wait_for_timeout(400)
    isl = pg.evaluate('window.__islem')
    g = [i for i in isl if i['tur'] == 'update']
    kontrol(len(g) == 1 and g[0]['veri']['sure'] == '13 GECE 14 GÜN (test)' and g[0]['veri']['baslik'] == hedef['baslik'] and g[0]['veri']['otel'] == hedef['otel'],
            'Düzenle → Kaydet doğru turu günceller, diğer alanları korur', errs)

    # Kopyala (yeni özellik; varsa test edilir)
    if pg.evaluate("typeof turKopyala") == 'function':
        pg.evaluate("sekmeAc('turlar')"); pg.wait_for_timeout(400)
        kaynak = next(t for t in VERI['turlar'] if t['program'])
        pg.evaluate("window.__islem = []"); errs.clear()
        pg.locator('#sayfa-turlar .tur-item', has_text=kaynak['id']).get_by_role('button', name=re.compile('Kopyala')).click(); pg.wait_for_timeout(600)
        isl = pg.evaluate('window.__islem'); ek = [i for i in isl if i['tur'] == 'insert']
        kopya = ek[0]['veri'] if ek else {}
        ayni = all(kopya.get(k) == kaynak.get(k) for k in ['kategori', 'otel', 'program', 'aciklama', 'fiyat_2', 'fiyat_3', 'fiyat_4', 'dahil', 'dahil_degil', 'para_birimi', 'sure', 'gorsel'])
        kontrol(len(ek) == 1 and kopya.get('id') != kaynak['id'] and kopya.get('aktif') is False and kopya.get('baslik', '').startswith('(KOPYA)') and ayni,
                'Kopyala: yeni kimlikle, pasif, "(KOPYA)" başlıklı ve tüm bilgileri taşıyan kayıt oluşturur', errs)
        kontrol(not [i for i in isl if i['tur'] in ('update', 'delete')], 'Kopyala: asıl tura dokunmaz')
        kontrol(pg.is_visible('#e_baslik') and pg.input_value('#e_baslik').startswith('(KOPYA)'), 'Kopyala: kopyanın düzenleme ekranı açılır')
        pg.fill('#e_baslik', 'Yeni Ay Umresi'); pg.fill('#e_tarih', '2027-03-01'); pg.select_option('#e_aktif', 'true')
        pg.evaluate("window.__islem = []"); pg.evaluate(f"turKaydet('{kopya.get('id')}')"); pg.wait_for_timeout(400)
        g = [i for i in pg.evaluate('window.__islem') if i['tur'] == 'update']
        kontrol(len(g) == 1 and g[0]['filtre'] == [['id', kopya.get('id')]] and g[0]['veri']['baslik'] == 'Yeni Ay Umresi' and g[0]['veri']['aktif'] is True,
                'Kopyalanan tur düzenlenip kaydedilebiliyor (asıl tur değil, kopya güncelleniyor)', errs)
    else:
        print('· Kopyala özelliği yok, atlandı')

    # ── Kafileler (yolcu uygulaması) ──
    pg.evaluate("sekmeAc('kafile')"); pg.wait_for_timeout(400)
    pg.evaluate("window.__DB.kullanici_rolleri.push({ user_id: 'r-1', rol: 'rehber', ad: 'Rehber Bir', kullanici_adi: 'rehber1' })")
    pg.evaluate("window.__islem = []"); errs.clear()
    pg.get_by_role('button', name=re.compile('Yeni Grup')).click(); pg.wait_for_timeout(300)
    kontrol(pg.locator('.k_rehber').count() == 1 and not pg.is_checked('.k_rehber'), 'Grup formu: rehber hesapları işaretlenebilir listede')
    pg.check('.k_rehber')
    kontrol(re.fullmatch(r'GRUP-[A-Z2-9]{5}', pg.input_value('#k_kod')) is not None, 'Grup: yeni formda otomatik kod üretiliyor (GRUP-…)', pg.input_value('#k_kod'))
    pg.get_by_role('button', name=re.compile('Kaydet')).click(); pg.wait_for_timeout(300)
    kontrol(not [i for i in pg.evaluate('window.__islem') if i['tur'] == 'insert'], 'Kafile: adı boşken kaydetmiyor')
    ek0 = pg.input_value('#k_kod')[-5:]; pg.fill('#k_ad', 'Kasım 2026 Umre Kafilesi')
    kontrol(pg.input_value('#k_kod') == 'KASIM-' + ek0, 'Grup: ad yazılınca kod adın ilk kelimesiyle güncelleniyor', pg.input_value('#k_kod'))
    pg.get_by_role('button', name='Yeni kod').click()
    kod = pg.input_value('#k_kod')
    pg.fill('#k_baslangic', '2026-11-10'); pg.fill('#k_bitis', '2026-11-23')
    pg.fill('#k_rehber_ad', "Ali O'Hoca"); pg.fill('#k_rehber_tel', '0533 000 00 00')
    pg.locator('.o_ad').first.fill('Test Otel Mekke'); pg.locator('.o_giris').first.fill('2026-11-10'); pg.locator('.o_cikis').first.fill('2026-11-15')
    pg.locator('.o_konum').first.fill('https://maps.app.goo.gl/IYI123')
    kontrol(pg.inner_text('.otel-blok .o_gece') == '5 gece', 'Grup: otel giriş-çıkışından gece sayısı gösteriliyor')
    pg.get_by_role('button', name=re.compile('Otel ekle')).click()
    kontrol(pg.locator('#k_oteller .otel-blok').count() == 3, 'Grup: "Otel ekle" ile üçüncü otel eklenebiliyor (kültür turları için)')
    pg.fill('#k_inis_sehri', 'Cidde'); pg.fill('#k_donus_sehri', 'Medine'); pg.fill('#k_yorum_link', 'https://g.page/r/ABC/review')
    pg.select_option('#k_tur_turu', 'kultur'); pg.fill('#k_acil_tel', '112'); pg.select_option('#k_yarisma_konusu', 'balkan')
    satir = pg.locator('#k_program .prog-satir').first
    satir.locator('.p_tarih').fill('2026-11-11'); satir.locator('.p_saat').fill('14:30'); satir.locator('.p_baslik').fill('Mekke ziyaretleri'); satir.locator('.p_yer').fill('Otel lobisi')
    pg.get_by_role('button', name=re.compile('Satır ekle')).click()
    satir = pg.locator('#k_program .prog-satir').nth(1)
    satir.locator('.p_saat').fill('09:00'); satir.locator('.p_baslik').fill('Kahvaltı')
    pg.get_by_role('button', name=re.compile('Satır ekle')).click()  # boş satır kaydedilmemeli
    pg.get_by_role('button', name=re.compile('Kaydet')).click(); pg.wait_for_timeout(500)
    ek = [i for i in pg.evaluate('window.__islem') if i['tur'] == 'insert' and i['tablo'] == 'kafileler']
    v = ek[0]['veri'] if ek else {}
    kontrol(len(ek) == 1 and v.get('kod') == kod and v.get('aktif') is True and len(v.get('oteller', [])) == 1
            and [p['baslik'] for p in v.get('program', [])] == ['Kahvaltı', 'Mekke ziyaretleri'] and v.get('rehber_ad') == "Ali O'Hoca" and v.get('tur_turu') == 'kultur' and v.get('acil_tel') == '112' and v.get('yarisma_konusu') == 'balkan'
            and v.get('inis_sehri') == 'Cidde' and v.get('yorum_link') == 'https://g.page/r/ABC/review' and v.get('donus_sehri') == 'Medine' and v['oteller'][0].get('giris') == '2026-11-10' and v['oteller'][0].get('cikis') == '2026-11-15' and (v['oteller'][0].get('lat'), v['oteller'][0].get('lng')) == (21.4174, 39.8295),
            'Kafile: yeni kafile kaydediliyor (boş satır/otel atlanıyor, program tarih+saate göre sıralı)', errs)
    rk = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'kafile_rehberleri' and i['tur'] == 'insert']
    kontrol(len(rk) == 1 and rk[0]['veri'] == [{'kafile_id': v.get('id'), 'user_id': 'r-1'}] and v.get('id') and 'Rehber: Rehber Bir' in pg.inner_text('.kafile-item .grup-rehber'),
            'Grup formu: işaretlenen rehber yeni gruba atanıyor ve listede adı görünüyor', str(rk)[:120])
    kontrol(pg.locator('.kafile-item').count() == 1 and kod in pg.inner_text('#sayfa-kafile') and pg.inner_text('.kafile-item .abone-sayisi') == '0', 'Kafile: listede görünüyor (bildirim açık telefon sayısıyla)')
    href = pg.locator('.kafile-item a', has_text='Misafirlere linki gönder').get_attribute('href') or ''
    from urllib.parse import unquote
    _m = unquote(href.split('text=', 1)[-1])
    kontrol('kafile%2F%23' + kod in href and 'Ana ekrana ekle' in _m and 'internet varken bir kez açın' in _m and 'kurabilirsiniz' not in _m,
            'Kafile: "Misafirlere linki gönder" mesajı kodlu adresi, ana ekrana ekleme ve "yola çıkmadan internet varken açın" notunu içeriyor')
    pg.evaluate("window.__islem = []")
    pg.locator('.kafile-item').get_by_role('button', name='Düzenle').click(); pg.wait_for_timeout(300)
    kontrol(pg.locator('#k_program .prog-satir').count() == 2 and pg.input_value('#k_rehber_ad') == "Ali O'Hoca" and pg.input_value('#k_tur_turu') == 'kultur' and pg.input_value('#k_acil_tel') == '112', 'Kafile: düzenleme formu kayıtlı bilgilerle açılıyor')
    kontrol(pg.is_checked('.k_rehber'), 'Grup formu: düzenlerken atanmış rehber işaretli geliyor')
    kontrol(pg.input_value('#k_yarisma_konusu') == 'balkan', 'Grup formu: kayıtlı yarışma konusu düzenlerken seçili geliyor')
    pg.select_option('#k_yarisma_konusu', ''); pg.get_by_role('button', name=re.compile('Kaydet')).click()
    try: pg.wait_for_function("document.body.innerText.includes('yarışma soruları görünmez')", timeout=10000); _uyari = True  # tam test yükündeyken yavaş olabiliyor
    except Exception: _uyari = False
    kontrol(_uyari, 'Grup formu: kültür turunda yarışma konusu seçilmezse kayıttan sonra uyarı çıkıyor')
    pg.evaluate("window.__islem = []"); pg.locator('.kafile-item').get_by_role('button', name='Düzenle').click(); pg.wait_for_timeout(300)
    kontrol('haritada işaretli' in pg.inner_text('.otel-blok .o_konum_durum') and "Harem'e kuş uçuşu ~650 m" in pg.inner_text('.otel-blok .o_konum_durum'),
            'Otel konumu: Google bağlantısından enlem/boylam bulunup kaydediliyor; formda Harem uzaklığıyla gösteriliyor', pg.inner_text('.otel-blok .o_konum_durum'))
    pg.uncheck('.k_rehber')
    pg.evaluate("window.__fn = []")
    pg.fill('#k_ad', 'Kasım 2026 Umre Kafilesi (güncel)'); pg.get_by_role('button', name=re.compile('Kaydet')).click(); pg.wait_for_timeout(400)
    gu = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'kafileler' and i['tur'] == 'update']
    kontrol(gu and gu[-1]['veri']['oteller'][0].get('lat') == 21.4174 and not [f for f in pg.evaluate('window.__fn') if f['govde'].get('islem') == 'link'],
            'Otel konumu: bağlantı değişmediyse koordinat korunuyor, tekrar sorgulanmıyor')
    rs = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'kafile_rehberleri' and i['tur'] == 'delete']
    kontrol(len(rs) == 1 and ['user_id', 'r-1'] in rs[0]['filtre'] and 'rehber hesabı atanmadı' in pg.inner_text('.kafile-item .grup-rehber'), 'Grup formu: işaret kaldırılınca rehber gruptan çıkarılıyor')
    # konum bağlantısından yer bulunamazsa uyarı; elle koordinat yazılabiliyor
    pg.locator('.kafile-item').get_by_role('button', name='Düzenle').click(); pg.wait_for_timeout(300)
    pg.locator('.o_konum').first.fill('https://maps.app.goo.gl/KOTU'); pg.evaluate("window.__islem = []")
    pg.get_by_role('button', name=re.compile('Kaydet')).click()
    # uyarı bir süre sonra kaybolan bildirimde çıkıyor: görünürlüğe değil metnine bakılır (yavaş makinede kaybolmuş olabilir)
    try: pg.wait_for_function("window.__islem.some(i => i.tablo === 'kafileler' && i.tur === 'update') && (document.getElementById('toast').textContent || '').includes('yer bulunamadı')", timeout=8000)
    except Exception: pass  # zaman aşımında aşağıdaki kontrol hatayı gösterir
    gu = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'kafileler' and i['tur'] == 'update']
    kontrol(gu and 'lat' not in gu[-1]['veri']['oteller'][0] and 'yer bulunamadı' in (pg.text_content('#toast') or ''), 'Otel konumu: bağlantıdan yer bulunamazsa grup yine kaydediliyor, uyarı çıkıyor', [str(gu)[:300], pg.inner_text('#toast') if pg.locator('#toast').count() else ''])
    pg.locator('.kafile-item').get_by_role('button', name='Düzenle').click(); pg.wait_for_timeout(300)
    pg.locator('.o_konum').first.fill('21.4189, 39.8262'); pg.evaluate("window.__islem = []; window.__fn = []")
    pg.get_by_role('button', name=re.compile('Kaydet')).click(); pg.wait_for_timeout(400)
    gu = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'kafileler' and i['tur'] == 'update']
    kontrol(gu and (gu[-1]['veri']['oteller'][0].get('lat'), gu[-1]['veri']['oteller'][0].get('lng')) == (21.4189, 39.8262) and not pg.evaluate('window.__fn'), 'Otel konumu: koordinat elle yazılabiliyor')
    # Ortak otel listesi: başka gruplardaki ve finans modülündeki oteller grup formunda seçilebiliyor; seçince bilgiler doluyor
    pg.evaluate("""window.__eskiFY = FINANS_YETKI; FINANS_YETKI = true;
      window.__DB.kafileler.push({ id: 'kf-otel', kod: 'ESKI-OTEL', ad: 'Eski grup', aktif: false, olusturma: '2025-01-01', oteller: [{ sehir: 'Medine', ad: 'Test Medine Oteli', adres: 'Medine Cad. 5', adres_ar: 'عنوان', tel: '+966 2', konum: '24.4700, 39.6100', lat: 24.47, lng: 39.61 }], program: [] });
      window.__DB.finans_belge = [{ id: 3, ekOteller: [{ id: 'fotel-1', ad: 'Finans Taif Oteli', sehir: 'Taif', adres: 'Taif yolu', telefon: '+966 3', harita: '', durum: 'aktif' }, { id: 'fotel-2', ad: 'Iptal Oteli', sehir: 'Taif', durum: 'iptal' }] }];
      kafileDuzenle(window.__DB.kafileler[0].id)"""); pg.wait_for_timeout(700)
    sec = pg.evaluate("[...document.querySelectorAll('#otelHavuzu option')].map(o => o.value)")
    kontrol('Test Medine Oteli' in sec and 'Finans Taif Oteli' in sec and 'Iptal Oteli' not in sec and pg.get_attribute('.otel-blok .o_ad', 'list') == 'otelHavuzu',
            'Ortak otel listesi: grup formunda diğer grupların ve finans modülünün otelleri seçilebiliyor (iptal edilen yok)', sec)
    b2 = pg.locator('.otel-blok').nth(1)
    b2.locator('.o_ad').fill(''); b2.locator('.o_adres').fill(''); b2.locator('.o_tel').fill(''); b2.locator('.o_konum').fill('')
    b2.locator('.o_ad').fill('test medine oteli')
    kontrol(b2.locator('.o_adres').input_value() == 'Medine Cad. 5' and b2.locator('.o_tel').input_value() == '+966 2' and b2.locator('.o_konum').input_value() == '24.4700, 39.6100'
            and 'haritada işaretli' in b2.locator('.o_konum_durum').inner_text(), 'Ortak otel listesi: otel seçilince adres, telefon ve konum doluyor (büyük/küçük harf fark etmez)',
            [b2.locator('.o_adres').input_value(), b2.locator('.o_konum_durum').inner_text()])
    pg.evaluate("otelEkle()"); b3 = pg.locator('.otel-blok').last
    b3.locator('.o_adres').fill('Elle yazılan adres'); b3.locator('.o_ad').fill('Finans Taif Oteli')
    oku_ = pg.evaluate("kafileFormOku().oteller")
    kontrol(b3.locator('.o_adres').input_value() == 'Elle yazılan adres' and b3.locator('.o_tel').input_value() == '+966 3' and b3.locator('.o_sehir').input_value() == 'Taif'
            and oku_[1].get('lat') == 24.47 and oku_[1].get('lng') == 39.61,
            'Ortak otel listesi: elle yazılan bilgi ezilmiyor; finans otelinin bilgileri ve seçilen otelin koordinatı kayda geçiyor', oku_)
    pg.evaluate("window.__DB.kafileler = window.__DB.kafileler.filter(k => k.id !== 'kf-otel'); delete window.__DB.finans_belge; FINANS_YETKI = window.__eskiFY; renderKafileler()"); pg.wait_for_timeout(500)
    pg.evaluate("window.__DB.kullanici_rolleri = window.__DB.kullanici_rolleri.filter(function(x){ return x.user_id !== 'r-1'; })")
    g = [i for i in pg.evaluate('window.__islem') if i['tur'] == 'update']
    kontrol(len(g) == 1 and g[0]['tablo'] == 'kafileler' and g[0]['veri']['ad'].endswith('(güncel)') and len(g[0]['veri']['program']) == 2, 'Kafile: düzenle → kaydet doğru kafileyi güncelliyor', errs)
    pg.evaluate("window.__islem = []")
    pg.locator('.kafile-item').get_by_role('button', name=re.compile('Duyurular')).click(); pg.wait_for_timeout(400)
    pg.get_by_role('button', name=re.compile('Yayınla')).click(); pg.wait_for_timeout(300)
    kontrol(not pg.evaluate('window.__islem'), 'Kafile duyurusu: metin boşken yayınlanmıyor')
    pg.fill('#kd_baslik', 'Medine\'ye hareket'); pg.fill('#kd_metin', 'Yarın 08:00\'de hareket.'); pg.check('#kd_onemli')
    pg.get_by_role('button', name=re.compile('Yayınla')).click(); pg.wait_for_timeout(500)
    ek = [i for i in pg.evaluate('window.__islem') if i['tur'] == 'insert' and i['tablo'] == 'kafile_duyurular']
    kontrol(len(ek) == 1 and ek[0]['veri']['onemli'] is True and ek[0]['veri']['bildirim'] is True and ek[0]['veri']['kafile_id'] is not None and pg.locator('.kafile-duyuru').count() == 1
            and 'gönderiliyor' in pg.inner_text('.kafile-duyuru .bildirim-sonuc'),
            'Kafile duyurusu: yayınlanıyor ve listede görünüyor', errs)
    pg.evaluate("window.__islem = []")
    pg.fill('#kd_metin', 'Sadece bilgi, bildirimsiz.'); pg.uncheck('#kd_bildirim'); pg.get_by_role('button', name=re.compile('Yayınla')).click(); pg.wait_for_timeout(500)
    ek = [i for i in pg.evaluate('window.__islem') if i['tur'] == 'insert' and i['tablo'] == 'kafile_duyurular']
    kontrol(len(ek) == 1 and ek[0]['veri']['bildirim'] is False and 'gönderilmedi' in pg.inner_text('#sayfa-kafile'), 'Kafile duyurusu: "bildirim gönder" kapatılabiliyor')
    pg.evaluate("window.__islem = []")
    pg.locator('.kafile-duyuru', has_text='bildirimsiz').get_by_role('button', name='Sil').click(); pg.wait_for_timeout(400)
    pg.evaluate("window.__islem = []")
    pg.locator('.kafile-duyuru').get_by_role('button', name='Sil').click(); pg.wait_for_timeout(400)
    s_ = [i for i in pg.evaluate('window.__islem') if i['tur'] == 'delete']
    kontrol(len(s_) == 1 and s_[0]['tablo'] == 'kafile_duyurular' and pg.locator('.kafile-duyuru').count() == 0, 'Kafile duyurusu: siliniyor', errs)
    # ── Toplanma çağrısı (Duyurular sayfasında) ──
    pg.evaluate("window.__rpc = []")
    kontrol(pg.is_visible('#toplanmaKart') and pg.locator('.tp-otel').count() >= 1, 'Toplanma çağrısı: Duyurular sayfasında, otel kısayollarıyla')
    pg.click('#toplanmaKart button:has-text("Toplanma çağrısını gönder")'); pg.wait_for_timeout(200)
    kontrol(not [r for r in pg.evaluate('window.__rpc') if r['ad'] == 'toplanma_cagir'], 'Toplanma çağrısı: saat/yer boşken gönderilmiyor')
    pg.select_option('#tp_gun', '1'); pg.fill('#tp_saat', '15:30'); pg.locator('.tp-otel').first.click(); pg.fill('#tp_not', 'İhram <b>giyin</b>')
    yer_ = pg.input_value('#tp_yer'); kon_ = pg.input_value('#tp_konum')
    pg.click('#toplanmaKart button:has-text("Toplanma çağrısını gönder")'); pg.wait_for_timeout(500)
    tr_ = [r for r in pg.evaluate('window.__rpc') if r['ad'] == 'toplanma_cagir']
    a_ = tr_[0]['args'] if tr_ else {}
    kontrol(len(tr_) == 1 and yer_.endswith(' lobisi') and kon_ == '0' and a_.get('p_yer') == yer_ and a_.get('p_saat', '').endswith('T15:30:00+03:00')
            and a_.get('p_lat') == 21.4189 and a_.get('p_lng') == 39.8262 and a_.get('p_aciklama') == 'İhram <b>giyin</b>',
            'Toplanma çağrısı: yarın 15:30, otel lobisi ve otelin konumuyla sunucuya gidiyor', a_)
    pg.evaluate("""window.__rpc = []; window.__DB.toplanma_cagrilari = [{ id: 44, kafile_id: window.__DB.kafileler[0].id, saat: new Date(Date.now() + 3600000).toISOString(), yer: 'Lobi <i>x</i>', iptal: false, olusturma: new Date().toISOString() }]""")
    pg.get_by_role('button', name=re.compile('Gruplar')).first.click(); pg.wait_for_timeout(300)
    pg.locator('.kafile-item').first.get_by_role('button', name=re.compile('Duyurular')).click(); pg.wait_for_timeout(400)
    kontrol(pg.locator('.toplanma-aktif').count() == 1 and 'Lobi <i>x</i>' in pg.inner_text('.toplanma-aktif') and pg.locator('.toplanma-aktif i').count() == 0, 'Toplanma çağrısı: aktif çağrı üstte görünüyor (HTML düz yazı)')
    pg.locator('.toplanma-aktif').get_by_role('button', name='İptal').click(); pg.wait_for_timeout(400)
    ip_ = [r for r in pg.evaluate('window.__rpc') if r['ad'] == 'toplanma_iptal']
    kontrol(len(ip_) == 1 and ip_[0]['args'] == {'p_id': 44} and not errs, 'Toplanma çağrısı: iptal ediliyor', [ip_, errs])
    pg.get_by_role('button', name=re.compile('Gruplar')).first.click(); pg.wait_for_timeout(400)

    # ── Katılımcılar (oda listesi) ──
    pg.evaluate("window.__islem = []"); errs.clear()
    pg.locator('.kafile-item').get_by_role('button', name=re.compile('Katılımcılar')).click(); pg.wait_for_timeout(400)
    kontrol('Oda no – Mekke (Test Otel Mekke)'.upper() in pg.inner_text('#kt_kart').upper(), 'Katılımcılar: oda başlığında otel adı da yazıyor')
    kontrol(pg.locator('#kt_kart .kt_oda').count() == 1 and pg.get_attribute('#kt_kart .kt_oda', 'data-otel') == 'Mekke' and 'Henüz kimse' in pg.inner_text('#sayfa-kafile'),
            'Katılımcılar: sayfa açılıyor, kafilenin oteline göre oda alanı (Mekke) var', errs)
    pg.locator('#kt_kart').get_by_role('button', name=re.compile('Ekle')).click(); pg.wait_for_timeout(200)
    kontrol(not pg.evaluate('window.__islem'), 'Katılımcılar: ad boşken eklemiyor')
    pg.fill('#kt_ad', ' Ayşe   Kaya '); pg.fill('#kt_tel', '0533 444 55 66'); pg.fill('#kt_dogum', '1950-05-20'); pg.fill('#kt_kart .kt_oda', '512'); pg.select_option('#kt_kart .kt_tip', '3 kişilik'); kontrol(pg.input_value('#kt_kart .kt_giris') == '2026-11-10' and pg.input_value('#kt_kart .kt_cikis') == '2026-11-15' and pg.inner_text('#kt_kart .kt_gece') == '5 gece', 'Katılımcılar: giriş-çıkış grubun otel tarihleriyle dolu geliyor (5 gece)')
    pg.fill('#kt_kart .kt_giris', '2026-11-11')
    kontrol(pg.inner_text('#kt_kart .kt_gece') == '4 gece', 'Katılımcılar: kişiye özel giriş tarihiyle gece sayısı güncelleniyor (4 gece)')
    pg.check('#kt_izin')
    pg.locator('#kt_kart').get_by_role('button', name=re.compile('Ekle')).click(); pg.wait_for_timeout(500)
    isl = pg.evaluate('window.__islem'); mi = [i for i in isl if i['tablo'] == 'musteriler' and i['tur'] == 'insert']; ki = [i for i in isl if i['tablo'] == 'kafile_katilimcilar' and i['tur'] == 'insert']
    mv = mi[0]['veri'] if mi else {}
    kontrol(len(mi) == 1 and mv.get('ad') == 'Ayşe Kaya' and mv.get('dogum_tarihi') == '1950-05-20' and mv.get('ileti_izni') is True and len(ki) == 1 and ki[0]['veri']['odalar'] == {'Mekke': {'no': '512', 'tip': '3 kişilik', 'giris': '2026-11-11'}}
            and ki[0]['veri']['musteri_id'] == mv.get('id') and pg.locator('.katilimci-satir').count() == 1, 'Katılımcılar: kişi elle ekleniyor (müşteri + oda no, tipi, giriş-çıkış; izin tarihiyle)', errs)
    pg.evaluate("window.__islem = []")
    pg.locator('summary', has_text='Excel').click()
    pg.fill('#kt_yapistir', "Ad Soyad\tTelefon\tDoğum tarihi\tOda\tOda tipi\nMehmet Kaya\t0532 111 22 33\t12.03.1955\t512\t3\nAyşe Kaya\t0533 444 55 66\t\t512\nHasan <b>Ç</b>\t\t31.02.1950\t514\t2 kişilik\n\n")
    pg.get_by_role('button', name=re.compile('Önizle')).click(); pg.wait_for_timeout(200)
    o = pg.inner_text('#kt_onizleme')
    kontrol(pg.locator('.onizleme-tablo tbody tr').count() == 3 and 'Zaten listede' in o and 'tarihi okunamadı' in o and '12.03.1955' in o and '2 kişiyi ekle' in o,
            'Excel yapıştırma: başlık atlanıyor, tarih okunuyor, listede olan ve hatalı tarih işaretleniyor', o.replace('\n', ' | ')[:160])
    pg.get_by_role('button', name=re.compile('kişiyi ekle')).click(); pg.wait_for_timeout(500)
    isl = pg.evaluate('window.__islem'); mi = [i for i in isl if i['tablo'] == 'musteriler' and i['tur'] == 'insert']; ki = [i for i in isl if i['tablo'] == 'kafile_katilimcilar' and i['tur'] == 'insert']
    kontrol(len(mi) == 1 and len(mi[0]['veri']) == 2 and {m['ad'] for m in mi[0]['veri']} == {'Mehmet Kaya', 'Hasan <b>Ç</b>'} and len(ki) == 1 and len(ki[0]['veri']) == 2
            and next(m for m in mi[0]['veri'] if m['ad'] == 'Mehmet Kaya')['dogum_tarihi'] == '1955-03-12' and pg.locator('.katilimci-satir').count() == 3,
            'Excel yapıştırma: 2 yeni kişi tek seferde ekleniyor', errs)
    kontrol(pg.locator('.katilimci-tablo b b').count() == 0 and '<b>Ç</b>' in pg.inner_text('.katilimci-tablo'), 'Güvenlik: isimdeki HTML düz yazı gösteriliyor')
    pg.click('#ktKapatBtn'); pg.wait_for_timeout(200)
    kontrol(pg.locator('#kt_kart').count() == 0 and pg.locator('#kisiEkleBtn').count() == 1, 'Katılımcılar: "Kapat" ile kişi ekleme alanları gizleniyor, yerine "Kişi ekle" butonu')
    pg.evaluate("renderKafileler()"); pg.wait_for_timeout(300)
    pg.locator('.kafile-item').get_by_role('button', name=re.compile('Katılımcılar')).click(); pg.wait_for_timeout(400)
    kontrol(pg.locator('#kt_kart').count() == 0 and pg.locator('.katilimci-satir').count() == 3, 'Katılımcılar: liste doluyken sayfa ekleme alanları kapalı açılıyor')
    pg.click('#kisiEkleBtn'); pg.wait_for_timeout(200)
    kontrol(pg.is_visible('#kt_ad') and pg.locator('#kisiEkleBtn').count() == 0, 'Katılımcılar: "Kişi ekle" ile alanlar açılıyor')
    kontrol(pg.get_by_role('button', name=re.compile('Oda listesini kopyala')).count() == 0, 'Katılımcılar: ayrı "kopyala" butonu yok, tek "Listeyi paylaş" var')
    pg.evaluate("navigator.share = undefined")
    pg.get_by_role('button', name=re.compile('Listeyi paylaş')).click(); pg.wait_for_timeout(200)
    t = pg.evaluate('window.__sonKopya') or ''
    kontrol( '🏨 *Mekke – Test Otel Mekke* (10.11–15.11, 5 gece)' in t and 'Oda 512 (3 kişilik)\n   • Ayşe Kaya [11.11–15.11, 4 gece]\n   • Mehmet Kaya' in t and 'Oda 514 (2 kişilik)\n   • Hasan <b>Ç</b>' in t, 'Oda listesi: odaya göre gruplu, her isim ayrı satırda', t.replace('\n', ' | ')[:160])
    pg.evaluate("window.__islem = []")
    pg.locator('.katilimci-satir', has_text='Mehmet').get_by_role('button', name='Düzenle').click(); pg.wait_for_timeout(200)
    kontrol(pg.input_value('#kt_ad') == 'Mehmet Kaya' and pg.input_value('#kt_kart .kt_oda') == '512', 'Katılımcılar: düzenleme formu kayıtlı bilgilerle açılıyor')
    pg.fill('#kt_kart .kt_oda', '516'); pg.locator('#kt_kart').get_by_role('button', name=re.compile('Kaydet')).click(); pg.wait_for_timeout(500)
    g = [i for i in pg.evaluate('window.__islem') if i['tur'] == 'update' and i['tablo'] == 'kafile_katilimcilar']
    kontrol(len(g) == 1 and g[0]['veri'] == {'odalar': {'Mekke': {'no': '516', 'tip': '3 kişilik'}}, 'veli_id': None} and '516' in pg.inner_text('.katilimci-tablo'), 'Katılımcılar: oda numarası değiştiriliyor', errs)
    # Oda doluluğu: 3 kişilik 512'de 2 kişi var; 3 kişilik odaya 4. kişi → uyarı ve onay
    kontrol(pg.locator('.oda-uyarilari').count() == 0, 'Oda doluluğu: kapasite aşılmamışken uyarı yok')
    pg.evaluate("window.__islem = []; window.confirm = function(m){ window.__onay = m; return false; }")
    pg.fill('#kt_ad', 'Ali Veli'); pg.fill('#kt_kart .kt_oda', '512'); pg.select_option('#kt_kart .kt_tip', '3 kişilik')
    pg.locator('#kt_kart').get_by_role('button', name=re.compile('Ekle')).click(); pg.wait_for_timeout(300)
    pg.fill('#kt_ad', 'Bora Ak'); pg.fill('#kt_kart .kt_oda', '512'); pg.select_option('#kt_kart .kt_tip', '3 kişilik')
    pg.locator('#kt_kart').get_by_role('button', name=re.compile('Ekle')).click(); pg.wait_for_timeout(300)
    kontrol(pg.evaluate('window.__onay') is None and pg.locator('.katilimci-satir').count() == 5, 'Oda doluluğu: 3 kişilik odaya 3. kişi uyarısız ekleniyor')
    pg.fill('#kt_ad', 'Zehra Can'); pg.fill('#kt_kart .kt_oda', '512'); pg.select_option('#kt_kart .kt_tip', '3 kişilik')
    pg.evaluate("window.__islem = []; window.__onay = null")
    pg.locator('#kt_kart').get_by_role('button', name=re.compile('Ekle')).click(); pg.wait_for_timeout(300)
    onay = pg.evaluate('window.__onay') or ''
    kontrol('Oda 512' in onay and '4 kişi' in onay and not [i for i in pg.evaluate('window.__islem') if i['tur'] == 'insert'], 'Oda doluluğu: 3 kişilik odaya 4. kişi eklenirken uyarı çıkıyor, "Hayır" denirse eklenmiyor', onay[:120])
    pg.evaluate("window.confirm = function(){ return true; }")
    pg.locator('#kt_kart').get_by_role('button', name=re.compile('Ekle')).click(); pg.wait_for_timeout(500)
    kontrol(len([i for i in pg.evaluate('window.__islem') if i['tablo'] == 'kafile_katilimcilar' and i['tur'] == 'insert']) == 1 and '4 kişi' in pg.inner_text('.oda-uyarilari') and pg.locator('td.oda-dolu').count() == 4,
            'Oda doluluğu: onaylanırsa ekleniyor; listede uyarı kutusu ve dolu oda kırmızı', errs)
    pg.locator('summary', has_text='Excel').click()
    pg.fill('#kt_yapistir', "Can Er\t\t\t514\t2"); pg.get_by_role('button', name=re.compile('Önizle')).click(); pg.wait_for_timeout(200)
    kontrol('Oda 514 dolu' not in pg.inner_text('#kt_onizleme'), 'Oda doluluğu: Excel önizlemesinde boş yer varsa uyarı yok')
    pg.fill('#kt_yapistir', "Can Er\t\t\t514\t2\nNur Er\t\t\t514\t2"); pg.get_by_role('button', name=re.compile('Önizle')).click(); pg.wait_for_timeout(200)
    kontrol(pg.locator('#kt_onizleme .oda-uyari').count() == 2 and 'Oda 514 dolu: 3 kişi' in pg.inner_text('#kt_onizleme'), 'Oda doluluğu: Excel önizlemesinde 2 kişilik odaya 3. kişi uyarısı')
    pg.fill('#kt_yapistir', ''); pg.get_by_role('button', name=re.compile('Önizle')).click(); pg.wait_for_timeout(100)
    for ad in ['Zehra Can', 'Ali Veli', 'Bora Ak']:
        pg.locator('.katilimci-satir', has_text=ad).get_by_role('button', name='Çıkar').click(); pg.wait_for_timeout(400)
    pg.evaluate("window.__islem = []")
    pg.locator('.katilimci-satir', has_text='Hasan').get_by_role('button', name='Çıkar').click(); pg.wait_for_timeout(500)
    s_ = [i for i in pg.evaluate('window.__islem') if i['tur'] == 'delete']
    kontrol(len(s_) == 1 and s_[0]['tablo'] == 'kafile_katilimcilar' and pg.locator('.katilimci-satir').count() == 2, 'Katılımcılar: kafileden çıkarılıyor (müşteri kaydı kalıyor)', errs)
    pg.evaluate("sekmeAc('kafile')"); pg.wait_for_timeout(400)
    kontrol(pg.inner_text('.kafile-item .katilimci-sayisi') == '2', 'Kafile listesinde katılımcı sayısı görünüyor')

    # ── Müşteriler ──
    pg.evaluate("sekmeAc('musteri')"); pg.wait_for_timeout(400); errs.clear()
    kontrol(pg.locator('.musteri-satir').count() == 6 and 'Kasım 2026' in pg.inner_text('.musteri-satir:has-text("Ayşe")'), 'Müşteriler: kafileden çıkarılan dahil herkes, katıldığı turla listede', errs)
    pg.fill('#mu_ara', 'mehm'); pg.wait_for_timeout(200)
    kontrol(pg.locator('.musteri-satir').count() == 1, 'Müşteriler: isimle arama')
    pg.fill('#mu_ara', '4445566'); pg.wait_for_timeout(200)
    kontrol(pg.locator('.musteri-satir').count() == 1 and 'Ayşe' in pg.inner_text('.musteri-tablo'), 'Müşteriler: telefonla arama')
    pg.fill('#mu_ara', ''); pg.select_option('#mu_sira', 'dogum'); pg.wait_for_timeout(200)
    kontrol(pg.locator('.musteri-satir').count() == 6 and not errs, 'Müşteriler: yaklaşan doğum gününe göre sıralama', errs)
    pg.evaluate("window.__islem = []")
    pg.locator('.musteri-satir', has_text='Mehmet').get_by_role('button', name='Düzenle').click(); pg.wait_for_timeout(200)
    pg.check('#mu_izin'); pg.get_by_role('button', name=re.compile('Kaydet')).click(); pg.wait_for_timeout(400)
    g = [i for i in pg.evaluate('window.__islem') if i['tur'] == 'update' and i['tablo'] == 'musteriler']
    kontrol(len(g) == 1 and g[0]['veri']['ileti_izni'] is True and g[0]['veri']['ileti_izni_tarih'], 'Müşteriler: izin işaretlenince tarihiyle kaydediliyor', errs)
    pg.evaluate("window.__islem = []")
    pg.locator('.musteri-satir', has_text='Hasan').get_by_role('button', name='Düzenle').click(); pg.wait_for_timeout(200)
    pg.get_by_role('button', name=re.compile('tamamen sil')).click(); pg.wait_for_timeout(400)
    s_ = [i for i in pg.evaluate('window.__islem') if i['tur'] == 'delete']
    kontrol(len(s_) == 1 and s_[0]['tablo'] == 'musteriler' and pg.locator('.musteri-satir').count() == 5, 'Müşteriler: tamamen silinebiliyor', errs)

    # ── Rehber hesapları (admin) ──
    pg.evaluate("sekmeAc('rehber')"); pg.wait_for_timeout(400); errs.clear(); pg.evaluate("window.__fn = []; window.__islem = []")
    pg.fill('#rh_ad', 'Ali Yılmaz'); pg.fill('#rh_ka', 'Ali Yılmaz'); pg.fill('#rh_sifre', 'gizli1234')
    pg.get_by_role('button', name=re.compile('Hesap aç')).click(); pg.wait_for_timeout(300)
    kontrol(not pg.evaluate('window.__fn'), 'Rehber hesabı: Türkçe karakterli/boşluklu kullanıcı adıyla açılmıyor')
    pg.fill('#rh_ka', 'Ali.Yilmaz'); pg.fill('#rh_sifre', 'kisa'); pg.get_by_role('button', name=re.compile('Hesap aç')).click(); pg.wait_for_timeout(300)
    kontrol(not pg.evaluate('window.__fn'), 'Rehber hesabı: kısa şifreyle açılmıyor')
    pg.fill('#rh_sifre', 'gizli1234'); pg.get_by_role('button', name=re.compile('Hesap aç')).click(); pg.wait_for_timeout(500)
    fn = pg.evaluate('window.__fn')
    kontrol(len(fn) == 1 and fn[0]['ad'] == 'rehber-hesap' and fn[0]['govde'] == {'islem': 'olustur', 'ad': 'Ali Yılmaz', 'kullanici_adi': 'ali.yilmaz', 'sifre': 'gizli1234'}
            and pg.locator('.rehber-item').count() == 1 and 'ali.yilmaz' in pg.inner_text('.rehber-item'), 'Rehber hesabı: açılıyor (kullanıcı adı küçük harfe çevriliyor) ve listede', errs)
    gm = pg.inner_text('.rehber-giris-kutu') if pg.locator('.rehber-giris-kutu').count() else ''
    wa = pg.get_attribute('.rehber-giris-wa', 'href') or ''
    kontrol('ismailcosarturizm.com.tr/admin.html' in gm and 'ali.yilmaz' in gm and 'gizli1234' in gm and wa.startswith('https://wa.me/?text=') and 'gizli1234' in wa,
            'Rehber hesabı: açılınca giriş adresi, kullanıcı adı ve şifre "WhatsApp ile gönder" kutusunda', gm[:120])
    pg.locator('.rehber-giris-kutu').get_by_role('button', name=re.compile('Kopyala')).click(); pg.wait_for_timeout(200)
    kontrol('Kullanıcı adı: ali.yilmaz' in (pg.evaluate('window.__sonKopya') or ''), 'Rehber hesabı: giriş bilgisi kopyalanabiliyor')
    wb = pg.get_attribute('.rehber-item .rehber-bilgi-wa', 'href') or ''
    kontrol('admin.html' in wb and 'ali.yilmaz' in wb and 'gizli1234' not in wb, 'Rehber hesabı: listede "Giriş adresini gönder" (şifresiz)')
    pg.locator('.rehber-giris-kutu').get_by_role('button', name='Kapat').click(); pg.wait_for_timeout(300)
    kontrol(pg.locator('.rehber-giris-kutu').count() == 0, 'Rehber hesabı: bilgi kutusu kapatılınca şifre ekrandan kalkıyor')
    kontrol(pg.locator('#rh_kart').count() == 0 and pg.locator('#yeniRehberBtn').count() == 1, 'Rehber hesabı: rehber varken "Yeni rehber hesabı" alanları kapalı, "Yeni rehber" butonu var')
    pg.click('#yeniRehberBtn'); pg.wait_for_timeout(300)
    kontrol(pg.is_visible('#rh_ad'), 'Rehber hesabı: "Yeni rehber" ile alanlar açılıyor')
    pg.locator('#rh_kart').get_by_role('button', name='Vazgeç').click(); pg.wait_for_timeout(300)
    kontrol(pg.locator('#rh_kart').count() == 0, 'Rehber hesabı: "Vazgeç" ile alanlar kapanıyor')
    rid = pg.get_attribute('.rehber-item', 'data-user')
    pg.locator('.rehber-item .rh_kafile').first.check(); pg.wait_for_timeout(300)
    ek = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'kafile_rehberleri' and i['tur'] == 'insert']
    kontrol(len(ek) == 1 and ek[0]['veri']['user_id'] == rid and ek[0]['veri']['kafile_id'], 'Rehber hesabı: kafile işaretlenince rehbere atanıyor')
    pg.evaluate("window.__islem = []"); pg.locator('.rehber-item .rh_kafile').first.uncheck(); pg.wait_for_timeout(300)
    sl = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'kafile_rehberleri' and i['tur'] == 'delete']
    kontrol(len(sl) == 1 and ['user_id', rid] in sl[0]['filtre'] and len(sl[0]['filtre']) == 2, 'Rehber hesabı: işaret kaldırılınca yalnızca o atama siliniyor')
    pg.evaluate("window.__fn = []"); pg.fill('.rehber-item .rh_yeni_sifre', 'yenisifre99'); pg.get_by_role('button', name='Şifreyi değiştir').click(); pg.wait_for_timeout(300)
    fn = pg.evaluate('window.__fn')
    kontrol(len(fn) == 1 and fn[0]['govde'] == {'islem': 'sifre', 'user_id': rid, 'sifre': 'yenisifre99'} and pg.input_value('.rehber-item .rh_yeni_sifre') == '' and 'yenisifre99' in pg.inner_text('.rehber-giris-kutu'), 'Rehber hesabı: şifre değiştiriliyor, yeni şifre gönderilmek üzere gösteriliyor')
    pg.evaluate("window.__fn = []"); pg.get_by_role('button', name='Hesabı sil').click(); pg.wait_for_timeout(400)
    fn = pg.evaluate('window.__fn')
    kontrol(len(fn) == 1 and fn[0]['govde'] == {'islem': 'sil', 'user_id': rid} and pg.locator('.rehber-item').count() == 0 and not errs, 'Rehber hesabı: siliniyor', errs)

    # ── Şehir rehberi ──
    pg.evaluate("""window.__DB.sehir_rehberi = [
      { id: 501, sehir: 'Saraybosna', diger_adlar: ['Sarajevo'], tur: 'gezi', ad: 'Sarı Tabya', aciklama: 'Manzara', harita: 'https://www.google.com/maps/search/?api=1&query=x', sira: 100, yayinda: false, lat: 43.85, lng: 18.43, konum_kaynak: 'otomatik' },
      { id: 502, sehir: 'Saraybosna', diger_adlar: ['Sarajevo'], tur: 'yemek', ad: '<b>Željo</b>', aciklama: '', harita: null, sira: 90, yayinda: false, lat: null, lng: null, konum_kaynak: 'bulunamadi' },
      { id: 503, sehir: 'Mostar', diger_adlar: [], tur: 'gezi', ad: 'Mostar Köprüsü', aciklama: '', harita: null, sira: 80, yayinda: true }];""")
    pg.evaluate("sekmeAc('sehir')"); pg.wait_for_timeout(400); errs.clear()
    kontrol(pg.input_value('#sr_sehir') == 'Mostar' and pg.locator('#sr_sehir option').count() == 2 and pg.locator('.mekan-item').count() == 1, 'Şehir rehberi (admin): şehirler listede, seçili şehrin mekanları görünüyor', errs)
    pg.select_option('#sr_sehir', 'Saraybosna'); pg.wait_for_timeout(200)
    kontrol(pg.locator('.mekan-item').count() == 2 and pg.locator('.mekan-item .badge-red').count() == 2 and '2 taslak' in pg.inner_text('#sr_sehir') and pg.locator('.mekan-item h4 b b').count() == 0,
            'Şehir rehberi (admin): taslaklar işaretli, isimdeki HTML düz yazı')
    pg.evaluate("window.__islem = []"); pg.locator('.mekan-item[data-id="501"]').get_by_role('button', name='Yayınla').click(); pg.wait_for_timeout(300)
    g = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'sehir_rehberi' and i['tur'] == 'update']
    kontrol(len(g) == 1 and g[0]['veri'] == {'yayinda': True} and g[0]['filtre'] == [['id', 501]] and pg.locator('.mekan-item[data-id="501"] .badge-green').count() == 1, 'Şehir rehberi (admin): tek mekan yayınlanıyor')
    pg.evaluate("window.__islem = []"); pg.get_by_role('button', name=re.compile('tümünü yayınla')).click(); pg.wait_for_timeout(300)
    g = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'sehir_rehberi' and i['tur'] == 'update']
    kontrol(len(g) == 1 and g[0]['filtre'] == [['sehir', 'Saraybosna']] and pg.locator('.mekan-item .badge-red').count() == 0, 'Şehir rehberi (admin): şehrin tümü tek tuşla yayınlanıyor')
    pg.evaluate("window.__islem = []"); pg.get_by_role('button', name=re.compile('Mekan ekle')).click(); pg.wait_for_timeout(200)
    kontrol(pg.input_value('#sr_f_sehir') == 'Saraybosna' and pg.input_value('#sr_f_diger') == 'Sarajevo', 'Şehir rehberi (admin): yeni mekan formu seçili şehirle açılıyor')
    pg.get_by_role('button', name=re.compile('Kaydet')).click(); pg.wait_for_timeout(200)
    kontrol(not pg.evaluate('window.__islem'), 'Şehir rehberi (admin): mekan adı boşken kaydetmiyor')
    pg.select_option('#sr_f_tur', 'yemek'); pg.fill('#sr_f_ad', 'Inat Kuća'); pg.fill('#sr_f_aciklama', 'Boşnak yemekleri'); pg.fill('#sr_f_harita', 'javascript:alert(1)')
    pg.get_by_role('button', name=re.compile('Kaydet')).click(); pg.wait_for_timeout(200)
    kontrol(not pg.evaluate('window.__islem'), 'Şehir rehberi (admin): https olmayan harita bağlantısı kabul edilmiyor')
    pg.fill('#sr_f_harita', ''); pg.get_by_role('button', name=re.compile('Kaydet')).click(); pg.wait_for_timeout(400)
    ek = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'sehir_rehberi' and i['tur'] == 'insert']
    v = ek[0]['veri'] if ek else {}
    kontrol(len(ek) == 1 and v.get('sehir') == 'Saraybosna' and v.get('tur') == 'yemek' and v.get('yayinda') is False and v.get('harita', '').startswith('https://www.google.com/maps/search/') and v.get('sira') < 90 and v.get('diger_adlar') == ['Sarajevo'],
            'Şehir rehberi (admin): yeni mekan taslak olarak, harita aramasıyla ve listenin sonuna ekleniyor', errs)
    # Konum (uygulama haritası): durum yazısı, elle koordinat, bağlantıdan bulma
    pg.evaluate("window.__islem = []; window.__fn = []; SR.sehir = 'Saraybosna'; sehirCiz()"); pg.wait_for_timeout(200)
    kontrol('Uygulama haritasında' in pg.inner_text('.mekan-item[data-id="501"] .sr-konum') and 'bulunamadı' in pg.inner_text('.mekan-item[data-id="502"] .sr-konum'),
            'Şehir rehberi (admin): mekanın haritada olup olmadığı listede yazıyor')
    pg.locator('.mekan-item[data-id="501"]').get_by_role('button', name='Düzenle').click(); pg.wait_for_timeout(200)
    kontrol(pg.input_value('#sr_f_konum') == '43.85, 18.43', 'Şehir rehberi (admin): düzenle formunda mevcut koordinat görünüyor')
    pg.get_by_role('button', name=re.compile('Kaydet')).click(); pg.wait_for_timeout(300)
    g = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'sehir_rehberi' and i['tur'] == 'update']
    kontrol(len(g) == 1 and 'lat' not in g[0]['veri'] and 'konum_kaynak' not in g[0]['veri'], 'Şehir rehberi (admin): koordinata dokunulmadıysa konum değişmiyor')
    pg.evaluate("window.__islem = []; SR.sehir = 'Saraybosna'; sehirCiz()"); pg.wait_for_timeout(200)
    pg.locator('.mekan-item[data-id="502"]').get_by_role('button', name='Düzenle').click(); pg.wait_for_timeout(200)
    pg.fill('#sr_f_konum', 'Saraybosna'); pg.get_by_role('button', name=re.compile('Kaydet')).click(); pg.wait_for_timeout(200)
    kontrol(not pg.evaluate('window.__islem'), 'Şehir rehberi (admin): geçersiz koordinat kaydedilmiyor')
    pg.fill('#sr_f_konum', '43.8597, 18.4313'); pg.get_by_role('button', name=re.compile('Kaydet')).click(); pg.wait_for_timeout(300)
    g = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'sehir_rehberi' and i['tur'] == 'update']
    kontrol(len(g) == 1 and g[0]['veri'].get('lat') == 43.8597 and g[0]['veri'].get('lng') == 18.4313 and g[0]['veri'].get('konum_kaynak') == 'elle', 'Şehir rehberi (admin): elle girilen koordinat kaydediliyor')
    pg.evaluate("window.__islem = []; SR.sehir = 'Saraybosna'; sehirCiz(); sehirMekanYeni()"); pg.wait_for_timeout(200)
    pg.fill('#sr_f_ad', 'Baščaršija'); pg.fill('#sr_f_harita', 'https://maps.app.goo.gl/IYI9'); pg.get_by_role('button', name=re.compile('Kaydet')).click(); pg.wait_for_timeout(400)
    ek = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'sehir_rehberi' and i['tur'] == 'insert']
    kontrol(len(ek) == 1 and ek[0]['veri'].get('lat') == 21.4174 and ek[0]['veri'].get('konum_kaynak') == 'otomatik', 'Şehir rehberi (admin): Google bağlantısından konum bulunuyor', errs)
    pg.evaluate("window.__islem = []; SR.sehir = 'Saraybosna'; sehirCiz(); sehirMekanYeni()"); pg.wait_for_timeout(200)
    pg.fill('#sr_f_ad', 'Vrelo Bosne'); pg.fill('#sr_f_harita', 'https://maps.app.goo.gl/KOTU'); pg.get_by_role('button', name=re.compile('Kaydet')).click(); pg.wait_for_timeout(400)
    ek = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'sehir_rehberi' and i['tur'] == 'insert']
    kontrol(len(ek) == 1 and 'lat' not in ek[0]['veri'] and 'bulunamadı' in pg.inner_text('#toast'), 'Şehir rehberi (admin): konum bulunamazsa yine kaydediyor ve uyarıyor', errs)
    # ── Dualar (admin) ──
    pg.evaluate("""window.__islem = []; window.__DB.dualar = [
      { id: 901, kategori: 'tavaf', baslik: 'Tavafa başlarken', arapca: 'بِسْمِ اللّٰهِ', okunus: 'Bismillah', anlam: 'Allah adıyla <b>x</b>', aciklama: null, tur_turleri: ['umre', 'hac'], sira: 10, yayinda: false },
      { id: 902, kategori: 'say', baslik: "Sa'y duası", arapca: null, okunus: 'Okunuş', anlam: null, aciklama: null, tur_turleri: ['umre'], sira: 10, yayinda: true }];
      sekmeAc('dua')"""); pg.wait_for_timeout(400); errs.clear()
    dt = pg.inner_text('#sayfa-dua')
    kontrol(pg.locator('.dua-item').count() == 2 and 'Tümü (2, 1 taslak)' in dt and pg.locator('.dua-item[data-id="901"] .badge-red').count() == 1 and 'Allah adıyla <b>x</b>' in dt and pg.locator('.dua-item b').count() == 0,
            'Dualar (admin): liste, taslak sayısı, HTML düz yazı', dt[:200])
    pg.get_by_role('button', name=re.compile(r"^Sa'y \(1\)")).click(); pg.wait_for_timeout(200)
    kontrol(pg.locator('.dua-item').count() == 1, 'Dualar (admin): bölüme göre süzülüyor')
    pg.get_by_role('button', name=re.compile('^Tümü')).click(); pg.wait_for_timeout(200)
    pg.evaluate("window.__islem = []"); pg.locator('.dua-item[data-id="901"]').get_by_role('button', name='Yayınla').click(); pg.wait_for_timeout(300)
    g = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'dualar' and i['tur'] == 'update']
    kontrol(len(g) == 1 and g[0]['veri'] == {'yayinda': True} and g[0]['filtre'] == [['id', 901]], 'Dualar (admin): tek dua yayınlanıyor')
    pg.click('button:has-text("➕ Dua ekle")'); pg.wait_for_timeout(200)
    pg.evaluate("window.__islem = []"); pg.fill('#du_baslik', 'Deneme duası'); pg.click('#dua_kart button:has-text("Kaydet")'); pg.wait_for_timeout(300)
    kontrol(not [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'dualar'], 'Dualar (admin): metin yokken kaydetmiyor')
    pg.fill('#du_anlam', 'Deneme anlamı'); pg.click('#dua_kart button:has-text("Kaydet")'); pg.wait_for_timeout(400)
    ek = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'dualar' and i['tur'] == 'insert']
    kontrol(len(ek) == 1 and ek[0]['veri'].get('yayinda') is False and ek[0]['veri'].get('kategori') == 'tavaf' and ek[0]['veri'].get('tur_turleri') == ['umre', 'hac'] and ek[0]['veri'].get('sira') == 20,
            'Dualar (admin): yeni dua taslak olarak, bölümün sonuna ekleniyor', ek)
    pg.get_by_role('button', name=re.compile('^Tümü')).click(); pg.wait_for_timeout(200)  # kayıttan sonra bölüm (Tavaf) seçili kalır
    pg.evaluate("window.__islem = []"); pg.locator('.dua-item[data-id="902"]').get_by_role('button', name='Sil').click(); pg.wait_for_timeout(300)
    kontrol(any(i['tablo'] == 'dualar' and i['tur'] == 'delete' for i in pg.evaluate('window.__islem')) and not errs, 'Dualar (admin): siliniyor', errs)
    # ── Bilgi Yarışması (admin) ──
    pg.evaluate("""window.__islem = []; window.__DB.bilgi_sorulari = [
      { id: 801, konu: 'umre', soru: 'Tavaf kaç şavttır?', siklar: ['3', '5', '7', '9'], dogru: 2, aciklama: 'Yedi tur.', sira: 10, yayinda: false },
      { id: 802, konu: 'umre', soru: 'Sa\\'y nerede yapılır? <b>x</b>', siklar: ['Safa-Merve', 'Mina'], dogru: 0, aciklama: null, sira: 20, yayinda: true },
      { id: 803, konu: 'balkan', soru: 'Mostar hangi nehirde?', siklar: ['Drina', 'Neretva', 'Vardar', 'Tuna'], dogru: 1, aciklama: null, sira: 10, yayinda: false }];
      window.__DB.yarisma_oyuncular = [{ kafile_id: 'k1', oyuncu: 'aaaaaaaaaa', ad: 'Ayşe' }]; sekmeAc('yarisma')"""); pg.wait_for_timeout(500)
    yt = pg.inner_text('#sayfa-yarisma')
    kontrol(pg.locator('.yr-soru').count() == 2 and 'Umre (1/2)' in yt and 'Balkan (0/1)' in yt and '<b>x</b>' in yt and pg.locator('.yr-soru[data-id="801"] b', has_text='C) 7 ✓').count() == 1,
            'Bilgi yarışması (admin): konuya göre sorular, yayında/toplam sayıları, doğru şık işaretli', yt[:300])
    pg.click('.yr-konu[data-konu="balkan"]'); pg.wait_for_timeout(200)
    kontrol(pg.locator('.yr-soru').count() == 1 and pg.locator('.yr-soru[data-id="803"]').count() == 1, 'Bilgi yarışması (admin): Balkan sekmesinde yalnız Balkan soruları')
    pg.click('#yrTopluYayin'); pg.wait_for_timeout(300)
    g = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'bilgi_sorulari' and i['tur'] == 'update']
    kontrol(len(g) == 1 and g[0]['veri'] == {'yayinda': True} and g[0]['filtre'] == [['konu', 'balkan']] and 'Yayında' in pg.inner_text('.yr-soru[data-id="803"]'), 'Bilgi yarışması (admin): bir konunun tümü tek tuşla yayınlanıyor', g)
    pg.evaluate("window.__islem = []"); pg.click('.yr-konu[data-konu="umre"]'); pg.wait_for_timeout(200)
    pg.locator('.yr-soru[data-id="801"]').get_by_role('button', name='Yayınla').click(); pg.wait_for_timeout(300)
    g = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'bilgi_sorulari' and i['tur'] == 'update']
    kontrol(len(g) == 1 and g[0]['veri'] == {'yayinda': True} and g[0]['filtre'] == [['id', 801]], 'Bilgi yarışması (admin): tek soru yayınlanıyor')
    pg.evaluate("window.__islem = []"); pg.get_by_role('button', name=re.compile('Soru ekle')).click(); pg.wait_for_timeout(200)
    pg.fill('#yr_f_soru', 'Zemzem kimin için çıktı?'); pg.locator('.yr_f_sik').nth(0).fill('Hz. Musa'); pg.locator('.yr_f_sik').nth(2).fill('Hz. Hacer ve Hz. İsmail')
    pg.get_by_role('button', name=re.compile('Kaydet')).click(); pg.wait_for_timeout(200)
    kontrol(not pg.evaluate('window.__islem'), 'Bilgi yarışması (admin): doğru şık işaretlenmeden kaydetmiyor')
    pg.check('input[name="yr_f_dogru"][value="2"]'); pg.get_by_role('button', name=re.compile('Kaydet')).click(); pg.wait_for_timeout(400)
    ek = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'bilgi_sorulari' and i['tur'] == 'insert']
    v = ek[0]['veri'] if ek else {}
    kontrol(v.get('konu') == 'umre' and v.get('siklar') == ['Hz. Musa', 'Hz. Hacer ve Hz. İsmail'] and v.get('dogru') == 1 and v.get('yayinda') is False and v.get('sira') == 30,
            'Bilgi yarışması (admin): yeni soru kaydediliyor (boş şık atlanıp doğru şık yeniden sıralanıyor, taslak olarak)', v)
    pg.evaluate("window.__islem = []"); pg.wait_for_timeout(300); pg.locator('.yr-soru[data-id="801"]').get_by_role('button', name='Düzenle').click(); pg.wait_for_timeout(200)
    kontrol(pg.input_value('#yr_f_soru') == 'Tavaf kaç şavttır?' and pg.is_checked('input[name="yr_f_dogru"][value="2"]'), 'Bilgi yarışması (admin): düzenleme formu kayıtlı soruyla açılıyor')
    pg.fill('#yr_f_aciklama', 'Yedi tur dönülür.'); pg.get_by_role('button', name=re.compile('Kaydet')).click(); pg.wait_for_timeout(400)
    g = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'bilgi_sorulari' and i['tur'] == 'update']
    kontrol(len(g) == 1 and g[0]['veri'].get('aciklama') == 'Yedi tur dönülür.' and g[0]['filtre'] == [['id', 801]], 'Bilgi yarışması (admin): soru düzenleniyor')
    pg.evaluate("window.__islem = []"); pg.wait_for_timeout(300); pg.locator('.yr-soru[data-id="802"]').get_by_role('button', name='Sil').click(); pg.wait_for_timeout(300)
    g = [i for i in pg.evaluate('window.__islem') if i['tablo'] == 'bilgi_sorulari' and i['tur'] == 'delete']
    kontrol(len(g) == 1 and g[0]['filtre'] == [['id', 802]] and pg.locator('.yr-soru[data-id="802"]').count() == 0 and not errs, 'Bilgi yarışması (admin): soru siliniyor', errs)
    pg.evaluate("sekmeAc('sehir')"); pg.wait_for_timeout(500)
    pg.evaluate("window.__islem = []"); pg.locator('.mekan-item[data-id="503"]').count()
    pg.select_option('#sr_sehir', 'Mostar'); pg.wait_for_timeout(200); pg.locator('.mekan-item[data-id="503"]').get_by_role('button', name='Sil').click(); pg.wait_for_timeout(300)
    s_ = [i for i in pg.evaluate('window.__islem') if i['tur'] == 'delete']
    kontrol(len(s_) == 1 and s_[0]['tablo'] == 'sehir_rehberi' and s_[0]['filtre'] == [['id', 503]] and not errs, 'Şehir rehberi (admin): mekan siliniyor', errs)

    pg.evaluate("sekmeAc('kafile')"); pg.wait_for_timeout(400)
    pg.evaluate("window.__islem = []")
    kontrol(pg.locator('.kafile-item').get_by_role('button', name='Sil').count() == 0 and pg.locator('.kafile-item .btn').count() <= 6,
            'Gruplar: kart sade (en çok 6 düğme, silme kartta değil)', pg.locator('.kafile-item .btn').count())
    pg.locator('.kafile-item').get_by_role('button', name='Düzenle').click(); pg.wait_for_timeout(300)
    pg.click('#kafileSilBtn'); pg.wait_for_timeout(400)
    s_ = [i for i in pg.evaluate('window.__islem') if i['tur'] == 'delete']
    kontrol(len(s_) == 1 and s_[0]['tablo'] == 'kafileler' and pg.locator('.kafile-item').count() == 0, 'Kafile: siliniyor', errs)

    # ── Yorumlar (WhatsApp mesajları) ──
    pg.evaluate("sekmeAc('yorum')"); pg.wait_for_timeout(400); pg.evaluate("window.__islem = []"); errs.clear()
    pg.get_by_role('button', name=re.compile('Yeni Yorum')).click(); pg.wait_for_timeout(200)
    hedef_tur = next(t for t in VERI['turlar'] if t['kategori'] == 'diger')
    kontrol(pg.locator('#y_tur_sec option').count() == pg.evaluate('window.__DB.turlar.length') + 1, 'Yorum: tanımlı turlar (pasifler dahil) listede seçilebiliyor')
    pg.select_option('#y_tur_sec', hedef_tur['id'])
    kontrol(pg.input_value('#y_tur') == hedef_tur['baslik'] and pg.input_value('#y_kategori') == 'kultur', 'Yorum: tur seçilince tur adı ve kategori (Kültür) kendiliğinden doluyor')
    kontrol(pg.is_disabled('#y_kategori'), 'Yorum: listeden tur seçilince kategori değiştirilemiyor')
    pg.select_option('#y_tur_sec', '')
    kontrol(not pg.is_disabled('#y_kategori'), 'Yorum: tur seçimi kaldırılınca kategori yeniden seçilebiliyor')
    pg.select_option('#y_kategori', 'umre')
    pg.fill('#y_ad', "Zeynep Ela  Çalışkan")
    kontrol(pg.inner_text('#y_adOnizleme') == 'Zeynep Ela Ç*******', 'Yorum: formda sitede görünecek maskeli isim önizleniyor', pg.inner_text('#y_adOnizleme'))
    pg.fill('#y_ad', "Ayşe Kaya"); pg.fill('#y_tur', 'Kasım 2026 Umre'); pg.fill('#y_metin', "Allah razı olsun,\nher şey çok güzeldi.")
    pg.get_by_role('button', name=re.compile('Kaydet')).click(); pg.wait_for_timeout(300)
    kontrol(not [i for i in pg.evaluate('window.__islem') if i['tur'] == 'insert'], 'Yorum: yolcu izni işaretlenmeden kaydedilmiyor')
    pg.set_input_files('#sayfa-yorum input[type=file]', files=[{'name': 'm.png', 'mimeType': 'image/png', 'buffer': bytes.fromhex('89504e470d0a1a0a0000000d4948445200000001000000010806000000'
        '1f15c4890000000d49444154789c6360f80f0000010101005b0b3b3c0000000049454e44ae426082')}]); pg.wait_for_timeout(800)
    kontrol('Yüklendi' in pg.inner_text('#y_gorselDurum'), 'Yorum: fotoğraf seçilince küçültülüp yükleniyor', pg.inner_text('#y_gorselDurum'))
    pg.check('#y_izin'); pg.get_by_role('button', name=re.compile('Kaydet')).click(); pg.wait_for_timeout(400)
    ek = [i for i in pg.evaluate('window.__islem') if i['tur'] == 'insert' and i['tablo'] == 'yorumlar']
    v = ek[0]['veri'] if ek else {}
    kontrol(len(ek) == 1 and v.get('ad') == 'Ayşe Kaya' and 'ad_gorunen' not in v and v.get('kategori') == 'umre' and v.get('izin') is True and v.get('yayinda') is True and 'güzeldi' in v.get('metin', ''),
            'Yorum: izinle kaydediliyor (varsayılan Umre, yayında)', errs)
    kontrol(pg.locator('.yorum-item').count() == 1 and 'Yayında' in pg.inner_text('.yorum-item') and 'Ayşe Kaya' in pg.inner_text('.yorum-item h4')
            and pg.inner_text('.yorum-item .ad-gorunen') == 'Ayşe K***', 'Yorum: listede tam isim ve sitede görünecek hali (Ayşe K***)')
    pg.evaluate("window.__islem = []"); pg.locator('.yorum-item').get_by_role('button', name='Gizle').click(); pg.wait_for_timeout(400)
    g = [i for i in pg.evaluate('window.__islem') if i['tur'] == 'update']
    kontrol(len(g) == 1 and g[0]['veri'] == {'yayinda': False} and 'Gizli' in pg.inner_text('.yorum-item'), 'Yorum: "Gizle" siteden kaldırıyor, kayıt duruyor')
    pg.locator('.yorum-item').get_by_role('button', name='Düzenle').click(); pg.wait_for_timeout(300)
    kontrol(pg.input_value('#y_ad') == 'Ayşe Kaya' and pg.is_checked('#y_izin') and not pg.is_checked('#y_yayinda'), 'Yorum: düzenleme formu kayıtlı bilgilerle açılıyor')
    pg.select_option('#y_tur_sec', hedef_tur['id']); pg.fill('#y_tur', 'Balkan Turu 2027'); pg.check('#y_yayinda'); pg.evaluate("window.__islem = []")
    pg.get_by_role('button', name=re.compile('Kaydet')).click(); pg.wait_for_timeout(400)
    g = [i for i in pg.evaluate('window.__islem') if i['tur'] == 'update']
    kontrol(len(g) == 1 and g[0]['veri']['kategori'] == 'kultur' and g[0]['veri']['tur_id'] == hedef_tur['id'], 'Yorum: kilitli kategori ve seçilen tur kaydediliyor')
    pg.locator('.yorum-item').get_by_role('button', name='Düzenle').click(); pg.wait_for_timeout(300)
    kontrol(pg.input_value('#y_tur_sec') == hedef_tur['id'] and pg.is_disabled('#y_kategori') and pg.input_value('#y_tur') == 'Balkan Turu 2027',
            'Yorum: tur adı kısaltılsa da düzenlemede seçili tur ve kilitli kategoriyle açılıyor')
    pg.get_by_role('button', name='İptal').click(); pg.wait_for_timeout(300)
    pg.evaluate("window.__islem = []"); pg.locator('.yorum-item').get_by_role('button', name='Sil').click(); pg.wait_for_timeout(400)
    s_ = [i for i in pg.evaluate('window.__islem') if i['tur'] == 'delete']
    kontrol(len(s_) == 1 and s_[0]['tablo'] == 'yorumlar' and pg.locator('.yorum-item').count() == 0 and not errs, 'Yorum: siliniyor', errs)

    # Başvurular: spam ayrı sekmede; "Tümü"de görünmez, spam kartında arama/WhatsApp bağlantısı yok, nedeni yazıyor
    errs.clear()
    pg.evaluate("""window.__DB.basvurular = [
      {id: 901, created_at: '2026-11-22T10:00:00Z', form: 'ana-sayfa-iletisim', ad_soyad: 'Gerçek Misafir', telefon: '05321234567', mesaj: 'Umre fiyatı', durum: 'yeni', veri: {}},
      {id: 902, created_at: '2026-11-22T11:00:00Z', form: 'ana-sayfa-iletisim', ad_soyad: 'Spam Gönderen', telefon: '10000000000', mesaj: 'see example.com', durum: 'spam', veri: {spam_nedeni: 'geçersiz telefon'}}];
      basvuruFiltre = 'hepsi'; sekmeAc('basvuru');"""); pg.wait_for_timeout(400)
    tum = pg.inner_text('#sayfa-basvuru')
    pg.locator('#sayfa-basvuru button', has_text='Spam').click(); pg.wait_for_timeout(400)
    sp = pg.inner_text('#sayfa-basvuru')
    kontrol('Gerçek Misafir' in tum and 'Spam Gönderen' not in tum and 'Spam Gönderen' in sp and 'Gerçek Misafir' not in sp
            and 'geçersiz telefon' in sp and pg.locator('#sayfa-basvuru a[href^="tel:"]').count() == 0 and not errs,
            'Başvurular: spam yalnızca Spam sekmesinde, nedeni yazıyor, arama bağlantısı yok', errs)
    pg.evaluate("basvuruFiltre = 'hepsi'; window.__DB.basvurular = []")

    # Telefon görünümü: her sekmede yatay taşma yok, seçili sekme üst şeritte görünür
    pg.set_viewport_size({'width': 390, 'height': 844})
    for sekme, ek in [('basvuru', ''), ('turlar', ''), ('turlar', "sekmeAc('ekle')"), ('duyuru', ''), ('kafile', ''), ('yorum', ''), ('yorum', 'yorumYeni()'), ('kafile', 'kafileYeni()'), ('turlar', f"turDuzenle('{VERI['turlar'][1]['id']}')")]:
        errs.clear(); pg.evaluate(f"sekmeAc('{sekme}')"); pg.wait_for_timeout(250)
        if ek: pg.evaluate(ek); pg.wait_for_timeout(250)
        genis = pg.evaluate('document.documentElement.scrollWidth')
        gorunur = pg.evaluate(f"(() => {{ const r = document.getElementById('btn-{sekme}').getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth + 1; }})()")
        kontrol(genis <= 391 and gorunur and not errs, f'Telefon: {sekme}{" / " + ek.split("(")[0] if ek else ""} sığıyor, sekme görünür', f'(genişlik {genis})')
    pg.set_viewport_size({'width': 1300, 'height': 900})

    # Sil onayla çalışıyor
    pg.evaluate("sekmeAc('turlar')"); pg.wait_for_timeout(400)
    pg.evaluate("window.__islem = []"); son = VERI['turlar'][-1]['id']
    pg.evaluate(f"turSil('{son}')"); pg.wait_for_timeout(400)
    s = [i for i in pg.evaluate('window.__islem') if i['tur'] == 'delete']
    kontrol(len(s) == 1 and s[0]['filtre'] == [['id', son]], 'Sil yalnızca seçilen turu siler', errs)

    # ── Akıllı yapıştırma: ofisin gerçek oda listesi düzeni (uydurma isimlerle) ve transfer listesi ──
    ap = b.new_page(viewport={'width': 1300, 'height': 900}); errs = []
    ap.on('pageerror', lambda e: errs.append(str(e)[:160]))
    ap.route('**cdn.jsdelivr.net/npm/@supabase/**', lambda r, q: r.fulfill(status=200, body=SAHTE, headers={'content-type': 'application/javascript'}))
    ap.route(re.compile(r'^https?://(?!localhost)'), lambda r, q: r.abort() if 'jsdelivr' not in q.url else r.fallback())
    ap.add_init_script('window.confirm = function(){ return true; };')
    ap.goto(BASE + 'admin.html', wait_until='domcontentloaded'); ap.wait_for_timeout(400)
    ap.evaluate("""window.__DB.kafileler = [{ id: 'k9', kod: 'KASIM-BBBBB', ad: 'Kasım Umre', aktif: true, tur_turu: 'umre', baslangic: '2026-11-05', bitis: '2026-11-18',
      oteller: [{ sehir: 'Mekke', ad: 'Samama', giris: '2026-11-05', cikis: '2026-11-15' }, { sehir: 'Medine', ad: 'Saraya Harmony', giris: '2026-11-15', cikis: '2026-11-18' }], program: [] }];
      window.__DB.musteriler = []; window.__DB.kafile_katilimcilar = []; sekmeAc('kafile'); kafileKatilimcilar('k9');""")
    ap.wait_for_timeout(500); ap.locator('summary', has_text='Excel').click()
    OFIS = ('\t\t\tMEKKE\t\t\t\t\tMedine\n\t\t\tYÜRÜME\n\tODA SAYISI\t\t\tGİRİŞ\tÇIKIŞ\tGECE\t\tODA SAYISI\tGİRİŞ\n'
            '\t10\t\t\t05.11.2026\t15.11.2026\t10\t\t10.01.1900\t15.11.2026\n'
            'S.N\tOD SY\tTİPİ\tADI\tSOYADI\tMK. OTELİ\tGRŞ TRH\tARA TRH\tÇKŞ TRH\tMD. OTELİ\tG.SY\tŞUBE\n'
            '1\t1\tDBL\tALİ\tYILMAZ\tSAMAMA\t05.11.2026\t15.11.2026\t18.11.2026\tSARAYA HARMONY\t14\tCOŞAR\n'
            '2\t\t\tAYŞE\tYILMAZ\tSAMAMA\t05.11.2026\t15.11.2026\t18.11.2026\tSARAYA HARMONY\t14\t\n'
            '3\t2\t"TRPL /KNG\n/EKSTRA BED"\tVELİ\tDEMİR\tSAMAMA\t05.11.2026\t15.11.2026\t18.11.2026\tSARAYA HARMONY\t14\tCOŞAR\n'
            '4\t\t\tFATMA\tDEMİR\tSAMAMA\t05.11.2026\t15.11.2026\t18.11.2026\tSARAYA HARMONY\t14\t\n'
            '5\t\t\tZEYNEP\tDEMİR\tSAMAMA\t07.11.2026\t15.11.2026\t18.11.2026\tSARAYA HARMONY\t12\t\n'
            '7\t4\tDBL\tSAIT\tBULMUS\tSAMAMA\t05.11.2026\t15.11.2026\t18.11.2026\tSARAYA HARMONY\t14\t\n'
            '6\t3\tSNGL\tHASAN\tKARA\tSAMAMA\t05.11.2026\t15.11.2026\t18.11.2026\tSARAYA HARMONY\t14\tCOŞAR\n'
            '\t\t\t\t\tSAMAMA\t05.11.2026\t15.11.2026\t18.11.2026\tSARAYA HARMONY\n')
    ap.evaluate("t => { document.getElementById('kt_yapistir').value = t; }", OFIS)
    ap.get_by_role('button', name=re.compile('Önizle')).click(); ap.wait_for_timeout(300)
    es = ap.evaluate("KT.eslesme")
    kontrol(es[:10] == ['sira', 'no', 'tip', 'ad', 'soyad', 'yok', 'giris', 'ara', 'cikis', 'yok'], 'Akıllı yapıştırma: başlık satırı bulunuyor, kolonlar başlıklarından tanınıyor (üstteki başlık/özet satırları atlanıyor)', es)
    v = ap.evaluate("KT.onizleme")
    adlar = [x['ad'] for x in v]
    kontrol(adlar == ['Ali Yılmaz', 'Ayşe Yılmaz', 'Veli Demir', 'Fatma Demir', 'Zeynep Demir', 'Sait Bulmus', 'Hasan Kara'], 'Akıllı yapıştırma: ad + soyad birleşiyor, BÜYÜK HARF isim düzeltiliyor (ALİ → Ali, Türkçe karaktersiz SAIT → Sait), isimsiz satır atlanıyor', adlar)
    o = {x['ad']: x['odalar'] for x in v}
    kontrol(o['Ayşe Yılmaz'] == {'Mekke': {'no': '1', 'tip': 'DBL'}, 'Medine': {'no': '1', 'tip': 'DBL'}} and o['Fatma Demir']['Mekke'] == {'no': '2', 'tip': 'TRPL/KNG/EKSTRA BED'}
            and o['Zeynep Demir']['Mekke'] == {'no': '2', 'tip': 'TRPL/KNG/EKSTRA BED', 'giris': '2026-11-07'} and o['Hasan Kara']['Mekke'] == {'no': '3', 'tip': 'SNGL'},
            'Akıllı yapıştırma: birleştirilmiş oda no/tip alttakilere uygulanıyor; otel tarihinden farklı giriş kişiye özel kaydediliyor', str(o)[:200])
    kontrol(ap.locator('#kt_onizleme .oda-uyari').count() == 0 and '3 kişiyi' not in ap.inner_text('#kt_onizleme') and '7 kişiyi ekle' in ap.inner_text('#kt_onizleme'),
            'Akıllı yapıştırma: TRPL + ekstra yatak odasında 3 kişi uyarı vermiyor, 7 kişi eklenebilir', errs)
    # kolonu elle değiştir: TİPİ → Kullanma; seçim hatırlanır
    ap.select_option('#kt_onizleme .kolon-sec[data-i="2"]', 'yok'); ap.wait_for_timeout(200)
    v = ap.evaluate("KT.onizleme")
    kontrol('tip' not in v[0]['odalar']['Mekke'], 'Akıllı yapıştırma: kolon eşleştirmesi elle değiştirilince önizleme güncelleniyor')
    ap.get_by_role('button', name=re.compile('Önizle')).click(); ap.wait_for_timeout(200)
    kontrol(ap.evaluate("KT.eslesme[2]") == 'yok', 'Akıllı yapıştırma: aynı başlıklı tablo tekrar yapıştırılınca elle yapılan eşleştirme hatırlanıyor')
    ap.select_option('#kt_onizleme .kolon-sec[data-i="2"]', 'tip'); ap.wait_for_timeout(200)
    ap.evaluate("window.__islem = []"); ap.get_by_role('button', name=re.compile('kişiyi ekle')).click(); ap.wait_for_timeout(500)
    ki = [i for i in ap.evaluate('window.__islem') if i['tablo'] == 'kafile_katilimcilar' and i['tur'] == 'insert']
    kontrol(len(ki) == 1 and len(ki[0]['veri']) == 7 and ap.locator('.katilimci-satir').count() == 7 and ap.locator('.oda-uyarilari').count() == 0 and not errs,
            'Akıllı yapıştırma: 7 kişi odalarıyla ekleniyor, oda uyarısı yok', errs)
    # toplu oda numarası girişi
    ap.click('#odaGirBtn'); ap.wait_for_timeout(200)
    kontrol(ap.locator('.toplu-oda .to_no').count() == 14 and ap.locator('.katilimci-tablo').count() == 0, 'Oda numaraları: herkes için Mekke ve Medine kutusu (7 kişi × 2 otel), tek ekranda')
    def kutu(ad, otel): return ap.locator(f'.toplu-oda tr:has-text("{ad}") .to_no[data-otel="{otel}"]')
    for ad, mk in [('Ali Yılmaz', '512'), ('Ayşe Yılmaz', '512'), ('Veli Demir', '514'), ('Fatma Demir', '514'), ('Zeynep Demir', '514'), ('Sait Bulmus', '512')]:
        kutu(ad, 'Mekke').fill(mk)
    kutu('Hasan Kara', 'Mekke').fill(''); kutu('Ali Yılmaz', 'Medine').fill('301')
    ap.evaluate("window.__islem = []; window.confirm = function(m){ window.__onay = m; return false; }")
    ap.get_by_role('button', name=re.compile('Hepsini kaydet')).click(); ap.wait_for_timeout(300)
    kontrol('Oda 512' in (ap.evaluate('window.__onay') or '') and not ap.evaluate('window.__islem'), 'Oda numaraları: DBL odaya 3 kişi yazılınca uyarı; "Hayır" denirse hiçbir şey kaydedilmiyor')
    kutu('Sait Bulmus', 'Mekke').fill('516')
    ap.evaluate("window.__islem = []; window.__onay = null")
    ap.get_by_role('button', name=re.compile('Hepsini kaydet')).click(); ap.wait_for_timeout(600)
    g = {x['filtre'][0][1]: x['veri']['odalar'] for x in ap.evaluate('window.__islem') if x['tablo'] == 'kafile_katilimcilar' and x['tur'] == 'update'}
    ali = next((v for v in g.values() if v.get('Medine', {}).get('no') == '301'), {})
    kontrol(ap.evaluate('window.__onay') is None and len(g) == 7 and ali == {'Mekke': {'no': '512', 'tip': 'DBL'}, 'Medine': {'no': '301', 'tip': 'DBL'}}
            and any(v['Mekke'] == {'no': '514', 'tip': 'TRPL/KNG/EKSTRA BED', 'giris': '2026-11-07'} for v in g.values())
            and any(v['Mekke'] == {'tip': 'SNGL'} for v in g.values()), 'Oda numaraları: tek Kaydet ile hepsi yazılıyor; tip ve kişiye özel tarih korunuyor, silinen numara kalkıyor', str(g)[:200])
    kontrol(ap.locator('.toplu-oda').count() == 0 and ap.locator('.katilimci-satir').count() == 7 and not errs, 'Oda numaraları: kaydedince liste normal görünümüne dönüyor', errs)
    ap.evaluate("window.confirm = function(){ return true; }")
    # transfer listesi → program
    ap.evaluate("kafileDuzenle('k9')"); ap.wait_for_timeout(400)
    TRANSFER = ('ISMAIL COSAR TURIZM\tGELIS PC670 /DONUS PC689\tMAWEKEB\n\t\t\t\tTARIH\tSAAT\n'
                'BUS\t1\tJAD AIRPORT\tMAKKAH HOTEL\t05.11.2026\t11:00\nBUS\t1\tMAKKAH\tMAZARAT\t07.11.2026\t08:00\n'
                'BUS\t1\tMEDINAH TRAIN STATION\tMEDINAH HOTEL\t15.11.2026\t17:20\n')
    ap.locator('summary', has_text='Transfer').click(); ap.fill('#k_program_yapistir', TRANSFER)
    ap.get_by_role('button', name=re.compile('Programa ekle')).click(); ap.wait_for_timeout(200)
    satir = [(s.locator('.p_tarih').input_value(), s.locator('.p_saat').input_value(), s.locator('.p_baslik').input_value(), s.locator('.p_yer').input_value()) for s in ap.locator('#k_program .prog-satir').all()]
    kontrol(satir == [('2026-11-05', '11:00', '🚌 Makkah Hotel', 'Jad Airport'), ('2026-11-07', '08:00', '🚌 Mazarat', 'Makkah'), ('2026-11-15', '17:20', '🚌 Medinah Hotel', 'Medinah Train Station')],
            'Transfer listesi: tarihli satırlar programa ekleniyor (başlık satırları atlanıyor, "Medinah" Türkçe ı ile bozulmuyor)', satir)
    ap.evaluate("window.__islem = []"); ap.get_by_role('button', name=re.compile('Kaydet')).click(); ap.wait_for_timeout(400)
    g = [i for i in ap.evaluate('window.__islem') if i['tur'] == 'update' and i['tablo'] == 'kafileler']
    kontrol(len(g) == 1 and len(g[0]['veri']['program']) == 3 and not errs, 'Transfer listesi: kaydedilince program gruba yazılıyor', errs)
    # başka gruptan program al: tarihler gidiş tarihine göre kaydırılır, aynı satır tekrar eklenmez, kendi grubu listede yok
    ap.evaluate("""window.__DB.kafileler.push({ id: 'k8', kod: 'EKIM-CCCCC', ad: 'Ekim Umre', aktif: false, tur_turu: 'umre', baslangic: '2026-10-01', bitis: '2026-10-14', oteller: [],
      program: [{ tarih: '2026-10-02', saat: '09:00', baslik: 'Umre ibadeti', yer: 'Otel lobisi', konum: '' }, { tarih: '2026-10-05', saat: '', baslik: 'Taif ziyareti', yer: '', konum: '' }] });
      kafileDuzenle('k9')"""); ap.wait_for_timeout(500)
    ap.locator('summary', has_text='Başka gruptan').click(); ap.wait_for_timeout(500)
    secenek = ap.eval_on_selector_all('#k_program_kaynak option', 'os => os.map(o => o.value)')
    kontrol(secenek == ['', 'k8'], 'Başka gruptan program: kaynak listesinde programı olan diğer grup var, grubun kendisi yok', secenek)
    once = ap.locator('#k_program .prog-satir').count()
    ap.select_option('#k_program_kaynak', 'k8'); ap.get_by_role('button', name=re.compile('Programı kopyala')).click(); ap.wait_for_timeout(200)
    satir = [(s.locator('.p_tarih').input_value(), s.locator('.p_saat').input_value(), s.locator('.p_baslik').input_value(), s.locator('.p_yer').input_value()) for s in ap.locator('#k_program .prog-satir').all()][once:]
    kontrol(satir == [('2026-11-06', '09:00', 'Umre ibadeti', 'Otel lobisi'), ('2026-11-09', '', 'Taif ziyareti', '')], 'Başka gruptan program: tarihler gidiş farkı (+35 gün) kadar kaydırılıp ekleniyor', satir)
    ap.get_by_role('button', name=re.compile('Programı kopyala')).click(); ap.wait_for_timeout(200)
    kontrol(ap.locator('#k_program .prog-satir').count() == once + 2, 'Başka gruptan program: ikinci kez basınca aynı satırlar tekrar eklenmiyor')
    ap.evaluate("window.__islem = []"); ap.get_by_role('button', name=re.compile('Kaydet')).click(); ap.wait_for_timeout(400)
    g = [i for i in ap.evaluate('window.__islem') if i['tur'] == 'update' and i['tablo'] == 'kafileler']
    k8 = ap.evaluate("window.__DB.kafileler.find(k => k.id === 'k8').program.length")
    kontrol(len(g) == 1 and len(g[0]['veri']['program']) == once + 2 and k8 == 2 and not errs, 'Başka gruptan program: kaydedince bu gruba yazılıyor, kaynak grup değişmiyor', errs)
    ap.close()

    # ── Doğum günleri: ana sayfa kartı + tur sırasında 🎂 ──
    dp = b.new_page(viewport={'width': 390, 'height': 844}); errs = []
    dp.on('pageerror', lambda e: errs.append(str(e)[:160]))
    dp.route('**cdn.jsdelivr.net/npm/@supabase/**', lambda r, q: r.fulfill(status=200, body=SAHTE, headers={'content-type': 'application/javascript'}))
    dp.route(re.compile(r'^https?://(?!localhost)'), lambda r, q: r.abort() if 'jsdelivr' not in q.url else r.fallback())
    dp.goto(BASE + 'admin.html', wait_until='domcontentloaded'); dp.wait_for_timeout(400)
    dp.evaluate("""(() => { const g = n => { const d = new Date(); d.setDate(d.getDate() + n); return (1960) + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
      window.__DB.musteriler = [
        { id: 'd1', ad: 'Bugün Doğan', telefon: '0532 111 22 33', dogum_tarihi: g(0), ileti_izni: true },
        { id: 'd2', ad: 'Yarın Doğan', telefon: '05321112234', dogum_tarihi: g(1), ileti_izni: false },
        { id: 'd3', ad: 'Uzak Doğan', telefon: '05321112235', dogum_tarihi: g(20), ileti_izni: true },
        { id: 'd4', ad: 'Tarihsiz Kişi', telefon: '05321112236', dogum_tarihi: null, ileti_izni: true }];
      window.__DB.kafileler = [{ id: 'k5', kod: 'X-AAAAA', ad: 'Doğum Testi', aktif: true, baslangic: new Date(Date.now() - 2 * 864e5 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10), bitis: new Date(Date.now() + 3 * 864e5 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10), oteller: [], program: [] }];
      window.__DB.kafile_katilimcilar = [{ id: 51, kafile_id: 'k5', musteri_id: 'd1', odalar: {} }, { id: 52, kafile_id: 'k5', musteri_id: 'd3', odalar: {} }];
      sekmeAc('ana'); })()"""); dp.wait_for_timeout(500)
    satir = dp.locator('.dogum-kart .dogum-satir')
    kontrol(satir.count() == 2 and 'Bugün Doğan' in satir.nth(0).inner_text() and 'bugün' in satir.nth(0).inner_text() and 'yarın' in satir.nth(1).inner_text()
            and 'Uzak' not in dp.inner_text('#sayfa-ana'), 'Doğum günü kartı: ana sayfada önümüzdeki 7 gün, en yakını üstte', dp.inner_text('#sayfa-ana')[-200:])
    h = dp.get_attribute('.dogum-satir a.dogum-wa', 'href') or ''
    kontrol(dp.locator('.dogum-wa').count() == 1 and h.startswith('https://wa.me/905321112233?text=') and 'Bug%C3%BCn%20Do%C4%9Fan' in h and 'ileti izni yok' in satir.nth(1).inner_text(),
            'Doğum günü kartı: WhatsApp butonu kişinin numarasına ve adına hazır mesajla; izni olmayanda buton yok', h[:80])
    kontrol('yaşına giriyor' in satir.nth(0).inner_text() and dp.evaluate('document.documentElement.scrollWidth') <= 391, 'Doğum günü kartı: yaş görünüyor, telefonda taşmıyor')
    dp.evaluate("sekmeAc('kafile'); kafileKatilimcilar('k5')"); dp.wait_for_timeout(500)
    kontrol(dp.locator('.katilimci-satir', has_text='Bugün Doğan').locator('.tur-dogum').count() == 1 and dp.locator('.katilimci-satir', has_text='Uzak Doğan').locator('.tur-dogum').count() == 0 and not errs,
            'Katılımcılar: doğum günü tur tarihlerine denk gelen kişide 🎂 işareti', errs)
    # ── Ziyaretçiler sayfası ──
    dp.evaluate("""(() => { const s = (gun, saat) => { const d = new Date(); d.setDate(d.getDate() - gun); d.setHours(saat, 10, 0, 0); return d.toISOString(); };
      window.__DB.ziyaretler = [
        { zaman: s(0, 9), sayfa: '/', kaynak: 'google.com', cihaz: 'telefon', ziyaretci: 'a', ulke: 'TR' },
        { zaman: s(0, 9), sayfa: '/tur-detay.html?id=TID', kaynak: '', cihaz: 'telefon', ziyaretci: 'a', ulke: 'TR' },
        { zaman: s(0, 10), sayfa: '/', kaynak: 'l.instagram.com', cihaz: 'telefon', ziyaretci: 'b', ulke: 'DE' },
        { zaman: s(0, 11), sayfa: '/tesekkurler.html', kaynak: '', cihaz: 'bilgisayar', ziyaretci: 'c', ulke: 'TR' },
        { zaman: s(2, 14), sayfa: '/', kaynak: '', cihaz: 'bilgisayar', ziyaretci: 'a' },
        { zaman: s(20, 14), sayfa: '/umre.html', kaynak: '', cihaz: 'telefon', ziyaretci: 'd' }];
      sekmeAc('ana'); })()""".replace('TID', 'umre-kis')); dp.wait_for_timeout(500)
    kontrol('Bugün 3 ziyaretçi' in dp.inner_text('#anaZiyaret'), 'Ana sayfa: Ziyaretçiler kutusunda bugünkü ziyaretçi sayısı', dp.inner_text('#anaZiyaret'))
    # Yedek indir: tüm tablolar tek JSON dosyası
    with dp.expect_download() as indir: dp.click('#yedekBtn')
    dosya = indir.value; yd = json.load(open(dosya.path(), encoding='utf-8'))
    tb = yd.get('tablolar', {})
    kontrol(re.match(r'ismailcosar-yedek-\d{4}-\d{2}-\d{2}-\d{4}\.json$', dosya.suggested_filename) and len(tb.get('ziyaretler', [])) == 6 and 'musteriler' in tb and 'kafileler' in tb and all(k in tb for k in ('bilgi_sorulari', 'yarisma_oyuncular', 'yarisma_cevaplar')) and len(tb) >= 18,
            'Ana sayfa: "Yedek indir" tüm tabloları (yarışma soruları ve puanlar dahil) tek JSON dosyası olarak indiriyor', dosya.suggested_filename)
    dp.wait_for_timeout(300)
    kontrol('Yedek indirildi' in dp.inner_text('#toast') and not dp.is_disabled('#yedekBtn') and not errs, 'Ana sayfa: yedekten sonra bilgi mesajı, buton yeniden kullanılabilir', errs)
    dp.evaluate("sekmeAc('ziyaret')"); dp.wait_for_timeout(500)
    zt = dp.inner_text('#sayfa-ziyaret')
    kutular = dp.locator('.zy-kutular > div').all_inner_texts()
    kontrol(kutular[0].startswith('4') and kutular[1].startswith('5') and kutular[2].startswith('50%'), 'Ziyaretçiler: son 7 gün 4 ziyaretçi, 5 görüntüleme, %50 telefon', kutular)
    kontrol('Ana sayfa' in zt and 'Tur: EKİM AYI UMRE PROGRAMI (2026) 14 GÜN' in zt and 'Başvuru gönderildi' in zt and 'Umre turları' not in zt, 'Ziyaretçiler: sayfalar okunur adlarla (tur detayı tur adıyla); 7 günden eski kayıt yok', zt[:300])
    kontrol('Google' in zt and 'Instagram' in zt and 'Doğrudan' in zt and dp.locator('.zy-grafik > div').count() == 7, 'Ziyaretçiler: kaynaklar (Google, Instagram, Doğrudan) ve 7 günlük grafik')
    ul = dp.locator('.zy-ulkeler .zy-satir').all_inner_texts()
    kontrol(len(ul) == 3 and 'Türkiye' in ul[0] and '🇹🇷' in ul[0] and '2' in ul[0] and any('Almanya' in x for x in ul) and any('Bilinmiyor' in x for x in ul), 'Ziyaretçiler: ülkeler bayrak ve Türkçe adla, en çok olan üstte', ul)
    # grafikte bir güne dokununca o günün rakamları
    dp.locator('.zy-dilim').nth(4).click(); dp.wait_for_timeout(300)   # 2 gün önce: yalnız 'a', ana sayfa, doğrudan, bilgisayar
    kut = dp.locator('.zy-kutular > div').all_inner_texts(); st = dp.inner_text('#sayfa-ziyaret')
    kontrol(kut[0].startswith('1') and kut[1].startswith('1') and kut[2].startswith('0%') and dp.locator('.zy-dilim.secili').count() == 1
            and 'toplamına dön' in st and dp.locator('.card', has_text='Nereden geldiler').locator('.zy-satir').all_inner_texts()[0].startswith('Doğrudan') and dp.locator('.card', has_text='Nereden geldiler').locator('.zy-satir').count() == 1 and dp.locator('.zy-grafik > div').count() == 7,
            'Ziyaretçiler: grafikte bir güne dokununca kutular ve listeler o günün rakamlarını gösteriyor', kut)
    kontrol(dp.locator('.zy-ulkeler .zy-ulke-yok').count() == 1 and dp.locator('.zy-ulkeler .zy-satir').count() == 0, 'Ziyaretçiler: ülkesi bilinmeyen (eski) kayıtlarda Ülkeler kartında açıklama çıkıyor')
    dp.locator('.zy-dilim').nth(5).click(); dp.wait_for_timeout(300)   # kayıt olmayan gün
    kontrol(dp.locator('.zy-kutular > div').first.inner_text().startswith('0') and dp.locator('.zy-bos').count() == 1, 'Ziyaretçiler: kaydı olmayan gün seçilince "kayıt yok" yazıyor')
    dp.locator('.zy-dilim').nth(5).click(); dp.wait_for_timeout(300)
    kontrol(dp.locator('.zy-kutular > div').first.inner_text().startswith('4') and dp.locator('.zy-dilim.secili').count() == 0, 'Ziyaretçiler: aynı güne tekrar dokununca dönem toplamına dönüyor')
    dp.locator('.zy-dilim').nth(6).click(); dp.wait_for_timeout(300); dp.click('.zy-temizle'); dp.wait_for_timeout(300)
    kontrol(dp.locator('.zy-kutular > div').first.inner_text().startswith('4') and not errs, 'Ziyaretçiler: "toplamına dön" butonu seçimi kaldırıyor', errs)
    dp.locator('.zy-donem', has_text='Son 30 gün').click(); dp.wait_for_timeout(500)
    kontrol('Umre turları' in dp.inner_text('#sayfa-ziyaret') and dp.locator('.zy-grafik > div').count() == 30, 'Ziyaretçiler: "Son 30 gün" seçilince eski kayıtlar da geliyor')
    dp.locator('.zy-donem', has_text='Bugün').click(); dp.wait_for_timeout(500)
    kontrol(dp.locator('.zy-kutular > div').first.inner_text().startswith('3') and dp.locator('.zy-grafik > div').count() == 24 and dp.evaluate('document.documentElement.scrollWidth') <= 391 and not errs,
            'Ziyaretçiler: "Bugün" saat saat; telefonda taşmıyor', errs)
    # 1000'den fazla kayıt: Supabase tek istekte 1000 satır verdiği için sayfa sayfa alınmalı (eskiden 1000'de takılıyordu)
    dp.evaluate("""(() => { const eski = window.__DB.ziyaretler; const d = new Date(); d.setHours(12, 0, 0, 0);
      for (let i = 0; i < 1500; i++) eski.push({ zaman: new Date(d.getTime() + i * 1000).toISOString(), sayfa: '/', kaynak: '', cihaz: 'telefon', ziyaretci: 'z' + i, ulke: 'TR' });
      sekmeAc('ana'); })()"""); dp.wait_for_timeout(800)
    kontrol('Bugün 1503 ziyaretçi' in dp.inner_text('#anaZiyaret'), 'Ana sayfa: 1000\'den fazla ziyaret kaydında bugünkü ziyaretçi sayısı eksiksiz', dp.inner_text('#anaZiyaret'))
    dp.evaluate("sekmeAc('ziyaret')"); dp.wait_for_timeout(500)
    dp.locator('.zy-donem', has_text='Bugün').click(); dp.wait_for_timeout(800)
    kut = dp.locator('.zy-kutular > div').all_inner_texts()
    kontrol(kut[0].startswith('1503') and kut[1].startswith('1504') and not errs, 'Ziyaretçiler: 1000\'den fazla kayıt sayfa sayfa alınıyor, görüntüleme 1000\'de takılmıyor', kut)
    # Güvenlik denetimi: kaynak adı '__proto__' / 'constructor' olan ziyaret sayfayı çökertmesin
    dp.evaluate("""(() => { const d = new Date(); d.setHours(13, 0, 0, 0); window.__DB.ziyaretler = window.__DB.ziyaretler.slice(0, 6);
      window.__DB.ziyaretler.push({ zaman: d.toISOString(), sayfa: '__proto__', kaynak: 'constructor', cihaz: 'telefon', ziyaretci: 'proto1', ulke: 'TR' });
      sekmeAc('ana'); sekmeAc('ziyaret'); })()"""); dp.wait_for_timeout(800)
    kut = dp.locator('.zy-kutular > div').all_inner_texts()
    kontrol(len(kut) >= 3 and not errs, 'Ziyaretçiler: "__proto__"/"constructor" adlı sayfa ve kaynak ekranı çökertmiyor', kut or errs)
    e_ok = dp.evaluate("[epostaGecerli('ali@ornek.com'), epostaGecerli(' ali@ornek.com.tr '), epostaGecerli('x@y.com?bcc=a@b.com'), epostaGecerli('x@y.com&body=hi'), epostaGecerli('yazi')]")
    kontrol(e_ok == [True, True, False, False, False], 'Başvurular: e-posta bağlantısı yalnızca düz adreste açılıyor (?bcc= / &body= eklenemiyor)', e_ok)
    dp.evaluate("window.__DB.ziyaretler = window.__DB.ziyaretler.slice(0, 6); sekmeAc('kafile')"); dp.wait_for_timeout(400)
    # ── Turu eski müşterilere duyur ──
    dp.evaluate("window.__acilan = []; window.open = function(u){ window.__acilan.push(u); return null; }; localStorage.clear(); sekmeAc('turlar')"); dp.wait_for_timeout(500)
    dp.locator('#sayfa-turlar .tur-item', has_text='umre-kis').locator('.tur-duyur-btn').click(); dp.wait_for_timeout(500)
    tdm = dp.input_value('#td_mesaj'); tdt = dp.inner_text('#sayfa-turlar')
    kontrol(dp.locator('.td-satir').count() == 3 and 'Yarın Doğan' not in tdt and '1 kişi izinsiz' in tdt and '{ad}' in tdm and 'ismailcosarturizm.com.tr/t/umre-kis.html' in tdm,
            'Tur duyurusu: yalnızca ileti izni ve telefonu olan müşteriler listeleniyor; hazır mesajda tur bağlantısı var', tdt[:200])
    dp.click('.td-link-insta'); dp.wait_for_timeout(200)
    kontrol(dp.evaluate('window.__sonKopya') == 'https://ismailcosarturizm.com.tr/t/umre-kis.html?utm_source=instagram', 'Tur duyurusu: paylaşım bağlantısı (Instagram için işaretli) kopyalanıyor', dp.evaluate('window.__sonKopya'))
    dp.fill('#td_mesaj', 'Merhaba {ad}, yeni tur!')
    dp.locator('.td-satir', has_text='Bugün Doğan').locator('.td-gonder').click(); dp.wait_for_timeout(300)
    acilan = dp.evaluate('window.__acilan')
    kontrol(len(acilan) == 1 and acilan[0] == 'https://wa.me/905321112233?text=Merhaba%20Bug%C3%BCn%20Do%C4%9Fan%2C%20yeni%20tur!',
            'Tur duyurusu: "WhatsApp ile gönder" kişinin numarasına, adı yerleştirilmiş (düzenlenmiş) mesajla açılıyor', acilan)
    kontrol('3 kişi · 1 gönderildi' in dp.inner_text('#td_sayi') and 'Gönderildi' in dp.locator('.td-satir', has_text='Bugün Doğan').inner_text() and dp.locator('.td-satir').last.get_attribute('data-id') == 'd1'
            and dp.input_value('#td_mesaj') == 'Merhaba {ad}, yeni tur!', 'Tur duyurusu: gönderilen kişi işaretlenip sona alınıyor; yazılan mesaj korunuyor')
    dp.select_option('#td_filtre', 'k5'); dp.wait_for_timeout(200)
    kontrol(dp.locator('.td-satir').count() == 2 and 'Tarihsiz' not in dp.inner_text('#sayfa-turlar'), 'Tur duyurusu: gruba göre süzülebiliyor')
    dp.evaluate("renderTurlar()"); dp.wait_for_timeout(400)
    dp.locator('#sayfa-turlar .tur-item', has_text='umre-kis').locator('.tur-duyur-btn').click(); dp.wait_for_timeout(500)
    kontrol('1 gönderildi' in dp.inner_text('#td_sayi') and dp.evaluate('document.documentElement.scrollWidth') <= 391 and not errs, 'Tur duyurusu: kime gönderildiği hatırlanıyor; telefonda taşmıyor', errs)
    # ── Tur sonu anket sonuçları ──
    dp.evaluate("""window.__DB.kafile_anketler = [
        { id: 1, kafile_id: 'k5', cihaz: 'c1', rehber: 5, otel: 3, genel: 5, yorum: 'Rehber <b>çok</b> ilgiliydi', olusturma: new Date().toISOString() },
        { id: 2, kafile_id: 'k5', cihaz: 'c2', rehber: 4, otel: 2, genel: 4, yorum: null, olusturma: new Date().toISOString() },
        { id: 3, kafile_id: 'baska', cihaz: 'c3', rehber: 1, otel: 1, genel: 1, yorum: 'başka grup', olusturma: new Date().toISOString() }];
      sekmeAc('kafile')"""); dp.wait_for_timeout(500)
    kontrol('(2 · 4,5★)' in dp.inner_text('.kafile-item .anket-btn'), 'Anket: Gruplar listesinde yanıt sayısı ve genel ortalama', dp.inner_text('.kafile-item .anket-btn'))
    dp.click('.kafile-item .anket-btn'); dp.wait_for_timeout(500)
    at = dp.inner_text('#sayfa-kafile'); ortlar = dp.locator('.anket-ort b').all_inner_texts()
    kontrol('2 yanıt' in at and [o.split()[0] for o in ortlar] == ['4,5', '2,5', '4,5'] and dp.locator('.anket-yorum-satir').count() == 1 and 'başka grup' not in at
            and '<b>çok</b>' in at and dp.locator('.anket-yorum-satir b').count() == 0 and dp.evaluate('document.documentElement.scrollWidth') <= 391 and not errs,
            'Anket: soru soru ortalama, yazılan yorumlar (HTML düz yazı), yalnızca o grubun yanıtları', [ortlar, errs])
    # ── Grup haritası (mobil uygulamadan konum paylaşımı + Kayboldum) ──
    dp.evaluate("""window.__DB.konum_paylasim = [
        { katilimci_id: 501, kafile_id: 'k5', ad: 'Ayşe <i>Deneme</i>', lat: 21.423, lng: 39.826, dogruluk: 20, zaman: new Date(Date.now() - 120000).toISOString() },
        { katilimci_id: 502, kafile_id: 'k5', ad: 'Eski Konum', lat: 21.425, lng: 39.829, dogruluk: 90, zaman: new Date(Date.now() - 3600000).toISOString() },
        { katilimci_id: 503, kafile_id: 'baska', ad: 'Başka Grup', lat: 21.4, lng: 39.8, zaman: new Date().toISOString() }];
      window.__DB.yardim_istekleri = [
        { id: 71, kafile_id: 'k5', ad: 'Fatma Deneme', lat: 21.418, lng: 39.83, cozuldu: false, zaman: new Date(Date.now() - 300000).toISOString() },
        { id: 72, kafile_id: 'k5', ad: 'Çözülmüş', lat: 21.418, lng: 39.83, cozuldu: true, zaman: new Date().toISOString() }];
      sekmeAc('kafile')"""); dp.wait_for_timeout(500)
    hs = dp.locator('.kafile-item .harita-ozet')
    kontrol(hs.count() >= 1 and '2' in hs.first.locator('.konum-sayisi').inner_text() and '1 açık yardım' in hs.first.inner_text() and 'harita-acil' in (hs.first.get_attribute('class') or ''),
            'Grup haritası: kartta konum paylaşan sayısı ve açık yardım isteği (kırmızı) görünüyor', hs.first.inner_text() if hs.count() else None)
    hs.first.click(); dp.wait_for_timeout(1200)
    ht = dp.inner_text('#sayfa-kafile')
    kontrol(dp.locator('.harita-kisi').count() == 2 and 'Başka Grup' not in ht and 'Ayşe <i>Deneme</i>' in ht and dp.locator('.harita-kisi i').count() == 0
            and dp.locator('.harita-yardim').count() == 1 and 'Çözülmüş' not in ht and '2 dk önce' in ht and dp.is_visible('#grupHaritasi'),
            'Grup haritası: yalnızca o grubun konumları (HTML düz yazı), açık yardım istekleri; harita alanı var', ht[:300])
    dp.locator('.harita-yardim button', has_text='Bulundu').click(); dp.wait_for_timeout(600)
    kontrol(dp.evaluate("window.__DB.yardim_istekleri.find(x => x.id === 71).cozuldu") is True and dp.locator('.harita-yardim').count() == 0,
            'Grup haritası: "Bulundu" yardım isteğini kapatıyor')
    kontrol(dp.evaluate('document.documentElement.scrollWidth') <= 391 and not errs, 'Grup haritası: telefonda taşmıyor, hata yok', errs)
    dp.click('button:has-text("← Gruplar")'); dp.wait_for_timeout(400)
    dp.evaluate("sekmeAc('kafile')"); dp.wait_for_timeout(400)
    # Telefonda uygulama görünümü: alt sekme çubuğu + "Diğer" menüsü
    kontrol(dp.is_visible('.mobil-alt') and dp.is_visible('.mobil-ust') and not dp.is_visible('.sidebar') and dp.locator('.mobil-alt button.active').get_attribute('data-m') == 'kafile',
            'Telefon: altta sekme çubuğu, üstte marka çubuğu; açık sekme işaretli')
    dp.click('.mobil-alt [data-m="ana"]'); dp.wait_for_timeout(300)
    kontrol(dp.is_visible('#sayfa-ana') and dp.locator('.mobil-alt button.active').get_attribute('data-m') == 'ana', 'Telefon: alt çubuktan Ana Sayfa açılıyor')
    dp.click('.mobil-alt [data-m="diger"]'); dp.wait_for_timeout(200)
    kontrol(dp.is_visible('#mobilDiger'), 'Telefon: "Diğer" menüsü açılıyor')
    dp.click('#mobilDiger button:has-text("Tur Listesi")'); dp.wait_for_timeout(400)
    kontrol(dp.is_visible('#sayfa-turlar') and not dp.is_visible('#mobilDiger') and dp.locator('.mobil-alt button.active').get_attribute('data-m') == 'diger', 'Telefon: Diğer → Tur Listesi açılıyor, menü kapanıyor')
    kontrol('Turlar' in dp.inner_text('.mobil-alt [data-m="diger"]'), 'Telefon: alt çubukta "Diğer" yerine açık sayfanın adı (Turlar) görünüyor')
    dp.click('.mobil-alt [data-m="diger"]'); dp.wait_for_timeout(200); dp.mouse.click(195, 100); dp.wait_for_timeout(200)
    kontrol(not dp.is_visible('#mobilDiger') and dp.evaluate('document.documentElement.scrollWidth') <= 391 and not errs, 'Telefon: Diğer menüsü boşluğa basınca kapanıyor; sayfa yana taşmıyor', errs)
    dp.close()

    # ── Rehber rolüyle giriş: yalnızca kafilesinin katılımcı/oda listesi ──
    for vp in [{'width': 1300, 'height': 900}, {'width': 390, 'height': 844}]:
        rp = b.new_page(viewport=vp); errs = []
        rp.on('pageerror', lambda e: errs.append(str(e)[:160]))
        rp.route('**cdn.jsdelivr.net/npm/@supabase/**', lambda r, q: r.fulfill(status=200, body=SAHTE, headers={'content-type': 'application/javascript'}))
        rp.route(re.compile(r'^https?://(?!localhost)'), lambda r, q: r.abort() if 'jsdelivr' not in q.url else r.fallback())
        rp.add_init_script("""window.confirm = function(){ return true; }; window.__ROL = 'rehber';
          window.__VERI_EK = function(){ window.__DB.kafileler = [{ id: 'k1', kod: 'KASIM-AAAAA', ad: 'Kasım Kafilesi', aktif: true, oteller: [{ sehir: 'Mekke', ad: 'Otel A' }], program: [] }];
            window.__DB.musteriler = [{ id: 'm1', ad: 'Ayşe Kaya', telefon: '0533', dogum_tarihi: '1950-01-02', ileti_izni: true }];
            window.__DB.kafile_katilimcilar = [{ id: 7, kafile_id: 'k1', musteri_id: 'm1', odalar: { Mekke: '512' } }]; };""")
        rp.goto(BASE + 'admin.html', wait_until='domcontentloaded'); rp.wait_for_timeout(300); rp.evaluate('window.__VERI_EK(); sekmeAc("kafile")'); rp.wait_for_timeout(500)
        gorunen = [x for x in ['ana', 'basvuru', 'turlar', 'duyuru', 'yorum', 'musteri', 'rehber', 'sehir'] if rp.is_visible('#btn-' + x)] + (['başlık'] if rp.locator('.nav-baslik:visible').count() else [])
        kontrol(rp.is_visible('#appDiv') and not gorunen and 'Gruplarım' in rp.inner_text('#btn-kafile'), f'Rehber ({vp["width"]}px): menüde yalnızca "Gruplarım" var', gorunen or errs)
        rp.evaluate("sekmeAc('basvuru')"); rp.wait_for_timeout(300)
        kontrol(rp.is_visible('#sayfa-kafile') and not rp.is_visible('#sayfa-basvuru'), 'Rehber: başka sekmeye geçemiyor')
        kontrol('Test · Rehber' in rp.inner_text('#kullaniciBilgi') and rp.is_visible('#kullaniciBilgi'), 'Rehber: sağ üstte kullanıcı adı ve rolü görünüyor', rp.inner_text('#kullaniciBilgi'))
        kontrol(rp.locator('.kafile-item').count() == 1 and rp.locator('.kafile-item button').count() == 1, 'Rehber: kafilede düzenle/sil/duyuru yok, yalnızca "Katılımcılar ve odalar"')
        h = rp.get_attribute('.kafile-item a.rehber-paylas', 'href') or ''
        kontrol('KASIM-AAAAA' in rp.inner_text('.kafile-item') and h.startswith('https://wa.me/?text=') and 'kafile%2F%23KASIM-AAAAA' in h, 'Rehber: misafir kodu görünüyor, "Misafirlere linki gönder" WhatsApp bağlantısı kodlu')
        rp.locator('.kafile-item button').click(); rp.wait_for_timeout(400)
        kontrol(rp.locator('#kt_kart').count() == 0 and rp.locator('summary', has_text='Excel').count() == 0 and rp.locator('.katilimci-satir button', has_text='Çıkar').count() == 0
                and rp.locator('.katilimci-satir').count() == 1, 'Rehber: listeyi görüyor; ekleme, Excel ve çıkarma yok', errs)
        rp.evaluate("window.__islem = []"); rp.locator('.katilimci-satir').get_by_role('button', name='Düzenle').click(); rp.wait_for_timeout(200)
        kontrol(rp.locator('#kt_izin').count() == 0 and rp.input_value('#kt_kart .kt_oda') == '512', 'Rehber: düzenleme formu açılıyor (ileti izni alanı yok)')
        rp.fill('#kt_kart .kt_oda', '520'); rp.fill('#kt_tel', '0533 999 88 77'); rp.locator('#kt_kart').get_by_role('button', name=re.compile('Kaydet')).click(); rp.wait_for_timeout(500)
        isl = rp.evaluate('window.__islem')
        mu = [i for i in isl if i['tablo'] == 'musteriler' and i['tur'] == 'update']; ku = [i for i in isl if i['tablo'] == 'kafile_katilimcilar' and i['tur'] == 'update']
        kontrol(len(mu) == 1 and 'ileti_izni' not in mu[0]['veri'] and mu[0]['veri']['telefon'] == '0533 999 88 77' and len(ku) == 1 and ku[0]['veri'] == {'odalar': {'Mekke': {'no': '520'}}, 'veli_id': None}
                and not [i for i in isl if i['tur'] in ('insert', 'delete')] and not errs, 'Rehber: oda ve telefonu düzeltebiliyor (izin değişmiyor, ekleme/silme yok)', errs)
        rp.evaluate("window.__paylasilan = null; navigator.share = function(v){ window.__paylasilan = v; return Promise.resolve(); }")
        rp.get_by_role('button', name=re.compile('Listeyi paylaş')).click(); rp.wait_for_timeout(200)
        pv = rp.evaluate('window.__paylasilan') or {}
        kontrol('Oda 520' in (pv.get('text') or '') and 'Ayşe Kaya' in pv.get('text', '') and 'oda listesi' in (pv.get('title') or ''), 'Rehber: "Listeyi paylaş" telefonun paylaş menüsünü oda listesiyle açıyor', pv)
        kontrol(rp.locator('#odaGirBtn').count() == 1, 'Rehber: "Oda numaralarını gir" butonu var')
        rp.evaluate("KT.liste.forEach(x => x.kat.odalar = {}); window.__paylasilan = null"); rp.get_by_role('button', name=re.compile('Listeyi paylaş')).click(); rp.wait_for_timeout(200)
        pt = (rp.evaluate('window.__paylasilan') or {}).get('text', '')
        kontrol('katılımcı listesi' in pt and '\n1. Ayşe Kaya' in pt and 'Oda numaraları henüz belli değil' in pt and '🏨' not in pt, 'Rehber: oda girilmemişse paylaşılan metin sade numaralı isim listesi', pt)
        kontrol(rp.evaluate('document.documentElement.scrollWidth') <= vp['width'] + 1, 'Rehber: sayfa yana taşmıyor')
        kontrol(not rp.is_visible('.mobil-alt'), 'Rehber: alt sekme çubuğu yok (tek ekranı var)')
        kontrol(rp.locator('.anket-btn').count() == 0, 'Rehber: anket sonuçları butonu yok')
        rp.evaluate("sekmeAc('kafile')"); rp.wait_for_timeout(400)
        kontrol(rp.get_by_text('Çıkış', exact=False).locator('visible=true').count() == 1, 'Rehber: tek bir "Çıkış" var (menüde tekrar yok)')
        kontrol(rp.evaluate("getComputedStyle(document.querySelector('.rehber-paylas')).textAlign") == 'center', 'Rehber: "Misafirlere linki gönder" yazısı ortalı')
        rp.close()
    # Hareketsizlikte otomatik çıkış: son hareket 31 dk önceyse panel açılmaz, giriş ekranında açıklama çıkar; 5 dk önceyse panel açılır
    for dk, acik in [(31, False), (5, True)]:
        p2 = b.new_page(viewport={'width': 1300, 'height': 900}); e2 = []
        p2.on('pageerror', lambda e: e2.append(str(e)[:160]))
        p2.route('**cdn.jsdelivr.net/npm/@supabase/**', lambda r, q: r.fulfill(status=200, body=SAHTE, headers={'content-type': 'application/javascript'}))
        p2.route(re.compile(r'^https?://(?!localhost)'), lambda r, q: r.abort() if 'jsdelivr' not in q.url else r.fallback())
        p2.add_init_script(f"try {{ localStorage.setItem('admin-son-hareket', String(Date.now() - {dk} * 60000)); }} catch (e) {{}}")
        p2.goto(BASE + 'admin.html', wait_until='domcontentloaded'); p2.wait_for_timeout(1000)
        if acik: kontrol(p2.is_visible('#appDiv') and not e2, 'Otomatik çıkış: 5 dakikalık aradan sonra panel açık kalıyor', e2)
        else: kontrol(not p2.is_visible('#appDiv') and 'oturumunuz kapatıldı' in p2.inner_text('#loginErr') and 'dakika' not in p2.inner_text('#loginErr') and not e2, 'Otomatik çıkış: 30 dakikadan uzun hareketsizlikte oturum kapanıyor, giriş ekranında süre vermeden kısa not', e2)
        p2.close()

    # ── Biletler ve kişisel linkler ──
    tp = b.new_page(viewport={'width': 1300, 'height': 900}); errs = []
    tp.on('pageerror', lambda e: errs.append(str(e)[:160]))
    tp.route('**cdn.jsdelivr.net/npm/@supabase/**', lambda r, q: r.fulfill(status=200, body=SAHTE, headers={'content-type': 'application/javascript'}))
    tp.route(re.compile(r'^https?://(?!localhost)'), lambda r, q: r.abort() if 'jsdelivr' not in q.url else r.fallback())
    tp.add_init_script('window.__onay = []; window.confirm = function(m){ window.__onay.push(m); return true; };')
    # Sahte yazı okuyucu (Tesseract): dosya adına göre biletteki metni döndürür
    SAHTE_OCR = "window.Tesseract = { createWorker: function(){ return Promise.resolve({ recognize: function(f){ var m = { 'bilet_foto_1.gif': 'GUEST SEX SEAT\\nÇOCUK/DENEME M 386', 'deneme_kisi_bir_tren.gif': 'GUEST\\nBİR/DENEME KİŞİ' }; var t = f && f.name ? (m[f.name] || '') : ((window.__pdfMetin || []).shift() || ''); return Promise.resolve({ data: { text: t } }); } }); } };"
    tp.route('**cdn.jsdelivr.net/npm/tesseract.js@**', lambda r, q: r.fulfill(status=200, body=SAHTE_OCR, headers={'content-type': 'application/javascript'}))
    tp.goto(BASE + 'admin.html', wait_until='domcontentloaded'); tp.wait_for_timeout(400)
    tp.evaluate("""window.__DB.kafileler = [{ id: 'k8', kod: 'ARALIK-TTTTT', ad: 'Aralık Umre', aktif: true, tur_turu: 'umre', baslangic: '2026-12-10', bitis: '2026-12-20', oteller: [{ sehir: 'Mekke', ad: 'A', giris: '2026-12-10', cikis: '2026-12-17' }], program: [{ tarih: '2026-12-18', saat: '22:20', baslik: 'ERKEKLERİN RAVZA RANDEVUSU', yer: 'OTEL LOBİSİ' }, { tarih: '2026-12-18', saat: '16:00', baslik: 'BAYANLARIN RAVZA RANDEVUSU', yer: 'OTEL LOBİSİ' }] }];
      window.__DB.musteriler = [{ id: 'm81', ad: 'Deneme Kişi Bir', telefon: '0532 111 22 33', dogum_tarihi: '1970-01-01' }, { id: 'm82', ad: 'Deneme Çocuk', telefon: null, dogum_tarihi: '2016-05-01' }, { id: 'm83', ad: 'Deneme Kişi Üç', telefon: '', dogum_tarihi: null }];
      window.__DB.kafile_katilimcilar = [{ id: 801, kafile_id: 'k8', musteri_id: 'm81', erisim: 'aaaaaaaaaaaaaaaa', kullanici_adi: 'denemeb', sifre: 'denemeb123', son_giris: '2026-12-02T18:10:00Z', odalar: {} }, { id: 802, kafile_id: 'k8', musteri_id: 'm82', erisim: 'bbbbbbbbbbbbbbbb', odalar: {} }, { id: 803, kafile_id: 'k8', musteri_id: 'm83', erisim: 'cccccccccccccccc', odalar: {} }];
      window.__DB.kafile_biletler = []; sekmeAc('kafile'); kafileKatilimcilar('k8');""")
    tp.wait_for_timeout(500); tp.click('#biletModuBtn'); tp.wait_for_timeout(300)
    yet = tp.locator('.bilet-satir[data-kat="801"]'); coc = tp.locator('.bilet-satir[data-kat="802"]'); ucu = tp.locator('.bilet-satir[data-kat="803"]')
    h = yet.locator('a.kisisel-link').get_attribute('href') or ''
    from urllib.parse import unquote as _uq
    kontrol(tp.locator('.bilet-satir').count() == 3 and h.startswith('https://wa.me/905321112233?text=') and '#ARALIK-TTTTT~aaaaaaaaaaaaaaaa' in _uq(h) and 'Deneme Kişi Bir' in _uq(h) and not errs,
            'Biletler: kişisel link WhatsApp\'ta kişinin numarasına, kendi erişim koduyla hazırlanıyor', (_uq(h)[:120], errs))
    kontrol('Kullanıcı adınız: denemeb' in _uq(h) and 'Şifreniz: denemeb123' in _uq(h) and 'denemeb123' in yet.locator('.giris-bilgi').inner_text(),
            'Biletler: kullanıcı adı ve şifre tabloda görünüyor ve WhatsApp mesajında yazıyor')
    kontrol(coc.locator('a.kisisel-link').count() == 0 and coc.locator('.link-kopyala').count() == 1 and 'yaş' not in coc.inner_text() and ucu.locator('.link-kopyala').count() == 1,
            'Biletler: yaş kuralı yok; telefonu olmayana yalnızca "Kopyala"', coc.inner_text()[:80])
    kontrol(yet.locator('.ekleyebilir-sec').count() == 1, 'Biletler: "Başkasını ekleyebilir" kutusu var')
    kontrol(yet.locator('.son-giris .giris-var').count() == 1 and '2 Ara' in yet.locator('.son-giris').text_content() and ucu.locator('.son-giris .giris-yok').count() == 1,
            'Biletler: "Son giriş" sütunu giriş yapanı tarihle, girmeyeni "Henüz girmedi" gösteriyor', (yet.locator('.son-giris').text_content(), ucu.locator('.son-giris').text_content()))
    tp.evaluate('window.__islem = []'); yet.locator('.ekleyebilir-sec').check(); tp.wait_for_timeout(300)
    ek_up = [i for i in tp.evaluate('window.__islem') if i['tablo'] == 'kafile_katilimcilar' and i['tur'] == 'update']
    kontrol(ek_up and ek_up[0]['veri'] == {'ekleyebilir': True} and ek_up[0]['filtre'] == [['id', 801]], 'Biletler: "Başkasını ekleyebilir" işaretlenince kaydediliyor', ek_up)
    # Kişi formunda "Birlikte görüneceği kişi"
    tp.click('#biletModuBtn'); tp.wait_for_timeout(200); tp.evaluate("katilimciDuzenle(802)"); tp.wait_for_timeout(300)
    _sec = [o for o in tp.locator('#kt_veli option').evaluate_all("l => l.map(o => o.value)")]
    kontrol(tp.locator('#kt_veli').count() == 1 and '801' in _sec and '802' not in _sec, 'Kişi formu: "Birlikte görüneceği kişi" seçimi var (kişinin kendisi listede yok)', _sec)
    tp.evaluate('window.__islem = []'); tp.select_option('#kt_veli', '801'); tp.evaluate("katilimciKaydet()"); tp.wait_for_timeout(600)
    up = [i for i in tp.evaluate('window.__islem') if i['tablo'] == 'kafile_katilimcilar' and i['tur'] == 'update']
    kontrol(up and up[0]['veri'].get('veli_id') == 801 and up[0]['filtre'] == [['id', 802]], 'Kişi formu: birlikte görüneceği kişi kaydediliyor', up[:1])
    tp.click('#biletModuBtn'); tp.wait_for_timeout(300)
    yet = tp.locator('.bilet-satir[data-kat="801"]'); coc = tp.locator('.bilet-satir[data-kat="802"]')
    h2 = _uq(yet.locator('a.kisisel-link').get_attribute('href') or '')
    kontrol('Deneme Kişi Bir ile birlikte' in coc.inner_text() and coc.locator('.link-kopyala, a.kisisel-link, .ekleyebilir-sec').count() == 0 and '—' in coc.locator('.giris-bilgi').inner_text()
            and 'Deneme Çocuk' in yet.inner_text() and 'Deneme Çocuk bilgileri de bu bağlantıda' in h2,
            'Biletler: bağlanan kişiye ayrı link yok; bağlandığı kişinin satırında ve mesajında görünüyor', coc.inner_text()[:80])
    tp.fill('#bl_baslik', 'Haremeyn treni · Mekke → Medine'); tp.fill('#bl_tarih', '2026-12-17'); tp.fill('#bl_saat', '15:20')
    tp.set_input_files('#bl_dosya', [os.path.join(HERE, 'dosya', 'deneme_kisi_bir_tren.gif'), os.path.join(HERE, 'dosya', 'qrsiz_bilet.png'), os.path.join(HERE, 'dosya', 'bilet_foto_1.gif')]); tp.wait_for_timeout(3000)
    sec = tp.locator('.bl_kisi'); yb = tp.locator('.yeni-bilet')
    kontrol(yb.count() == 3 and tp.locator('.bl-qr-ok').count() == 2 and tp.locator('.bl-qr-yok').count() == 1 and sec.nth(0).input_value() == '801' and sec.nth(1).input_value() == '' and tp.input_value('#bl_baslik').startswith('Haremeyn') and not errs,
            'Biletler: resimlerden QR okunuyor (okunamayan işaretli), kişi tahmin ediliyor, başlık korunuyor', errs)
    kontrol(sec.nth(2).input_value() == '802' and 'ÇOCUK/DENEME' in yb.nth(2).inner_text() and 'isim okunamadı' in yb.nth(1).inner_text() and tp.locator('.bl-uyusmaz').count() == 0,
            'Biletler: biletteki isim (SOYAD/AD) resimden okunuyor ve kişi kendiliğinden seçiliyor; okunamayanda not çıkıyor', [yb.nth(i).inner_text()[:80] for i in range(3)])
    sec.nth(2).select_option('803'); tp.wait_for_timeout(200)
    kontrol(tp.locator('.yeni-bilet').nth(2).locator('.bl-uyusmaz').count() == 1, 'Biletler: biletteki isimle uyuşmayan kişi seçilince kırmızı uyarı çıkıyor')
    tp.evaluate('window.__islem = []; window.__onay = []'); tp.locator('.yeni-bilet').nth(1).locator('select').select_option('802'); tp.wait_for_timeout(150)
    tp.evaluate("window.confirm = function(m){ window.__onay.push(m); return false; }; 0"); tp.click('#biletKaydetBtn'); tp.wait_for_timeout(300)
    on = tp.evaluate('window.__onay')
    kontrol(on and 'ÇOCUK/DENEME' in on[0] and 'Deneme Kişi Üç' in on[0] and not [i for i in tp.evaluate('window.__islem') if i['tablo'] == 'kafile_biletler'],
            'Biletler: uyuşmazlık varken kaydetmeden önce soruyor; "Hayır" denirse kaydetmiyor', on)
    tp.evaluate("window.confirm = function(m){ window.__onay.push(m); return true; }; 0")
    tp.locator('.yeni-bilet').nth(2).locator('[onclick*="splice"]').click(); tp.wait_for_timeout(200); sec = tp.locator('.bl_kisi')
    sec.nth(1).select_option(''); tp.wait_for_timeout(150)
    tp.evaluate('window.__islem = []'); tp.click('#biletKaydetBtn'); tp.wait_for_timeout(300)
    kontrol(not [i for i in tp.evaluate('window.__islem') if i['tablo'] == 'kafile_biletler'], 'Biletler: kişisi seçilmemiş bilet varken kaydetmiyor')
    sec.nth(1).select_option('802'); tp.click('#biletKaydetBtn'); tp.wait_for_timeout(600)
    ek = [i for i in tp.evaluate('window.__islem') if i['tablo'] == 'kafile_biletler' and i['tur'] == 'insert']
    v = ek[0]['veri'] if ek else []
    kontrol(len(v) == 2 and v[0]['katilimci_id'] == 801 and v[0]['qr'] == 'HHR|03152|2026-12-20|C013|S385|ADMIN' and v[0]['resim'].startswith('data:image/jpeg') and v[0]['tarih'] == '2026-12-17' and v[0]['saat'] == '15:20'
            and v[1]['katilimci_id'] == 802 and v[1]['qr'] is None and len(v[0]['resim']) < 200000,
            'Biletler: kaydedince her bilet kişisine QR metni, küçültülmüş resim, tarih ve saatle ekleniyor', [(x['katilimci_id'], x['qr'], len(x['resim'])) for x in v])
    kontrol(tp.locator('.bilet-satir[data-kat="801"] .bilet-cip').count() == 1 and tp.locator('.bilet-satir[data-kat="802"] .bilet-cip').count() == 1 and not errs,
            'Biletler: kaydedilen biletler kişilerin satırında görünüyor', errs)
    bid = tp.evaluate("window.__DB.kafile_biletler[0].id"); tp.evaluate('window.__islem = []')
    tp.locator('.bilet-satir[data-kat="801"] .bilet-sil').click(); tp.wait_for_timeout(400)
    sl = [i for i in tp.evaluate('window.__islem') if i['tablo'] == 'kafile_biletler' and i['tur'] == 'delete']
    kontrol(sl and sl[0]['filtre'] == [['id', bid]], 'Biletler: × ile yalnızca o bilet siliniyor', sl)
    tp.fill('#bl_tarih', '2027-12-17'); tp.set_input_files('#bl_dosya', [os.path.join(HERE, 'dosya', 'deneme_kisi_bir_tren.gif')]); tp.wait_for_timeout(1500)
    tp.evaluate("window.__islem = []; window.__onay = []; window.confirm = function(m){ window.__onay.push(m); return false; }; 0")
    tp.click('#biletKaydetBtn'); tp.wait_for_timeout(300); on = tp.evaluate('window.__onay')
    kontrol(on and 'grubun tarihleri dışında' in on[0] and not [i for i in tp.evaluate('window.__islem') if i['tablo'] == 'kafile_biletler'],
            'Biletler: grubun tarihleri dışındaki tarihte (ör. yanlış yıl) kaydetmeden önce uyarıyor', on)
    tp.evaluate("window.confirm = function(m){ window.__onay.push(m); return true; }; 0")
    # Aynı QR birden çok belgede çıkarsa (kişiye özel değil) kullanılmıyor
    tp.evaluate("KT.yeniBilet = []; katilimciCiz(); 0"); tp.select_option('#bl_tur', 'vize'); _f = os.path.join(HERE, 'dosya', 'deneme_kisi_bir_tren.gif')
    tp.set_input_files('#bl_dosya', [_f, _f]); tp.wait_for_timeout(1500)
    kontrol(tp.locator('.yeni-bilet').count() == 2 and tp.locator('.bl-qr-ortak').count() == 2 and tp.locator('.bl-qr-ok').count() == 0 and tp.evaluate("KT.yeniBilet.every(b => !b.qr)"),
            'Vize: birden çok sayfada aynı çıkan QR kişiye özel sayılmıyor, kaydedilmiyor (resim gösterilir)')
    tp.evaluate("KT.yeniBilet = []; katilimciCiz(); 0")
    # Vize: herkesin vizesi tek PDF'te → her sayfa ayrı belge, isim (AD SOYAD) ve QR okunuyor
    tp.evaluate("KT.yeniBilet = []; katilimciCiz(); window.__pdfMetin = ['KINGDOM OF SAUDI ARABIA\\nVISA\\nName: DENEME KISI BIR\\nPassport No', 'KINGDOM OF SAUDI ARABIA\\nName : DENEME KISI UC']; 0"); tp.wait_for_timeout(200)
    kontrol('vize' in tp.locator('#bl_tur option').evaluate_all("l => l.map(o => o.value)") and 'pdf' in (tp.get_attribute('#bl_dosya', 'accept') or ''), 'Vize: türlerde "Vize" var, dosya seçimi PDF kabul ediyor')
    tp.select_option('#bl_tur', 'vize'); tp.fill('#bl_baslik', ''); tp.fill('#bl_tarih', ''); tp.fill('#bl_saat', '')
    tp.set_input_files('#bl_dosya', [os.path.join(HERE, 'dosya', 'vizeler.pdf')]); tp.wait_for_selector('.yeni-bilet', timeout=15000); tp.wait_for_timeout(800)
    yb = tp.locator('.yeni-bilet'); sec = tp.locator('.bl_kisi')
    kontrol(yb.count() == 2 and 'sayfa 1' in yb.nth(0).inner_text() and 'sayfa 2' in yb.nth(1).inner_text() and tp.locator('.bl-qr-ok').count() == 2
            and [q[:48] for q in tp.evaluate("KT.yeniBilet.map(b => b.qr)")] == ['https://vize.ornek.gov.sa/Home/Sorgu?AppNo=E0000', 'https://vize.ornek.gov.sa/Home/Sorgu?AppNo=E0000'] and tp.evaluate("KT.yeniBilet[0].qr !== KT.yeniBilet[1].qr && KT.yeniBilet[0].qr.includes('E000000001')")
            and sec.nth(0).input_value() == '801' and sec.nth(1).input_value() == '803' and 'DENEME KİŞİ ÜÇ' in yb.nth(1).inner_text() and not errs,
            'Vize: PDF sayfa sayfa açılıyor; sayfadaki iki QR kodundan herkeste aynı olan değil kişiye özel (küçük, sık desenli) olan seçiliyor; ad soyad okunup kişi kendiliğinden seçiliyor', ([yb.nth(i).inner_text()[:90] for i in range(yb.count())], errs))
    tp.evaluate('window.__islem = []; window.__onay = []'); tp.click('#biletKaydetBtn'); tp.wait_for_timeout(600)
    ek = [i for i in tp.evaluate('window.__islem') if i['tablo'] == 'kafile_biletler' and i['tur'] == 'insert']; v = ek[0]['veri'] if ek else []
    kontrol(len(v) == 2 and all(x['tur'] == 'vize' and x['baslik'] == 'Vize' for x in v) and v[0]['katilimci_id'] == 801 and v[1]['katilimci_id'] == 803 and v[0]['qr']
            and v[0]['resim'].startswith('data:image/jpeg') and not tp.evaluate('window.__onay') and tp.locator('.bilet-satir[data-kat="803"] .bilet-cip', has_text='🛂').count() == 1,
            'Vize: kaydedince "Vize" başlığıyla kişilere ekleniyor, tarih uyarısı sormuyor, tabloda 🛂 ile görünüyor', ([(x['tur'], x['baslik'], x['katilimci_id']) for x in v], tp.evaluate('window.__onay')))
    # Aynı PDF yeniden yüklenince eski vizeler yenisiyle değiştiriliyor
    _eski = tp.evaluate("window.__DB.kafile_biletler.filter(b => b.tur === 'vize').map(b => b.id)")
    tp.evaluate("window.__pdfMetin = ['Name: DENEME KISI BIR', 'Name : DENEME KISI UC']; 0"); tp.select_option('#bl_tur', 'vize')
    tp.set_input_files('#bl_dosya', [os.path.join(HERE, 'dosya', 'vizeler.pdf')]); tp.wait_for_selector('.yeni-bilet', timeout=15000); tp.wait_for_timeout(800)
    tp.evaluate('window.__islem = []; window.__onay = []'); tp.click('#biletKaydetBtn'); tp.wait_for_timeout(800)
    _sil = [i for i in tp.evaluate('window.__islem') if i['tablo'] == 'kafile_biletler' and i['tur'] == 'delete']
    kontrol(tp.evaluate('window.__onay') and 'daha önce yüklenmiş vizesi' in tp.evaluate('window.__onay')[0] and _sil and sorted(_sil[0]['filtre'][0][1]) == sorted(_eski)
            and tp.locator('.bilet-satir[data-kat="801"] .bilet-cip', has_text='🛂').count() == 1,
            'Vize: yeniden yüklenince sorup eski vizeleri yenisiyle değiştiriyor (kişide tek vize kalıyor)', (tp.evaluate('window.__onay'), _sil, _eski))
    # Giriş belgesi (Ravza): program satırına bağlanıyor
    tp.select_option('#bl_tur', 'giris'); tp.wait_for_timeout(100)
    _ops = tp.locator('#bl_etkinlik option').all_text_contents()
    kontrol(len(_ops) == 3 and 'BAYANLARIN RAVZA' in _ops[1] and '16:00' in _ops[1] and 'ERKEKLERİN' in _ops[2],
            'Giriş belgesi: "Programdaki etkinlik" listesinde grubun program satırları tarih/saat sırasıyla var', _ops)
    tp.select_option('#bl_etkinlik', '0'); tp.wait_for_timeout(200)
    kontrol(tp.input_value('#bl_baslik') == 'BAYANLARIN RAVZA RANDEVUSU' and tp.input_value('#bl_tarih') == '2026-12-18' and tp.input_value('#bl_saat') == '16:00' and tp.input_value('#bl_tur') == 'giris',
            'Giriş belgesi: etkinlik seçilince başlık, tarih ve saat kendiliğinden doluyor')
    tp.set_input_files('#bl_dosya', [os.path.join(HERE, 'dosya', 'deneme_kisi_bir_tren.gif')]); tp.wait_for_selector('.yeni-bilet', timeout=10000); tp.wait_for_timeout(500)
    tp.evaluate('window.__islem = []; window.__onay = []'); tp.click('#biletKaydetBtn'); tp.wait_for_timeout(700)
    ek = [i for i in tp.evaluate('window.__islem') if i['tablo'] == 'kafile_biletler' and i['tur'] == 'insert']; v = ek[0]['veri'] if ek else []
    kontrol(len(v) == 1 and v[0]['tur'] == 'giris' and v[0]['etkinlik'] == {'tarih': '2026-12-18', 'saat': '16:00', 'baslik': 'BAYANLARIN RAVZA RANDEVUSU'} and v[0]['baslik'] == 'BAYANLARIN RAVZA RANDEVUSU'
            and tp.locator('.bilet-satir[data-kat="801"] .bilet-etkinlik').count() == 1,
            'Giriş belgesi: kaydedilince program satırına bağlanıyor, tabloda 📌 ile görünüyor', v[0] if v else tp.evaluate('window.__onay'))
    # Grup bileti: tek belge gruptaki herkese
    tp.select_option('#bl_tur', 'ucak'); tp.select_option('#bl_etkinlik', ''); tp.fill('#bl_baslik', 'ESB-JED, MED-ESB'); tp.fill('#bl_tarih', '2026-12-10'); tp.fill('#bl_saat', '13:20')
    tp.set_input_files('#bl_dosya', [os.path.join(HERE, 'dosya', 'bilet_foto_1.gif')]); tp.wait_for_selector('.yeni-bilet', timeout=10000); tp.wait_for_timeout(500)
    _n = tp.evaluate('KT.liste.length')
    tp.check('.bl_herkes'); tp.wait_for_timeout(200)
    kontrol(tp.locator('.bl_kisi').is_disabled() and str(_n) in tp.locator('.yeni-bilet').inner_text(), 'Grup bileti: "Gruptaki herkese ekle" işaretlenince kişi seçimi kapanıyor, kişi sayısı yazıyor')
    tp.evaluate('window.__islem = []; window.__onay = []'); tp.click('#biletKaydetBtn'); tp.wait_for_timeout(700)
    ek = [i for i in tp.evaluate('window.__islem') if i['tablo'] == 'kafile_biletler' and i['tur'] == 'insert']; v = ek[0]['veri'] if ek else []
    kontrol(len(v) == _n and sorted(x['katilimci_id'] for x in v) == sorted(tp.evaluate('KT.liste.map(x => x.kat.id)')) and all(x['tur'] == 'ucak' and x['baslik'] == 'ESB-JED, MED-ESB' for x in v)
            and tp.evaluate('window.__onay') and 'hepsine' in tp.evaluate('window.__onay')[0],
            'Grup bileti: kaydedince sorup aynı belgeyi gruptaki herkese ayrı ayrı ekliyor', (len(v), _n, tp.evaluate('window.__onay')))
    # Uçak rezervasyon PDF'i: PNR, uçuşlar ve kişi kişi bilet numarası; PDF'in kendisi kaydedilmiyor
    tp.set_input_files('#bl_rez', [os.path.join(HERE, 'dosya', 'rezervasyon.pdf')]); tp.wait_for_selector('.rez-satir', timeout=15000); tp.wait_for_timeout(300)
    _rs = tp.locator('.rez-satir'); _rt = [_rs.nth(i).inner_text() for i in range(_rs.count())]
    kontrol(_rs.count() == 3 and 'TST123' in tp.locator('.rez-kutu').inner_text() and 'VF1567' in tp.locator('.rez-kutu').inner_text() and '✅ Deneme Kişi Bir' in _rt[0] and '✅ Deneme Çocuk' in _rt[1]
            and tp.locator('.rez-eslesmedi').count() == 1 and 'Deneme Kişi Üç' in tp.locator('.rez-eksik').inner_text() and not errs,
            'Rezervasyon PDF: PNR, uçuşlar ve bilet numaraları okunuyor; satıra bölünmüş isim dahil kişiler eşleşiyor, eşleşmeyen ve PDF\'te olmayan gösteriliyor', (_rt, errs))
    tp.evaluate('window.__islem = []; window.__onay = []'); tp.click('#rezKaydetBtn'); tp.wait_for_timeout(800)
    ek = [i for i in tp.evaluate('window.__islem') if i['tablo'] == 'kafile_biletler' and i['tur'] == 'insert']; v = ek[0]['veri'] if ek else []
    _sil = [i for i in tp.evaluate('window.__islem') if i['tablo'] == 'kafile_biletler' and i['tur'] == 'delete']
    _b801 = sorted((x['tarih'], x['saat'], x['baslik']) for x in v if x['katilimci_id'] == 801)
    kontrol(len(v) == 4 and all(x['resim'] is None and x['qr'] is None and x['tur'] == 'ucak' for x in v)
            and _b801 == [('2026-12-10', '13:20', 'VF1567 · Ankara → Cidde · PNR TST123 · Bilet 204-1111111111'), ('2026-12-20', '20:05', 'VF570 · Medine → Ankara · PNR TST123 · Bilet 204-1111111111')]
            and _sil and tp.evaluate('window.__onay') and 'uçuş eklenecek' in tp.evaluate('window.__onay')[0],
            'Rezervasyon PDF: her kişiye gidiş ve dönüş ayrı uçuş olarak (PNR + kendi bilet no) ekleniyor, resim kaydedilmiyor, eski uçak biletleri kaldırılıyor', (_b801, len(v), _sil[:1]))
    tp.set_viewport_size({'width': 390, 'height': 844}); tp.wait_for_timeout(200)
    kontrol(tp.evaluate('document.documentElement.scrollWidth') <= 391, 'Biletler: telefonda sayfa taşmıyor')
    tp.close()
    # Yarışma puan listesi
    yp = b.new_page(viewport={'width': 1300, 'height': 900}); errs = []
    yp.on('pageerror', lambda e: errs.append(str(e)[:160]))
    yp.route('**cdn.jsdelivr.net/npm/@supabase/**', lambda r, q: r.fulfill(status=200, body=SAHTE, headers={'content-type': 'application/javascript'}))
    yp.route(re.compile(r'^https?://(?!localhost)'), lambda r, q: r.abort() if 'jsdelivr' not in q.url else r.fallback())
    yp.goto(BASE + 'admin.html', wait_until='domcontentloaded'); yp.wait_for_timeout(400)
    yp.evaluate("""window.__DB.kafileler = [{ id: 'k9', kod: 'YR-TEST1', ad: 'Yarışma Grubu', aktif: true, tur_turu: 'umre', yarisma_konusu: 'umre', baslangic: '2026-12-10', bitis: '2026-12-20', oteller: [], program: [] }];
      window.__DB.yarisma_oyuncular = [{ kafile_id: 'k9', oyuncu: 'kisi-000001', ad: 'Deneme Kayıtlı', katilimci_id: 1 }, { kafile_id: 'k9', oyuncu: 'cihazabcdefgh', ad: 'Takma <b>Ad</b>', katilimci_id: null }, { kafile_id: 'k9', oyuncu: 'cihazbos12345', ad: 'Hiç Oynamadı', katilimci_id: null }];
      window.__DB.yarisma_cevaplar = [{ kafile_id: 'k9', oyuncu: 'kisi-000001', dogru: true, zaman: '2026-12-11T08:00:00Z' }, { kafile_id: 'k9', oyuncu: 'kisi-000001', dogru: true, zaman: '2026-12-11T09:00:00Z' }, { kafile_id: 'k9', oyuncu: 'kisi-000001', dogru: false, zaman: '2026-12-11T10:00:00Z' },
        { kafile_id: 'k9', oyuncu: 'cihazabcdefgh', dogru: true, zaman: '2026-12-11T07:00:00Z' }];
      sekmeAc('kafile'); renderKafileler();""")
    yp.wait_for_timeout(600)
    kontrol(yp.locator('.yarisma-btn').count() == 1, 'Yarışma listesi: yarışması açık grupta "🏆 Yarışma" düğmesi var', errs)
    yp.click('.yarisma-btn'); yp.wait_for_timeout(500)
    rows = yp.locator('.yarisma-satir')
    kontrol(rows.count() == 2 and 'Deneme Kayıtlı' in rows.nth(0).inner_text() and 'kayıtlı' in rows.nth(0).inner_text() and '20' in rows.nth(0).inner_text() and '2 / 3' in rows.nth(0).inner_text()
            and 'Takma <b>Ad</b>' in rows.nth(1).inner_text() and 'takma ad' in rows.nth(1).inner_text() and 'Hiç Oynamadı' not in yp.inner_text('#sayfa-kafile') and not errs,
            'Yarışma listesi: puana göre sıralı, kayıtlı/takma ad ayrımı, doğru/cevap sayısı; hiç oynamayan yok', [rows.nth(i).inner_text() for i in range(rows.count())])
    kontrol(yp.locator('.skor-podyum .podyum-kisi').count() == 2 and 'Deneme Kayıtlı' in yp.locator('.skor-podyum').text_content(),
            'Skorbord: grup sekmesinde ilk üç için podyum var', yp.locator('.skor-podyum').text_content() if yp.locator('.skor-podyum').count() else None)
    # İkinci grup + genel skorbord
    yp.evaluate("""window.__DB.kafileler.push({ id: 'k10', kod: 'YR-TEST2', ad: 'İkinci Grup', aktif: true, tur_turu: 'umre', yarisma_konusu: 'umre', baslangic: '2026-12-08', bitis: '2026-12-22', oteller: [], program: [] });
      window.__DB.yarisma_oyuncular.push({ kafile_id: 'k10', oyuncu: 'kisi-000002', ad: 'Öteki Gruptan', katilimci_id: 2 });
      window.__DB.yarisma_cevaplar.push({ kafile_id: 'k10', oyuncu: 'kisi-000002', dogru: true, zaman: '2026-12-11T06:00:00Z' }, { kafile_id: 'k10', oyuncu: 'kisi-000002', dogru: true, zaman: '2026-12-11T06:30:00Z' }, { kafile_id: 'k10', oyuncu: 'kisi-000002', dogru: true, zaman: '2026-12-11T06:40:00Z' });
      window.__DB.kafile_katilimcilar = [{ id: 1, kafile_id: 'k9', musteri_id: 'm1', son_giris: '2026-12-02T18:00:00Z' }, { id: 3, kafile_id: 'k9', musteri_id: 'm3', son_giris: null }, { id: 4, kafile_id: 'k9', musteri_id: 'm4', veli_id: 1, son_giris: null }];
      renderKafileler(); 0""")
    yp.wait_for_timeout(600)
    kontrol(yp.locator('.kafile-item .giris-ozet').count() == 1 and '1 / 2 kişi uygulamaya girdi' in yp.locator('.giris-ozet').text_content(),
            'Gruplar: kartta "X / Y kişi uygulamaya girdi" özeti (çocuk sayılmıyor)', yp.locator('.giris-ozet').text_content() if yp.locator('.giris-ozet').count() else None)
    yp.click('#skorbordBtn'); yp.wait_for_timeout(500)
    rows = yp.locator('.yarisma-satir')
    kontrol(yp.locator('.skor-sekme').count() == 3 and rows.count() == 3 and 'Öteki Gruptan' in rows.nth(0).inner_text() and 'İkinci Grup' in rows.nth(0).inner_text()
            and yp.locator('.grup-karsilastirma .grup-skor').count() == 2 and 'İkinci Grup' in yp.locator('.grup-skor').nth(0).text_content() and not errs,
            'Skorbord: Genel sekmesi tüm grupları puana göre sıralıyor, gruplar arası karşılaştırma var', [rows.nth(i).inner_text() for i in range(rows.count())] + errs)
    yp.locator('.skor-sekme', has_text='Yarışma Grubu').click(); yp.wait_for_timeout(300)
    kontrol(yp.locator('.yarisma-satir').count() == 2 and yp.locator('.grup-karsilastirma').count() == 0 and '🥇' in yp.locator('.yarisma-satir').nth(0).inner_text(),
            'Skorbord: grup sekmesi yalnızca o grubu, kendi sırasıyla gösteriyor')
    yp.click('.skor-sekme >> nth=0'); yp.wait_for_timeout(200)
    yp.screenshot(path=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cikti_skorbord.png'), full_page=True) if os.environ.get('SKOR_RESIM') else None
    yp.set_viewport_size({'width': 390, 'height': 844}); yp.wait_for_timeout(200)
    kontrol(yp.evaluate('document.documentElement.scrollWidth') <= 391, 'Skorbord: telefonda sayfa taşmıyor')
    yp.close()

    b.close()

print('\n=== ADMIN TESTİ:', 'TEMİZ' if not hata else f'{hata} SORUN')
sys.exit(1 if hata else 0)
