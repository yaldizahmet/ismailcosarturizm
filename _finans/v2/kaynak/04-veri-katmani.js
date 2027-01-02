'use strict';
/* =====================================================================
   UMRE FİNANS V1.6 – KATMAN 4: VERİ ERİŞİMİ, DENETİM İZİ, ANA SİSTEM BAĞLANTISI
   Arayüz veriye yalnızca Store üzerinden erişir.
   - Finans verisi: Store.adapter (yerel: LocalAdapter; entegrasyonda: SupabaseFinansAdaptoru veya Ahmet'in yazacağı adaptör)
   - Ana yönetim verisi (gruplar, yolcular, oteller): Store.anaSistem (salt okunur; finans modülü bu kayıtları DEĞİŞTİRMEZ)
   Kurallar: üst düzey kayıt silinmez (iptal edilir); her değişiklik denetim izine yazılır.
   ===================================================================== */
const FIN_TABLOLAR = ['sirketler', 'paketler', 'katilim', 'firmalar', 'hizmetler', 'maliyetler', 'hesaplar', 'tahsilatlar', 'odemeler', 'transferler', 'digerHareket', 'kurlar', 'grupAyarlari', 'ekOteller', 'programlar', 'aktarimlar', 'hazirPaketler', 'ayarlar', 'programSablonlari'];
const TABLO_AD = { sirketler: 'Şirket', paketler: 'Paket', katilim: 'Yolcu paketi/satış', firmalar: 'Firma', hizmetler: 'Hizmet', maliyetler: 'Maliyet', hesaplar: 'Kasa/banka hesabı', tahsilatlar: 'Tahsilat', odemeler: 'Firma ödemesi', transferler: 'Transfer', digerHareket: 'Diğer gelir/gider', kurlar: 'Kur', grupAyarlari: 'Grup şirket ayarı', ekOteller: 'Finans otel kaydı', programlar: 'Program satırı', aktarimlar: 'Excel aktarımı', hazirPaketler: 'Hazır paket', ayarlar: 'Ayarlar', programSablonlari: 'Hazır program şablonu' };
const SIRKETLER_VARSAYILAN = [{ id: 'ICT', ad: 'İsmail Coşar Turizm' }, { id: 'BEGUL', ad: 'Begül Turizm' }];

function bosVeri() {
  const d = { meta: { surum: SURUM, sema: 6, olusturma: bugun() }, host: { gruplar: [], yolcular: [], oteller: [] }, denetim: [] };
  FIN_TABLOLAR.forEach(t => d[t] = []);
  d.sirketler = SIRKETLER_VARSAYILAN.map(x => ({ ...x }));
  return d;
}

/* ---- Güvenli tarayıcı deposu: localStorage kullanılamazsa (gizli sekme, kısıtlı önizleme) bellekte tutar ---- */
const Depo = (() => {
  const bellek = {}; let kalici = null;
  const dene = () => { if (kalici !== null) return kalici; try { const k = '__uf_deneme'; localStorage.setItem(k, '1'); localStorage.removeItem(k); kalici = true; } catch (e) { kalici = false; } return kalici; };
  return {
    kalici: () => dene(),
    al(k) { if (dene()) { try { return localStorage.getItem(k); } catch (e) { } } return k in bellek ? bellek[k] : null; },
    yaz(k, v) { if (dene()) { try { localStorage.setItem(k, v); return true; } catch (e) { } } bellek[k] = v; return false; },
    sil(k) { if (dene()) { try { localStorage.removeItem(k); } catch (e) { } } delete bellek[k]; }
  };
})();
/* ---- Yerel adaptör: tarayıcı belleği (yalnızca örnek/test ortamı) ---- */
function LocalAdapter(anahtar = 'umreFinans_v16') {
  return {
    ad: 'Yerel test belleği', sunucuDenetimi: false,
    async yukle() { try { const s = Depo.al(anahtar); return s ? JSON.parse(s) : null; } catch (e) { return null; } },
    async yaz(degisiklikler, tum) { Depo.yaz(anahtar, JSON.stringify(tum)); return true; }
  };
}
/* ---- Bellek adaptörü (Node testleri) ---- */
function MemoryAdapter(ilk) { let veri = ilk ? JSON.parse(JSON.stringify(ilk)) : null; const log = []; return { ad: 'Bellek', sunucuDenetimi: false, log, async yukle() { return veri ? JSON.parse(JSON.stringify(veri)) : null; }, async yaz(d, tum) { log.push(d); veri = JSON.parse(JSON.stringify(tum)); return true; } }; }

/* ---- Ana sistem arayüzü (sözleşme) ----
   Entegrasyonda entegrasyon/ana-yonetim-baglantisi.js içinde gerçek proje yapısına göre doldurulur.
   yukle()  → { gruplar:[{id,kod,ad,sirketId,baslangic,bitis}], yolcular:[{id,grupId,ad,soyad,telefon,dogum,tc,pasaport,pasaportGecerlilik,uyruk,birlikte,aciklama}], oteller:[{id,ad,sehir,adres,adresAr,telefon,harita,konum}] }
   kullanici() → { id, ad, rol, sirketler:['ICT','BEGUL'] }
   otelEkle(otel) (isteğe bağlı) → kaydedilen otel {id,...}
   Ana sistemde karşılığı olmayan bilgiler için bayraklar (isteğe bağlı; bilgiler finans kaydında tutulur, ana sisteme yazılmaz):
     sirketFinansta: true  → grubun şirketi finans tarafında seçilir (grupAyarlari)
     kimlikFinansta: true  → TC, pasaport, pasaport geçerlilik, uyruk yolcunun finans kaydında (katilim.kimlik)
     otellerFinansta: true → ana sistemde olmayan otel, finansın otel listesine eklenir (ekOteller)
   yolcuEkle(yolcu) (isteğe bağlı) → kaydedilen yolcu {id,...}. Yoksa Excel'deki yeni kişiler ana sisteme eklenmez, raporlanır. */
function OrnekAnaSistem(anahtar = 'umreFinans_v16_ornekAnaSistem', tohum) {
  const oku = () => { try { const s = Depo.al(anahtar); return s ? JSON.parse(s) : null; } catch (e) { return null; } };
  const yaz = v => Depo.yaz(anahtar, JSON.stringify(v));
  let v = oku(); if (!v) { v = tohum ? tohum() : { gruplar: [], yolcular: [], oteller: [] }; yaz(v); }
  let kul = { id: 'ornek-yonetici', ad: 'Örnek yönetici', rol: 'yonetici', sirketler: ['ICT', 'BEGUL'] };
  return {
    ad: 'Örnek ana yönetim verisi (sentetik)', ornek: true,
    async yukle() { return JSON.parse(JSON.stringify(v)); },
    kullanici() { return kul; }, kullaniciAyarla(k) { kul = { ...kul, ...k }; },
    async otelEkle(o) { const x = { ...o, id: 'otel-' + uid() }; v.oteller.push(x); yaz(v); return x; },
    async yolcuEkle(y) { const x = { ...y, id: 'yolcu-' + uid() }; v.yolcular.push(x); yaz(v); return x; },
    async yolcuGuncelle(id, alanlar) { const y = v.yolcular.find(x => x.id === id); if (y) Object.assign(y, alanlar); yaz(v); return y; },
    async grupEkle(g) { const x = { ...g, id: 'grup-' + uid() }; v.gruplar.push(x); yaz(v); return x; },
    sifirla(t) { v = t ? t() : { gruplar: [], yolcular: [], oteller: [] }; yaz(v); }
  };
}

/* ---- Ana sistemde karşılığı olmayan bilgilerin birleştirilmesi ---- */
const KIMLIK_ALAN = ['tc', 'pasaport', 'pasaportGecerlilik', 'uyruk', 'adres', 'birlikte'];
function hostBirlestir(ham, db, ana) {
  const h = JSON.parse(JSON.stringify(ham || {}));
  ['gruplar', 'yolcular', 'oteller'].forEach(t => { if (!Array.isArray(h[t])) h[t] = []; });
  ana = ana || {};
  if (ana.sirketFinansta) {
    const ay = new Map((db.grupAyarlari || []).filter(aktif).map(a => [a.id, a]));
    h.gruplar.forEach(g => { const a = ay.get(g.id); g.sirketId = (a && a.sirketId) || ''; g.sirketFinansta = true; });
  }
  if (ana.otellerFinansta) (db.ekOteller || []).filter(aktif).forEach(o => {
    if (!h.oteller.some(x => x.id === o.id || (sade(x.ad) === sade(o.ad) && sade(x.sehir) === sade(o.sehir)))) h.oteller.push({ ...o, finansta: true });
  });
  if (ana.kimlikFinansta) {
    const km = new Map((db.katilim || []).filter(k => k.kimlik).map(k => [k.yolcuId + '|' + k.grupId, k.kimlik]));
    h.yolcular.forEach(y => { const x = km.get(y.id + '|' + y.grupId) || {}; KIMLIK_ALAN.forEach(f => { y[f] = x[f] || ''; }); });
  }
  return h;
}
/* Oda tipi ana yönetimdeki oda yerleşiminden gelir (tek giriş): finansta oda tipi boşsa ya da daha önce ana yönetimden
   alınmışsa (odaKaynak: 'admin') ana yönetimdeki güncel tip yazılır. Finansta elle seçilen oda tipi (yolcu kartı, toplu atama,
   yolcu Excel'i) korunur. Paketten gelen satış bedeli oda değişince yeniden hesaplanır; elle yazılan bedel değişmez.
   Kaydetmez: değişiklik bir sonraki kayıtla sunucuya yazılır; açılışta her seferinde yeniden uygulanır. Döndürür: değişen kayıt sayısı. */
/* Yolcu tipi doğum tarihinden (Ayarlar'daki bebek/çocuk yaş sınırları, paketin gidiş tarihine göre; paket yoksa grup başlangıcı):
   tip boşsa, daha önce doğum tarihinden verilmişse (tipKaynak: 'dogum') ya da hiç elle seçilmemiş varsayılan "yetişkin"se uygulanır.
   Finansta elle seçilen tip (rehber, ücretsiz, elle çocuk…) korunur. */
function dogumTipi(db, k, y) {
  if (!y || !y.dogum || typeof tipDogumdan !== 'function') return null;
  const p = (db.paketler || []).find(x => x.id === k.paketId && aktif(x)); const g = (db.host.gruplar || []).find(x => x.id === k.grupId) || {};
  return tipDogumdan(y.dogum, (p && (p.gidis || p.ucusGidisTarih)) || g.baslangic || bugun());
}
function adminOdaEsitle(db) {
  const yy = new Map((db.host.yolcular || []).map(y => [y.id + '|' + y.grupId, y]));
  let n = 0;
  (db.katilim || []).forEach(k => {
    if (!aktif(k)) return; const y = yy.get(k.yolcuId + '|' + k.grupId); if (!y) return; const ad = y.odaAdmin || {}; let d = false;
    const dt = dogumTipi(db, k, y);
    if (dt && (!k.tip || k.tipKaynak === 'dogum' || (k.tip === 'yetiskin' && !k.tipKaynak))) {
      if (k.tip !== dt) { k.tip = dt; d = true; }
      if (dt !== 'yetiskin' && k.tipKaynak !== 'dogum') { k.tipKaynak = 'dogum'; d = true; }
    }
    ['mekke', 'medine'].forEach(sh => {
      const a = ad[sh]; const x = k[sh] || {};
      if (!a || (x.oda === a && x.odaKaynak === 'admin')) return;
      // finansta elle girilmiş ama ana yönetimdekiyle aynı oda tipi: bağlanır (bundan sonra oda yerleşimi değişince güncellenir)
      if (x.oda && x.odaKaynak !== 'admin' && x.oda === a && !x.kap) { k[sh] = { ...x, odaKaynak: 'admin' }; d = true; return; }
      if (x.oda && x.odaKaynak !== 'admin') return;
      k[sh] = { ...x, oda: a, kap: null, odaKaynak: 'admin' }; d = true;
    });
    if (!d) return; n++;
    if (k.satisKaynak === 'paket' || !girildi(k.satis)) {
      const p = (db.paketler || []).find(x => x.id === k.paketId && aktif(x)); const v = p ? paketSatisFiyati(p, k.tip, k) : null;
      if (v !== null && v !== undefined && !(girildi(k.satis) && Math.abs(num(k.satis) - v) < 0.005)) { k.satis = v; k.satisPb = p.satisPb || 'USD'; k.satisKaynak = 'paket'; if (typeof Kur !== 'undefined' && Kur.goruntu) { k.kur = Kur.goruntu(); k.kurTarihi = (Kur.son() || {}).tarih || bugun(); } }
    }
  });
  return n;
}
/* Uçuş bilgisi ana yönetimdeki uçak biletlerinden (rezervasyon PDF'i): paketteki yolcuların çoğunluğunun gidiş ve dönüş uçuşu
   paketin uçuşu olur (uçuş no, güzergah, tarih, kalkış saati). Pakette elle girilmiş uçuş (no/güzergah/saat) korunur; yalnız
   tarih (tarih önerisinden) varsa biletle değiştirilir. Çoğunluktan farklı uçan yolcuya kişiye özel uçuş (k.ucus) yazılır;
   elle/Excel ile girilmiş kişiye özel uçuş korunur. Kaynak işareti: p.ucusKaynak / k.ucusKaynak = 'bilet'. */
function biletUcusEsitle(db) {
  const yy = new Map((db.host.yolcular || []).map(y => [y.id + '|' + y.grupId, y]));
  const anah = u => [u.no, u.guzergah, u.tarih, u.saat].join('|');
  const ikiye = (ucuslar, g, p) => {   // yolcunun biletlerini gidiş/dönüş diye ayırır (grup tarihlerinin ortası)
    const b = g.baslangic || p.gidis, s = g.bitis || p.donus; if (!ucuslar.length) return {};
    if (!b || !s) return { gidis: ucuslar[0], donus: ucuslar.length > 1 ? ucuslar[ucuslar.length - 1] : null };
    const orta = (d => { d.setUTCDate(d.getUTCDate() + Math.floor((gunFarki(b, s) || 0) / 2)); return d.toISOString().slice(0, 10); })(new Date(b + 'T12:00:00Z'));
    return { gidis: ucuslar.find(u => u.tarih <= orta) || null, donus: ucuslar.slice().reverse().find(u => u.tarih > orta) || null };
  };
  let n = 0;
  (db.paketler || []).filter(aktif).forEach(p => {
    const g = (db.host.gruplar || []).find(x => x.id === p.grupId) || {};
    const ks = (db.katilim || []).filter(k => aktif(k) && k.paketId === p.id).map(k => ({ k, u: ikiye(((yy.get(k.yolcuId + '|' + k.grupId) || {}).ucuslar) || [], g, p) }));
    const cok = yon => { const say = {}; ks.forEach(x => { const u = x.u[yon]; if (u) say[anah(u)] = (say[anah(u)] || 0) + 1; }); const en = Object.entries(say).sort((a, b) => b[1] - a[1])[0]; return en ? ks.map(x => x.u[yon]).find(u => u && anah(u) === en[0]) : null; };
    const C = { Gidis: cok('gidis'), Donus: cok('donus') }; if (!C.Gidis && !C.Donus) return;
    const elle = ['Gidis', 'Donus'].some(y => p.ucusKaynak !== 'bilet' && (p['ucus' + y + 'No'] || p['ucus' + y + 'Guzergah'] || p['ucus' + y + 'Kalkis']));
    if (!elle) {
      let d = false;
      ['Gidis', 'Donus'].forEach(y => { const u = C[y]; if (!u) return;
        [['No', u.no], ['Guzergah', u.guzergah], ['Tarih', u.tarih], ['Kalkis', u.saat]].forEach(([f, v]) => { if (v && p['ucus' + y + f] !== v) { p['ucus' + y + f] = v; d = true; } }); });
      if (p.ucusKaynak !== 'bilet') { p.ucusKaynak = 'bilet'; d = true; } if (d) n++;
    }
    // çoğunluktan farklı uçan yolcu: kişiye özel uçuş (paketin uçuşu biletten geldiyse)
    if (p.ucusKaynak !== 'bilet') return;
    ks.forEach(({ k, u }) => {
      if (k.ucus && Object.keys(k.ucus).length && k.ucusKaynak !== 'bilet') return;
      const oz = {}; [['Gidis', u.gidis], ['Donus', u.donus]].forEach(([y, x]) => { if (!x || !C[y] || anah(x) === anah(C[y])) return; oz[y + 'Tarih'] = x.tarih; if (x.saat) oz[y + 'Kalkis'] = x.saat; });
      const onceki = JSON.stringify(k.ucus || {});
      if (Object.keys(oz).length) { k.ucus = oz; k.ucusKaynak = 'bilet'; } else if (k.ucusKaynak === 'bilet') { delete k.ucus; delete k.ucusKaynak; }
      if (JSON.stringify(k.ucus || {}) !== onceki) n++;
    });
  });
  return n;
}
/* Ana sistemde olmayan oteli finansın otel listesine ekler */
const OTEL_BILGI = ['adres', 'adresAr', 'telefon', 'harita', 'konum'];
function finansOtelEkle(S, o, kaydetme) {
  const ad = adDuzelt(o.ad); if (!ad) throw new Error('Otel adı boş');
  const var_ = (S.db.ekOteller || []).find(x => aktif(x) && sade(x.ad) === sade(ad) && sade(x.sehir) === sade(o.sehir));
  if (var_) { let d = false; OTEL_BILGI.forEach(f => { if (!var_[f] && o[f]) { var_[f] = adDuzelt(o[f]); d = true; } }); if (d && !kaydetme) S.kaydet('Otel bilgisi tamamlandı: ' + ad); return var_; }
  const x = { id: 'fotel-' + uid(), ad, sehir: o.sehir || '', durum: 'aktif' }; OTEL_BILGI.forEach(f => { x[f] = adDuzelt(o[f] || ''); });
  S.db.ekOteller.push(x); if (!kaydetme) S.kaydet('Finans otel listesine eklendi: ' + ad);
  return x;
}
/* Grubun şirketini finans tarafında seçer; şirkete bağlı kayıtları günceller.
   Başka şirketin hesabıyla tahsilat/ödeme yapılmışsa değiştirilemez. */
function grupSirketAyarla(S, grupId, sirketId, kaydetme) {
  const db = S.db;
  if (!db.sirketler.some(s => s.id === sirketId)) throw new Error('Şirket bulunamadı');
  const hesapSirket = id => ((db.hesaplar || []).find(h => h.id === id) || {}).sirketId;
  const malIds = new Set(db.maliyetler.filter(m => m.grupId === grupId).map(m => m.id));
  const catisan = [
    ...db.tahsilatlar.filter(t => aktif(t) && t.grupId === grupId && hesapSirket(t.hesapId) !== sirketId),
    ...db.odemeler.filter(o => aktif(o) && (o.grupId === grupId || (o.dagitim || []).some(d => malIds.has(d.maliyetId))) && hesapSirket(o.hesapId) !== sirketId)
  ];
  if (catisan.length) throw new Error(`Bu grupta başka şirketin hesabıyla yapılmış ${catisan.length} tahsilat/ödeme var; şirket değiştirilemez.`);
  let a = db.grupAyarlari.find(x => x.id === grupId);
  if (a) { a.sirketId = sirketId; a.durum = 'aktif'; } else db.grupAyarlari.push({ id: grupId, sirketId, durum: 'aktif' });
  ['paketler', 'katilim', 'maliyetler'].forEach(t => db[t].forEach(r => { if (r.grupId === grupId && r.sirketId !== sirketId) r.sirketId = sirketId; }));
  if (kaydetme) { S.hostYenile(); return []; }
  return S.kaydet('Grubun şirketi: ' + ((db.sirketler.find(s => s.id === sirketId) || {}).ad || sirketId));
}

/* ---- Store ---- */
const Store = {
  db: null, adapter: null, anaSistem: null, golge: null, bekleyen: Promise.resolve(), hataDinleyici: null, hostHam: null,
  async baslat({ adapter, anaSistem }) {
    this.adapter = adapter; this.anaSistem = anaSistem;
    if (anaSistem.otellerFinansta && !anaSistem.otelEkle) anaSistem.otelEkle = async o => finansOtelEkle(this, o);
    const fin = (await adapter.yukle()) || bosVeri();
    this.hostHam = await anaSistem.yukle();
    this.db = Object.assign(bosVeri(), fin, { host: null });
    FIN_TABLOLAR.forEach(t => { if (!Array.isArray(this.db[t])) this.db[t] = []; });
    if (!this.db.sirketler.length) this.db.sirketler = SIRKETLER_VARSAYILAN.map(x => ({ ...x }));
    if (!Array.isArray(this.db.denetim)) this.db.denetim = [];
    this.hostYenile();
    this.golge = this.kopya();
    return this.db;
  },
  async anaSistemYenile() { this.hostHam = await this.anaSistem.yukle(); this.hostYenile(); },
  /* Ana sistem verisine finans tarafında tutulan tamamlayıcı bilgileri ekler (ana sisteme hiçbir şey yazılmaz). */
  hostYenile() { this.db.host = hostBirlestir(this.hostHam, this.db, this.anaSistem); this.odaDegisen = adminOdaEsitle(this.db); this.ucusDegisen = biletUcusEsitle(this.db); },
  kopya() { const o = {}; FIN_TABLOLAR.forEach(t => o[t] = JSON.parse(JSON.stringify(this.db[t]))); return o; },
  kullanici() { return (this.anaSistem && this.anaSistem.kullanici && this.anaSistem.kullanici()) || { id: 'bilinmiyor', ad: 'Bilinmeyen kullanıcı' }; },
  /* Değişiklikleri bulur, kuralları uygular, denetim izine yazar ve adaptöre gönderir. */
  kaydet(neden) {
    // paket ataması ya da oda değişince ana yönetimden gelen uçuş bilgisi de güncel kalsın (ikisi de yalnız türetilmiş alanları yazar)
    if (this.db.host) { try { biletUcusEsitle(this.db); } catch (e) { /* uçuş eşitlemesi kaydı engellemez */ } }
    const u = this.kullanici(); const zaman = new Date().toISOString();
    const degisiklikler = [];
    for (const t of FIN_TABLOLAR) {
      const once = new Map((this.golge[t] || []).map(r => [r.id, r]));
      const simdi = new Map((this.db[t] || []).map(r => [r.id, r]));
      for (const [id, r] of once) if (!simdi.has(id)) { this.geriAl(); throw new Error(`${TABLO_AD[t]} kaydı silinemez. Kayıtlar yalnızca iptal edilebilir.`); }
      for (const [id, r] of simdi) {
        const o = once.get(id);
        if (!o) { r.olusturan = r.olusturan || u.id; r.olusturma = r.olusturma || zaman; degisiklikler.push({ tablo: t, islem: 'ekle', id, once: null, sonra: r }); }
        else if (JSON.stringify(o) !== JSON.stringify(r)) {
          if (o.durum === 'iptal' && r.durum !== 'iptal') { this.geriAl(); throw new Error('İptal edilmiş kayıt yeniden etkinleştirilemez. Yeni kayıt girin.'); }
          r.guncelleyen = u.id; r.guncelleme = zaman; degisiklikler.push({ tablo: t, islem: r.durum === 'iptal' && o.durum !== 'iptal' ? 'iptal' : 'degistir', id, once: o, sonra: r });
        }
      }
    }
    if (!degisiklikler.length) return [];
    if (!this.adapter.sunucuDenetimi) degisiklikler.forEach(d => this.db.denetim.push({ id: uid(), zaman, kullaniciId: u.id, kullanici: u.ad, tablo: d.tablo, kayitId: d.id, islem: d.islem, once: d.once, sonra: JSON.parse(JSON.stringify(d.sonra)), neden: neden || '' }));
    if (this.db.denetim.length > 50000) this.db.denetim = this.db.denetim.slice(-50000);
    this.golge = this.kopya();
    const tum = JSON.parse(JSON.stringify(this.db)); delete tum.host; // ana sistem verisi finans deposuna yazılmaz
    this.hostYenile();
    this.bekleyen = this.bekleyen.then(() => this.adapter.yaz(degisiklikler, tum, neden || '')).catch(e => { if (this.hataDinleyici) this.hataDinleyici(e); else throw e; });
    return degisiklikler;
  },
  geriAl() { FIN_TABLOLAR.forEach(t => this.db[t] = JSON.parse(JSON.stringify(this.golge[t]))); },
  /* İptal: kayıt silinmez; neden ve tarih saklanır */
  iptal(tablo, id, neden) {
    const r = this.db[tablo].find(x => x.id === id); if (!r) throw new Error('Kayıt bulunamadı');
    if (!neden || String(neden).trim().length < 5) throw new Error('İptal nedeni en az 5 karakter olmalı');
    r.durum = 'iptal'; r.iptalNedeni = String(neden).trim(); r.iptalTarihi = new Date().toISOString(); r.iptalEden = this.kullanici().id;
    return this.kaydet('İptal: ' + neden);
  },
  denetimKayitlari(f = {}) { return (this.db.denetim || []).filter(d => (!f.tablo || d.tablo === f.tablo) && (!f.kayitId || d.kayitId === f.kayitId)).slice().reverse(); }
};

/* Firma ve hizmet hafızası: maliyet/ödeme satırında yazılan yeni ad otomatik kaydedilir, sonra önerilir */
function firmaBulVeyaEkle(db, ad) {
  const a = adDuzelt(ad); if (!a) return null;
  let f = db.firmalar.find(x => sade(x.ad) === sade(a) && aktif(x));
  if (!f) { f = { id: 'firma-' + uid(), ad: a, telefon: '', banka: '', hesapSahibi: '', iban: '', not: '', durum: 'aktif' }; db.firmalar.push(f); }
  return f;
}
function hizmetHatirla(db, ad, kalem) {
  const a = adDuzelt(ad); if (!a) return;
  if (!db.hizmetler.some(x => sade(x.ad) === sade(a))) db.hizmetler.push({ id: 'hizmet-' + uid(), ad: a, kalem: kalem || 'diger', durum: 'aktif' });
}
