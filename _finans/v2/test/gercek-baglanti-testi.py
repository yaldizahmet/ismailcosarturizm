"""Yeni finans sayfası (admin-finans-v2.html) + gerçek sistem bağlantısı – tarayıcı testi.
Supabase yerine SAHTE istemci (sahte-supabase.js) kullanılır; kafileler / kafile_katilimcilar / musteriler gerçek
alan adlarıyla, SENTETİK veriyle kurulur. Gerçek veritabanına bağlanılmaz.
Kullanım: python3 gercek-baglanti-testi.py <repo kökü> <excel klasörü> <çıktı klasörü>"""
import asyncio, sys, os, json
from playwright.async_api import async_playwright
KOK, EXC, CIK = sys.argv[1], sys.argv[2], sys.argv[3]; os.makedirs(CIK, exist_ok=True)
SAHTE = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sahte-supabase.js'), encoding='utf-8').read()
S = []
def T(ad, k, a=''): S.append(('GEÇTİ' if k else 'KALDI', ad, '' if k else str(a)[:500]))

MUS = [{'id': 'm1', 'ad': 'Mehmet Kurmacan', 'telefon': '0531 122 75 74', 'dogum_tarihi': '1951-02-02', 'ileti_izni': True},
       {'id': 'm2', 'ad': 'Ayşe Provacı', 'telefon': '0542 409 20 95', 'dogum_tarihi': None, 'ileti_izni': False},
       {'id': 'm3', 'ad': 'Eski Yolcu Testoğlu', 'telefon': '0500 000 00 01', 'dogum_tarihi': None, 'ileti_izni': False}]
BASLANGIC = {'rol': 'yonetici', 'sira': 100, 'tablolar': {
    'kafileler': [
        {'id': 'k-ocak', 'kod': 'OCAK27', 'ad': 'Ocak 2027 Test Grubu', 'baslangic': '2027-01-10', 'bitis': '2027-01-30', 'aktif': True, 'tur_turu': 'umre',
         'oteller': [{'sehir': 'Mekke', 'ad': 'Mekke Test Oteli', 'giris': '2027-01-10', 'cikis': '2027-01-18', 'adres': 'Test Cad. 1', 'adres_ar': 'عنوان', 'tel': '+966 12 000 0001', 'konum': 'https://maps.example/1', 'lat': 21.4, 'lng': 39.8},
                     {'sehir': 'Medine', 'ad': 'Medine Test Oteli', 'giris': '2027-01-18', 'cikis': '2027-01-24'}]},
        {'id': 'k-eski', 'kod': 'ESKI24', 'ad': 'Eski pasif grup', 'baslangic': '2024-01-01', 'bitis': '2024-01-15', 'aktif': False, 'tur_turu': 'umre', 'oteller': []}],
    'kafile_katilimcilar': [{'id': 1, 'kafile_id': 'k-ocak', 'musteri_id': 'm1', 'odalar': {'Mekke': {'no': '101'}}, 'veli_id': None},
                            {'id': 2, 'kafile_id': 'k-eski', 'musteri_id': 'm3', 'odalar': {}, 'veli_id': None}],
    'musteriler': MUS,
    'finans_belge': [{'id': 3, 'veri': {'sirketler': [{'id': 'ICT', 'ad': 'İsmail Coşar Turizm'}, {'id': 'BEGUL', 'ad': 'Begül Turizm'}]}, 'surum': 1},
                     {'id': 4, 'veri': {'sirketler': [{'id': 'ICT', 'ad': 'İsmail Coşar Turizm'}, {'id': 'BEGUL', 'ad': 'Begül Turizm'}]}, 'surum': 1}],
    'finans_islem_gecmisi': []}}

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        async def sayfa(durum, dosya='admin-finans-v2.html'):
            ctx = await b.new_context(viewport={'width': 1366, 'height': 900}, accept_downloads=True)
            await ctx.route('https://cdn.jsdelivr.net/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=SAHTE))
            await ctx.add_init_script('window.__mockBaslangic = ' + json.dumps(durum) + ';')
            pg = await ctx.new_page(); err = []; pg.on('pageerror', lambda e: err.append(str(e)))
            await pg.goto('file://' + os.path.join(KOK, dosya)); await pg.wait_for_timeout(1500)
            return ctx, pg, err
        M = '.perde:last-of-type'
        async def c(pg, sel, t=300): await pg.click(sel, timeout=8000); await pg.wait_for_timeout(t)
        async def excel(pg, dosya, degis=False):
            await c(pg, '[data-act="grupExcelAc"]')
            await pg.set_input_files(f'{M} [data-gxdosya]', os.path.join(EXC, dosya)); await pg.wait_for_timeout(1500)
            oz = await pg.inner_text(f'{M} #gxOzet')
            if degis: await pg.check(f'{M} [data-gxdegis]')
            await c(pg, f'{M} [data-gxuygula]'); await c(pg, f'{M} [data-kaydet]', 3000)
            return oz
        mock = lambda pg: pg.evaluate('window.__mock')
        try:
            # ---------- 1) Yönetici: ilk açılış ----------
            ctx, pg, err = await sayfa(BASLANGIC)
            gov = await pg.inner_text('#umre-finans')
            T('Sayfa açıldı, hata yok', not err and 'Genel Durum' in gov, err or gov[:300])
            T('Aktif grup listede', 'Ocak 2027 Test Grubu' in gov)
            T('Pasif ve finans kaydı olmayan eski grup listede yok', 'Eski pasif grup' not in gov)
            m = await mock(pg)
            T('İlk açılışta yalnız okuma: ekleme/güncelleme/silme yok', not m['ihlal'] and not m['ekleme'], [m['ihlal'], list(m['ekleme'])])
            st = await pg.evaluate("(()=>{const d=UmreFinans.Store.db;return {y:d.host.yolcular.map(y=>[y.id,y.grupId,y.ad,y.soyad,y.telefon,y.dogum]),o:d.host.oteller.map(o=>[o.id,o.ad,o.sehir,o.adres,o.konum]),g:d.host.gruplar.map(g=>[g.id,g.kod,g.sirketId]),k:d.katilim.length}})()")
            T('Katılımcı müşteri adından ad/soyad ayrıldı', st['y'] == [['1', 'k-ocak', 'Mehmet', 'Kurmacan', '0531 122 75 74', '1951-02-02']], st['y'])
            T('Oteller kafileler.oteller sütunundan geldi', [o[1] for o in st['o']] == ['Mekke Test Oteli', 'Medine Test Oteli'] and st['o'][0][4] == '21.4,39.8', st['o'])
            T('Grup kodu korunur, şirket başlangıçta seçilmemiş', st['g'] == [['k-ocak', 'OCAK27', '']], st['g'])
            T('Mevcut katılımcı için finans kaydı (katilim) açıldı', st['k'] == 1)
            b3 = [x for x in m['tablolar']['finans_belge'] if x['id'] == 3][0]
            T('Otomatik eşitleme belge 3\'e kaydedildi (belge 4 değişmedi)', b3['surum'] == 2 and len(b3['veri'].get('katilim', [])) == 1 and [x for x in m['tablolar']['finans_belge'] if x['id'] == 4][0]['surum'] == 1, b3['surum'])
            T('Sunucuya ana sistem verisi (host) ve denetim belgeye yazılmadı', 'host' not in b3['veri'] and 'denetim' not in b3['veri'])
            await c(pg, 'tr[data-id="k-ocak"]', 600)
            h = await pg.inner_text('#umre-finans')
            T('Grup ekranında şirket seçilmedi uyarısı', 'şirketi seçilmedi' in h, h[:400])
            # Şirketsiz grupta tahsilat engeli (motor kontrolü)
            r = await pg.evaluate("(()=>{const d=UmreFinans.Store.db; d.hesaplar.push({id:'h1',sirketId:'ICT',ad:'USD kasa',tur:'kasa',pb:'USD',acilis:0,durum:'aktif'}); UmreFinans.Store.kaydet('test hesap'); return true})()")
            await pg.wait_for_timeout(500)
            await pg.select_option('[data-grupsirket="k-ocak"]', 'ICT'); await pg.wait_for_timeout(800)
            m = await mock(pg); b3 = [x for x in m['tablolar']['finans_belge'] if x['id'] == 3][0]
            T('Şirket seçimi finans belgesine yazıldı (grupAyarlari)', b3['veri'].get('grupAyarlari') == [{'id': 'k-ocak', 'sirketId': 'ICT', 'durum': 'aktif', 'olusturan': 'u-test', 'olusturma': b3['veri']['grupAyarlari'][0].get('olusturma')}], b3['veri'].get('grupAyarlari'))
            T('Şirket seçimi ana sistemde hiçbir şeyi değiştirmedi', not m['ihlal'] and not m['ekleme'], m['ihlal'])
            T('Katılım kaydının şirketi güncellendi', all(k['sirketId'] == 'ICT' for k in b3['veri']['katilim']))
            # ---------- 2) Tek Excel ile grup ----------
            oz = await excel(pg, 'TEST-GRUP-EXCELI.xlsx')
            T('Önizleme: 4 paket, 49 yeni + 1 eşleşen yolcu, 1 yeni otel finans listesine', 'Paketler\t4' in oz and 'Yolcular\t49' in oz and 'finansın otel listesine' in oz, oz)
            m = await mock(pg); b3 = [x for x in m['tablolar']['finans_belge'] if x['id'] == 3][0]; V = b3['veri']
            ek = m['ekleme']
            T('Yeni müşteri: 48 (gruptaki 1 ve kayıtlı müşteri 1 yeniden açılmadı)', len(ek.get('musteriler', [])) == 48, len(ek.get('musteriler', [])))
            T('Yeni katılımcı: 49, hepsi bu gruba, oda bilgisi boş', len(ek.get('kafile_katilimcilar', [])) == 49 and all(x['kafile_id'] == 'k-ocak' and x['odalar'] == {} for x in ek['kafile_katilimcilar']), len(ek.get('kafile_katilimcilar', [])))
            T('Kayıtlı müşteri (Ayşe Provacı) yeniden kullanıldı', any(x['musteri_id'] == 'm2' for x in ek['kafile_katilimcilar']))
            T('Ana sistemde güncelleme/silme yapılmadı', not m['ihlal'], m['ihlal'])
            T('Mevcut müşteri kayıtları birebir aynı', m['tablolar']['musteriler'][:3] == MUS, m['tablolar']['musteriler'][:3])
            T('Mevcut katılımcı kaydı (oda 101) aynı', m['tablolar']['kafile_katilimcilar'][0] == BASLANGIC['tablolar']['kafile_katilimcilar'][0])
            T('Gruplar (kafileler) değişmedi', m['tablolar']['kafileler'] == BASLANGIC['tablolar']['kafileler'])
            yeniM = ek.get('musteriler', [])
            T('Yeni müşteride TC/pasaport yok (ana sisteme yazılmaz)', all(set(x.keys()) == {'id', 'ad', 'telefon', 'dogum_tarihi', 'ileti_izni', 'ileti_izni_tarih'} for x in yeniM), yeniM[:1])
            kimlik = [k for k in V['katilim'] if k.get('kimlik')]
            T('TC/pasaport finans kaydında: 50 yolcu', len(kimlik) == 50, len(kimlik))
            mh = [k for k in V['katilim'] if k['yolcuId'] == '1'][0]
            T('Mevcut yolcunun TC ve pasaportu finansa yazıldı', mh['kimlik'].get('tc') == '72625924412' and mh['kimlik'].get('pasaport') == 'U91824960', mh.get('kimlik'))
            st = await pg.evaluate("(()=>{const d=UmreFinans.Store.db;const y=d.host.yolcular.find(y=>y.id==='1');return {tc:y.tc,pas:y.pasaport,n:d.host.yolcular.length,ot:d.host.oteller.map(o=>o.ad)}})()")
            T('Yolcu kartında TC/pasaport görünür (birleştirildi)', st['tc'] == '72625924412' and st['pas'] == 'U91824960' and st['n'] == 50, st)
            T('Ana sistemde olmayan otel finans listesine eklendi', [o['ad'] for o in V.get('ekOteller', [])] == ['Excel Yürüme Oteli'] and 'Excel Yürüme Oteli' in st['ot'], V.get('ekOteller'))
            T('Paketler 4, şirketleri ICT', len(V['paketler']) == 4 and all(p['sirketId'] == 'ICT' for p in V['paketler']))
            T('Maliyet kalemleri ve firmalar oluştu', len(V['maliyetler']) >= 20 and len(V['firmalar']) >= 4, [len(V['maliyetler']), len(V['firmalar'])])
            T('İşlem geçmişi sunucuya gitti', len(m['tablolar']['finans_islem_gecmisi']) > 50, len(m['tablolar']['finans_islem_gecmisi']))
            T('Sunucu kuralına takılan kayıt yok', not m['rpcHata'], m['rpcHata'])
            # Aynı dosya tekrar → yeni kayıt yok
            await c(pg, '[data-act="bolum"][data-b="ozet"]')
            oz2 = await excel(pg, 'TEST-GRUP-EXCELI.xlsx')
            m2 = await mock(pg)
            T('Aynı Excel tekrar: yeni yolcu yok (TC finanstan eşleşti)', 'Yolcular\t0' in oz2 and len(m2['ekleme'].get('musteriler', [])) == 48 and len(m2['ekleme'].get('kafile_katilimcilar', [])) == 49, oz2)
            T('Tekrar yüklemede yeni otel önerilmedi', 'yeni otel' not in oz2, oz2)
            T('Hata yok (1. oturum)', not err and not m2['rpcHata'], err or m2['rpcHata'])
            durum = {'rol': 'operasyon', 'sira': m2['sira'], 'tablolar': m2['tablolar']}
            json.dump(m2['tablolar'], open(os.path.join(CIK, 'sahte-veritabani.json'), 'w', encoding='utf-8'), ensure_ascii=False)   # çapraz misafir testi için
            await pg.screenshot(path=os.path.join(CIK, 'v2-grup.png'), full_page=False)
            await ctx.close()

            # ---------- 3) Operasyon rolü ----------
            ctx, pg, err = await sayfa(durum, 'admin-finans-v2.html?grup=k-ocak')
            T('Admin grup ekranından gelen bağlantı (?grup=) grubu doğrudan açar', 'Ocak 2027 Test Grubu' in await pg.inner_text('#umre-finans') and await pg.locator('[data-b="program"]').count() == 1)
            T('Operasyon rolünde Excel aktarımı yok (yönetici onayı gerekir)', await pg.locator('[data-act="grupExcelAc"]').count() == 0)
            await c(pg, '[data-b="program"]'); await c(pg, '[data-act="programYeni"]')
            await pg.fill(f'{M} [name="tarih"]', '2027-01-14'); await pg.fill(f'{M} [name="baslik"]', 'Operasyon program satırı')
            await pg.locator(f'{M} [name="paketler"]').first.check(); await c(pg, f'{M} [data-kaydet]', 800)  # pakete özel satır (ortak program Admin'den)
            m3 = await mock(pg)
            T('Operasyon pakete özel program satırı ekler; sunucu kabul eder', not m3['rpcHata'] and any(x['baslik'] == 'Operasyon program satırı' for x in [x for x in m3['tablolar']['finans_belge'] if x['id'] == 3][0]['veri'].get('programlar', [])), m3['rpcHata'])
            T('Operasyon: yeni müşteri eklenmedi', not m3['ekleme'].get('musteriler'))
            r = await pg.evaluate("(()=>{const d=UmreFinans.Store.db; d.hesaplar.push({id:'h2',sirketId:'ICT',ad:'Yetkisiz hesap',tur:'kasa',pb:'USD',acilis:0,durum:'aktif'}); UmreFinans.Store.kaydet('deneme'); return 1})()")
            await pg.wait_for_timeout(800)
            m3 = await mock(pg); bild = await pg.inner_text('#umre-finans')
            T('Operasyon kasa hesabı açarsa SUNUCU reddeder', any('Rolünüz (operasyon)' in e['message'] for e in m3['rpcHata']), m3['rpcHata'])
            T('Ret kullanıcıya bildirildi', 'kaydedilmedi' in bild.lower() or 'yazılamadı' in bild.lower(), bild[-300:])
            T('Reddedilen hesap sunucuda yok', not any(h['id'] == 'h2' for h in [x for x in m3['tablolar']['finans_belge'] if x['id'] == 3][0]['veri']['hesaplar']))
            durum2 = {'rol': 'muhasebe', 'sira': m3['sira'], 'tablolar': m3['tablolar']}
            await ctx.close()

            # ---------- 4) Muhasebe: tahsilat (arayüzden) ----------
            ctx, pg, err = await sayfa(durum2)
            r = await pg.evaluate("""(()=>{const S=UmreFinans.Store, d=S.db; const k=d.katilim.find(x=>x.yolcuId==='1');
              d.tahsilatlar.push({id:'tah-t1',sirketId:'ICT',katilimId:k.id,yolcuId:k.yolcuId,grupId:'k-ocak',tarih:'2026-12-31',tur:'tahsilat',tutar:500,pb:'USD',kur:{EUR:0.92,SAR:3.75,TRY:35},yontem:'nakit',hesapId:'h1',durum:'aktif'});
              const c=UmreFinans.motor; S.kaydet('tahsilat'); return true})()""")
            await pg.wait_for_timeout(800)
            m4 = await mock(pg)
            T('Muhasebe tahsilat girer (sunucu kabul)', not m4['rpcHata'] and any(t['id'] == 'tah-t1' for t in [x for x in m4['tablolar']['finans_belge'] if x['id'] == 3][0]['veri']['tahsilatlar']), m4['rpcHata'])
            await pg.evaluate("(()=>{const S=UmreFinans.Store; S.db.tahsilatlar = S.db.tahsilatlar.filter(t=>t.id!=='tah-t1'); try{S.kaydet('sil')}catch(e){window.__silHata=e.message}})()")
            T('Arayüz de silmeye izin vermez', 'silinemez' in (await pg.evaluate('window.__silHata || ""')))
            # Dekont: depoya yüklenir, belgede yalnız yol; listede güvenli bağlantı düğmesi
            yol = await pg.evaluate("UmreFinans.Store.adapter.dekontYukle(new File(['%PDF test'], 'Dekont Ocak.pdf', {type:'application/pdf'}))")
            m4 = await mock(pg)
            T('Dekont özel depoya yüklendi (belge 3 klasörü)', yol.startswith('belge3/') and yol.endswith('Dekont_Ocak.pdf') and any(x['yol'] == yol and x['kova'] == 'finans-dekont' for x in m4.get('depo', [])), [yol, m4.get('depo')])
            await pg.evaluate(f"(()=>{{const S=UmreFinans.Store; const t=S.db.tahsilatlar.find(t=>t.id==='tah-t1'); t.dekont={{ad:'Dekont Ocak.pdf', yol:'{yol}', depo:true}}; S.kaydet('dekont')}})()")
            await c(pg, 'nav button[data-m="tahsilat"]', 600)
            T('Tahsilat listesinde dekont güvenli bağlantıyla açılır (düğme)', await pg.locator('[data-act="dekontAc"]').count() >= 1)
            b4 = [x for x in (await mock(pg))['tablolar']['finans_belge'] if x['id'] == 3][0]['veri']
            T('Belgede dekont dosyasının kendisi değil yalnız yolu var', 'base64' not in json.dumps(b4) and any((t.get('dekont') or {}).get('yol') == yol for t in b4['tahsilatlar']))
            await ctx.close()

            # ---------- 5) Test sayfası (belge 4) ----------
            ctx, pg, err = await sayfa({**durum2, 'rol': 'yonetici'}, 'admin-finans-v2-test.html')
            t = await pg.inner_text('body')
            m5 = await mock(pg)
            T('Test sayfası: kırmızı TEST şeridi ve yönetici düğmeleri', 'TEST ORTAMI' in t and 'Canlıdan kopyala' in t and 'Boş başla' in t, t[:200])
            T('Test sayfası belge 4\'e yazar, belge 3 değişmez', [x for x in m5['tablolar']['finans_belge'] if x['id'] == 3][0]['surum'] == [x for x in durum2['tablolar']['finans_belge'] if x['id'] == 3][0]['surum'] and [x for x in m5['tablolar']['finans_belge'] if x['id'] == 4][0]['surum'] >= 2)
            await pg.screenshot(path=os.path.join(CIK, 'v2-test-sayfasi.png'))
            await ctx.close()

            # ---------- 6) Yetkisiz ve oturumsuz ----------
            ctx, pg, err = await sayfa({**BASLANGIC, 'rol': None})
            t = await pg.inner_text('body')
            T('Finans yetkisi olmayan (rehber) hesap: “Yetki yok”, veri okunmaz', 'Yetki yok' in t and 'Ocak 2027' not in t, t[:200])
            await ctx.close()
            ctx, pg, err = await sayfa({**BASLANGIC, 'oturumYok': True})
            t = await pg.inner_text('body')
            T('Oturum yoksa admin girişine yönlendirir', 'Giriş gerekli' in t and 'Admin paneline git' in t, t[:200])
            await ctx.close()
        except Exception as e:
            import traceback; T('test akışı', False, traceback.format_exc())
        await b.close()
    for d, a, x in S: print(f'{d}  | {a}' + (f' :: {x}' if x else ''))
    g = sum(1 for s in S if s[0] == 'GEÇTİ'); print(f'\nTOPLAM: {g} geçti, {len(S) - g} kaldı')
asyncio.run(main())
sys.exit(0 if all(s[0] == "GEÇTİ" for s in S) else 1)
