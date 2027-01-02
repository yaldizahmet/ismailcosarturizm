"""Az veri girişi – ana yönetimden finansa otomatik akış:
1) Oda tipi ana yönetimdeki oda yerleşiminden gelir (finansta elle seçilen korunur; oda yerleşimi değişince güncellenir).
2) Grupta tek paket varsa paketsiz yolculara atama önerilir, onaylanınca uygulanır.
3) Şirketi seçilmemiş grupta İsmail Coşar Turizm önerilir, onaylanınca uygulanır (Genel Durum'da toplu).
4) İniş şehri Medine ise paket Medine'den başlar. 5) Paket formu ve "Hazır paketten ekle" grubun otelleriyle dolar.
Sahte Supabase ve SENTETİK veriyle çalışır. Kullanım: python3 otomatik-entegrasyon-testi.py <repo kökü> <çıktı klasörü>"""
import asyncio, sys, os, json
from playwright.async_api import async_playwright
KOK, CIK = sys.argv[1], sys.argv[2]; os.makedirs(CIK, exist_ok=True)
SAHTE = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sahte-supabase.js'), encoding='utf-8').read()
S = []
def T(ad, k, a=''): S.append(('GEÇTİ' if k else 'KALDI', ad, '' if k else str(a)[:600]))

SIRKET = [{'id': 'ICT', 'ad': 'İsmail Coşar Turizm'}, {'id': 'BEGUL', 'ad': 'Begül Turizm'}]
OT = lambda: [{'sehir': 'Mekke', 'ad': 'Mekke Grup Oteli'}, {'sehir': 'Medine', 'ad': 'Medine Grup Oteli'}]
oda = lambda t: {'Mekke': {'no': '101', 'tip': t}, 'Medine': {'no': '201', 'tip': t}}
PAKET = {'id': 'paket-s', 'grupId': 'k-subat', 'sirketId': '', 'durum': 'aktif', 'ad': '14 gün', 'tur': 'standart', 'gidis': '2027-02-05', 'donus': '2027-02-18',
         'satis': {'yetiskin': 2000, 'oda': {'2': 2200}}, 'satisPb': 'USD', 'hizmetler': []}
HAZIR = {'id': 'hp-1', 'ad': 'Hazır 10+3', 'tur': 'standart', 'sure': 14, 'mekkeGece': 10, 'medineGece': 3, 'ilkSehir': 'mekke', 'mekkeOtel': 'Başka Mekke Oteli', 'medineOtel': 'Başka Medine Oteli',
         'satis': {'yetiskin': 1900, 'cocuk': 1500, 'bebek': 300}, 'satisPb': 'USD', 'oteller': {}, 'hizmetler': [], 'durum': 'aktif'}
BAS = {'rol': 'yonetici', 'sira': 100, 'tablolar': {
    'kafileler': [{'id': 'k-ocak', 'kod': 'OCAK27', 'ad': 'Ocak Test', 'baslangic': '2027-01-10', 'bitis': '2027-01-24', 'aktif': True, 'tur_turu': 'umre', 'inis_sehri': 'Medine', 'donus_sehri': 'Cidde', 'oteller': OT()},
                  {'id': 'k-subat', 'kod': 'SUBAT27', 'ad': 'Şubat Test', 'baslangic': '2027-02-05', 'bitis': '2027-02-18', 'aktif': True, 'tur_turu': 'umre', 'inis_sehri': 'Cidde', 'donus_sehri': 'Medine', 'oteller': OT()}],
    'kafile_katilimcilar': [{'id': 1, 'kafile_id': 'k-ocak', 'musteri_id': 'm1', 'odalar': oda('2 kişilik'), 'veli_id': None},
                            {'id': 2, 'kafile_id': 'k-ocak', 'musteri_id': 'm2', 'odalar': oda('3 kişilik'), 'veli_id': None},
                            {'id': 3, 'kafile_id': 'k-ocak', 'musteri_id': 'm3', 'odalar': {}, 'veli_id': None},
                            {'id': 4, 'kafile_id': 'k-subat', 'musteri_id': 'm4', 'odalar': oda('2 kişilik'), 'veli_id': None},
                            {'id': 5, 'kafile_id': 'k-subat', 'musteri_id': 'm5', 'odalar': oda('3 kişilik'), 'veli_id': None},
                            {'id': 6, 'kafile_id': 'k-ocak', 'musteri_id': 'm6', 'odalar': {}, 'veli_id': 1},
                            {'id': 7, 'kafile_id': 'k-ocak', 'musteri_id': 'm7', 'odalar': {}, 'veli_id': 1},
                            {'id': 8, 'kafile_id': 'k-subat', 'musteri_id': 'm8', 'odalar': oda('2 kişilik'), 'veli_id': None}],
    # uçak biletleri (admin › rezervasyon PDF'i): 4 ve 8 aynı uçuşla döner, 5 farklı; vize bileti yok sayılmalı
    'kafile_biletler': [{'id': 100 + i, 'katilimci_id': kid, 'tur': 'ucak', 'baslik': b, 'tarih': tr, 'saat': sa, 'qr': None, 'resim': None, 'etkinlik': None} for i, (kid, b, tr, sa) in enumerate([
        (4, 'TK0092 · İstanbul → Medine · PNR ABC123 · Bilet 235-1111111111', '2027-02-05', '10:30'), (4, 'TK0093 · Cidde → İstanbul · PNR ABC123 · Bilet 235-1111111111', '2027-02-18', '14:00'),
        (8, 'TK0092 · İstanbul → Medine · PNR ABC123 · Bilet 235-2222222222', '2027-02-05', '10:30'), (8, 'TK0093 · Cidde → İstanbul · PNR ABC123 · Bilet 235-2222222222', '2027-02-18', '14:00'),
        (5, 'TK0092 · İstanbul → Medine · PNR ABC123 · Bilet 235-3333333333', '2027-02-05', '10:30'), (5, 'XY0100 · Cidde → Ankara · PNR QWE999 · Bilet 123-4444444444', '2027-02-19', '02:00')])]
      + [{'id': 199, 'katilimci_id': 4, 'tur': 'vize', 'baslik': 'Vize', 'tarih': '2027-01-30', 'saat': None, 'qr': None, 'resim': None, 'etkinlik': None}],
    # doğum: m1 yetişkin, m3 çocuk (6 yaş), m6 bebek (1 yaş), m7 çocuk ama finansta elle yetişkin seçilmiş
    'musteriler': [{'id': f'm{i}', 'ad': f'Deneme Kişi{i}', 'telefon': f'0555 000 00 0{i}', 'dogum_tarihi': {1: '1970-03-03', 3: '2020-05-01', 6: '2025-06-01', 7: '2019-02-02'}.get(i), 'ileti_izni': False} for i in range(1, 9)],
    'finans_belge': [{'id': 3, 'veri': {'sirketler': SIRKET, 'paketler': [PAKET], 'hazirPaketler': [HAZIR],
                                        'hesaplar': [{'id': 'h1', 'sirketId': 'ICT', 'ad': 'Kasa', 'tur': 'kasa', 'pb': 'USD', 'acilis': 0, 'durum': 'aktif'}],
                                        'tahsilatlar': [{'id': 't1', 'katilimId': 'kat-98', 'grupId': 'k-subat', 'hesapId': 'h1', 'tutar': 500, 'pb': 'USD', 'tarih': '2026-12-20', 'tur': 'tahsilat', 'durum': 'aktif'}],
                                        # m2: finansta elle seçilmiş oda (ana yönetimden farklı) → korunmalı
                                        'katilim': [{'id': 'kat-2', 'yolcuId': '2', 'grupId': 'k-ocak', 'paketId': '', 'tip': 'yetiskin', 'mekke': {'oda': 'dort'}, 'medine': {'oda': 'dort'}, 'durum': 'aktif'},
                                                    # m5: finansta elle girilmiş, ana yönetimdekiyle aynı (3'lü) → bağlanmalı
                                                    # ana yönetimde gruptan çıkarılmış yolcular: 99 tahsilatsız (otomatik iptal), 98 tahsilatlı (karar bekler)
                                                    {'id': 'kat-99', 'yolcuId': '99', 'grupId': 'k-ocak', 'paketId': '', 'tip': 'yetiskin', 'durum': 'aktif'},
                                                    {'id': 'kat-98', 'yolcuId': '98', 'grupId': 'k-subat', 'paketId': '', 'tip': 'yetiskin', 'satis': 2100, 'satisKaynak': 'elle', 'durum': 'aktif'},
                                                    {'id': 'kat-7', 'yolcuId': '7', 'grupId': 'k-ocak', 'paketId': '', 'tip': 'yetiskin', 'tipKaynak': 'elle', 'durum': 'aktif'},
                                                    {'id': 'kat-5', 'yolcuId': '5', 'grupId': 'k-subat', 'paketId': '', 'tip': 'yetiskin', 'mekke': {'oda': 'uc', 'no': '7'}, 'medine': {'oda': 'uc'}, 'durum': 'aktif'}]}, 'surum': 1},
                     {'id': 4, 'veri': {'sirketler': SIRKET}, 'surum': 1}],
    'finans_islem_gecmisi': []}}

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 900})
        await ctx.route('https://cdn.jsdelivr.net/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=SAHTE))
        await ctx.add_init_script('window.__mockBaslangic = ' + json.dumps(BAS) + ';')
        pg = await ctx.new_page(); err = []; pg.on('pageerror', lambda e: err.append(str(e)))
        M = '.perde:last-of-type'
        async def c(sel, t=350): await pg.click(sel, timeout=8000); await pg.wait_for_timeout(t)
        async def kapat(): await pg.evaluate("document.querySelectorAll('.perde').forEach(x=>x.remove())")
        db = lambda js: pg.evaluate('(()=>{const d=UmreFinans.Store.db;' + js + '})()')
        kat = lambda yid: db(f"const k=d.katilim.find(k=>k.yolcuId==='{yid}'); return k?{{m:(k.mekke||{{}}).oda||'',mk:(k.mekke||{{}}).odaKaynak||'',d:(k.medine||{{}}).oda||'',p:k.paketId||'',s:k.satis??null,sk:k.satisKaynak||''}}:null")
        metin = lambda: pg.inner_text('#umre-finans')
        async def grupSec(gid):
            await c('[data-act="menu"][data-m="genel"]', 400)
            await pg.select_option('select[data-ch="grupId"]', gid); await pg.wait_for_timeout(500)
        try:
            await pg.goto('file://' + os.path.join(KOK, 'admin-finans-v2.html')); await pg.wait_for_timeout(1600)
            # ---------- 1) Oda tipi ana yönetimden ----------
            r = [await kat(x) for x in '1234']
            T('Oda yerleşimi 2 kişilik → finansta İki kişilik (ana yönetimden)', r[0] and r[0]['m'] == 'iki' and r[0]['d'] == 'iki' and r[0]['mk'] == 'admin', r[0])
            T('Finansta elle seçilen oda tipi korunuyor (ana yönetimde 3’lü, finansta 4’lü)', r[1] and r[1]['m'] == 'dort' and r[1]['mk'] == '', r[1])
            T('Oda yerleşimi olmayan yolcuda oda tipi boş kalıyor', r[2] and r[2]['m'] == '', r[2])
            T('Yeni oluşan katılım kaydına da oda tipi geldi (Şubat grubu)', r[3] and r[3]['m'] == 'iki', r[3])
            r = await db("return ['99','98'].map(y=>{const k=d.katilim.find(k=>k.yolcuId===y); return [k.durum||'aktif', k.iptalKaynak||'', k.iptalNedeni||'']})")
            T('Gruptan çıkarılan, tahsilatı olmayan yolcu finansta otomatik iptal', r[0][:2] == ['iptal', 'admin'] and 'gruptan çıkarıldı' in r[0][2], r[0])
            T('Gruptan çıkarılan ama tahsilatı olan yolcu iptal edilmedi', r[1][0] == 'aktif', r[1])
            T('Genel Durum: tahsilatlı çıkarılan yolcu için karar uyarısı', 'gruptan çıkarılmış ama tahsilatı var' in await metin())
            r5 = await kat('5')
            T('Finansta ana yönetimdekiyle aynı girilmiş oda bağlandı (oda no korunur)', r5['m'] == 'uc' and r5['mk'] == 'admin' and await db("return d.katilim.find(k=>k.yolcuId==='5').mekke.no") == '7', r5)
            # ---------- 3) Şirket önerisi: Genel Durum (toplu) ----------
            t = await metin()
            T('Genel Durum: 2 grubun şirketi seçilmedi – İsmail Coşar önerisi', '2 grubun şirketi seçilmedi' in t and await pg.locator('[data-act="sirketOneriUygula"]').count() == 1, t[:400])
            # grup ekranı: tek grup önerisi
            await grupSec('k-ocak')
            T('Grup ekranında şirket önerisi', 'Bu grubun şirketi seçilmedi' in await metin() and await pg.locator('[data-act="sirketOneriUygula"]').count() == 1)
            await c('[data-act="sirketOneriUygula"]', 600)
            r = await db("return [(d.grupAyarlari.find(a=>a.id==='k-ocak')||{}).sirketId, (d.grupAyarlari.find(a=>a.id==='k-subat')||{}).sirketId||'']")
            T('Onaylanınca yalnız bu grubun şirketi İsmail Coşar oldu', r == ['ICT', ''], r)
            T('Öneri kayboldu', await pg.locator('[data-act="sirketOneriUygula"]').count() == 0)
            # ---------- 4-5) Elle paket formu: Medine'den başlar, grubun otelleri ----------
            await c('[data-act="bolum"][data-b="paket"]'); await c('[data-act="paketYeni"]')
            r = [await pg.input_value(f'{M} [name="ilkSehir"]'), await pg.evaluate(f"(()=>{{const s=document.querySelector('{M} [name=mekkeOtelId]'); return s.options[s.selectedIndex].text}})()"),
                 await pg.evaluate(f"(()=>{{const s=document.querySelector('{M} [name=medineOtelId]'); return s.options[s.selectedIndex].text}})()")]
            T('Yeni paket: iniş Medine → önce Medine; oteller grubun otelleri', r[0] == 'medine' and 'Mekke Grup Oteli' in r[1] and 'Medine Grup Oteli' in r[2], r)
            await pg.fill(f'{M} [name="mekkeGece"]', '10'); await pg.fill(f'{M} [name="medineGece"]', '3'); await pg.wait_for_timeout(200)
            r = [await pg.input_value(f'{M} [name="{k}"]') for k in ['medineGiris', 'medineCikis', 'mekkeGiris', 'mekkeCikis', 'ucusGidisTarih', 'ucusDonusTarih']]
            T('Tarihler Medine’den başlayarak, uçuş tarihleri grup tarihlerinden', r == ['2027-01-10', '2027-01-13', '2027-01-13', '2027-01-23', '2027-01-10', '2027-01-23'], r)
            await kapat()
            # Hazır paketten ekle: grubun otelleri ve iniş şehri
            await c('[data-act="hazirdanEkle"]')
            r = [await pg.input_value(f'{M} [name="mo_hp-1"]'), await pg.input_value(f'{M} [name="do_hp-1"]'), await pg.input_value(f'{M} [name="ilkSehir"]')]
            T('Hazır paketten ekle: oteller grubun otelleri, başlangıç Medine (iniş şehri)', r == ['Mekke Grup Oteli', 'Medine Grup Oteli', 'medine'], r)
            await pg.check(f'{M} [name="hs_hp-1"]'); await c(f'{M} [data-hdonizle]', 800); await c(f'{M} [data-gxuygula]'); await c(f'{M} [data-kaydet]', 1500); await kapat()
            p1 = await db("return d.paketler.find(p=>p.grupId==='k-ocak'&&p.ad==='Hazır 10+3')")
            T('Hazır paket Medine’den başladı (hazır pakette Mekke yazsa da)', p1 and p1.get('ilkSehir') == 'medine' and p1.get('medineGiris') == '2027-01-10' and p1.get('mekkeGiris') == '2027-01-13', p1)
            # ---------- 2) Tek paket önerisi ----------
            await c('[data-act="bolum"][data-b="ozet"]')
            T('Tek paketli grupta paket atama önerisi (5 yolcu)', '5 yolcunun paketi seçilmemiş' in await metin() and await pg.locator('[data-act="paketOneriUygula"]').count() == 1)
            await c('[data-act="paketOneriUygula"]', 600)
            r = [await kat(x) for x in '123']
            T('Onaylanınca 5 yolcuya paket atandı', all(x and x['p'] == p1['id'] for x in r) and (await kat('6'))['p'] == p1['id'], r)
            r2 = await db("return ['1','3','6','7'].map(y=>{const k=d.katilim.find(k=>k.yolcuId===y); return [k.tip,k.tipKaynak||'',k.satis]})")
            T('Doğum tarihinden tip ve satış: yetişkin 1.900, çocuk 1.500, bebek 300', r2[:3] == [['yetiskin', '', 1900], ['cocuk', 'dogum', 1500], ['bebek', 'dogum', 300]], r2)
            T('Finansta elle yetişkin seçilen çocuk yetişkin kaldı (1.900)', r2[3] == ['yetiskin', 'elle', 1900], r2[3])
            T('Satış paketten: 2 kişilik oda → yetişkin 1.900 (pakette oda fiyatı yok)', r[0]['s'] == 1900 and r[0]['sk'] == 'paket', r[0])
            T('Öneri kayboldu', await pg.locator('[data-act="paketOneriUygula"]').count() == 0)
            # Şubat: tek paket + oda tipine göre satış; şirket önerisi hâlâ var
            await grupSec('k-subat')
            T('Şubat: şirket önerisi hâlâ var (ötekine dokunulmadı)', await pg.locator('[data-act="sirketOneriUygula"]').count() == 1)
            await c('[data-act="paketOneriUygula"]', 600)
            r = [await kat('4'), await kat('5')]
            T('Oda tipine göre satış: 2 kişilik 2.200, 3 kişilik yetişkin 2.000', [r[0]['s'], r[1]['s']] == [2200, 2000], r)
            # ---------- 4b) Uçuş admin'deki uçak biletlerinden ----------
            pu = await db("const p=d.paketler.find(p=>p.id==='paket-s'); return ['GidisNo','GidisGuzergah','GidisTarih','GidisKalkis','DonusNo','DonusGuzergah','DonusTarih','DonusKalkis'].map(f=>p['ucus'+f]||'').concat([p.ucusKaynak||''])")
            T('Paketin uçuşu biletlerden (çoğunluk): TK0092 05.02 10:30 gidiş, TK0093 18.02 14:00 dönüş', pu == ['TK0092', 'İstanbul → Medine', '2027-02-05', '10:30', 'TK0093', 'Cidde → İstanbul', '2027-02-18', '14:00', 'bilet'], pu)
            r = await db("return ['4','5','8'].map(y=>{const k=d.katilim.find(k=>k.yolcuId===y); return k.ucus||null})")
            T('Farklı dönen yolcuya kişiye özel dönüş (19.02 02:00); diğerlerinde yok', r == [None, {'DonusTarih': '2027-02-19', 'DonusKalkis': '02:00'}, None], r)
            V3 = json.dumps([x for x in (await pg.evaluate('window.__mock'))['tablolar']['finans_belge'] if x['id'] == 3][0]['veri'], ensure_ascii=False)
            T('PNR ve bilet numarası finansa yazılmadı', 'ABC123' not in V3 and '1111111111' not in V3 and 'TK0092' in V3)
            await db("const p=d.paketler.find(p=>p.id==='paket-s'); delete p.ucusKaynak; p.ucusGidisNo='ELLE1'; UmreFinans.Store.kaydet('elle uçuş'); return 1"); await pg.wait_for_timeout(400)
            await pg.evaluate("UmreFinans.Store.anaSistemYenile()"); await pg.wait_for_timeout(500)
            T('Pakette elle girilen uçuş korunuyor (bilet ezmiyor)', await db("return d.paketler.find(p=>p.id==='paket-s').ucusGidisNo") == 'ELLE1')
            # ---------- 1b) Yolcu kartı: ipucu ve değiştirmeden kaydedince kaynak korunur ----------
            await c('[data-act="bolum"][data-b="yolcu"]')
            kid = await db("return d.katilim.find(k=>k.yolcuId==='4').id")
            await c(f'[data-act="kartAc"][data-id="{kid}"]'); await c(f'{M} [data-act="katilimDuzenle"]')
            T('Yolcu kartında “oda yerleşimi: İki kişilik” ipucu', 'oda yerleşimi: İki kişilik' in await pg.inner_text(M))
            await c(f'{M} [data-kaydet]', 600); await kapat()
            T('Değiştirmeden kaydedince oda ana yönetimden gelmeye devam ediyor', (await kat('4'))['mk'] == 'admin')
            await grupSec('k-ocak'); await c('[data-act="bolum"][data-b="yolcu"]')
            kid3 = await db("return d.katilim.find(k=>k.yolcuId==='3').id")
            await c(f'[data-act="kartAc"][data-id="{kid3}"]'); await c(f'{M} [data-act="katilimDuzenle"]')
            T('Yolcu kartında “doğum tarihine göre: Çocuk” ipucu', 'doğum tarihine göre: Çocuk' in await pg.inner_text(M))
            await c(f'{M} [data-kaydet]', 600); await kapat()
            T('Değiştirmeden kaydedince tip doğum tarihinden gelmeye devam ediyor', await db("return d.katilim.find(k=>k.yolcuId==='3').tipKaynak") == 'dogum')
            await c(f'[data-act="kartAc"][data-id="{kid3}"]'); await c(f'{M} [data-act="katilimDuzenle"]'); await pg.select_option(f'{M} [name="tip"]', 'ucretsiz'); await c(f'{M} [data-kaydet]', 600); await kapat()
            await pg.evaluate("UmreFinans.Store.anaSistemYenile()"); await pg.wait_for_timeout(500)
            T('Elle “ücretsiz” seçilen tip yeniden yüklemede korunuyor', await db("const k=d.katilim.find(k=>k.yolcuId==='3'); return k.tip+'|'+(k.tipKaynak||'')") == 'ucretsiz|elle')
            # ---------- 1c) Oda yerleşimi değişince finans güncellenir; satış paketten yeniden ----------
            await pg.evaluate("(()=>{const r=window.__mock.tablolar.kafile_katilimcilar.find(x=>x.id===4); r.odalar={Mekke:{no:'9',tip:'3 kişilik'},Medine:{no:'9',tip:'3 kişilik'}};})()")
            await pg.evaluate("UmreFinans.Store.anaSistemYenile()"); await pg.wait_for_timeout(600)
            r = await kat('4')
            T('Oda yerleşimi 3 kişilik olunca finans da Üç kişilik; satış 2.000’e yenilendi', r['m'] == 'uc' and r['s'] == 2000, r)
            await pg.evaluate("(()=>{const r=window.__mock.tablolar.kafile_katilimcilar.find(x=>x.id===2); r.odalar={Mekke:{no:'9',tip:'2 kişilik'},Medine:{no:'9',tip:'2 kişilik'}};})()")
            await pg.evaluate("UmreFinans.Store.anaSistemYenile()"); await pg.wait_for_timeout(600)
            T('Finansta elle seçilmiş oda, oda yerleşimi değişse de korunuyor', (await kat('2'))['m'] == 'dort')
            await grupSec('k-ocak')
            T('Farklı oda tipi için düzeltme önerisi', '1 yolcunun finanstaki oda tipi' in await metin() and await pg.locator('[data-act="odaFarkUygula"]').count() == 1)
            await c('[data-act="odaFarkUygula"]', 600)
            r = await kat('2')
            T('Onaylanınca oda yerleşimine göre düzeldi ve bağlandı', r['m'] == 'iki' and r['mk'] == 'admin' and await pg.locator('[data-act="odaFarkUygula"]').count() == 0, r)
            # gruptan çıkarılan yolcu yeniden eklenince yeni finans kaydı açılır (iptal geri alınamaz)
            await pg.evaluate("window.__mock.tablolar.kafile_katilimcilar.push({id: 99, kafile_id: 'k-ocak', musteri_id: 'm1', odalar: {Mekke:{no:'5',tip:'2 kişilik'}}, veli_id: null})")
            await pg.evaluate("UmreFinans.yenile ? UmreFinans.yenile() : UmreFinans.Store.anaSistemYenile()"); await pg.wait_for_timeout(700)
            r = await db("return d.katilim.filter(k=>k.yolcuId==='99').map(k=>[k.durum||'aktif', (k.mekke||{}).oda||''])")
            T('Yeniden eklenen yolcuya yeni kayıt açıldı (eski iptal kaldı), oda tipi geldi', sorted(map(tuple, r)) == [('aktif', 'iki'), ('iptal', '')], r)
            # ---------- sunucu ----------
            m = await pg.evaluate('window.__mock')
            V = [x for x in m['tablolar']['finans_belge'] if x['id'] == 3][0]['veri']
            k1 = [k for k in V['katilim'] if k['yolcuId'] == '1'][0]
            T('Sunucuya yazılan kayıtta oda kaynağı işaretli', k1['mekke'].get('odaKaynak') == 'admin' and k1['mekke']['oda'] == 'iki', k1)
            T('Sunucu kuralına takılan kayıt yok; sayfa hatası yok; ana sistemde değişiklik yok', not m['rpcHata'] and not err and not m['ihlal'], [m['rpcHata'], err, m['ihlal']])
            await pg.screenshot(path=os.path.join(CIK, 'otomatik-entegrasyon.png'))
        except Exception:
            import traceback; T('test akışı', False, traceback.format_exc())
        await b.close()
    for d, a, x in S: print(f'{d}  | {a}' + (f' :: {x}' if x else ''))
    g = sum(1 for s in S if s[0] == 'GEÇTİ'); print(f'\nTOPLAM: {g} geçti, {len(S) - g} kaldı')
asyncio.run(main())
sys.exit(0 if all(s[0] == "GEÇTİ" for s in S) else 1)
