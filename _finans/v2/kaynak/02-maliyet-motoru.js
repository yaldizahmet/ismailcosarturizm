'use strict';
/* =====================================================================
   UMRE FİNANS V1.6 – KATMAN 2: MALİYET MOTORU (saf hesaplama, DOM yok)
   Girdi: veri nesnesi (db) + grup kimliği. Çıktı: paket, yolcu, kalem ve grup sonuçları.
   Kurallar:
   - Fiyatı girilmemiş kalem sıfır sayılmaz → "eksik". 0 girilmişse ücretsiz kabul edilir.
   - Tahmini ve gerçekleşen maliyet ayrı hesaplanır. Güncel maliyet = gerçekleşen varsa o, yoksa tahmini.
   - Otel: oda fiyatı × gece ÷ oda kapasitesi. Firma borcu satın alınan oda sayısından hesaplanır.
     Kişilere dağıtılan + boş yatak = otel borcu (her zaman).
   ===================================================================== */
const SEHIR = { mekke: 'Mekke', medine: 'Medine' };
const ODA = {
  tek: { ad: 'Tek kişilik', kap: 1 }, iki: { ad: 'İki kişilik', kap: 2 }, uc: { ad: 'Üç kişilik', kap: 3 },
  dort: { ad: 'Dört kişilik', kap: 4 }, bes: { ad: 'Beş kişilik', kap: 5 }, alti: { ad: 'Altı kişilik', kap: 6 },
  ozel: { ad: 'Özel kapasite', kap: null }, ilave: { ad: 'İlave yatak', ilave: true },
  yataksiz: { ad: 'Yataksız çocuk', yok: true }, konaklamasiz: { ad: 'Konaklamasız', yok: true }
};
const YOLCU_TIP = {
  yetiskin: { ad: 'Yetişkin', sinif: 'ucretli' }, cocuk: { ad: 'Çocuk', sinif: 'ucretli' }, bebek: { ad: 'Bebek', sinif: 'ucretli' },
  ucretsiz: { ad: 'Ücretsiz yolcu', sinif: 'ucretsiz' }, rehber: { ad: 'Rehber', sinif: 'personel' },
  personel: { ad: 'Personel', sinif: 'personel' }, diger: { ad: 'Diğer', sinif: 'ucretli' }
};
const SINIF = { ucretli: 'Ücretli yolcu', ucretsiz: 'Ücretsiz yolcu', personel: 'Personel / rehber' };
const PAKET_TUR = { ekonomik: 'Ekonomik', standart: 'Standart', yurume: 'Yürüme mesafeli', yakin: 'Yakın mesafe', ozel: 'Özel', diger: 'Diğer' };
/* Hazır maliyet kalemleri: [anahtar, ad, varsayılan yöntem, şehir] */
const KALEM = [
  ['mekke_otel', 'Mekke oteli', 'otel', 'mekke'], ['medine_otel', 'Medine oteli', 'otel', 'medine'],
  ['mekke_yemek', 'Mekke yemek bedeli', 'yemek', 'mekke'], ['medine_yemek', 'Medine yemek bedeli', 'yemek', 'medine'],
  ['ucak', 'Uçak bileti', 'kisi'], ['vize', 'Vize', 'kisi'], ['diyanet', 'Diyanet kartı', 'kisi'], ['tren', 'Hızlı tren', 'kisi'],
  ['transfer_havalimani', 'Havalimanı transferi', 'arac'], ['transfer_sehir', 'Şehirler arası transfer', 'arac'],
  ['transfer_ziyaret', 'Ziyaret transferi', 'arac'], ['transfer_yurtici', 'Yurt içi transfer', 'arac'], ['rehberlik', 'Rehberlik', 'toplam'], ['sigorta', 'Sigorta', 'kisi'],
  ['zemzem', 'Zemzem', 'kisi'], ['umre_seti', 'Umre seti (ihram, çanta, hediye)', 'kisi'], ['ziyaret_turu', 'Ziyaret turu (Taif, Bedir…)', 'kisi'], ['diger', 'Diğer', 'kisi']
];
const KALEM_AD = Object.fromEntries(KALEM.map(k => [k[0], k[1]]));
const YONTEM = { otel: 'Oda × gece', yemek: 'Kişi × yemek günü', kisi: 'Kişi başı', arac: 'Araç başı', adet: 'Adet başı', gunluk: 'Günlük', toplam: 'Toplam anlaşma bedeli' };
const DAGITILAN = ['arac', 'adet', 'gunluk', 'toplam'];
/* Pakete uygulanan hizmetlerin adları (otel hariç): "Dahil hizmetler" elle yazılmaz, maliyet kalemlerinden gelir */
function paketHizmetAdlari(db, paketId) {
  const p = (db.paketler || []).find(x => x.id === paketId); if (!p) return [];
  return (db.maliyetler || []).filter(m => m.grupId === p.grupId && aktif(m) && m.yontem !== 'otel' && (!(m.paketler || []).length || m.paketler.includes(paketId))).map(m => m.ad);
}
/* Paket uçuş bilgisi: yon 'Gidis' | 'Donus' → "TK 108 · IST–JED · 10.01.2027 08:30–12:15" (eski serbest metin alanı yedek) */
function ucusYazi(p, yon) {
  if (!p) return '';
  const no = p['ucus' + yon + 'No'], g = p['ucus' + yon + 'Guzergah'], t = p['ucus' + yon + 'Tarih'], k = p['ucus' + yon + 'Kalkis'], v = p['ucus' + yon + 'Varis'];
  if (!no && !g && !t && !k && !v) return p['ucus' + yon] || '';
  return [no, g, [t ? fdate(t) : '', k ? k + (v ? '–' + v : '') : ''].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
}

const aktif = r => r && r.durum !== 'iptal';
/* Paketin yolcu tipine göre satış bedeli: ücretsiz/personel/rehber 0; çocuk/bebek ayrı girilmemişse yetişkin; hiç girilmemişse null */
/* k verilirse yetişkin fiyatı yolcunun oda tipine göre (satis.oda[kapasite]) seçilir; oda fiyatı yoksa yetişkin bedeli.
   6 ve üzeri kişilik oda "6" fiyatını kullanır. Eski (V2.1) kayıtlardaki p.odaSatis (tek/iki/uc/dort/bes/alti) da okunur. */
const SATIS_ODA = [[1, 'Tek kişilik'], [2, 'İki kişilik'], [3, 'Üç kişilik'], [4, 'Dört kişilik'], [5, 'Beş kişilik'], [6, 'Altı kişilik ve üzeri']];
const ESKI_ODA_SATIS = { tek: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6 };
function paketOdaFiyatlari(p) {
  const o = {}; Object.entries((p && p.odaSatis) || {}).forEach(([k, v]) => { if (ESKI_ODA_SATIS[k] && girildi(v)) o[ESKI_ODA_SATIS[k]] = v; });
  return Object.assign(o, ((p && p.satis) || {}).oda || {});
}
function paketSatisFiyati(p, tip, k) {
  if (!p) return null; const sf = p.satis || {}; const sinif = (YOLCU_TIP[tip] || YOLCU_TIP.yetiskin).sinif;
  const odaF = paketOdaFiyatlari(p); const odaVar = Object.values(odaF).some(girildi);
  if (sinif !== 'ucretli') return girildi(sf.yetiskin) || girildi(sf.cocuk) || girildi(sf.bebek) || odaVar ? 0 : null;
  let yet = sf.yetiskin;
  if (k && odaVar) { let kap = odaKap(k.mekke || {}) || odaKap(k.medine || {}); if (kap > 6) kap = 6; if (kap && girildi(odaF[kap])) yet = odaF[kap]; }
  if (!girildi(yet) && odaVar) { const l = SATIS_ODA.map(([n]) => odaF[n]).filter(girildi); if (l.length) yet = l[l.length - 1]; }
  const v = tip === 'cocuk' && girildi(sf.cocuk) ? sf.cocuk : tip === 'bebek' && girildi(sf.bebek) ? sf.bebek : yet;
  return girildi(v) ? num(v) : null;
}
/* Hiçbir pakete işaretlenmemiş (paket formunda "dahil" değil) hizmet kullanılmıyor sayılır: maliyete eklenmez, "eksik" de sayılmaz.
   Otel kalemleri ve ödeme bağlanmış kalemler bu kuraldan etkilenmez. */
function kullanilmayanHizmet(db, m) {
  if (!m || m.yontem === 'otel') return false;
  const l = m.paketler || []; if (!l.length || !l.every(id => id === '__hicbiri')) return false;
  return !(db.odemeler || []).some(o => aktif(o) && (o.dagitim || []).some(d => d.maliyetId === m.id));
}
const paketGece = (p, s) => p ? gunFarki(p[s + 'Giris'], p[s + 'Cikis']) : 0;
function yemekGunu(k, p, s) {
  const o = k.yemek && k.yemek[s]; if (girildi(o)) return num(o);
  const d = p && p.yemekGun && p.yemekGun[s]; if (girildi(d)) return num(d);
  return paketGece(p, s);
}
const odaKap = o => { if (!o || !o.oda || !ODA[o.oda]) return null; const t = ODA[o.oda]; if (t.yok || t.ilave) return null; return t.kap || (num(o.kap) > 0 ? num(o.kap) : null); };
const fiyatSec = (tah, ger, mod) => { const v = mod === 'gercek' ? ger : tah; return girildi(v) ? num(v) : null; };

/* Kalemi alan katılımcılar (paket filtresi + kişiye özel "almıyor" işareti) */
function kalemAlanlar(m, katilimlar) {
  return katilimlar.filter(k => (!m.paketler || !m.paketler.length || m.paketler.includes(k.paketId)) && !(k.hizmetDisi && k.hizmetDisi[m.id]));
}

/* Tek maliyet kaleminin belirli moddaki hesabı. Tutarlar kalemin kendi para birimindedir. */
function kalemHesap(m, ctx, mod) {
  const R = { toplam: 0, pay: {}, bos: 0, bosDetay: [], dagitilamayan: 0, eksik: [], uyari: [], alan: 0, paketPay: {} };
  const alanlar = kalemAlanlar(m, ctx.katilimlar);
  const pk = id => ctx.paketler.find(p => p.id === id);
  const ekle = (k, t) => { R.pay[k.id] = (R.pay[k.id] || 0) + t; };
  if (m.yontem === 'otel') {
    const s = m.sehir || (m.kalem === 'medine_otel' ? 'medine' : 'mekke');
    const satirlar = (m.odalar || []).filter(aktif);
    const gruplar = {}; // paketId|kap → {yatak, tutar, kisiler}
    const anahtar = (p, k) => p + '|' + k;
    const tekPaket = m.paketler && m.paketler.length === 1 ? m.paketler[0] : (ctx.paketler.length === 1 ? ctx.paketler[0].id : null);
    if (!satirlar.length) R.eksik.push('Satın alınan oda sayısı ve gecelik fiyat girilmemiş');
    for (const r of satirlar) {
      const pid = r.paketId || tekPaket; const p = pk(pid);
      if (!p) { R.eksik.push('Oda satırı için paket seçilmemiş'); continue; }
      const gece = paketGece(p, s);
      if (gece <= 0) { R.eksik.push(`${p.ad}: ${SEHIR[s]} giriş/çıkış tarihi eksik`); continue; }
      const kap = ODA[r.oda] && ODA[r.oda].kap ? ODA[r.oda].kap : num(r.kap);
      if (!(kap > 0)) { R.eksik.push(`${p.ad}: oda kapasitesi girilmemiş`); continue; }
      // otomatik: oda adedi yolcu sayısından (aynı paket ve aynı oda kapasitesi; yataksız/ilave hariç), boş yatak görünür kalır
      const adet = r.otomatik ? Math.ceil(alanlar.filter(k => k.paketId === pid && ODA[(k[s] || {}).oda] && !ODA[(k[s] || {}).oda].yok && !ODA[(k[s] || {}).oda].ilave && odaKap(k[s] || {}) === kap).length / kap) : num(r.adet);
      const f = fiyatSec(r.gecelik, r.gercekGecelik, mod);
      if (f === null) { R.eksik.push(`${p.ad}: ${kap} kişilik oda ${mod === 'gercek' ? 'gerçekleşen' : 'tahmini'} gecelik fiyatı girilmemiş`); continue; }
      const g = gruplar[anahtar(pid, kap)] || (gruplar[anahtar(pid, kap)] = { paketId: pid, kap, yatak: 0, tutar: 0, kisiler: [], oda: 0 });
      g.yatak += adet * kap; g.tutar += adet * f * gece; g.oda += adet; R.toplam += adet * f * gece;
    }
    const ilaveFiyat = fiyatSec(m.ilaveGecelik, m.gercekIlaveGecelik, mod);
    for (const k of alanlar) {
      const o = k[s] || {}; const t = ODA[o.oda];
      if (!o.oda || !t) { R.eksik.push(`${ctx.ad(k)}: ${SEHIR[s]} oda tipi girilmemiş`); continue; }
      if (t.yok) continue; // yataksız çocuk / konaklamasız: otel maliyeti yok
      const p = pk(k.paketId);
      if (t.ilave) {
        const gece = paketGece(p, s);
        if (ilaveFiyat === null) { R.eksik.push(`${ctx.ad(k)}: ilave yatak fiyatı girilmemiş`); continue; }
        const t2 = ilaveFiyat * gece; ekle(k, t2); R.toplam += t2; R.alan++; R.paketPay[k.paketId] = (R.paketPay[k.paketId] || 0) + t2; continue;
      }
      const kap = odaKap(o);
      if (!kap) { R.eksik.push(`${ctx.ad(k)}: özel oda kapasitesi girilmemiş`); continue; }
      const g = gruplar[anahtar(k.paketId, kap)];
      if (!g) { R.eksik.push(`${p ? p.ad : 'Paketsiz'}: ${kap} kişilik oda satın alınmamış (${ctx.ad(k)})`); continue; }
      g.kisiler.push(k);
    }
    for (const g of Object.values(gruplar)) {
      const yatakBasi = g.yatak > 0 ? g.tutar / g.yatak : 0;
      const yerlesen = g.kisiler.slice(0, g.yatak);
      if (g.kisiler.length > g.yatak) R.eksik.push(`${pk(g.paketId).ad}: ${g.kap} kişilik odalarda ${g.kisiler.length - g.yatak} kişi için yatak yok (satın alınan ${g.oda} oda)`);
      yerlesen.forEach(k => ekle(k, yatakBasi)); R.alan += yerlesen.length;
      R.paketPay[g.paketId] = (R.paketPay[g.paketId] || 0) + yatakBasi * yerlesen.length;
      const bosYatak = g.yatak - yerlesen.length;
      if (bosYatak > 0) { const t = bosYatak * yatakBasi; R.bos += t; R.bosDetay.push({ paketId: g.paketId, kap: g.kap, bosYatak, tutar: t }); R.paketPay[g.paketId] = (R.paketPay[g.paketId] || 0) + t; }
      // oda numarası kontrolü (oda dağılımı)
      const nolar = {}; g.kisiler.forEach(k => { const no = String((k[s] || {}).no || '').trim(); if (no) (nolar[no] = nolar[no] || []).push(k); });
      Object.entries(nolar).forEach(([no, ks]) => { if (ks.length > g.kap) R.uyari.push(`${SEHIR[s]} oda ${no}: ${g.kap} kişilik odada ${ks.length} kişi`); });
      if (Object.keys(nolar).length > g.oda) R.uyari.push(`${pk(g.paketId).ad}: ${g.kap} kişilik ${Object.keys(nolar).length} farklı oda numarası var, satın alınan ${g.oda}`);
    }
  } else if (m.yontem === 'yemek' || m.yontem === 'kisi') {
    const s = m.sehir || (m.kalem === 'medine_yemek' ? 'medine' : 'mekke');
    const f = fiyatSec(m.fiyat, m.gercekFiyat, mod);
    const carpan = m.yontem === 'kisi' ? (girildi(m.adet) ? num(m.adet) : 1) : 1;
    for (const k of alanlar) {
      const ozel = k.ozelFiyat && girildi(k.ozelFiyat[m.id]) ? num(k.ozelFiyat[m.id]) : null;
      const tipF = m.tipFiyat && girildi(m.tipFiyat[k.tip]) ? num(m.tipFiyat[k.tip]) : null;   // çocuk / bebek fiyatı
      const birim = ozel !== null ? ozel : tipF !== null ? tipF : f;
      if (birim === null) { R.eksik.push(`${mod === 'gercek' ? 'Gerçekleşen' : 'Tahmini'} birim fiyat girilmemiş`); break; }
      let t;
      if (m.yontem === 'yemek') { const gun = yemekGunu(k, ctx.paketler.find(p => p.id === k.paketId), s); if (gun <= 0) continue; t = birim * gun; }
      else t = birim * carpan;
      ekle(k, t); R.toplam += t; R.alan++; R.paketPay[k.paketId] = (R.paketPay[k.paketId] || 0) + t;
    }
  } else if (DAGITILAN.includes(m.yontem)) {
    const f = fiyatSec(m.fiyat, m.gercekFiyat, mod);
    let tutar = null;
    if (f === null) R.eksik.push(`${mod === 'gercek' ? 'Gerçekleşen' : 'Tahmini'} fiyat girilmemiş`);
    else if (m.yontem === 'toplam') tutar = f;
    else if (m.yontem === 'gunluk') { if (!girildi(m.gun)) R.eksik.push('Gün sayısı girilmemiş'); else tutar = f * num(m.gun) * (girildi(m.adet) ? num(m.adet) : 1); }
    else { if (!girildi(m.adet)) R.eksik.push(m.yontem === 'arac' ? 'Araç sayısı girilmemiş' : 'Adet girilmemiş'); else tutar = f * num(m.adet); }
    if (tutar !== null) {
      R.toplam = tutar;
      if (alanlar.length) { const pay = tutar / alanlar.length; alanlar.forEach(k => { ekle(k, pay); R.paketPay[k.paketId] = (R.paketPay[k.paketId] || 0) + pay; }); R.alan = alanlar.length; }
      else { R.dagitilamayan = tutar; R.uyari.push('Bu hizmeti alan yolcu yok; tutar kimseye dağıtılamadı'); }
    }
  } else R.eksik.push('Hesaplama yöntemi seçilmemiş');
  R.tamam = R.eksik.length === 0;
  R.eksik = [...new Set(R.eksik)];
  return R;
}

/* Grup hesabı: bütün paketler, katılımcılar ve kalemler */
function grupHesapla(db, grupId) {
  const grup = (db.host.gruplar || []).find(g => g.id === grupId);
  const paketler = (db.paketler || []).filter(p => p.grupId === grupId && aktif(p));
  const tumKatilim = (db.katilim || []).filter(k => k.grupId === grupId);
  const katilimlar = tumKatilim.filter(aktif);
  const yolcu = id => (db.host.yolcular || []).find(y => y.id === id) || {};
  const ad = k => { const y = yolcu(k.yolcuId); return adDuzelt((y.ad || '') + ' ' + (y.soyad || '')) || k.yolcuId; };
  const ctx = { paketler, katilimlar, ad };
  const maliyetler = (db.maliyetler || []).filter(m => m.grupId === grupId && aktif(m) && !kullanilmayanHizmet(db, m));
  const K = {}; // kalem sonuçları
  const Y = {}; katilimlar.forEach(k => {
    const tip = YOLCU_TIP[k.tip] || YOLCU_TIP.yetiskin;
    const satis = girildi(k.satis) ? num(k.satis) : null;
    const satisUSD = satis === null ? (tip.sinif === 'ucretli' ? null : 0) : usdOf(satis, k.satisPb || 'USD', k.kur);
    Y[k.id] = { k, ad: ad(k), sinif: tip.sinif, satisUSD, tahmini: 0, gercek: 0, guncel: 0, kesin: true, eksik: false, kalemler: [] };
  });
  const uyarilar = [];
  for (const m of maliyetler) {
    const kurOk = kurDeger(m.kur, m.pb) > 0;
    const t = kalemHesap(m, ctx, 'tahmini'), g = kalemHesap(m, ctx, 'gercek');
    const sec = g.tamam ? g : t.tamam ? t : null;
    const durum = g.tamam ? 'gercek' : t.tamam ? 'tahmini' : 'eksik';
    const U = x => kurOk ? usdOf(x, m.pb, m.kur) : NaN;
    const r = {
      m, durum, tahmini: t, gercek: g, eksik: [...(t.tamam || g.tamam ? [] : t.eksik)], uyari: [...new Set([...t.uyari, ...g.uyari])],
      toplam: sec ? sec.toplam : null, toplamUSD: sec ? U(sec.toplam) : null,
      tahminiUSD: t.tamam ? U(t.toplam) : null, gercekUSD: g.tamam ? U(g.toplam) : null,
      bosUSD: sec ? U(sec.bos) : 0, bosDetay: sec ? sec.bosDetay : [], dagitilamayanUSD: sec ? U(sec.dagitilamayan) : 0,
      paketUSD: sec ? Object.fromEntries(Object.entries(sec.paketPay).map(([p, v]) => [p, U(v)])) : {}, alan: sec ? sec.alan : 0
    };
    if (!kurOk) { r.eksik.push(`${m.pb} kuru girilmemiş`); r.durum = 'eksik'; r.toplamUSD = null; }
    K[m.id] = r;
    for (const k of kalemAlanlar(m, katilimlar)) {
      const y = Y[k.id]; if (!y) continue;
      const pt = t.pay[k.id], pg = g.pay[k.id], ps = sec ? sec.pay[k.id] : undefined;
      if (r.durum !== 'eksik' && ps === undefined) continue; // hizmetten pay almayan (yataksız çocuk, konaklamasız, 0 yemek günü)
      y.kalemler.push({ m, durum: r.durum, tahmini: pt === undefined ? null : U(pt), gercek: pg === undefined ? null : U(pg), guncel: ps === undefined ? null : U(ps), tutarPb: ps === undefined ? null : ps });
      if (r.durum === 'eksik') { y.eksik = true; y.kesin = false; continue; }
      y.guncel += U(ps); if (pt !== undefined) y.tahmini += U(pt); if (pg !== undefined) y.gercek += U(pg);
      if (r.durum !== 'gercek') y.kesin = false;
    }
  }
  // yolcu kârı
  Object.values(Y).forEach(y => {
    if (y.satisUSD === null) { y.kesin = false; y.satisEksik = true; }
    // Kâr yalnız kesinleşince (bütün maliyetler gerçekleşen, satış girilmiş) gösterilir: eksik maliyet sıfır sayılmaz, tahmini kâr yazılmaz
    y.kar = y.satisUSD === null || !y.kesin ? null : y.satisUSD - y.guncel;
  });
  // paket özetleri
  const P = {};
  const paketOzet = (id, adi) => (P[id] = P[id] || { id, ad: adi, kisi: { ucretli: 0, ucretsiz: 0, personel: 0 }, toplamKisi: 0, satis: 0, satisEksik: 0, maliyet: 0, bos: 0, eksik: false, kesin: true });
  paketler.forEach(p => paketOzet(p.id, p.ad));
  Object.values(Y).forEach(y => {
    const p = paketOzet(y.k.paketId || '_', y.k.paketId ? (paketler.find(x => x.id === y.k.paketId) || {}).ad || '?' : 'Paket seçilmemiş');
    p.kisi[y.sinif]++; p.toplamKisi++;
    if (y.satisUSD === null) p.satisEksik++; else p.satis += y.satisUSD;
  });
  let ortak = 0;
  Object.values(K).forEach(r => {
    if (r.toplamUSD === null || isNaN(r.toplamUSD)) { (r.m.paketler && r.m.paketler.length ? r.m.paketler : paketler.map(p => p.id)).forEach(id => { if (P[id]) { P[id].eksik = true; P[id].kesin = false; } }); return; }
    Object.entries(r.paketUSD).forEach(([id, v]) => { const p = paketOzet(id, '?'); p.maliyet += v; if (r.durum !== 'gercek') p.kesin = false; });
    r.bosDetay.forEach(b => { const p = P[b.paketId]; if (p) p.bos += usdOf(b.tutar, r.m.pb, r.m.kur); });
    if (r.dagitilamayanUSD) {
      if (r.m.paketler && r.m.paketler.length === 1 && P[r.m.paketler[0]]) P[r.m.paketler[0]].maliyet += r.dagitilamayanUSD; else ortak += r.dagitilamayanUSD;
    }
  });
  Object.values(P).forEach(p => { if (p.satisEksik) p.kesin = false; p.kar = p.kesin ? p.satis - p.maliyet : null; });
  // grup toplamları
  const kalemler = Object.values(K);
  const eksikKalem = kalemler.filter(r => r.durum === 'eksik');
  const G = {
    grup, paketler: P, yolcular: Y, kalemler: K, ortakMaliyet: ortak,
    kisi: { ucretli: 0, ucretsiz: 0, personel: 0 }, toplamKisi: katilimlar.length, iptalKisi: tumKatilim.length - katilimlar.length,
    satis: sum(Object.values(Y), y => y.satisUSD || 0), satisEksik: Object.values(Y).filter(y => y.satisUSD === null).length,
    maliyet: sum(kalemler, r => r.toplamUSD || 0), tahmini: sum(kalemler, r => r.tahminiUSD || 0), gercek: sum(kalemler, r => r.gercekUSD || 0),
    tahminiEksikKalem: kalemler.filter(r => r.tahminiUSD === null).length, gercekKalem: kalemler.filter(r => r.durum === 'gercek').length,
    bos: sum(kalemler, r => r.bosUSD || 0), eksikKalem: eksikKalem.length, uyarilar
  };
  Object.values(Y).forEach(y => G.kisi[y.sinif]++);
  // iptal edilen yolculardan kalan iptal bedeli satış gelirine eklenir (tahsilatlar korunur)
  G.iptalGelir = sum(tumKatilim.filter(k => k.durum === 'iptal' && girildi(k.iptalBedeli)), k => usdOf(num(k.iptalBedeli), k.satisPb || 'USD', k.kur));
  G.satis += G.iptalGelir;
  G.kesin = G.eksikKalem === 0 && G.satisEksik === 0 && kalemler.every(r => r.durum === 'gercek');
  G.kar = G.kesin ? G.satis - G.maliyet : null;   // kesinleşmeden kâr yazılmaz (eksik maliyet sıfır sayılmaz; tahmini kâr yok)
  G.gercekBekleyen = kalemler.filter(r => r.durum === 'tahmini').length;
  G.kisiBasiMaliyet = G.toplamKisi ? G.maliyet / G.toplamKisi : 0;
  G.kisiBasiKar = G.kar === null ? null : G.kisi.ucretli ? G.kar / G.kisi.ucretli : 0;
  // denetim: kişilere dağıtılan + boş yatak + dağıtılamayan = kalem toplamı
  G.denge = sum(Object.values(Y), y => y.guncel) + G.bos + sum(kalemler, r => r.dagitilamayanUSD || 0);
  G.dengeTamam = yakin(G.denge, G.maliyet, 0.01); // eksik kalemler iki tarafta da yer almaz
  if (!paketler.length) uyarilar.push('Bu grupta paket tanımlanmamış');
  const paketsiz = katilimlar.filter(k => !k.paketId).length; if (paketsiz) uyarilar.push(`${paketsiz} yolcunun paketi seçilmemiş`);
  if (G.satisEksik) uyarilar.push(`${G.satisEksik} ücretli yolcunun satış bedeli girilmemiş`);
  if (G.eksikKalem) {
    const pAd = ids => !(ids || []).length ? 'bütün paketler' : ids.map(id => ((db.paketler || []).find(p => p.id === id) || {}).ad).filter(Boolean).join(', ') || 'paket';
    kalemler.filter(r => r.durum === 'eksik').forEach(r => uyarilar.push(`${pAd(r.m.paketler)} → ${r.m.ad}: fiyat girilmemiş (Maliyetler sekmesinden girin)`));
    uyarilar.push(`Fiyatı eksik ${G.eksikKalem} kalem var; kâr hesaplanmadı (eksik maliyet sıfır sayılmaz)`);
  }
  else if (G.gercekBekleyen) uyarilar.push(`${G.gercekBekleyen} maliyet kaleminin gerçekleşen fiyatı girilmedi; kâr, gerçekleşen fiyatlar girilince hesaplanır`);
  // paket tarih uyumu
  paketler.forEach(p => {
    ['mekke', 'medine'].forEach(s => { if (p[s + 'Giris'] && p[s + 'Cikis'] && p[s + 'Cikis'] < p[s + 'Giris']) uyarilar.push(`${p.ad}: ${SEHIR[s]} çıkış tarihi girişten önce`); });
    if (p.gidis && p.donus) ['mekke', 'medine'].forEach(s => { if ((p[s + 'Giris'] && p[s + 'Giris'] < p.gidis) || (p[s + 'Cikis'] && p[s + 'Cikis'] > p.donus)) uyarilar.push(`${p.ad}: ${SEHIR[s]} konaklaması gidiş–dönüş tarihleri dışında`); });
  });
  return G;
}

/* Firma bazında borç (grup hesabından): firmaId → [{kalem, borçUSD}] */
function firmaBorclari(G) {
  const F = {};
  Object.values(G.kalemler).forEach(r => { const id = r.m.firmaId || '_'; (F[id] = F[id] || { kalemler: [], toplamUSD: 0, eksik: 0 }).kalemler.push(r); if (r.toplamUSD === null || isNaN(r.toplamUSD)) F[id].eksik++; else F[id].toplamUSD += r.toplamUSD; });
  return F;
}
