"""Umre Finans V2.3 birleşimi – Ümit Bey'in hazır paketleri üzerine bizdeki ekler:
Medine'den başlayan paket, paket formunda tarih önerisi, eski oda satışı (odaSatis) uyumu, oda tipine göre yolcu satışı,
kullanılmayan hizmet kuralı ve hazır programlar (program şablonları).
Sahte Supabase istemcisi (sahte-supabase.js) ve SENTETİK veriyle çalışır; gerçek veritabanına bağlanılmaz.
Kullanım: python3 hazir-paket-testi.py <repo kökü> <çıktı klasörü>"""
import asyncio, sys, os, json
from playwright.async_api import async_playwright
KOK, CIK = sys.argv[1], sys.argv[2]; os.makedirs(CIK, exist_ok=True)
SAHTE = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sahte-supabase.js'), encoding='utf-8').read()
S = []
def T(ad, k, a=''): S.append(('GEÇTİ' if k else 'KALDI', ad, '' if k else str(a)[:600]))

SIRKET = [{'id': 'ICT', 'ad': 'İsmail Coşar Turizm'}, {'id': 'BEGUL', 'ad': 'Begül Turizm'}]
OTELLER = [{'sehir': 'Mekke', 'ad': 'Mekke Test Oteli'}, {'sehir': 'Medine', 'ad': 'Medine Test Oteli'}, {'sehir': 'Mekke', 'ad': 'Mekke Yürüme Oteli'}]
# Canlıdaki V2.1 paketleri gibi eski biçimde oda satışı (odaSatis) ve şablon bağlantısı olan paket
ESKI_PAKET = {'id': 'paket-eski', 'grupId': 'k-subat', 'sirketId': 'ICT', 'durum': 'aktif', 'ad': '13 gece 14 gün', 'tur': 'standart', 'gidis': '2027-02-05', 'donus': '2027-02-18',
              'mekkeGece': 10, 'medineGece': 3, 'ilkSehir': 'mekke', 'sablonId': 'psab-14', 'satis': {'yetiskin': 2000}, 'satisPb': 'USD', 'odaSatis': {'iki': 2200, 'uc': 2100}, 'hizmetler': []}
BAS = {'rol': 'yonetici', 'sira': 100, 'tablolar': {
    'kafileler': [{'id': 'k-ocak', 'kod': 'OCAK27', 'ad': 'Ocak Test', 'baslangic': '2027-01-10', 'bitis': '2027-01-24', 'aktif': True, 'tur_turu': 'umre', 'oteller': OTELLER},
                  {'id': 'k-subat', 'kod': 'SUBAT27', 'ad': 'Şubat Test', 'baslangic': '2027-02-05', 'bitis': '2027-02-18', 'aktif': True, 'tur_turu': 'umre', 'oteller': OTELLER[:2]}],
    'kafile_katilimcilar': [{'id': 1, 'kafile_id': 'k-ocak', 'musteri_id': 'm1', 'odalar': {}, 'veli_id': None},
                            {'id': 2, 'kafile_id': 'k-ocak', 'musteri_id': 'm2', 'odalar': {}, 'veli_id': None},
                            {'id': 3, 'kafile_id': 'k-subat', 'musteri_id': 'm3', 'odalar': {}, 'veli_id': None}],
    'musteriler': [{'id': 'm1', 'ad': 'Deneme Birinci', 'telefon': '0531 122 75 74', 'dogum_tarihi': '1960-02-02', 'ileti_izni': False},
                   {'id': 'm2', 'ad': 'Deneme İkinci', 'telefon': '0542 409 20 95', 'dogum_tarihi': None, 'ileti_izni': False},
                   {'id': 'm3', 'ad': 'Deneme Üçüncü', 'telefon': '0555 000 00 03', 'dogum_tarihi': None, 'ileti_izni': False}],
    'finans_belge': [{'id': 3, 'veri': {'sirketler': SIRKET, 'paketler': [ESKI_PAKET],
                                        'katilim': [{'id': 'kat-3', 'yolcuId': '3', 'grupId': 'k-subat', 'paketId': 'paket-eski', 'tip': 'yetiskin', 'mekke': {'oda': 'iki'}, 'satis': 2200, 'satisPb': 'USD', 'satisKaynak': 'paket', 'durum': 'aktif'}]}, 'surum': 1},
                     {'id': 4, 'veri': {'sirketler': SIRKET}, 'surum': 1}],
    'finans_islem_gecmisi': []}}

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 900}, accept_downloads=True)
        await ctx.route('https://cdn.jsdelivr.net/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=SAHTE))
        await ctx.add_init_script('window.__mockBaslangic = ' + json.dumps(BAS) + ';')
        pg = await ctx.new_page(); err = []; pg.on('pageerror', lambda e: err.append(str(e)))
        M = '.perde:last-of-type'
        async def c(sel, t=350): await pg.click(sel, timeout=8000); await pg.wait_for_timeout(t)
        async def deger(ad): return await pg.input_value(f'{M} [name="{ad}"]')
        async def kapat(): await pg.evaluate("document.querySelectorAll('.perde').forEach(x=>x.remove())")
        db = lambda js: pg.evaluate('(()=>{const d=UmreFinans.Store.db;' + js + '})()')
        mock = lambda: pg.evaluate('window.__mock')
        belge3 = lambda m: [x for x in m['tablolar']['finans_belge'] if x['id'] == 3][0]['veri']
        try:
            await pg.goto('file://' + os.path.join(KOK, 'admin-finans-v2.html')); await pg.wait_for_timeout(1500)
            # ---------- 1) Eski biçimdeki canlı paket (odaSatis) açılır, yeni alanlara taşınır ----------
            await c('tr[data-id="k-subat"]', 600); await c('[data-act="bolum"][data-b="paket"]')
            r = await db("const p=d.paketler.find(p=>p.id==='paket-eski'); return [...['iki','uc','dort'].map(o=>UmreFinans.motor.paketSatisFiyati(p,'yetiskin',{mekke:{oda:o}}))]")
            T('Eski oda satışı (odaSatis) hesapta geçerli: 2’li 2.200, 3’lü 2.100, 4’lü yetişkin 2.000', r == [2200, 2100, 2000], r)
            await c('[data-act="paketDuzenle"][data-id="paket-eski"]')
            T('Paket formu eski oda satışını yeni alanlarda gösteriyor', [await deger('satisOda2'), await deger('satisOda3'), await deger('satisOda4')] == ['2200', '2100', ''],
              [await deger('satisOda2'), await deger('satisOda3'), await deger('satisOda4')])
            T('Paket formunda Mekke/Medine gece ve başlangıç şehri var', await deger('mekkeGece') == '10' and await deger('ilkSehir') == 'mekke')
            await c(f'{M} [data-kaydet]', 800)
            r = await db("const p=d.paketler.find(p=>p.id==='paket-eski'); return [p.odaSatis||null, p.satis.oda, p.sablonId||null, d.katilim.find(k=>k.id==='kat-3').satis]")
            T('Kaydedince oda satışı yeni biçime taşındı, eski alan kalktı; yolcu satışı değişmedi', r[0] is None and r[1] == {'2': 2200, '3': 2100} and r[3] == 2200, r)
            T('Eski şablon bağlantısı (sablonId) veride korunuyor', r[2] == 'psab-14', r)
            # ---------- 2) Hazır paket (Ümit Bey'in ekranı) + Medine'den başlama ----------
            T('Paketler sekmesinde “Hazır paketleri düzenle” düğmesi var', await pg.locator('[data-act="hazirAc"]').count() == 1)
            await c('[data-act="menu"][data-m="hazir"]', 500)
            T('Finans ana menüsünde “Hazır Paketler” açılıyor', await pg.locator('[data-act="hazirYeni"]').count() == 1)
            await c('[data-act="hazirYeni"]')
            await pg.fill(f'{M} [name="ad"]', 'Medine önce 14 gün'); await pg.fill(f'{M} [name="sure"]', '14')
            await pg.fill(f'{M} [name="mekkeGece"]', '10'); await pg.fill(f'{M} [name="medineGece"]', '3'); await pg.select_option(f'{M} [name="ilkSehir"]', 'medine')
            await pg.fill(f'{M} [name="satisYetiskin"]', '2000'); await pg.fill(f'{M} [name="satisOda2"]', '2200')
            await pg.fill(f'{M} [name="mekke_iki"]', '500'); await pg.fill(f'{M} [name="medine_iki"]', '300')
            await pg.select_option(f'{M} [name="hk_0"]', 'vize'); await pg.fill(f'{M} [name="hp_0"]', '140')
            await c(f'{M} [data-kaydet]', 800)
            h = await db("return d.hazirPaketler.find(h=>h.ad==='Medine önce 14 gün')")
            T('Hazır paket kaydedildi: Medine’den başlıyor, oda satışı, otel ve hizmet maliyeti', h and h['ilkSehir'] == 'medine' and h['satis']['oda'] == {'2': 2200} and h['oteller']['mekke']['odalar'] == {'iki': 500} and len(h['hizmetler']) == 1, h)
            await kapat()
            async def grupSec(gid):
                await c('[data-act="menu"][data-m="genel"]', 500)
                await pg.select_option('select[data-ch="grupId"]', gid); await pg.wait_for_timeout(500)
                if not await pg.locator('[data-act="bolum"][data-b="paket"]').count(): await c(f'tr[data-id="{gid}"]', 600)
            await grupSec('k-ocak'); await c('[data-act="bolum"][data-b="paket"]')
            await c('[data-act="hazirdanEkle"]')
            await pg.check(f'{M} [name="hs_{h["id"]}"]'); await pg.fill(f'{M} [name="mo_{h["id"]}"]', 'Mekke Test Oteli'); await pg.fill(f'{M} [name="do_{h["id"]}"]', 'Medine Test Oteli')
            await c(f'{M} [data-hdonizle]', 800); await c(f'{M} [data-gxuygula]'); await c(f'{M} [data-kaydet]', 1500); await kapat()
            p1 = await db("return d.paketler.find(p=>p.grupId==='k-ocak'&&p.ad==='Medine önce 14 gün')")
            T('Hazır paketten gelen paket: önce Medine 10–13.01, sonra Mekke 13–23.01, dönüş 23.01',
              p1 and (p1['medineGiris'], p1['medineCikis'], p1['mekkeGiris'], p1['mekkeCikis'], p1['donus']) == ('2027-01-10', '2027-01-13', '2027-01-13', '2027-01-23', '2027-01-23'), p1)
            T('Gelen pakette gece sayıları, başlangıç şehri ve oda satışı', p1 and p1.get('ilkSehir') == 'medine' and p1.get('mekkeGece') == 10 and (p1.get('satis') or {}).get('oda') == {'2': 2200}, p1)
            T('Hizmet maliyeti gruba kopyalandı', await db("return d.maliyetler.filter(m=>m.grupId==='k-ocak'&&m.durum!=='iptal'&&m.kalem==='vize').length") == 1)
            # ---------- 3) Elle paket: tarih önerisi ----------
            await c('[data-act="paketYeni"]')
            await pg.fill(f'{M} [name="ad"]', 'Elle 14 gün'); await pg.fill(f'{M} [name="mekkeGece"]', '10'); await pg.fill(f'{M} [name="medineGece"]', '3'); await pg.wait_for_timeout(200)
            v = [await deger(k) for k in ['gidis', 'mekkeGiris', 'mekkeCikis', 'medineGiris', 'medineCikis', 'donus']]
            T('Elle pakette tarih önerisi (grup başlangıcından): Mekke 10–20, Medine 20–23', v == ['2027-01-10', '2027-01-10', '2027-01-20', '2027-01-20', '2027-01-23', '2027-01-23'], v)
            await pg.select_option(f'{M} [name="ilkSehir"]', 'medine'); await pg.wait_for_timeout(200)
            v = [await deger(k) for k in ['medineGiris', 'medineCikis', 'mekkeGiris', 'mekkeCikis', 'donus']]
            T('Medine’den başlayınca öneri: Medine 10–13, Mekke 13–23', v == ['2027-01-10', '2027-01-13', '2027-01-13', '2027-01-23', '2027-01-23'], v)
            await pg.select_option(f'{M} [name="ilkSehir"]', 'mekke'); await pg.fill(f'{M} [name="donus"]', '2027-01-24'); await pg.fill(f'{M} [name="medineGece"]', '4'); await pg.wait_for_timeout(200)
            T('Elle düzeltilen tarih korunuyor', await deger('donus') == '2027-01-24' and await deger('medineCikis') == '2027-01-24')
            await pg.fill(f'{M} [name="medineGece"]', '3'); await pg.fill(f'{M} [name="donus"]', '2027-01-23')
            await pg.select_option(f'{M} [name="mekkeOtelId"]', label='Mekke Yürüme Oteli'); await pg.select_option(f'{M} [name="medineOtelId"]', label='Medine Test Oteli')
            await pg.fill(f'{M} [name="satisYetiskin"]', '1900')
            vz = await db("return d.maliyetler.find(m=>m.grupId==='k-ocak'&&m.kalem==='vize').id")
            if await pg.locator(f'{M} [name="hz_{vz}"]').count(): await pg.uncheck(f'{M} [name="hz_{vz}"]')
            await c(f'{M} [data-kaydet]', 800)
            p2 = await db("return d.paketler.find(p=>p.grupId==='k-ocak'&&p.ad==='Elle 14 gün')")
            T('Elle paket kaydedildi (gece, başlangıç şehri)', p2 and p2['mekkeGece'] == 10 and p2['ilkSehir'] == 'mekke' and 'odaSatis' not in p2, p2)
            # ---------- 4) Oda tipine göre yolcu satışı ----------
            await c('[data-act="bolum"][data-b="yolcu"]')
            async def yolcuDuzenle(yolcuId, paket=None, oda=None, satis=None):
                kid = await db(f"return d.katilim.find(k=>k.yolcuId==='{yolcuId}').id")
                await c(f'[data-act="kartAc"][data-id="{kid}"]'); await c(f'{M} [data-act="katilimDuzenle"]')
                if paket: await pg.select_option(f'{M} [name="paketId"]', paket)
                if oda: await pg.select_option(f'{M} [name="mekkeOda"]', oda)
                if satis is not None: await pg.fill(f'{M} [name="satis"]', satis)
                await c(f'{M} [data-kaydet]', 600); await kapat()
                return await db(f"const k=d.katilim.find(k=>k.yolcuId==='{yolcuId}'); return [k.satis,k.satisKaynak||'']")
            r = await yolcuDuzenle('1', p1['id'], 'iki')
            T('Paket + iki kişilik oda: satış 2.200 (paketten)', r == [2200, 'paket'], r)
            r = await yolcuDuzenle('1', oda='uc')
            T('Oda değişince paketten yeniden: üç kişilik bedeli yok → yetişkin 2.000', r == [2000, 'paket'], r)
            r = await yolcuDuzenle('1', satis='1800')
            T('Kişiye özel satış elle kaldı', r[0] == 1800 and r[1] != 'paket', r)
            # ---------- 5) Kullanılmayan hizmet ----------
            await c('[data-act="bolum"][data-b="paket"]'); await c(f'[data-act="paketDuzenle"][data-id="{p1["id"]}"]')
            if await pg.locator(f'{M} [name="hz_{vz}"]').count(): await pg.uncheck(f'{M} [name="hz_{vz}"]')
            await c(f'{M} [data-kaydet]', 800)
            r = await db(f"const G=UmreFinans.motor.grupHesapla(d,'k-ocak'); return {{var_: !!G.kalemler['{vz}'], pl: d.maliyetler.find(m=>m.id==='{vz}').paketler}}")
            T('Hiçbir pakete dahil olmayan hizmet maliyete girmiyor', not r['var_'] and r['pl'] == ['__hicbiri'], r)
            await c('[data-act="bolum"][data-b="maliyet"]')
            T('Maliyetler: kullanılmayan hizmet notu', 'maliyete eklenmeyen hizmetler' in await pg.inner_text('#umre-finans'))
            # ---------- 6) Hazır program ----------
            await c('[data-act="bolum"][data-b="program"]')
            for tarih, baslik, pk in [('2027-01-11', 'Umre ibadeti', None), ('2027-01-15', 'Taif ziyareti', p1['id'])]:
                await c('[data-act="programYeni"]'); await pg.fill(f'{M} [name="tarih"]', tarih); await pg.fill(f'{M} [name="saat"]', '09:00'); await pg.fill(f'{M} [name="baslik"]', baslik)
                if pk: await pg.check(f'{M} [name="paketler"][value="{pk}"]')
                await c(f'{M} [data-kaydet]', 500)
            await c('[data-act="programSablonKaydet"]')
            T('Program şablonu: 1. gün grup başlangıcı', await deger('baslangic') == '2027-01-10')
            await pg.fill(f'{M} [name="ad"]', 'Test programı'); await c(f'{M} [data-kaydet]', 600)
            r = await db("return d.programSablonlari.map(s=>[s.ad,s.satirlar.map(x=>[x.gun,x.baslik,x.paketAdlari])])")
            T('Program gün sırasıyla kaydedildi; pakete özel satır paket adıyla', r == [['Test programı', [[2, 'Umre ibadeti', []], [6, 'Taif ziyareti', ['Medine önce 14 gün']]]]], r)
            ocakProg = await db("return JSON.stringify(d.programlar.filter(x=>x.grupId==='k-ocak'))")
            await grupSec('k-subat')
            await c('[data-act="bolum"][data-b="paket"]'); await c('[data-act="hazirdanEkle"]')
            await pg.check(f'{M} [name="hs_{h["id"]}"]'); await pg.fill(f'{M} [name="mo_{h["id"]}"]', 'Mekke Test Oteli'); await pg.fill(f'{M} [name="do_{h["id"]}"]', 'Medine Test Oteli')
            await c(f'{M} [data-hdonizle]', 800); await c(f'{M} [data-gxuygula]'); await c(f'{M} [data-kaydet]', 1500); await kapat()
            await c('[data-act="bolum"][data-b="program"]'); await c('[data-act="hazirProgramSec"]'); await c(f'{M} [data-kaydet]', 600)
            r = await db("const ps=d.paketler.filter(p=>p.grupId==='k-subat'&&p.durum!=='iptal'); return d.programlar.filter(x=>x.grupId==='k-subat'&&x.durum!=='iptal').map(x=>[x.tarih,x.baslik,x.paketler.map(id=>ps.find(p=>p.id===id).ad)])")
            T('Hazır program başka grupta: tarihler 1. günden, Taif satırı aynı adlı pakete', r == [['2027-02-06', 'Umre ibadeti', []], ['2027-02-10', 'Taif ziyareti', ['Medine önce 14 gün']]], r)
            await c('[data-act="hazirProgramSec"]'); await c(f'{M} [data-kaydet]', 400)
            T('Aynı program ikinci kez eklenmiyor', 'yeni satır yok' in await pg.inner_text(M) and await db("return d.programlar.filter(x=>x.grupId==='k-subat').length") == 2)
            await kapat()
            T('Hazır program diğer grubun programını değiştirmedi', await db("return JSON.stringify(d.programlar.filter(x=>x.grupId==='k-ocak'))") == ocakProg)
            # ---------- 7) Sunucuya yazılanlar ----------
            m = await mock(); V = belge3(m)
            T('Finans belgesine hazır paket ve hazır program yazıldı', len(V.get('hazirPaketler', [])) == 1 and len(V.get('programSablonlari', [])) == 1, [len(V.get('hazirPaketler', [])), len(V.get('programSablonlari', []))])
            T('Sunucu kuralına takılan kayıt yok; sayfa hatası yok', not m['rpcHata'] and not err, [m['rpcHata'], err])
            T('Ana sistemde güncelleme/silme yok', not m['ihlal'], m['ihlal'])
            await pg.screenshot(path=os.path.join(CIK, 'v23-paketler.png'))
        except Exception:
            import traceback; T('test akışı', False, traceback.format_exc())
        await b.close()
    for d, a, x in S: print(f'{d}  | {a}' + (f' :: {x}' if x else ''))
    g = sum(1 for s in S if s[0] == 'GEÇTİ'); print(f'\nTOPLAM: {g} geçti, {len(S) - g} kaldı')
asyncio.run(main())
sys.exit(0 if all(s[0] == "GEÇTİ" for s in S) else 1)
