"""Umre Finans V2.1 – hazır paketler, tarih önerisi, oda tipine göre satış, kullanılmayan hizmet, hazır program ve basit Excel.
Sahte Supabase istemcisi (sahte-supabase.js) ve SENTETİK veriyle çalışır; gerçek veritabanına bağlanılmaz.
Kullanım: python3 hazir-paket-testi.py <repo kökü> <çıktı klasörü>"""
import asyncio, sys, os, json
import openpyxl
from playwright.async_api import async_playwright
KOK, CIK = sys.argv[1], sys.argv[2]; os.makedirs(CIK, exist_ok=True)
SAHTE = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sahte-supabase.js'), encoding='utf-8').read()
S = []
def T(ad, k, a=''): S.append(('GEÇTİ' if k else 'KALDI', ad, '' if k else str(a)[:600]))

SIRKET = [{'id': 'ICT', 'ad': 'İsmail Coşar Turizm'}, {'id': 'BEGUL', 'ad': 'Begül Turizm'}]
OTELLER = [{'sehir': 'Mekke', 'ad': 'Mekke Test Oteli', 'adres': 'Test Cad. 1', 'tel': '+966 12 000 0001', 'konum': 'https://maps.example/1'},
           {'sehir': 'Medine', 'ad': 'Medine Test Oteli'}, {'sehir': 'Mekke', 'ad': 'Mekke Yürüme Oteli'}]
BAS = {'rol': 'yonetici', 'sira': 100, 'tablolar': {
    'kafileler': [{'id': 'k-ocak', 'kod': 'OCAK27', 'ad': 'Ocak Test', 'baslangic': '2027-01-10', 'bitis': '2027-01-24', 'aktif': True, 'tur_turu': 'umre', 'oteller': OTELLER},
                  {'id': 'k-subat', 'kod': 'SUBAT27', 'ad': 'Şubat Test', 'baslangic': '2027-02-05', 'bitis': '2027-02-13', 'aktif': True, 'tur_turu': 'umre', 'oteller': OTELLER[:2]}],
    'kafile_katilimcilar': [{'id': 1, 'kafile_id': 'k-ocak', 'musteri_id': 'm1', 'odalar': {}, 'veli_id': None},
                            {'id': 2, 'kafile_id': 'k-ocak', 'musteri_id': 'm2', 'odalar': {}, 'veli_id': None}],
    'musteriler': [{'id': 'm1', 'ad': 'Deneme Birinci', 'telefon': '0531 122 75 74', 'dogum_tarihi': '1960-02-02', 'ileti_izni': False},
                   {'id': 'm2', 'ad': 'Deneme İkinci', 'telefon': '0542 409 20 95', 'dogum_tarihi': None, 'ileti_izni': False}],
    'finans_belge': [{'id': 3, 'veri': {'sirketler': SIRKET}, 'surum': 1}, {'id': 4, 'veri': {'sirketler': SIRKET}, 'surum': 1}],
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
        db = lambda js: pg.evaluate('(()=>{const d=UmreFinans.Store.db;' + js + '})()')
        mock = lambda: pg.evaluate('window.__mock')
        belge3 = lambda m: [x for x in m['tablolar']['finans_belge'] if x['id'] == 3][0]['veri']
        try:
            await pg.goto('file://' + os.path.join(KOK, 'admin-finans-v2.html')); await pg.wait_for_timeout(1500)
            await c('tr[data-id="k-ocak"]', 600); await c('[data-act="bolum"][data-b="paket"]')
            # ---------- 1) Hazır paket seç ----------
            await c('[data-act="hazirPaketSec"]')
            t = await pg.inner_text(M)
            T('Hazır paket listesi: 6 başlangıç şablonu', all(x in t for x in ['7 gece 8 gün', '9 gece 10 gün', '13 gece 14 gün', '19 gece 20 gün', '20 gece 21 gün', 'Özel süreli']) and '10 + 3 gece' in t, t[:400])
            await c(f'{M} [data-act="hazirPaketKullan"][data-id="psab-14"]', 600)
            v = {k: await deger(k) for k in ['ad', 'tur', 'mekkeGece', 'medineGece', 'gidis', 'mekkeGiris', 'mekkeCikis', 'medineGiris', 'medineCikis', 'donus', 'sure', 'ucusGidisTarih', 'ucusDonusTarih']}
            T('Şablondan paket formu: ad, tür, gece ve grup başlangıcı dolu', v['ad'] == '13 gece 14 gün' and v['tur'] == 'standart' and v['mekkeGece'] == '10' and v['medineGece'] == '3' and v['gidis'] == '2027-01-10', v)
            T('Tarih önerisi: Mekke 10.01–20.01, Medine 20.01–23.01, dönüş 23.01, 14 gün, uçuş tarihleri',
              (v['mekkeGiris'], v['mekkeCikis'], v['medineGiris'], v['medineCikis'], v['donus'], v['sure'], v['ucusGidisTarih'], v['ucusDonusTarih']) == ('2027-01-10', '2027-01-20', '2027-01-20', '2027-01-23', '2027-01-23', '14', '2027-01-10', '2027-01-23'), v)
            ms = await db("return d.maliyetler.filter(m=>m.grupId==='k-ocak').map(m=>[m.ad,m.fiyat])")
            T('Grupta hizmet yokken 13 standart hizmet fiyatsız listelendi', len(ms) == 13 and all(x[1] is None for x in ms) and 'Diyanet kartı' in [x[0] for x in ms] and 'Mekke yemek bedeli' in [x[0] for x in ms], ms)
            await pg.select_option(f'{M} [name="ilkSehir"]', 'medine'); await pg.wait_for_timeout(200)
            v2 = [await deger(k) for k in ['medineGiris', 'medineCikis', 'mekkeGiris', 'mekkeCikis', 'donus']]
            T('Medine’den başlayan program: Medine 10–13, Mekke 13–23', v2 == ['2027-01-10', '2027-01-13', '2027-01-13', '2027-01-23', '2027-01-23'], v2)
            await pg.select_option(f'{M} [name="ilkSehir"]', 'mekke'); await pg.wait_for_timeout(200)
            await pg.fill(f'{M} [name="donus"]', '2027-01-24')            # elle düzeltme
            await pg.fill(f'{M} [name="medineGece"]', '4'); await pg.wait_for_timeout(200)
            T('Elle düzeltilen tarih korunuyor, öneriler güncelleniyor', await deger('donus') == '2027-01-24' and await deger('medineCikis') == '2027-01-24' and await deger('sure') == '15', [await deger('donus'), await deger('medineCikis'), await deger('sure')])
            await pg.fill(f'{M} [name="medineGece"]', '3'); await pg.fill(f'{M} [name="donus"]', '2027-01-23'); await pg.wait_for_timeout(200)
            gece = await pg.inner_text(f'{M} [data-gece]')
            T('Toplam gece ve gün hesaplanıyor', 'Konaklama toplamı 13 gece' in gece and 'Gidiş–dönüş 14 gün' in gece, gece)
            await pg.select_option(f'{M} [name="mekkeOtelId"]', label='Mekke Test Oteli'); await pg.select_option(f'{M} [name="medineOtelId"]', label='Medine Test Oteli')
            await pg.fill(f'{M} [name="satisYetiskin"]', '2000'); await pg.fill(f'{M} [name="os_iki"]', '2200')
            await c(f'{M} [data-kaydet]', 800)
            p1 = await db("return d.paketler.find(p=>p.grupId==='k-ocak'&&p.ad==='13 gece 14 gün')")
            T('Paket kaydedildi: şablon bağlantısı, gece, oda tipi satışı', p1 and p1.get('sablonId') == 'psab-14' and p1.get('mekkeGece') == 10 and p1.get('odaSatis') == {'iki': 2200} and p1['satis']['yetiskin'] == 2000 and p1['mekkeOtelId'].startswith('otel:mekke'), p1)
            # Aynı şablondan ikinci paket, başka otel
            await c('[data-act="hazirPaketSec"]'); await c(f'{M} [data-act="hazirPaketKullan"][data-id="psab-14"]', 600)
            T('Aynı şablondan ikinci paket: ad “(2)”, hizmetler tekrar eklenmedi', await deger('ad') == '13 gece 14 gün (2)' and await db("return d.maliyetler.filter(m=>m.grupId==='k-ocak').length") == 13)
            await pg.select_option(f'{M} [name="mekkeOtelId"]', label='Mekke Yürüme Oteli')
            sig = await db("return d.maliyetler.find(m=>m.grupId==='k-ocak'&&m.ad==='Sigorta').id")
            await pg.uncheck(f'{M} [name="hz_{sig}"]')
            await c(f'{M} [data-kaydet]', 800)
            p2 = await db("return d.paketler.find(p=>p.ad==='13 gece 14 gün (2)')")
            p1b = await db("return d.paketler.find(p=>p.ad==='13 gece 14 gün')")
            T('İkinci paket ayrı otelle; ilk paket değişmedi', p2 and 'yurume' in p2['mekkeOtelId'] and p1b['mekkeOtelId'] == p1['mekkeOtelId'] and p1b['mekkeGiris'] == p1['mekkeGiris'], [p2 and p2['mekkeOtelId'], p1b['mekkeOtelId']])
            # Sigorta hiçbir pakette yok → kullanılmıyor
            await c(f'[data-act="paketDuzenle"][data-id="{p1["id"]}"]'); await pg.uncheck(f'{M} [name="hz_{sig}"]'); await c(f'{M} [data-kaydet]', 800)
            r = await db(f"const G=UmreFinans.motor.grupHesapla(d,'k-ocak'); return {{var_: !!G.kalemler['{sig}'], n: Object.keys(G.kalemler).length, pl: d.maliyetler.find(m=>m.id==='{sig}').paketler}}")
            T('Hiçbir pakete dahil olmayan hizmet maliyete ve “eksik”e girmiyor', not r['var_'] and r['n'] == 12 and r['pl'] == ['__hicbiri'], r)
            await c('[data-act="bolum"][data-b="maliyet"]')
            T('Maliyetler: kullanılmayan hizmet notu', 'maliyete eklenmeyen hizmetler: Sigorta' in await pg.inner_text('#umre-finans'))
            # ---------- 2) Şablon düzenleme eski paketleri etkilemez; paket → şablon ----------
            await c('[data-act="bolum"][data-b="paket"]'); await c('[data-act="hazirPaketSec"]'); await c(f'{M} [data-act="paketSablonDuzenle"][data-id="psab-14"]')
            await pg.fill(f'{M} [name="mekkeGece"]', '11'); await c(f'{M} [data-kaydet]', 600)
            r = await db("return {s: d.paketSablonlari.find(s=>s.id==='psab-14').mekkeGece, n: d.paketSablonlari.length, p: d.paketler.filter(p=>p.grupId==='k-ocak').map(p=>[p.mekkeGece,p.mekkeCikis])}")
            T('Şablon değişti; açılmış paketler değişmedi', r['s'] == 11 and r['n'] == 6 and r['p'] == [[10, '2027-01-20'], [10, '2027-01-20']], r)
            await pg.keyboard.press('Escape'); await pg.evaluate("document.querySelectorAll('.perde').forEach(x=>x.remove())")
            await c(f'[data-act="paketDuzenle"][data-id="{p2["id"]}"]'); await pg.fill(f'{M} [name="ad"]', 'Yürüme 14 gün'); await c(f'{M} [data-act="paketSablonKaydet"]', 600)
            r = await db("return d.paketSablonlari.filter(s=>s.durum!=='iptal').map(s=>[s.ad,s.mekkeGece,s.medineGece])")
            T('Paket formundan “Şablon olarak kaydet” (otel ve fiyat yazılmaz)', ['Yürüme 14 gün', 10, 3] in r and 'mekkeOtelId' not in json.dumps(await db("return d.paketSablonlari")), r)
            await pg.evaluate("document.querySelectorAll('.perde').forEach(x=>x.remove())")
            # ---------- 3) Oda tipine göre satış ----------
            await c('[data-act="bolum"][data-b="yolcu"]')
            async def yolcuDuzenle(yolcuId, paket=None, oda=None, satis=None):
                kid = await db(f"return d.katilim.find(k=>k.yolcuId==='{yolcuId}').id")
                await c(f'[data-act="kartAc"][data-id="{kid}"]'); await c(f'{M} [data-act="katilimDuzenle"]')
                if paket: await pg.select_option(f'{M} [name="paketId"]', paket)
                if oda: await pg.select_option(f'{M} [name="mekkeOda"]', oda)
                if satis is not None: await pg.fill(f'{M} [name="satis"]', satis)
                await c(f'{M} [data-kaydet]', 600)
                return await db(f"const k=d.katilim.find(k=>k.yolcuId==='{yolcuId}'); return [k.satis,k.satisKaynak||'']")
            r = await yolcuDuzenle('1', p1['id'], 'iki')
            T('Paket + iki kişilik oda atanınca satış 2.200 (paketten)', r == [2200, 'paket'], r)
            r = await yolcuDuzenle('1', oda='uc')
            T('Oda tipi değişince satış paketten yeniden: üç kişilik bedeli yok → yetişkin 2.000', r == [2000, 'paket'], r)
            r = await yolcuDuzenle('1', satis='1800')
            T('Kişiye özel satış (elle) kaydedildi', r == [1800, 'elle'], r)
            r = await yolcuDuzenle('2', p1['id'], 'uc')
            T('İkinci yolcu paketten 2.000', r == [2000, 'paket'], r)
            await c('[data-act="bolum"][data-b="paket"]'); await c(f'[data-act="paketDuzenle"][data-id="{p1["id"]}"]'); await pg.fill(f'{M} [name="satisYetiskin"]', '2100'); await c(f'{M} [data-kaydet]', 800)
            r = await db("return ['1','2'].map(y=>{const k=d.katilim.find(k=>k.yolcuId===y); return [k.satis,k.satisKaynak]})")
            T('Paket fiyatı değişince paketten gelen satış güncellendi, elle girilen değişmedi', r == [[1800, 'elle'], [2100, 'paket']], r)
            # ---------- 4) Hazır program ----------
            await c('[data-act="bolum"][data-b="program"]')
            for tarih, baslik, pk in [('2027-01-11', 'Umre ibadeti', None), ('2027-01-15', 'Taif ziyareti', p2['id'])]:
                await c('[data-act="programYeni"]'); await pg.fill(f'{M} [name="tarih"]', tarih); await pg.fill(f'{M} [name="saat"]', '09:00'); await pg.fill(f'{M} [name="baslik"]', baslik)
                if pk: await pg.check(f'{M} [name="paketler"][value="{pk}"]')
                await c(f'{M} [data-kaydet]', 500)
            await c('[data-act="programSablonKaydet"]')
            T('Program şablonu: 1. gün grup başlangıcı', await deger('baslangic') == '2027-01-10')
            await pg.fill(f'{M} [name="ad"]', 'Test programı'); await c(f'{M} [data-kaydet]', 600)
            r = await db("return d.programSablonlari.map(s=>[s.ad,s.satirlar.map(x=>[x.gun,x.baslik,x.paketSablonlari])])")
            T('Program gün sırasıyla kaydedildi; pakete özel satır hazır pakete bağlandı', r == [['Test programı', [[2, 'Umre ibadeti', []], [6, 'Taif ziyareti', ['psab-14']]]]], r)
            ocakProg = await db("return JSON.stringify(d.programlar.filter(x=>x.grupId==='k-ocak'))")
            # Şubat grubu: hazır paket (7 gece) + hazır program
            await c('[data-act="grupKapat"]'); await c('tr[data-id="k-subat"]', 600); await c('[data-act="bolum"][data-b="paket"]')
            await c('[data-act="hazirPaketSec"]'); await c(f'{M} [data-act="hazirPaketKullan"][data-id="psab-14"]', 600)
            T('Düzenlenmiş şablonla yeni paket: Mekke 11 gece', await deger('mekkeGece') == '11' and await deger('mekkeCikis') == '2027-02-16', [await deger('mekkeGece'), await deger('mekkeCikis')])
            await c(f'{M} [data-kaydet]', 800)
            await c('[data-act="bolum"][data-b="program"]'); await c('[data-act="hazirProgramSec"]')
            await c(f'{M} [data-kaydet]', 600)
            r = await db("return d.programlar.filter(x=>x.grupId==='k-subat'&&x.durum!=='iptal').map(x=>[x.tarih,x.baslik,x.paketler.length])")
            T('Hazır program: tarihler 1. günden (06.02 ve 10.02); hazır paket eşleşen satır o pakete (tek paket → ortak)', r == [['2027-02-06', 'Umre ibadeti', 0], ['2027-02-10', 'Taif ziyareti', 0]], r)
            await c('[data-act="hazirProgramSec"]'); await c(f'{M} [data-kaydet]', 400)
            T('Aynı program ikinci kez eklenmiyor (mükerrer yok)', 'yeni satır yok' in await pg.inner_text(M) and await db("return d.programlar.filter(x=>x.grupId==='k-subat').length") == 2)
            await pg.evaluate("document.querySelectorAll('.perde').forEach(x=>x.remove())")
            T('Hazır program diğer grubun programını değiştirmedi', await db("return JSON.stringify(d.programlar.filter(x=>x.grupId==='k-ocak'))") == ocakProg)
            # ---------- 5) Basit Excel ----------
            await c('[data-act="grupKapat"]'); await c('tr[data-id="k-ocak"]', 600); await c('[data-act="bolum"][data-b="yolcu"]')
            async with pg.expect_download() as dl: await pg.click('[data-act="basitExcelIndir"]')
            d = await dl.value; yol = os.path.join(CIK, 'basit.xlsx'); await d.save_as(yol)
            wb = openpyxl.load_workbook(yol); ws = wb['Yolcular']
            bas = [c_.value for c_ in ws[1]][:18]
            T('Basit Excel: tek veri sayfası, 18 sütun doğru sırada', bas[:3] == ['Ad', 'Soyad', 'Telefon'] and bas[8] == 'Paket' and bas[14] == 'Özel satış bedeli' and bas[17] == 'Açıklama' and ws.cell(1, 19).value is None
              and [s.title for s in wb.worksheets if s.sheet_state == 'visible'] == ['Yolcular', 'Açıklamalar'], [bas, [s.title for s in wb.worksheets]])
            dv = [str(x.sqref) for x in ws.data_validations.dataValidation]
            T('Paket, yolcu tipi ve oda tipi açılır listeden', any(x.startswith('I2') for x in dv) and any(x.startswith('J2') for x in dv) and any(x.startswith('K2') for x in dv), dv)
            T('Telefon, TC, pasaport ve oda no hücreleri metin (baştaki sıfır kaybolmaz)', all(ws.cell(2, c_).number_format == '@' for c_ in (3, 4, 5, 13, 14)), [ws.cell(2, c_).number_format for c_ in (3, 4, 5, 13, 14)])
            satir = {f'{ws.cell(r_, 1).value} {ws.cell(r_, 2).value}': [ws.cell(r_, c_).value for c_ in range(1, 19)] for r_ in (2, 3)}
            b1, b2 = satir.get('Deneme Birinci', [None] * 18), satir.get('Deneme İkinci', [None] * 18)
            T('Mevcut yolcular dolu: paket, oda tipi; elle satış dolu, paketten gelen boş', b1[8] == '13 gece 14 gün' and b1[10] == 'Üç kişilik' and b1[14] == 1800 and b2[8] == '13 gece 14 gün' and b2[14] is None, satir)
            ws.cell(4, 1, 'Yeni'); ws.cell(4, 2, 'Yolcuoğlu'); ws.cell(4, 3, '05321234567'); ws.cell(4, 5, 'U01234567'); ws.cell(4, 8, 'TC')
            ws.cell(4, 9, '13 gece 14 gün'); ws.cell(4, 10, 'Yetişkin'); ws.cell(4, 11, 'İki kişilik'); ws.cell(4, 13, '0107')
            wb.save(yol)
            async def yukle():
                await c('[data-act="aktarimAc"][data-tur="yolcu"]'); await pg.set_input_files(f'{M} [data-iwdosya]', yol); await pg.wait_for_timeout(1500)
                oz = await pg.inner_text(f'{M} [data-iwozet]')
                await c(f'{M} [data-iwaktar]', 500)
                if await pg.locator(f'{M} [data-kaydet]').count(): await c(f'{M} [data-kaydet]', 1500)
                await pg.evaluate("document.querySelectorAll('.perde').forEach(x=>x.remove())")
                return oz
            oz = await yukle()
            m = await mock(); V = belge3(m)
            yeni = [k for k in V['katilim'] if k.get('kimlik', {}).get('pasaport') == 'U01234567']
            T('Basit Excel: yeni yolcu ana sisteme eklendi (önizleme: 1 yeni)', 'yeni: 1' in oz and len(m['ekleme'].get('musteriler', [])) == 1 and m['ekleme']['musteriler'][0]['ad'] == 'Yeni Yolcuoğlu', [oz, m['ekleme'].get('musteriler')])
            T('Yeni yolcuya paket ve iki kişilik oda; satış paketten 2.200; oda no baştaki sıfırla', yeni and yeni[0]['paketId'] == p1['id'] and yeni[0]['mekke']['oda'] == 'iki' and yeni[0]['mekke']['no'] == '0107' and yeni[0]['satis'] == 2200 and yeni[0].get('satisKaynak') == 'paket', yeni)
            T('Otel, tarih ve uçuş paketten (yolcuda ayrıca yazılmadı)', yeni and 'mekkeGiris' not in yeni[0] and 'mekkeOtelId' not in yeni[0])
            T('Mevcut yolcuların elle satışı değişmedi', [k['satis'] for k in V['katilim'] if k['yolcuId'] == '1'] == [1800])
            oz2 = await yukle()
            m2 = await mock()
            T('Aynı basit Excel tekrar: yeni kayıt yok', 'yeni: 0' in oz2 and len(m2['ekleme'].get('musteriler', [])) == 1 and len(m2['ekleme'].get('kafile_katilimcilar', [])) == 1 and len(belge3(m2)['katilim']) == 3, [oz2, len(belge3(m2)['katilim'])])
            T('Sunucu kuralına takılan kayıt yok; sayfa hatası yok', not m2['rpcHata'] and not err, [m2['rpcHata'], err])
            T('Ana sistemde güncelleme/silme yok', not m2['ihlal'], m2['ihlal'])
            T('Hazır paket şablonları finans belgesine yazıldı', len(belge3(m2).get('paketSablonlari', [])) == 7 and len(belge3(m2).get('programSablonlari', [])) == 1)
            await pg.screenshot(path=os.path.join(CIK, 'v21-paketler.png'))
        except Exception:
            import traceback; T('test akışı', False, traceback.format_exc())
        await b.close()
    for d, a, x in S: print(f'{d}  | {a}' + (f' :: {x}' if x else ''))
    g = sum(1 for s in S if s[0] == 'GEÇTİ'); print(f'\nTOPLAM: {g} geçti, {len(S) - g} kaldı')
asyncio.run(main())
sys.exit(0 if all(s[0] == "GEÇTİ" for s in S) else 1)
