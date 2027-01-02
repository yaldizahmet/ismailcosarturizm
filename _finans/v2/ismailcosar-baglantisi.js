'use strict';
/* =====================================================================
   İSMAİL COŞAR TURİZM – UMRE FİNANS V1.6 GERÇEK SİSTEM BAĞLANTISI
   Gerçek tablolar (Ahmet'in verdiği şema, 31.12.2026):
     kafileler(id, kod, ad, baslangic, bitis, aktif, oteller jsonb, tur_turu …)
     kafile_katilimcilar(id, kafile_id, musteri_id, odalar, veli_id …)
     musteriler(id, ad, telefon, dogum_tarihi, ileti_izni …)
   Finans verisi: public.finans_belge  3 = canlı, 4 = test  (eski modülün belge 1/2'sine dokunulmaz)
   Yazma yalnız finans_v2_kaydet() ile; rol, silme yasağı ve sürüm kontrolü sunucuda.

   Ana sisteme YAZILAN tek şey: Excel'de / "Manuel yolcu ekle"de gruba yeni eklenen kişi
   (admin panelindeki toplu eklemeyle aynı yol: musteriler → kafile_katilimcilar).
   Mevcut müşteri, katılımcı, grup, otel, program ve giriş kodları DEĞİŞTİRİLMEZ.
   Ana sistemde karşılığı olmayan bilgiler finans belgesinde tutulur:
     grubun şirketi (İsmail Coşar / Begül), TC, pasaport, pasaport geçerlilik, uyruk, ana sistemde olmayan oteller.
   ===================================================================== */
(function () {
  // Ayrı test veritabanı (isteğe bağlı): _araclar/finans_v2_derle.py --ayri-test ile üretilen yerel sayfada window.__ufTestVeritabani verilir.
  const AYRI = window.__ufTestVeritabani && window.__ufTestVeritabani.url ? window.__ufTestVeritabani : null;
  const SUPABASE_URL = AYRI ? AYRI.url : 'https://wpkjxwbvewwgdclbsdya.supabase.co';
  const SUPABASE_ANAHTAR = AYRI ? AYRI.anahtar : 'sb_publishable_bEXKjIeKKN4JrMkOPy3LQg_ZuSlEQNK';   // herkese açık (publishable) anahtar; admin panelinde de aynısı var
  const SAYFA = 1000;

  const metin = v => (v === null || v === undefined ? '' : String(v));
  const tarih = v => (v ? String(v).slice(0, 10) : '');
  const sade = s => metin(s).toLocaleLowerCase('tr-TR').replace(/[ıİ]/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/[^a-z0-9]+/g, ' ').trim();
  const adNorm = a => metin(a).trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr');          // admin.html ile aynı
  const telNorm = t => { const d = metin(t).replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : d; };   // admin.html ile aynı
  function ayir(adSoyad) { const p = metin(adSoyad).trim().replace(/\s+/g, ' ').split(' ').filter(Boolean); const soyad = p.length > 1 ? p.pop() : ''; return { ad: p.join(' '), soyad }; }
  const yeniKimlik = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16)));

  async function hepsi(sorgu) {   // sayfalı okuma
    const out = [];
    for (let i = 0; ; i += SAYFA) {
      const { data, error } = await sorgu().range(i, i + SAYFA - 1);
      if (error) throw error;
      out.push(...(data || []));
      if (!data || data.length < SAYFA) break;
    }
    return out;
  }

  /* ---------- Finans verisi: finans_belge (tek belge, tam hâliyle kaydedilir) ---------- */
  function FinansBelgeAdaptoru(sb, belge) {
    if (![3, 4].includes(belge)) throw new Error('Geçersiz finans belgesi');
    let surum = 0, durdu = false, bekleyen = 0, sonVeri = null;
    const gonderilen = new Set();
    return {
      ad: 'İsmail Coşar Turizm veritabanı (finans belgesi ' + belge + (belge === 4 ? ' – TEST' : '') + ')',
      sunucuDenetimi: false,
      belge,
      get bekliyor() { return bekleyen > 0; },
      get son() { return sonVeri; },
      async yukle() {
        const { data, error } = await sb.from('finans_belge').select('veri,surum').eq('id', belge).maybeSingle();
        if (error) throw new Error('Finans verisi alınamadı: ' + error.message);
        const gecmis = await hepsi(() => sb.from('finans_islem_gecmisi').select('kayit').eq('belge', belge).order('id'));
        const denetim = gecmis.map(r => r.kayit).filter(k => k && k.id && k.tablo);
        denetim.forEach(k => gonderilen.add(k.id));
        if (!data) { surum = 0; sonVeri = null; return null; }
        surum = data.surum; sonVeri = data.veri || {};
        return { ...sonVeri, denetim };
      },
      async yaz(degisiklikler, tum) {
        if (durdu) throw new Error('Kayıt durduruldu; sayfayı yenileyin.');
        const yeni = (tum.denetim || []).filter(a => a && a.id && !gonderilen.has(a.id));
        const veri = { ...tum }; delete veri.denetim; delete veri.host;
        bekleyen++;
        try {
          const { data, error } = await sb.rpc('finans_v2_kaydet', { p_veri: veri, p_surum: surum, p_gecmis: yeni, p_belge: belge });
          if (error) {
            if (['40001', 'P0010', '42501'].includes(error.code)) {
              durdu = true;
              throw new Error(error.message + ' Son değişiklik kaydedilmedi; sayfayı yenileyin.');
            }
            throw new Error(error.message + ' (bir sonraki kayıtta yeniden gönderilecek)');
          }
          surum = data; sonVeri = veri;
          yeni.forEach(a => gonderilen.add(a.id));
          return true;
        } finally { bekleyen--; }
      },
      /* Dekont: özel "finans-dekont" deposuna yüklenir (silinemez); belgede yalnız dosya yolu tutulur */
      async dekontYukle(dosya) {
        if (dosya.size > 10 * 1024 * 1024) throw new Error('Dekont 10 MB’den büyük olamaz');
        const ad = metin(dosya.name).normalize('NFKD').replace(/[^\w.\-]+/g, '_').slice(-80) || 'dekont';
        const yol = 'belge' + belge + '/' + new Date().toISOString().slice(0, 7) + '/' + yeniKimlik() + '-' + ad;
        const { error } = await sb.storage.from('finans-dekont').upload(yol, dosya, { contentType: dosya.type || undefined, upsert: false });
        if (error) throw new Error('Dekont yüklenemedi: ' + error.message);
        return yol;
      },
      async dekontAc(yol) {
        const { data, error } = await sb.storage.from('finans-dekont').createSignedUrl(yol, 120);
        if (error) throw new Error(error.message);
        return data.signedUrl;
      }
    };
  }

  /* Ana yönetimdeki oda yerleşimi (kafile_katilimcilar.odalar: { Mekke: { no, tip: '2 kişilik' }, Medine: {...} })
     → finansın oda tipi: { mekke: 'iki', medine: 'iki' }. Tanınmayan/boş tip alınmaz. */
  const ODA_SAYI = { 1: 'tek', 2: 'iki', 3: 'uc', 4: 'dort', 5: 'bes', 6: 'alti' };
  function adminOda(o) {
    const r = {}; if (!o || typeof o !== 'object') return r;
    Object.entries(o).forEach(([a, v]) => {
      const an = metin(a).toLocaleLowerCase('tr'); const sh = an.includes('medine') ? 'medine' : (an.includes('mekke') ? 'mekke' : null);
      const tip = metin(v && typeof v === 'object' ? v.tip : '').toLocaleLowerCase('tr'); if (!sh || !tip || r[sh]) return;
      const s = (tip.match(/\d+/) || [])[0]; const k = /tek/.test(tip) ? 'tek' : (s ? ODA_SAYI[Math.min(6, +s)] : null); if (k) r[sh] = k;
    });
    return r;
  }
  /* ---------- Ana yönetim: gruplar, katılımcılar, oteller (okuma) + yeni katılımcı ekleme ---------- */
  function IsmailCosarAnaSistem(sb, oturum, rol, finans, ops = {}) {
    const kul = { id: oturum.user.id, ad: oturum.user.email || 'Kullanıcı', rol, sirketler: ['*'] };
    const A = {
      ad: 'İsmail Coşar Turizm admin paneli (kafileler)',
      sirketFinansta: true, kimlikFinansta: true, otellerFinansta: true,
      kullanici() { return kul; },
      async yukle() {
        const kafile = await hepsi(() => sb.from('kafileler').select('id,kod,ad,baslangic,bitis,aktif,oteller,tur_turu,inis_sehri,donus_sehri').order('baslangic', { ascending: false }));
        // Finansa yalnız aktif gruplar ve daha önce finans kaydı açılmış gruplar gelir (eski/pasif gruplar kalabalık etmesin)
        const v = finans.son || {}; const kayitli = new Set();
        ['katilim', 'paketler', 'maliyetler', 'tahsilatlar', 'odemeler', 'grupAyarlari'].forEach(t => (v[t] || []).forEach(r => { if (r.grupId) kayitli.add(r.grupId); if (t === 'grupAyarlari') kayitli.add(r.id); }));
        const secili = kafile.filter(g => g.aktif !== false || kayitli.has(g.id));
        const gruplar = secili.map(g => ({ id: g.id, kod: metin(g.kod), ad: metin(g.ad) || metin(g.kod), baslangic: tarih(g.baslangic), bitis: tarih(g.bitis), aktif: g.aktif !== false, turTuru: metin(g.tur_turu), inisSehri: metin(g.inis_sehri), donusSehri: metin(g.donus_sehri), otelIdleri: (Array.isArray(g.oteller) ? g.oteller : []).filter(h => h && h.ad).map(h => 'otel:' + sade(h.sehir) + ':' + sade(h.ad)), kapasite: null /* canlı kafileler tablosunda kapasite sütunu yok */ }));
        const ids = secili.map(g => g.id);
        const kat = [];
        for (let i = 0; i < ids.length; i += 100) kat.push(...await hepsi(() => sb.from('kafile_katilimcilar').select('id,kafile_id,musteri_id,veli_id,odalar').in('kafile_id', ids.slice(i, i + 100)).order('id')));
        const mIds = [...new Set(kat.map(k => k.musteri_id).filter(Boolean))];
        const mus = {};
        for (let i = 0; i < mIds.length; i += 200) {
          const { data, error } = await sb.from('musteriler').select('id,ad,telefon,dogum_tarihi').in('id', mIds.slice(i, i + 200));
          if (error) throw new Error('Müşteri bilgileri alınamadı: ' + error.message);
          (data || []).forEach(m => { mus[m.id] = m; });
        }
        // Uçak biletleri (admin › rezervasyon PDF'i): yalnız uçuş no, güzergah, tarih ve saat alınır; PNR ve bilet no alınmaz
        const ucus = {}; const kIds = kat.map(k => k.id);
        for (let i = 0; i < kIds.length; i += 200) {
          const { data, error } = await sb.from('kafile_biletler').select('katilimci_id,tur,baslik,tarih,saat').eq('tur', 'ucak').in('katilimci_id', kIds.slice(i, i + 200));
          if (error) break;  // bilet okunamazsa finans yine açılır; uçuş elle girilir
          (data || []).forEach(b => { const par = metin(b.baslik).split('·').map(s => s.trim()); const no = /^[A-Z0-9]{2}\s?\d{1,4}[A-Z]?$/i.test(par[0] || '') ? par[0].replace(/\s+/g, '') : '';
            (ucus[b.katilimci_id] = ucus[b.katilimci_id] || []).push({ no, guzergah: par.find(s => s.includes('→')) || '', tarih: tarih(b.tarih), saat: metin(b.saat).slice(0, 5) }); });
        }
        const katAd = {}; kat.forEach(k => { katAd[k.id] = metin((mus[k.musteri_id] || {}).ad); });
        const yolcular = kat.map(k => {
          const m = mus[k.musteri_id] || {}; const a = ayir(m.ad);
          return { id: String(k.id), grupId: k.kafile_id, ad: a.ad || '(müşteri kaydı yok)', soyad: a.soyad, telefon: metin(m.telefon), dogum: tarih(m.dogum_tarihi),
            tc: '', pasaport: '', pasaportGecerlilik: '', uyruk: '', birlikte: k.veli_id ? katAd[k.veli_id] || '' : '', aciklama: '', musteriId: k.musteri_id || '', odaAdmin: adminOda(k.odalar), ucuslar: (ucus[k.id] || []).filter(u => u.tarih).sort((a, b) => (a.tarih + a.saat).localeCompare(b.tarih + b.saat)) };
        });
        const oteller = []; const gor = new Set();
        kafile.forEach(g => (Array.isArray(g.oteller) ? g.oteller : []).forEach(h => {
          if (!h || !h.ad) return;
          const id = 'otel:' + sade(h.sehir) + ':' + sade(h.ad); if (gor.has(id)) return; gor.add(id);
          oteller.push({ id, ad: metin(h.ad), sehir: metin(h.sehir), adres: metin(h.adres), adresAr: metin(h.adres_ar), telefon: metin(h.tel), harita: metin(h.konum), konum: h.lat && h.lng ? h.lat + ',' + h.lng : '' });
        }));
        return { gruplar, yolcular, oteller };
      },
      /* Gruba yeni kişi: admin panelindeki toplu eklemeyle aynı kural. Aynı ad + (telefon veya doğum tarihi) olan müşteri
         varsa o kullanılır ve DEĞİŞTİRİLMEZ; yoksa yeni müşteri açılır. Sonra gruba katılımcı olarak eklenir. */
      async yolcuEkle(y) {
        const ad = metin([y.ad, y.soyad].filter(Boolean).join(' ')).trim().replace(/\s+/g, ' ');
        if (ad.length < 2) throw new Error('Ad soyad gerekli');
        if (!y.grupId) throw new Error('Grup belirtilmedi');
        const { data: adaylar, error: e1 } = await sb.from('musteriler').select('id,ad,telefon,dogum_tarihi').ilike('ad', ad.replace(/[\\%_]/g, c => '\\' + c));
        if (e1) throw new Error('Ana yönetime yolcu eklenemedi: ' + e1.message);
        const t = telNorm(y.telefon);
        const m = (adaylar || []).find(x => adNorm(x.ad) === adNorm(ad) && ((t && telNorm(x.telefon) === t) || (y.dogum && x.dogum_tarihi === y.dogum)));
        let musteriId = m && m.id;
        if (!musteriId) {
          musteriId = yeniKimlik();
          const { error } = await sb.from('musteriler').insert({ id: musteriId, ad, telefon: y.telefon || null, dogum_tarihi: y.dogum || null, ileti_izni: false, ileti_izni_tarih: null });
          if (error) throw new Error('Ana yönetime müşteri eklenemedi (' + ad + '): ' + error.message);
        }
        const { data: var_, error: e2 } = await sb.from('kafile_katilimcilar').select('id').eq('kafile_id', y.grupId).eq('musteri_id', musteriId).maybeSingle();
        if (e2) throw new Error('Ana yönetim kontrol edilemedi: ' + e2.message);
        if (var_) return { id: String(var_.id) };
        const { data: k, error: e3 } = await sb.from('kafile_katilimcilar').insert({ kafile_id: y.grupId, musteri_id: musteriId, odalar: {} }).select('id').single();
        if (e3) throw new Error('Gruba katılımcı eklenemedi (' + ad + '): ' + e3.message);
        return { id: String(k.id) };
      }
    };
    // Canlı veritabanındaki TEST sayfası (belge 4) ana yönetime HİÇBİR ŞEY yazmaz: yeni kişi eklenmez, Excel önizlemesinde
    // "ana yönetimde yok" olarak gösterilir. (Ayrı test veritabanında ekleme serbesttir.)
    if (ops.anaSistemeYazma === false) delete A.yolcuEkle;
    return A;
  }

  /* ---------- Sayfa ---------- */
  function engel(baslik, mesaj, giris) {
    document.body.innerHTML = '';
    const k = document.createElement('div');
    k.style.cssText = 'max-width:420px;margin:15vh auto;padding:28px;border:1px solid #e2e7f0;border-radius:12px;font-family:system-ui,sans-serif;text-align:center';
    const h = document.createElement('h2'); h.textContent = baslik; h.style.color = '#14285a';
    const p = document.createElement('p'); p.textContent = mesaj; p.style.color = '#6b7590';
    k.append(h, p);
    if (giris) { const a = document.createElement('a'); a.href = 'admin.html'; a.textContent = 'Admin paneline git'; a.style.cssText = 'display:inline-block;margin-top:8px;padding:10px 18px;background:#14285a;color:#fff;border-radius:8px;text-decoration:none'; k.appendChild(a); }
    document.body.appendChild(k);
  }

  // Admin paneliyle aynı kural: 30 dakika dokunulmazsa oturum kapanır (son hareket iki sayfada ortak)
  const SURE = 30 * 60 * 1000, ANAHTAR = 'admin-son-hareket';
  const sonHareket = () => { try { return Number(localStorage.getItem(ANAHTAR)) || 0; } catch (e) { return 0; } };
  function hareketsizlik(sb, finans) {
    let yazildi = 0;
    const hareket = () => { const t = Date.now(); if (t - yazildi < 15000) return; yazildi = t; try { localStorage.setItem(ANAHTAR, String(t)); } catch (e) {} };
    const kontrol = async () => { const s = sonHareket(); if (!s || Date.now() - s <= SURE || finans.bekliyor) return; await sb.auth.signOut(); engel('Oturum kapatıldı', 'Güvenlik için oturumunuz kapatıldı. Lütfen yeniden giriş yapın.', true); };
    hareket();
    ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(o => addEventListener(o, hareket, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) kontrol(); });
    setInterval(kontrol, 60000);
  }

  function testSeridi(sb, rol) {
    const s = document.createElement('div');
    s.style.cssText = 'background:#b3261e;color:#fff;padding:8px 14px;font:13px system-ui,sans-serif;display:flex;gap:10px;align-items:center;flex-wrap:wrap';
    const t = document.createElement('span'); t.innerHTML = AYRI ? '<b>TEST ORTAMI · AYRI TEST VERİTABANI</b> – Canlı sisteme bağlı değil.'
      : '<b>TEST ORTAMI</b> – Finans kayıtları ayrı test belgesine yazılır, canlı finansı etkilemez. Ana yönetimdeki gruplar ve yolcular yalnız okunur; bu sayfadan ana yönetime hiçbir şey eklenmez.';
    s.appendChild(t);
    if (rol === 'yonetici') {
      const dugme = (yazi, kaynak, soru) => { const b = document.createElement('button'); b.textContent = yazi; b.style.cssText = 'padding:5px 10px;border-radius:6px;border:1px solid #fff;background:transparent;color:#fff;cursor:pointer';
        b.onclick = async () => { if (!window.confirm(soru)) return; const ek = kaynak === 'veri' ? { p_veri: (() => { const d = UmreFinans.bosVeri(); delete d.host; delete d.denetim; return d; })() } : {};
          const { error } = await sb.rpc('finans_v2_test_yenile', { p_kaynak: kaynak, ...ek }); if (error) { alert('Yapılamadı: ' + error.message); return; } location.reload(); };
        s.appendChild(b); };
      dugme('Canlıdan kopyala', 'canli', 'Test verisi silinip yeni finans modülünün canlı verisi kopyalanacak (önceki test hâli sunucuda saklanır). Devam edilsin mi?');
      dugme('Boş başla', 'veri', 'Test finans verisi boşaltılacak (önceki hâl sunucuda saklanır). Devam edilsin mi?');
    }
    document.body.prepend(s);
  }

  function testGirisi(sb) {   // yalnız --ayri-test sayfasında (ayrı Supabase projesi) kullanılır
    engel('Ayrı test veritabanı – giriş', 'Test projesinin kullanıcısıyla giriş yapın.', false);
    const k = document.body.firstChild, f = document.createElement('form');
    f.innerHTML = '<input name="e" type="email" placeholder="E-posta" required style="display:block;width:100%;margin:8px 0;padding:8px"><input name="s" type="password" placeholder="Şifre" required style="display:block;width:100%;margin:8px 0;padding:8px"><button style="padding:10px 18px;background:#14285a;color:#fff;border:0;border-radius:8px">Giriş</button><p data-h style="color:#b3261e"></p>';
    f.onsubmit = async ev => { ev.preventDefault(); const { error } = await sb.auth.signInWithPassword({ email: f.e.value, password: f.s.value }); if (error) f.querySelector('[data-h]').textContent = error.message; else location.reload(); };
    k.appendChild(f);
  }

  async function basla() {
    const belge = window.__ufBelge === 4 ? 4 : 3;
    if (!window.supabase || !window.UmreFinans) return engel('Yüklenemedi', 'Sayfa dosyaları eksik yüklendi. Sayfayı yenileyin.');
    const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANAHTAR);
    const { data: { session } } = await sb.auth.getSession();
    if (!session && AYRI) return testGirisi(sb);   // ayrı test veritabanı: o projenin test kullanıcısıyla giriş
    if (!session) return engel('Giriş gerekli', 'Finans modülü için önce admin paneline giriş yapın.', true);
    const s = sonHareket();
    if (s && Date.now() - s > SURE) { await sb.auth.signOut(); return engel('Oturum kapatıldı', 'Güvenlik için oturumunuz kapatıldı. Lütfen yeniden giriş yapın.', true); }
    const { data: yetkili, error: yh } = await sb.rpc('finans_yetkili_mi');
    if (yh) return engel('Bağlantı hatası', yh.message);
    if (!yetkili) return engel('Yetki yok', 'Bu hesabın finans modülüne erişim yetkisi yok.', true);
    const { data: rol, error: rh } = await sb.rpc('finans_rolum');
    if (rh || !rol) return engel('Rol okunamadı', (rh && rh.message) || 'Finans rolünüz tanımlı değil.');
    const finans = FinansBelgeAdaptoru(sb, belge);
    const anaSistem = IsmailCosarAnaSistem(sb, session, rol, finans, { anaSistemeYazma: !(belge === 4 && !AYRI) });
    addEventListener('beforeunload', e => { if (finans.bekliyor) { e.preventDefault(); e.returnValue = ''; } });
    if (belge === 4) testSeridi(sb, rol);
    const grupId = new URLSearchParams(location.search).get('grup') || '';   // admin panelindeki grup ekranından gelindiyse o grup açılır
    const ekran = new URLSearchParams(location.search).get('ekran') || '';   // ?ekran=hazir → Hazır Paketler (admin › Gruplar)
    await UmreFinans.baslat({ kok: '#umre-finans', adapter: finans, anaSistem, grupId, ekran });
    hareketsizlik(sb, finans);
  }

  window.UmreFinansIsmailCosar = { FinansBelgeAdaptoru, IsmailCosarAnaSistem, ayir, basla };
  if (typeof document !== 'undefined' && document.getElementById('umre-finans') && !window.__ufTest) {
    basla().catch(e => engel('Beklenmeyen hata', (e && e.message) || String(e)));
  }
})();
