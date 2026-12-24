"""Finans modülünü (admin-finans.html) test eder; gerçek veritabanına dokunmaz.
Sahte Supabase: oturum, finans_yetkili_mi, finans_belge, finans_islem_gecmisi ve finans_kaydet (sürüm kontrolüyle).
Ayrıca Umre Finans motor testi (_finans/test/motor-test.js) çalıştırılır.
Kullanım: önce repo kökünde `python3 -m http.server 8765`, sonra `python3 _test/finans.py`."""
import json, os, re, subprocess, sys
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
KOK = os.path.dirname(HERE)
BASE = 'http://localhost:8765/'

SAHTE = r'''
(function(){
  var S = window.__SUNUCU = JSON.parse(localStorage.getItem('__sunucu') || 'null') || { belge: null, gecmis: [], cagri: [] };
  function sakla(){ localStorage.setItem('__sunucu', JSON.stringify(S)); }
  function Q(t){
    var q = { _r: null,
      select: function(){ S.cagri.push('select:' + t); sakla(); return q; },
      order: function(){ return q; },
      range: function(a, b){ q._r = [a, b]; return q; },
      maybeSingle: function(){ q._tek = true; return q; },
      then: function(ok, hata){
        var d;
        if (t === 'finans_belge') d = S.belge ? { veri: JSON.parse(JSON.stringify(S.belge.veri)), surum: S.belge.surum } : null;
        else if (t === 'finans_islem_gecmisi') d = S.gecmis.slice(q._r[0], q._r[1] + 1).map(function(k){ return { kayit: k }; });
        else d = [];
        return Promise.resolve({ data: d, error: null }).then(ok, hata);
      } };
    return q;
  }
  window.supabase = { createClient: function(){ return {
    from: Q,
    rpc: function(ad, a){
      S.cagri.push('rpc:' + ad); sakla();
      if (ad === 'finans_yetkili_mi') return Promise.resolve({ data: !!window.__YETKI, error: null });
      if (ad === 'finans_kaydet') {
        var su = S.belge ? S.belge.surum : 0;
        if (a.p_surum !== su) return Promise.resolve({ data: null, error: { code: '40001', message: 'Veriler başka bir yerde değiştirildi. Sayfayı yenileyin.' } });
        S.belge = { veri: a.p_veri, surum: su + 1 };
        a.p_gecmis.forEach(function(g){ g.user = 'sunucu@test'; S.gecmis.push(g); });
        sakla();
        return Promise.resolve({ data: su + 1, error: null });
      }
      return Promise.resolve({ data: null, error: { message: 'bilinmeyen' } });
    },
    auth: { getSession: function(){ return Promise.resolve({ data: { session: window.__OTURUM === false ? null : { user: { id: 'u1', email: 'finans@test' } } } }); },
            signOut: function(){ S.cagri.push('signOut'); sakla(); return Promise.resolve({}); } }
  }; } };
})();
'''

hata = 0
def kontrol(ok, ad, ayrinti=''):
    global hata
    hata += not ok
    print('✓' if ok else '✗', ad, ayrinti if not ok else '')

r = subprocess.run(['node', os.path.join(KOK, '_finans/test/motor-test.js'), os.path.join(KOK, '_finans/kaynak')], capture_output=True, text=True)
son = (r.stdout.strip().splitlines() or [''])[-1]
kontrol(r.returncode == 0 and '0 başarısız' in son, 'Finans motoru: hesaplama, teklif, Excel ve rapor testleri (tarayıcısız)', son + r.stderr[-300:])

with sync_playwright() as p:
    b = p.chromium.launch()

    def sayfa(on_kod='', sunucu=None):
        ctx = b.new_context(viewport={'width': 1300, 'height': 900})
        pg = ctx.new_page(); pg.errs = []
        pg.on('pageerror', lambda e: pg.errs.append(str(e)[:200]))
        pg.route('**cdn.jsdelivr.net/npm/@supabase/**', lambda r, q: r.fulfill(status=200, body=SAHTE, headers={'content-type': 'application/javascript'}))
        pg.route(re.compile(r'^https?://(?!localhost)'), lambda r, q: r.abort() if 'jsdelivr' not in q.url else r.fallback())
        ilk = 'localStorage.setItem("admin-son-hareket", String(Date.now()));'
        if sunucu is not None:
            ilk += 'if(!sessionStorage.getItem("__k")){sessionStorage.setItem("__k","1");localStorage.setItem("__sunucu", ' + json.dumps(json.dumps(sunucu)) + ');}'
        pg.add_init_script(ilk + on_kod)
        return ctx, pg

    def sunucu(pg):
        return pg.evaluate('JSON.parse(localStorage.getItem("__sunucu") || "null")')

    # 1) Oturum yok
    ctx, pg = sayfa('window.__OTURUM = false;')
    pg.goto(BASE + 'admin-finans.html'); pg.wait_for_timeout(600)
    kontrol('Giriş gerekli' in pg.inner_text('body') and pg.locator('a[href="admin.html"]').count() == 1, 'Oturum yokken finans açılmıyor, admin girişine yönlendiriyor', pg.inner_text('body')[:200])
    ctx.close()

    # 2) Oturum var ama finans yetkisi yok: veri istenmiyor
    ctx, pg = sayfa('window.__YETKI = false;')
    pg.goto(BASE + 'admin-finans.html'); pg.wait_for_timeout(600)
    s = sunucu(pg)
    kontrol('Yetki yok' in pg.inner_text('body') and not any(c.startswith('select:') for c in s['cagri']), 'Finans yetkisi olmayan hesap: "Yetki yok", veri hiç istenmiyor', s['cagri'])
    ctx.close()

    # 3) Yetkili, ilk açılış: demo verilerle başla → sunucuya kaydedilir
    ctx, pg = sayfa('window.__YETKI = true;', {'belge': None, 'gecmis': [], 'cagri': []})
    pg.goto(BASE + 'admin-finans.html'); pg.wait_for_timeout(900)
    kontrol('Hoş geldiniz' in pg.inner_text('#modalRoot'), 'İlk açılışta karşılama penceresi geliyor', pg.errs)
    pg.locator('#modalRoot button', has_text='Demo verilerle başla').click(); pg.wait_for_timeout(1200)
    s = sunucu(pg)
    kontrol(s['belge'] and s['belge']['surum'] >= 1 and len(s['belge']['veri']['orgs']) > 0 and 'audit' not in s['belge']['veri'],
            'Veriler sunucuya kaydediliyor (işlem geçmişi belgeden ayrı)', s and s.get('belge') and list(s['belge']['veri'].keys()))
    kontrol('Begül Turizm' in s['belge']['veri']['settings']['companies'] and 'İsmail Coşar Turizm' in s['belge']['veri']['settings']['companies'],
            'Şirketler: İsmail Coşar Turizm ve Begül Turizm', s['belge']['veri']['settings']['companies'])
    kontrol(len(s['gecmis']) > 0, 'İşlem geçmişi sunucuya ayrı yazılıyor', len(s['gecmis']))
    kontrol('Kaydedildi' in pg.inner_text('#ufBulut') and not pg.errs, 'Sağ altta "Kaydedildi ✓" görünüyor, sayfa hatası yok', (pg.inner_text('#ufBulut'), pg.errs))
    kontrol(pg.locator('#side a[href="admin.html"]').count() == 1, 'Menüde "← Admin paneli" bağlantısı var')
    org_sayi = len(s['belge']['veri']['orgs']); gecmis_sayi = len(s['gecmis'])

    # 4) Yeniden açılış: veri sunucudan geliyor, tarayıcıda değil
    pg.evaluate('localStorage.removeItem("umreFinans_v1")')
    pg.reload(); pg.wait_for_timeout(1000)
    n = pg.evaluate('DB.orgs.length'); a = pg.evaluate('DB.audit.length')
    kontrol(n == org_sayi and a == gecmis_sayi and 'Hoş geldiniz' not in pg.inner_text('#modalRoot'), 'Yeniden açınca veriler ve işlem geçmişi sunucudan yükleniyor', (n, org_sayi, a, gecmis_sayi))
    kontrol(pg.evaluate('localStorage.getItem("umreFinans_v1")') is None, 'Finans verisi tarayıcıya (localStorage) yazılmıyor')
    once = sunucu(pg)['belge']['surum']
    pg.evaluate("DB.vendors.push({id:'tst1',name:'Deneme Firma',country:'',service:'',contact:'',notes:''}); save()"); pg.wait_for_timeout(800)
    s = sunucu(pg)
    yeni_g = [g for g in s['gecmis'] if g.get('recId') == 'tst1']
    kontrol(s['belge']['surum'] == once + 1 and any(v['id'] == 'tst1' for v in s['belge']['veri']['vendors']) and len(yeni_g) == 1 and yeni_g[0]['action'] == 'ekle',
            'Değişiklik kaydediliyor ve yalnızca yeni işlem geçmişi gönderiliyor', (once, s['belge']['surum'], len(yeni_g)))
    kontrol('Veriler İsmail Coşar Turizm veritabanında' in pg.evaluate('(go("set"), document.body.innerText)'), 'Ayarlar: veri yönetimi notu doğru (localStorage değil)')

    # 5) Başka yerde kaydedilmişse: üzerine yazmıyor, uyarıyor
    pg.evaluate('(() => { const s = JSON.parse(localStorage.getItem("__sunucu")); s.belge.surum += 5; localStorage.setItem("__sunucu", JSON.stringify(s)); window.__SUNUCU.belge.surum += 5; })()')
    pg.evaluate("DB.vendors.push({id:'tst2',name:'Çakışma',country:'',service:'',contact:'',notes:''}); save()"); pg.wait_for_timeout(800)
    s = sunucu(pg)
    kontrol('Kayıt durduruldu' in pg.inner_text('#modalRoot') and not any(v['id'] == 'tst2' for v in s['belge']['veri']['vendors']),
            'Başka yerde değişiklik varsa üzerine yazılmıyor, "sayfayı yenileyin" uyarısı çıkıyor', pg.inner_text('#modalRoot')[:120])
    ctx.close()

    # 6) 30 dakika hareketsizlik: oturum kapanıyor (admin paneliyle ortak süre)
    ctx, pg = sayfa('window.__YETKI = true; localStorage.setItem("admin-son-hareket", String(Date.now() - 31*60*1000));', {'belge': None, 'gecmis': [], 'cagri': []})
    pg.goto(BASE + 'admin-finans.html'); pg.wait_for_timeout(700)
    s = sunucu(pg)
    kontrol('Oturum kapatıldı' in pg.inner_text('body') and 'signOut' in s['cagri'] and not any(c.startswith('select:') for c in s['cagri']),
            '30 dakikadan uzun hareketsizlikten sonra açılınca oturum kapanıyor, veri istenmiyor', s['cagri'])
    ctx.close()

    # 7) HTML enjeksiyonu: firma adında betik çalışmıyor
    ctx, pg = sayfa('window.__YETKI = true; window.__xss = 0;', {'belge': None, 'gecmis': [], 'cagri': []})
    pg.goto(BASE + 'admin-finans.html'); pg.wait_for_timeout(800)
    pg.locator('#modalRoot button', has_text='Boş veriyle başla').click(); pg.wait_for_timeout(400)
    pg.evaluate("""DB.vendors.push({id:'x1',name:'<img src=x onerror="window.__xss=1">',country:'',service:'',contact:'',notes:''}); save(); go("vend")"""); pg.wait_for_timeout(600)
    kontrol(pg.evaluate('window.__xss') == 0 and not pg.errs, 'Firma adındaki HTML çalıştırılmıyor', pg.errs)
    ctx.close()
    b.close()

print('=== SONUÇ:', 'TEMİZ' if not hata else f'{hata} HATA')
sys.exit(1 if hata else 0)
