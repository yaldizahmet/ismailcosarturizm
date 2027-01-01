'use strict';
/* =====================================================================
   UMRE FİNANS V1.6 – TEK ORGANİZASYON EXCEL'İ
   Bir grubun bütün bilgisi tek dosyada: Grup Bilgileri, Paketler, Yolcular, Oteller ve Odalar, Uçuş Bilgileri,
   Hizmetler ve Maliyetler, Gün Gün Program. Eski 4 sayfalı dosyalar (Paketler/Yolcular/Oteller/Hizmetler) da okunur.
   Aktarım tek seferde yazılır (yarım kayıt kalmaz), aktarım geçmişine eklenir ve geri alınabilir.
   Yüklenince paketler, yolcular, oda ve satışlar, otel ve hizmet maliyetleri (firma borçları) birlikte oluşur.
   Kurallar:
   - Yeni kayıtlar eklenir. Mevcut dolu değerleri DEĞİŞTİREN satırlar ancak "değişiklikleri uygula" işaretlenirse uygulanır.
   - Excel'de olmayan mevcut kayıtlar silinmez (silme yoktur).
   - Mevcut yolcuların ana sistemdeki kişisel bilgilerinin üzerine yazılmaz.
   - Aynı dosya tekrar yüklenirse mükerrer paket, yolcu veya maliyet oluşmaz.
   ===================================================================== */
const GX = {
  paket: [['ad', 'Paket adı'], ['tur', 'Paket türü'], ['gidis', 'Gidiş tarihi'], ['donus', 'Dönüş tarihi'], ['mekkeOtel', 'Mekke oteli'], ['mekkeGiris', 'Mekke giriş tarihi'], ['mekkeCikis', 'Mekke çıkış tarihi'],
    ['medineOtel', 'Medine oteli'], ['medineGiris', 'Medine giriş tarihi'], ['medineCikis', 'Medine çıkış tarihi'], ['mekkeYemek', 'Mekke yemek gün sayısı'], ['medineYemek', 'Medine yemek gün sayısı'],
    ['ucusGidisNo', 'Gidiş uçuş no'], ['ucusGidisGuzergah', 'Gidiş güzergâhı'], ['ucusGidisTarih', 'Gidiş uçuş tarihi'], ['ucusGidisKalkis', 'Gidiş kalkış saati'], ['ucusGidisVaris', 'Gidiş varış saati'],
    ['ucusDonusNo', 'Dönüş uçuş no'], ['ucusDonusGuzergah', 'Dönüş güzergâhı'], ['ucusDonusTarih', 'Dönüş uçuş tarihi'], ['ucusDonusKalkis', 'Dönüş kalkış saati'], ['ucusDonusVaris', 'Dönüş varış saati'],
    ['hizmetler', 'Paket notu (isteğe bağlı)'], ['sure', 'Süre (gün)'], ['satisYetiskin', 'Yetişkin satış bedeli'], ['satisCocuk', 'Çocuk satış bedeli'], ['satisBebek', 'Bebek satış bedeli'], ['satisPb', 'Satış para birimi']],
  otel: [['paket', 'Paket adı'], ['sehir', 'Şehir'], ['otel', 'Otel'], ['firma', 'Firma'], ['oda', 'Oda tipi'], ['adet', 'Oda adedi'], ['gecelik', 'Tahmini gecelik oda fiyatı'], ['gercekGecelik', 'Gerçekleşen gecelik oda fiyatı'],
    ['pb', 'Para birimi'], ['ilave', 'İlave yatak tahmini gecelik'], ['gercekIlave', 'İlave yatak gerçekleşen gecelik'],
    ['adres', 'Otel adresi'], ['adresAr', 'Arapça adres'], ['telefon', 'Otel telefonu'], ['harita', 'Konum bağlantısı']],
  ucus: [['paket', 'Paket adı'], ['yon', 'Yön'], ['no', 'Uçuş no'], ['guzergah', 'Güzergâh'], ['tarih', 'Uçuş tarihi'], ['kalkis', 'Kalkış saati'], ['varis', 'Varış saati']],
  program: [['tarih', 'Tarih'], ['saat', 'Saat'], ['baslik', 'Program'], ['yer', 'Yer'], ['konum', 'Konum bağlantısı'], ['aciklama', 'Açıklama'], ['tum', 'Tüm paketler']],
  hizmet: [['kalem', 'Hizmet'], ['ad', 'Hizmet adı'], ['firma', 'Firma'], ['yontem', 'Hesaplama'], ['adet', 'Adet / araç sayısı'], ['gun', 'Gün sayısı'], ['fiyat', 'Tahmini fiyat'], ['gercekFiyat', 'Gerçekleşen fiyat'], ['pb', 'Para birimi'], ['aciklama', 'Açıklama'], ['cocukFiyat', 'Çocuk birim fiyatı'], ['bebekFiyat', 'Bebek birim fiyatı'], ['tum', 'Tüm paketler']]
};
const UCUS_ALAN = ['No', 'Guzergah', 'Tarih', 'Kalkis', 'Varis'];
GX.paketYaz = GX.paket.filter(([k]) => !k.startsWith('ucus'));   // uçuşlar ayrı sayfada yazılır; eski dosyadaki uçuş sütunları yine okunur
/* Hizmetler sayfasında "Tüm paketler" sütunundan sonra paket başına işaret (✓) sütunları gelir.
   Sütun başlıkları Paketler sayfasındaki adlardan formülle gelir; n. sütun Paketler sayfasının n. satırıdır. */
const PAKET_SUTUN = 10;
const ISARET = '✓';
const isaretli = v => { const s = sade(v); return v === true || v === 1 || ['✓', '✔', '√', 'x'].includes(String(v ?? '').trim().toLowerCase()) || ['evet', 'var', 'e', '1', 'dahil', 'tamam'].includes(s); };
const SAYFA_AD = { grup: 'Grup Bilgileri', paket: 'Paketler', yolcu: 'Yolcular', otel: 'Oteller ve Odalar', ucus: 'Uçuş Bilgileri', hizmet: 'Hizmetler ve Maliyetler', program: 'Gün Gün Program' };
const yontemCoz = v => { const s = sade(v); if (!s) return ''; if (s.includes('yemek')) return 'yemek'; if (s.includes('oda') || s.includes('gece')) return 'otel'; if (s.includes('arac')) return 'arac'; if (s.includes('adet')) return 'adet'; if (s.includes('gun')) return 'gunluk'; if (s.includes('toplam') || s.includes('anlasma')) return 'toplam'; if (s.includes('kisi')) return 'kisi'; return null; };
const kalemCoz = v => { const s = sade(v); if (!s) return null; const k = KALEM.find(([key, ad]) => sade(ad) === s || key === s.replace(/ /g, '_')); if (k) return k; const k2 = KALEM.find(([key, ad]) => s.startsWith(sade(ad)) || sade(ad).startsWith(s)); return k2 || null; };
const sehirCoz = v => { const s = sade(v); return s.startsWith('mek') ? 'mekke' : s.startsWith('med') ? 'medine' : null; };
const turCoz = v => { const s = sade(v); if (!s) return 'standart'; if (s.startsWith('eko')) return 'ekonomik'; if (s.includes('yurume')) return 'yurume'; if (s.startsWith('stan')) return 'standart'; if (s.startsWith('ozel')) return 'ozel'; return 'diger'; };
const odaAdi = (oda, kap) => !oda ? '' : oda === 'ozel' ? kap + ' kişilik' : (ODA[oda] || {}).ad || '';

/* ---------- şablon / dolu dosya ---------- */
function grupExcelKitabi(g) {
  const db = DB(); const bk = XW.book();
  const yaz = (ad, kolonlar, satirlar, notlar, tarih = [], metin = []) => {
    const s = bk.add(ad, { cols: kolonlar.map(([k, b]) => Math.max(13, Math.min(34, b.length + 2))), freeze: 2 });
    kolonlar.forEach(([k, b], c) => XW.put(s, 1, c, b, 'hdr')); s.heights[1] = 32;
    const n = Math.max(satirlar.length + 30, ad === 'Yolcular' ? 300 : ad === SAYFA_AD.program ? 120 : 60);
    for (let r = 0; r < n; r++) kolonlar.forEach(([k], c) => { const v = satirlar[r] ? satirlar[r][k] : undefined;
      if (tarih.includes(k)) XW.put(s, r + 2, c, v ? XW.serial(v) : '', 'dat'); else if (metin.includes(k)) XW.put(s, r + 2, c, v ?? '', 'txt'); else if (v !== undefined && v !== null && v !== '') XW.put(s, r + 2, c, typeof v === 'number' ? v : String(v), typeof v === 'number' ? 'num' : 'tx'); });
    return { s, n };
  };
  const ps = g ? db.paketler.filter(p => p.grupId === g.id && aktif(p)) : [];
  if (ps.length > PAKET_SUTUN) throw new Error(`Organizasyon Excel’i en fazla ${PAKET_SUTUN} paket için hazırlanır; bu grupta ${ps.length} paket var`);
  const otelAd = id => (otelBul(id) || {}).ad || '';
  const satisG = Yetki.var('satis_giris');
  const sayiYa = v => girildi(v) ? num(v) : '';
  // 1) Grup Bilgileri (grup adı ve tarihleri admin panelinden gelir; burada yalnız şirket seçilir)
  const SG = bk.add(SAYFA_AD.grup, { cols: [26, 50, 60] });
  [['Bilgi', 'Değer', 'Not']].concat([
    ['Grup adı', g ? grupAd(g) : '', 'Admin panelinden gelir; buradan değiştirilmez'],
    ['Başlangıç', g && g.baslangic ? fdate(g.baslangic) : '', 'Admin panelinden gelir'],
    ['Bitiş', g && g.bitis ? fdate(g.bitis) : '', 'Admin panelinden gelir'],
    ['Şirket', g && g.sirketId ? sirketAdi(g.sirketId) : '', 'İsmail Coşar Turizm veya Begül Turizm (açılır listeden seçin)'],
    ['Not', '', 'İsteğe bağlı']
  ]).forEach((row, i) => row.forEach((v, c) => XW.put(SG, i + 1, c, v, i === 0 ? 'hdr' : c === 0 ? 'txB' : 'tx')));
  // 2) Paketler
  const SP = yaz('Paketler', GX.paketYaz, ps.map(p => ({ ad: p.ad, tur: PAKET_TUR[p.tur] || '', gidis: p.gidis, donus: p.donus, sure: sayiYa(p.sure), mekkeOtel: otelAd(p.mekkeOtelId), mekkeGiris: p.mekkeGiris, mekkeCikis: p.mekkeCikis, medineOtel: otelAd(p.medineOtelId), medineGiris: p.medineGiris, medineCikis: p.medineCikis,
    mekkeYemek: sayiYa((p.yemekGun || {}).mekke), medineYemek: sayiYa((p.yemekGun || {}).medine), hizmetler: p.hizmetler,
    ...(satisG ? { satisYetiskin: sayiYa((p.satis || {}).yetiskin), satisCocuk: sayiYa((p.satis || {}).cocuk), satisBebek: sayiYa((p.satis || {}).bebek), satisPb: p.satis ? PB_AD[p.satisPb || 'USD'] : '' } : {}) })), null,
    ['gidis', 'donus', 'mekkeGiris', 'mekkeCikis', 'medineGiris', 'medineCikis']);
  // 3) Yolcular
  const ks = g ? db.katilim.filter(k => k.grupId === g.id && aktif(k)) : [];
  const SY = yaz('Yolcular', SABLON, ks.map(k => { const y = yolcuBul(k.yolcuId), p = paketBul(k.paketId) || {}; const o = s => k[s] || {};
    return { ad: y.ad, soyad: y.soyad, telefon: telefon(y.telefon).goster, dogum: y.dogum, tc: y.tc, pasaport: y.pasaport, pasaportGecerlilik: y.pasaportGecerlilik, uyruk: y.uyruk, paket: p.ad, tip: (YOLCU_TIP[k.tip] || {}).ad,
      mekkeOtel: otelAd(p.mekkeOtelId), mekkeGiris: p.mekkeGiris, mekkeCikis: p.mekkeCikis, mekkeOda: odaAdi(o('mekke').oda, o('mekke').kap), mekkeNo: o('mekke').no, medineOtel: otelAd(p.medineOtelId), medineGiris: p.medineGiris, medineCikis: p.medineCikis, medineOda: odaAdi(o('medine').oda, o('medine').kap), medineNo: o('medine').no,
      mekkeYemek: sayiYa((k.yemek || {}).mekke), medineYemek: sayiYa((k.yemek || {}).medine), satis: satisG && girildi(k.satis) && k.satisKaynak !== 'paket' ? num(k.satis) : '', satisPb: satisG && girildi(k.satis) && k.satisKaynak !== 'paket' ? PB_AD[k.satisPb || 'USD'] : '', birlikte: y.birlikte, aciklama: k.not }; }),
    null, ['dogum', 'pasaportGecerlilik', 'mekkeGiris', 'mekkeCikis', 'medineGiris', 'medineCikis'], ['telefon', 'tc', 'pasaport', 'mekkeNo', 'medineNo']);
  // 4) Oteller ve Odalar
  const ms = g && Yetki.var('alis_fiyati') ? db.maliyetler.filter(m => m.grupId === g.id && aktif(m)) : [];
  const otelSatir = []; const bilgiYazildi = new Set();
  ms.filter(m => m.yontem === 'otel').forEach(m => (m.odalar || []).filter(aktif).forEach((r, i) => { const o = otelBul(m.otelId) || {}; const ilk = o.id && !bilgiYazildi.has(o.id); if (ilk) bilgiYazildi.add(o.id);
    otelSatir.push({ paket: (paketBul(r.paketId || (m.paketler || [])[0]) || {}).ad || '', sehir: SEHIR[m.sehir] || '', otel: o.ad || '', firma: (firmaBul(m.firmaId) || {}).ad || '', oda: odaAdi(r.oda, r.kap), adet: sayiYa(r.adet), gecelik: sayiYa(r.gecelik), gercekGecelik: sayiYa(r.gercekGecelik), pb: PB_AD[m.pb], ilave: i === 0 ? sayiYa(m.ilaveGecelik) : '', gercekIlave: i === 0 ? sayiYa(m.gercekIlaveGecelik) : '',
      ...(ilk ? { adres: o.adres || '', adresAr: o.adresAr || '', telefon: o.telefon || '', harita: o.harita || '' } : {}) }); }));
  const SO = yaz(SAYFA_AD.otel, GX.otel, otelSatir, null, [], ['telefon']);
  // 5) Uçuş Bilgileri (paket başına gidiş ve dönüş)
  const ucSatir = []; ps.forEach(p => ['Gidis', 'Donus'].forEach(y => { if (!UCUS_ALAN.some(f => p['ucus' + y + f])) return; ucSatir.push({ paket: p.ad, yon: y === 'Gidis' ? 'Gidiş' : 'Dönüş', no: p['ucus' + y + 'No'] || '', guzergah: p['ucus' + y + 'Guzergah'] || '', tarih: p['ucus' + y + 'Tarih'] || '', kalkis: p['ucus' + y + 'Kalkis'] || '', varis: p['ucus' + y + 'Varis'] || '' }); }));
  const SU = yaz(SAYFA_AD.ucus, GX.ucus, ucSatir, null, ['tarih'], ['kalkis', 'varis']);
  // 6) Hizmetler ve Maliyetler (+ paket işaretleri)
  const HK = [...GX.hizmet, ...Array.from({ length: PAKET_SUTUN }, (_, i) => ['p' + i, 'Paket ' + (i + 1)])];
  const isaretSatiri = paketler => { const tum = !(paketler || []).length; return { tum: tum ? ISARET : '', ...Object.fromEntries(ps.map((p, i) => ['p' + i, !tum && paketler.includes(p.id) ? ISARET : ''])) }; };
  const SH = yaz(SAYFA_AD.hizmet, HK, ms.filter(m => m.yontem !== 'otel').map(m => ({ kalem: KALEM_AD[m.kalem] || 'Diğer', ad: m.ad, firma: (firmaBul(m.firmaId) || {}).ad || '', yontem: YONTEM[m.yontem], adet: sayiYa(m.adet), gun: sayiYa(m.gun), fiyat: sayiYa(m.fiyat), gercekFiyat: sayiYa(m.gercekFiyat), pb: PB_AD[m.pb], aciklama: m.aciklama || '',
    cocukFiyat: sayiYa((m.tipFiyat || {}).cocuk), bebekFiyat: sayiYa((m.tipFiyat || {}).bebek), ...isaretSatiri(m.paketler) })));
  // 7) Gün Gün Program (+ paket işaretleri)
  const PK = [...GX.program, ...Array.from({ length: PAKET_SUTUN }, (_, i) => ['p' + i, 'Paket ' + (i + 1)])];
  const prg = g ? db.programlar.filter(x => x.grupId === g.id && aktif(x)).sort((a, b) => (a.tarih + (a.saat || '')).localeCompare(b.tarih + (b.saat || ''))) : [];
  const SR = yaz(SAYFA_AD.program, PK, prg.map(x => ({ tarih: x.tarih, saat: x.saat || '', baslik: x.baslik, yer: x.yer || '', konum: x.konum || '', aciklama: x.aciklama || '', ...isaretSatiri(x.paketler) })), null, ['tarih'], ['saat']);
  // paket sütun başlıkları: Paketler sayfasındaki adlar (formül)
  const isaretBaslik = (S, kolonlar) => { const c0 = kolonlar.findIndex(x => x[0] === 'tum');
    for (let i = 0; i < PAKET_SUTUN; i++) XW.put(S.s, 1, c0 + 1 + i, XW.F(`IF(Paketler!A${i + 2}="","",Paketler!A${i + 2})`, ps[i] ? ps[i].ad : ''), 'hdr');
    S.s.cols[c0] = 13; for (let i = 0; i < PAKET_SUTUN; i++) S.s.cols[c0 + 1 + i] = 14;
    XW.liste(S.s, `${colName(c0)}2:${colName(c0 + PAKET_SUTUN)}${S.n + 1}`, `"${ISARET}"`); };
  isaretBaslik(SH, HK); isaretBaslik(SR, PK);
  // Seçim listeleri (gizli "Listeler" sayfası)
  const L = bk.add('Listeler', { gizli: true, cols: [22, 18, 18, 18, 10, 10, 26, 24, 34, 34, 30, 26, 12] });
  const oteller = s2 => (db.host.oteller || []).filter(o => !o.sehir || sade(o.sehir).includes(sade(SEHIR[s2]))).map(o => o.ad);
  const LST = [['Paket türü', Object.values(PAKET_TUR)], ['Yolcu tipi', Object.values(YOLCU_TIP).map(t => t.ad)], ['Oda (otel)', ['Tek kişilik', 'İki kişilik', 'Üç kişilik', 'Dört kişilik', 'Beş kişilik', 'Altı kişilik']],
    ['Oda (yolcu)', Object.values(ODA).filter(o => o.kap !== null || o.ilave || o.yok).map(o => o.ad)], ['Şehir', ['Mekke', 'Medine']], ['Para birimi', ['USD', 'EUR', 'SAR', 'TL']],
    ['Hizmet', KALEM.filter(k => k[2] !== 'otel').map(k => k[1])], ['Hesaplama', ['Kişi başı', 'Kişi × yemek günü', 'Araç başı', 'Adet başı', 'Günlük', 'Toplam anlaşma bedeli']],
    ['Mekke otelleri', oteller('mekke')], ['Medine otelleri', oteller('medine')], ['Firmalar', db.firmalar.filter(aktif).map(f => f.ad)], ['Şirket', db.sirketler.filter(aktif).map(x => x.ad)], ['Yön', ['Gidiş', 'Dönüş']]];
  const ref = {};
  LST.forEach(([b, l], c) => { XW.put(L, 1, c, b, 'hdr'); l.forEach((v, i) => XW.put(L, i + 2, c, v, 'tx')); ref[b] = `Listeler!$${colName(c)}$2:$${colName(c)}$${Math.max(2, l.length + 1)}`; });
  const sec = (S, kolonlar, k, f, serbest) => { const c = kolonlar.findIndex(x => x[0] === k); if (c >= 0) XW.liste(S.s, `${colName(c)}2:${colName(c)}${S.n + 1}`, f, serbest); };
  const pkRef = `Paketler!$A$2:$A$${SP.n + 1}`;
  XW.liste(SG, 'B5:B5', ref['Şirket']);
  sec(SP, GX.paketYaz, 'tur', ref['Paket türü']); sec(SP, GX.paketYaz, 'mekkeOtel', ref['Mekke otelleri'], true); sec(SP, GX.paketYaz, 'medineOtel', ref['Medine otelleri'], true); sec(SP, GX.paketYaz, 'satisPb', ref['Para birimi']);
  sec(SY, SABLON, 'paket', pkRef); sec(SY, SABLON, 'tip', ref['Yolcu tipi']); sec(SY, SABLON, 'mekkeOda', ref['Oda (yolcu)']); sec(SY, SABLON, 'medineOda', ref['Oda (yolcu)']); sec(SY, SABLON, 'satisPb', ref['Para birimi']);
  sec(SO, GX.otel, 'paket', pkRef); sec(SO, GX.otel, 'sehir', ref['Şehir']); sec(SO, GX.otel, 'otel', `Listeler!$I$2:$J$${Math.max(2, Math.max(oteller('mekke').length, oteller('medine').length) + 1)}`, true); sec(SO, GX.otel, 'firma', ref['Firmalar'], true); sec(SO, GX.otel, 'oda', ref['Oda (otel)']); sec(SO, GX.otel, 'pb', ref['Para birimi']);
  sec(SU, GX.ucus, 'paket', pkRef); sec(SU, GX.ucus, 'yon', ref['Yön']);
  sec(SH, GX.hizmet, 'kalem', ref['Hizmet']); sec(SH, GX.hizmet, 'firma', ref['Firmalar'], true); sec(SH, GX.hizmet, 'yontem', ref['Hesaplama']); sec(SH, GX.hizmet, 'pb', ref['Para birimi']);
  const a = bk.add('Açıklamalar', { cols: [30, 110] });
  [['Bu dosya', (g ? grupAd(g) + ' organizasyonunun ' : 'Bir organizasyonun ') + 'bütün bilgisi tek dosyada. Doldurup Grup Maliyetleri › “Grup Excel’ini yükle” ile yükleyin. Yüklemeden önce önizleme gösterilir; yönetici onaylayınca tek seferde aktarılır ve “Aktarım geçmişi”nden geri alınabilir.'],
   ['Excel zorunlu değil', 'Aynı bilgiler Grup Maliyetleri ekranında (Paketler, Yolcular, Maliyetler, Program) elle de girilebilir.'],
   ['Grup Bilgileri', 'Grup adı ve tarihleri admin panelinden gelir. Yalnız “Şirket” seçilir: İsmail Coşar Turizm veya Begül Turizm.'],
   ['Paketler', 'Her satır bir paket; sınırsız paket (dosyada en fazla 10). Paket adı diğer sayfalarda aynı yazılmalı. Süre: 7, 10, 14, 20, 21 veya özel gün sayısı. Konaklama geceleri giriş-çıkış tarihlerinden hesaplanır; yemek günü boşsa gece sayısı kullanılır. Satış bedelleri kişi başıdır: çocuk/bebek boşsa yetişkin bedeli, ücretsiz yolcu ve personel 0. Örnek: “14 günlük | Standart | 10.01.2027 | 24.01.2027 | 14 | Mekke Test Oteli | … | 2450 | 1950 | 500 | USD”.'],
   ['Yolcular', 'A–Z sütunları (eski yolcu şablonuyla aynı). Telefon: 0533 198 07 81 (yabancı numaralar ülke koduyla, ör. +966 50 123 4567). TC: 11 hane. Pasaport: harf ve rakam. Tarihler GG.AA.YYYY. Satış bedeli boşsa paketin bedeli yazılır. Eşleşen mevcut yolcuların kişisel bilgileri ve kişisel bağlantıları değişmez.'],
   ['Oteller ve Odalar', 'Her satır: bir paketin bir şehirde aldığı bir oda tipi. Oda adedi boşsa yolculardan hesaplanır. Fiyat gecelik ODA fiyatıdır; kişi başı = gecelik × gece ÷ kapasite (ör. 550 SAR, iki kişilik, 10 gece → kişi başı 2.750 SAR). Oda toplamı bir kez kaydedilir, boş yatak ayrıca görünür. Otel adresi, Arapça adres, telefon ve konum bir kez (otelin ilk satırına) yazılır; admin panelindeki otellerin bilgisi değiştirilmez.'],
   ['Uçuş Bilgileri', 'Paket başına iki satır: Gidiş ve Dönüş. Uçuş no, güzergâh (ör. IST–JED), tarih (GG.AA.YYYY), kalkış ve varış saati (SS:DD). Misafir kendi paketinin uçuşunu görür.'],
   ['Hizmetler ve Maliyetler', 'Hizmet: ' + KALEM.filter(k => k[2] !== 'otel').map(k => k[1]).join(', ') + '. Hesaplama: Kişi başı, Kişi × yemek günü, Araç başı, Adet başı, Günlük, Toplam anlaşma bedeli. Ortak maliyet bir kez yazılır: bütün paketler alıyorsa “Tüm paketler”e ✓, bazı paketler alıyorsa o paketlerin sütununa ✓. Çocuk/bebek birim fiyatı boşsa yetişkin fiyatı kullanılır.'],
   ['Gün Gün Program', 'Ortak program satırı bir kez yazılır; hangi paketlere ait olduğu ✓ ile işaretlenir (işaret yoksa bütün paketler). Misafir kişisel bağlantısıyla yalnız kendi paketinin programını görür. Admin panelindeki mevcut grup programı değişmez.'],
   ['Fiyatlar', 'Boş fiyat “girilmemiş” demektir ve sıfır sayılmaz (kâr “kesin değil” görünür). 0 yazılırsa ücretsiz kabul edilir.'],
   ['Para birimi', 'USD, EUR, SAR veya TL. Orijinal tutar ve yükleme anındaki kur saklanır.'],
   ['Yeniden yükleme', 'Aynı dosya tekrar yüklenebilir: mükerrer kayıt oluşmaz. Dolu bir değeri değiştiren satırlar önizlemede gösterilir ve “değişiklikleri uygula” işaretlenirse uygulanır. Excel’de olmayan mevcut kayıtlar silinmez. Hatalı satırlar alınmaz; aktarımda hata olursa hiçbir finans kaydı yazılmaz.'],
   ['Eski dosyalar', '4 sayfalı eski grup Excel’i (Paketler, Yolcular, Oteller, Hizmetler; uçuşlar Paketler sayfasında) da yüklenebilir. Başka biçimdeki yolcu listeleri Yolcular › “Excel yükle” ile sütun eşleştirilerek aktarılır.']
  ].forEach(([x, y], i) => { XW.put(a, i + 1, 0, x, 'txB'); XW.put(a, i + 1, 1, y, 'tx'); });
  return XW.build(bk, 'Organizasyon Excel');
}
ACT.grupExcelIndir = () => { const g = grupBul(ST.grupId); indir(grupExcelKitabi(g), `Organizasyon Excel ${g ? g.kod || '' : ''}.xlsx`.replace(' .', '.')); };

/* ---------- okuma yardımcıları ---------- */
function sayfaBul(sayfalar, tur) {
  const ad = sade(SAYFA_AD[tur]);
  return sayfalar.find(s => sade(s.name) === ad) || sayfalar.find(s => sade(s.name).startsWith(ad.slice(0, 5)));
}
function sayfaSatirlari(sayfa, kolonlar) {
  if (!sayfa) return [];
  const rows = sayfa.rows; let bas = 0, en = -1;
  rows.slice(0, 10).forEach((r, i) => { const n = (r || []).map(sade).filter(h => kolonlar.some(([k, b]) => sade(b) === h)).length; if (n > en) { en = n; bas = i; } });
  const h = (rows[bas] || []).map(sade);
  const idx = Object.fromEntries(kolonlar.map(([k, b]) => [k, h.indexOf(sade(b))]));
  return rows.slice(bas + 1).map((r, i) => ({ no: bas + 2 + i, v: k => idx[k] >= 0 ? r[idx[k]] : undefined, bos: satirBos(r) })).filter(x => !x.bos && !/^(toplam|genel toplam)$/.test(sade(x.v(kolonlar[0][0]))));
}
const metinV = v => adDuzelt(v === undefined || v === null ? '' : String(v));
const sayiV = (v, ad, H) => { if (v === undefined || v === null || String(v).trim() === '') return null; const n = sayi(v); if (n === null || isNaN(n) || n < 0) { H.push(`${ad} geçersiz: "${v}"`); return null; } return n; };

/* ---------- analiz ---------- */
function grupExcelAnaliz(g, sayfalar) {
  const db = DB(); const A = { paket: [], otelYeni: [], otelBilgi: {}, yolcuW: null, otel: [], hizmet: [], program: [], sirket: null, hatalar: [], uyarilar: [], degisiklikVar: false };
  // 0) Grup Bilgileri: yalnız şirket okunur (grup adı/tarihleri admin panelinden gelir, değiştirilmez)
  const gs = sayfaBul(sayfalar, 'grup');
  if (gs) { const satir = gs.rows.find(rw => rw && sade(rw[0]) === 'sirket'); const deger = satir ? metinV(satir[1]) : '';
    if (deger) { const sk = db.sirketler.find(x => aktif(x) && (sade(x.ad) === sade(deger) || sade(x.id) === sade(deger) || sade(x.ad).startsWith(sade(deger))));
      if (!sk) A.hatalar.push(`Grup Bilgileri: şirket tanınamadı: “${deger}”`);
      else if (sk.id !== g.sirketId) { if (!g.sirketFinansta) A.uyarilar.push('Grup Bilgileri: grubun şirketi ana sistemde tanımlı; Excel’deki şirket uygulanmaz');
        else { A.sirket = { yeni: sk.id, eski: g.sirketId || '' }; if (g.sirketId) A.degisiklikVar = true; } } } }
  // Uçuş Bilgileri: paket adı → { Gidis: {No,…}, Donus: {…} } (eski dosyada uçuşlar Paketler sayfasındadır)
  const ucusH = {};
  sayfaSatirlari(sayfaBul(sayfalar, 'ucus'), GX.ucus).forEach(r => {
    const H = []; const pa = metinV(r.v('paket')); if (!pa) H.push('paket adı boş');
    const ys = sade(r.v('yon')); const y = ys.startsWith('gid') ? 'Gidis' : ys.startsWith('don') ? 'Donus' : null; if (!y) H.push('yön “Gidiş” veya “Dönüş” olmalı');
    const tarih = tarihOku(r.v('tarih')); if (tarih === null) H.push('uçuş tarihi okunamadı (GG.AA.YYYY)');
    const kalkis = saatOku(r.v('kalkis')), varis = saatOku(r.v('varis')); if (kalkis === null) H.push('kalkış saati okunamadı (SS:DD)'); if (varis === null) H.push('varış saati okunamadı (SS:DD)');
    if (H.length) { A.hatalar.push(...H.map(h => `Uçuş Bilgileri ${r.no}. satır: ${h}`)); return; }
    const e = ucusH[sade(pa)] = ucusH[sade(pa)] || { ad: pa, no: r.no };
    if (e[y]) { A.hatalar.push(`Uçuş Bilgileri ${r.no}. satır: ${pa} için ${y === 'Gidis' ? 'gidiş' : 'dönüş'} iki kez yazılmış`); return; }
    e[y] = { No: metinV(r.v('no')), Guzergah: metinV(r.v('guzergah')), Tarih: tarih || '', Kalkis: kalkis || '', Varis: varis || '' };
  });
  const otelAdiBul = (ad, sehir) => { const s = sade(ad); if (!s) return null; return (db.host.oteller || []).find(o => sade(o.ad) === s) || A.otelYeni.find(o => sade(o.ad) === s) || null; };
  const otelIste = (ad, sehir, satirNo, H) => { const a = metinV(ad); if (!a) return ''; let o = otelAdiBul(a, sehir); if (!o) { if (!Store.anaSistem.otelEkle) { H.push(`“${a}” oteli ana yönetimde kayıtlı değil`); return ''; } o = { _yeni: true, id: '__otel_' + A.otelYeni.length, ad: a, sehir: SEHIR[sehir] }; A.otelYeni.push(o); } return o.id; };
  // 1) Paketler
  const mevcutPk = db.paketler.filter(p => p.grupId === g.id && aktif(p));
  const plan = [];
  sayfaSatirlari(sayfaBul(sayfalar, 'paket'), GX.paket).forEach(r => {
    const H = [], U = []; const ad = metinV(r.v('ad')); if (!ad) { A.hatalar.push(`Paketler ${r.no}. satır: paket adı boş`); return; }
    if (plan.some(x => sade(x.yeni.ad) === sade(ad))) { A.hatalar.push(`Paketler ${r.no}. satır: “${ad}” iki kez yazılmış`); return; }
    const TAD = { gidis: 'Gidiş', donus: 'Dönüş', mekkeGiris: 'Mekke giriş', mekkeCikis: 'Mekke çıkış', medineGiris: 'Medine giriş', medineCikis: 'Medine çıkış', ucusGidisTarih: 'Gidiş uçuş', ucusDonusTarih: 'Dönüş uçuş' };
    const t = {}; Object.keys(TAD).forEach(f => { const d = tarihOku(r.v(f)); if (d === null) H.push(`${TAD[f]} tarihi okunamadı (GG.AA.YYYY)`); t[f] = d || ''; });
    ['ucusGidisKalkis', 'ucusGidisVaris', 'ucusDonusKalkis', 'ucusDonusVaris'].forEach(f => { const v = saatOku(r.v(f)); if (v === null) H.push(`${f.includes('Gidis') ? 'Gidiş' : 'Dönüş'} ${f.endsWith('Kalkis') ? 'kalkış' : 'varış'} saati okunamadı (SS:DD)`); t[f] = v || ''; });
    ['ucusGidisNo', 'ucusGidisGuzergah', 'ucusDonusNo', 'ucusDonusGuzergah'].forEach(f => { t[f] = metinV(r.v(f)); });
    const uc = ucusH[sade(ad)]; if (uc) { uc.kullanildi = true; ['Gidis', 'Donus'].forEach(y => { if (uc[y]) UCUS_ALAN.forEach(f => { t['ucus' + y + f] = uc[y][f]; }); }); }
    ['mekke', 'medine'].forEach(sh => { if (t[sh + 'Giris'] && t[sh + 'Cikis'] && t[sh + 'Cikis'] < t[sh + 'Giris']) H.push(`${SEHIR[sh]} çıkışı girişten önce`); });
    const sure = sayiV(r.v('sure'), 'süre', H); if (sure !== null && !(sure > 0)) H.push('süre gün sayısı olmalı');
    const sf = { yetiskin: sayiV(r.v('satisYetiskin'), 'yetişkin satış', H), cocuk: sayiV(r.v('satisCocuk'), 'çocuk satış', H), bebek: sayiV(r.v('satisBebek'), 'bebek satış', H) };
    const satisVar = Object.values(sf).some(v => v !== null); const spb = metinV(r.v('satisPb')) ? pbCoz(r.v('satisPb')) : 'USD'; if (satisVar && !spb) H.push('satış para birimi tanınamadı');
    if (satisVar && !Yetki.var('satis_giris')) { A.uyarilar.push(`Paketler ${r.no}. satır: satış bedeli girme yetkiniz yok; satış bedelleri alınmadı`); }
    const satisAl = satisVar && Yetki.var('satis_giris');
    const yeni = { ad, tur: turCoz(r.v('tur')), ...t, sure, ...(satisAl ? { satis: sf, satisPb: spb } : {}), mekkeOtelId: otelIste(r.v('mekkeOtel'), 'mekke', r.no, H), medineOtelId: otelIste(r.v('medineOtel'), 'medine', r.no, H),
      yemekGun: { mekke: sayiV(r.v('mekkeYemek'), 'Mekke yemek günü', H), medine: sayiV(r.v('medineYemek'), 'Medine yemek günü', H) }, hizmetler: metinV(r.v('hizmetler')) };
    if (H.length) { A.hatalar.push(...H.map(h => `Paketler ${r.no}. satır (${ad}): ${h}`)); return; }
    const eski = mevcutPk.find(p => sade(p.ad) === sade(ad));
    const fark = [];
    if (eski) ['tur', 'gidis', 'donus', 'mekkeOtelId', 'mekkeGiris', 'mekkeCikis', 'medineOtelId', 'medineGiris', 'medineCikis', 'hizmetler', ...['Gidis', 'Donus'].flatMap(y => ['No', 'Guzergah', 'Tarih', 'Kalkis', 'Varis'].map(f => 'ucus' + y + f))].forEach(f => { if ((yeni[f] || '') !== (eski[f] || '') && yeni[f]) fark.push(f); });
    if (eski) ['mekke', 'medine'].forEach(sh => { if (yeni.yemekGun[sh] !== null && yeni.yemekGun[sh] !== ((eski.yemekGun || {})[sh] ?? null)) fark.push(sh + ' yemek günü'); });
    if (eski && yeni.sure !== null && num(eski.sure) !== yeni.sure) fark.push('süre');
    if (eski && yeni.satis) { ['yetiskin', 'cocuk', 'bebek'].forEach(f => { if (yeni.satis[f] !== null && (!eski.satis || !girildi(eski.satis[f]) || num(eski.satis[f]) !== yeni.satis[f])) fark.push(f + ' satış bedeli'); }); if ((eski.satisPb || 'USD') !== yeni.satisPb && eski.satis) fark.push('satış para birimi'); }
    const x = { no: r.no, eski, yeni, fark, durum: !eski ? 'yeni' : fark.length ? 'degisir' : 'ayni' };
    if (x.durum === 'degisir') A.degisiklikVar = true;
    plan.push(x);
  });
  A.paket = plan;
  Object.values(ucusH).filter(u => !u.kullanildi).forEach(u => A.hatalar.push(`Uçuş Bilgileri ${u.no}. satır: “${u.ad}” paketi Paketler sayfasında yok`));
  // Yolcu ve maliyet analizi için planlanan paketleri geçici olarak ekle (kaydedilmez)
  const asil = db.paketler;
  const gecici = plan.filter(x => x.durum === 'yeni').map((x, i) => ({ ...x.yeni, id: '__paket_' + i, grupId: g.id, sirketId: g.sirketId, durum: 'aktif' }));
  plan.filter(x => x.durum === 'yeni').forEach((x, i) => x.geciciId = '__paket_' + i);
  const gOtel = db.host.oteller; db.host.oteller = [...gOtel, ...A.otelYeni];
  db.paketler = [...asil.map(p => { const x = plan.find(z => z.eski === p); return x ? { ...p, ...Object.fromEntries(Object.entries(x.yeni).filter(([k, v]) => k === 'yemekGun' ? false : v)), yemekGun: { ...(p.yemekGun || {}), ...Object.fromEntries(Object.entries(x.yeni.yemekGun).filter(([k, v]) => v !== null)) } } : p; }), ...gecici];
  const pkBul = ad => db.paketler.find(p => p.grupId === g.id && aktif(p) && sade(p.ad) === sade(ad));
  try {
    // 2) Yolcular (mevcut aktarım kuralları aynen)
    const ys = sayfaBul(sayfalar, 'yolcu') || (sayfalar.length === 1 ? sayfalar[0] : null);
    if (ys) { const W = { tur: 'yolcu', grupId: g.id, sayfalar: [ys], sayfa: 0, baslik: 0, eslesme: {}, satirlar: [] }; basliktanEslestir(W); analizEt(W); A.yolcuW = W; if (W.satirlar.some(s => s.durum === 'onay')) A.degisiklikVar = true; }
    // oda sayısı hesabı için: paket+şehir+oda → kişi (Excel satırları, yoksa mevcut kayıtlar)
    const odaSay = {};
    const say = (pid, sh, o) => { if (!pid || !o || !o.oda || !ODA[o.oda] || ODA[o.oda].yok || ODA[o.oda].ilave) return; const key = pid + '|' + sh + '|' + o.oda + '|' + (o.oda === 'ozel' ? num(o.kap) : ''); odaSay[key] = (odaSay[key] || 0) + 1; };
    const excelYolcular = new Set();
    if (A.yolcuW) A.yolcuW.satirlar.filter(s => s.durum !== 'hata' && s.durum !== 'mukerrer').forEach(s => { if (s.yolcuId) excelYolcular.add(s.yolcuId); const k = s.yolcuId && db.katilim.find(x => x.yolcuId === s.yolcuId && x.grupId === g.id); const pid = s.F.paketId || (k && k.paketId); ['mekke', 'medine'].forEach(sh => say(pid, sh, s.F[sh] || (k && k[sh]))); });
    db.katilim.filter(k => k.grupId === g.id && aktif(k) && !excelYolcular.has(k.yolcuId)).forEach(k => ['mekke', 'medine'].forEach(sh => say(k.paketId, sh, k[sh])));
    // 3) Oteller → otel maliyet kalemleri (paket + şehir + otel + firma başına bir kalem)
    const otelGrup = {};
    sayfaSatirlari(sayfaBul(sayfalar, 'otel'), GX.otel).forEach(r => {
      const H = []; const pAd = metinV(r.v('paket')); const p = pkBul(pAd); if (!p) H.push(pAd ? `paket bulunamadı: “${pAd}”` : 'paket adı boş');
      const sh = sehirCoz(r.v('sehir')); if (!sh) H.push('şehir Mekke veya Medine olmalı');
      const oc = odaCoz(r.v('oda')); if (!oc || !oc.oda || ODA[oc.oda].yok || ODA[oc.oda].ilave) H.push(`oda tipi geçersiz: “${metinV(r.v('oda'))}” (ilave yatak fiyatı ayrı sütundadır)`);
      const pb = metinV(r.v('pb')) ? pbCoz(r.v('pb')) : 'SAR'; if (!pb) H.push('para birimi tanınamadı');
      const otelId = otelIste(r.v('otel'), sh, r.no, H) || (p && sh ? p[sh + 'OtelId'] : '');
      if (H.length) { A.hatalar.push(...H.map(h => `Oteller ${r.no}. satır: ${h}`)); return; }
      let adet = sayiV(r.v('adet'), 'oda adedi', H); let hesaplandi = false;
      const kap = oc.oda === 'ozel' ? oc.kap : ODA[oc.oda].kap;
      if (adet === null) { const n = odaSay[p.id + '|' + sh + '|' + oc.oda + '|' + (oc.oda === 'ozel' ? kap : '')] || 0; adet = Math.ceil(n / kap); hesaplandi = true; }
      const gec = sayiV(r.v('gecelik'), 'tahmini gecelik', H), ger = sayiV(r.v('gercekGecelik'), 'gerçekleşen gecelik', H), il = sayiV(r.v('ilave'), 'ilave yatak', H), gil = sayiV(r.v('gercekIlave'), 'ilave yatak gerçekleşen', H);
      if (H.length) { A.hatalar.push(...H.map(h => `Oteller ${r.no}. satır: ${h}`)); return; }
      const firma = metinV(r.v('firma'));
      const oAd = metinV(r.v('otel')) || (otelBul(otelId) || {}).ad || '';
      if (oAd) { const b = A.otelBilgi[sade(oAd)] = A.otelBilgi[sade(oAd)] || {}; OTEL_BILGI.forEach(f => { const v = metinV(r.v(f)); if (v && !b[f]) b[f] = v; }); }
      const key = [p.id, sh, otelId, sade(firma), pb].join('|');
      const G0 = otelGrup[key] || (otelGrup[key] = { paket: p, sehir: sh, otelId, firma, pb, odalar: [], ilave: null, gercekIlave: null, satirlar: [] });
      if (G0.odalar.some(o => o.oda === oc.oda && (o.kap || null) === (oc.oda === 'ozel' ? kap : null))) { A.hatalar.push(`Oteller ${r.no}. satır: ${p.ad} ${SEHIR[sh]} için aynı oda tipi iki kez yazılmış`); return; }
      G0.odalar.push({ oda: oc.oda, kap: oc.oda === 'ozel' ? kap : null, adet, gecelik: gec, gercekGecelik: ger, hesaplandi }); if (il !== null) G0.ilave = il; if (gil !== null) G0.gercekIlave = gil; G0.satirlar.push(r.no);
    });
    const mevcutM = db.maliyetler.filter(m => m.grupId === g.id && aktif(m));
    Object.values(otelGrup).forEach(o => {
      const kalem = o.sehir + '_otel';
      // Mevcut otel kalemi: aynı şehir, bu paketi kapsayan (tek paketli veya çok paketli) kalem; mükerrer otel borcu oluşmasın
      const aday = mevcutM.filter(m => m.kalem === kalem && m.yontem === 'otel' && (!(m.paketler || []).length || m.paketler.includes(o.paket.id)));
      const eski = aday.find(m => (m.otelId || '') === (o.otelId || '')) || (aday.length === 1 ? aday[0] : null);
      if (!eski && aday.length > 1) A.uyarilar.push(`${SEHIR[o.sehir]} – ${o.paket.ad}: birden fazla otel kalemi var, otel adına göre eşleşmedi; yeni kalem açılacak`);
      const x = { tur: 'otel', o, eski, kalem, ad: `${SEHIR[o.sehir]} oteli – ${o.paket.ad}`, fark: [] };
      if (eski) {
        const eo = (eski.odalar || []).filter(aktif);
        o.odalar.forEach(r => { const e = eo.find(z => z.oda === r.oda && (z.paketId || o.paket.id) === o.paket.id && (r.oda !== 'ozel' || num(z.kap) === num(r.kap)));
          if (!e) x.fark.push(`yeni oda tipi ${odaAdi(r.oda, r.kap)}`); else { if (!r.hesaplandi && num(e.adet) !== num(r.adet)) x.fark.push(`${odaAdi(r.oda, r.kap)} oda adedi ${num(e.adet)} → ${r.adet}`); ['gecelik', 'gercekGecelik'].forEach(f => { if (r[f] !== null && (!girildi(e[f]) || num(e[f]) !== r[f])) x.fark.push(`${odaAdi(r.oda, r.kap)} ${f === 'gecelik' ? 'tahmini' : 'gerçekleşen'} fiyat ${girildi(e[f]) ? num(e[f]) : 'boş'} → ${r[f]}`); }); } });
        if (sade(o.firma) && sade((firmaBul(eski.firmaId) || {}).ad) !== sade(o.firma)) x.fark.push('firma değişiyor');
        if (eski.pb !== o.pb) x.fark.push(`para birimi ${PB_AD[eski.pb]} → ${PB_AD[o.pb]}`);
      }
      x.durum = !eski ? 'yeni' : x.fark.length ? 'degisir' : 'ayni'; if (x.durum === 'degisir') A.degisiklikVar = true;
      x.notlar = o.odalar.filter(r => r.hesaplandi).map(r => `${odaAdi(r.oda, r.kap)}: ${r.adet} oda yolculardan hesaplandı`);
      if (o.odalar.some(r => r.gecelik === null && r.gercekGecelik === null)) x.notlar.push('gecelik fiyatı boş olan oda var (eksik görünecek)');
      A.otel.push(x);
    });
    // 4) Hizmetler
    const hizPlan = [];
    // paket işaret sütunları: "Tüm paketler"den sonraki sütunlar; adı Paketler sayfasının aynı sıradaki satırından (yoksa başlıktan)
    const psay = sayfaBul(sayfalar, 'paket');
    let pBas = 0; if (psay) { let en = -1; psay.rows.slice(0, 10).forEach((rw, i) => { const n = (rw || []).map(sade).filter(h => GX.paket.some(([k, b]) => sade(b) === h)).length; if (n > en) { en = n; pBas = i; } }); }
    // paket işaret sütunları: "Tüm paketler"den sonraki sütunlar; adı Paketler sayfasının aynı sıradaki satırından (yoksa başlıktan)
    const isaretliSatirlar = (sayfa, kolonlar, ekKolon = []) => {
      const rows = sayfa ? sayfa.rows : []; let bas = 0; { let en = -1; rows.slice(0, 10).forEach((rw, i) => { const n = (rw || []).map(sade).filter(h => kolonlar.some(([k, b]) => sade(b) === h)).length; if (n > en) { en = n; bas = i; } }); }
      const baslik = (rows[bas] || []).map(x => String(x ?? '')); const tumIdx = baslik.findIndex(x => sade(x) === sade('Tüm paketler'));
      const slotAd = i => metinV(psay && psay.rows[pBas + 1 + i] ? psay.rows[pBas + 1 + i][0] : '') || metinV(baslik[tumIdx + 1 + i]);
      const l = sayfaSatirlari(sayfa, [...kolonlar, ...ekKolon]);
      l.forEach(r => { const ham = rows[r.no - 1] || []; r.paketIsaret = tumIdx < 0 ? [] : Array.from({ length: Math.max(PAKET_SUTUN, baslik.length - tumIdx - 1) }, (_, i) => i).filter(i => isaretli(ham[tumIdx + 1 + i])).map(slotAd).filter(Boolean); });
      return l;
    };
    const isaretPaketleri = (r, H) => { const pIds = []; if (!isaretli(r.v('tum'))) r.paketIsaret.forEach(pa => { const p = pkBul(pa); if (!p) H.push(`işaretli paket bulunamadı: “${pa}”`); else if (!pIds.includes(p.id)) pIds.push(p.id); }); return pIds; };
    const hs = sayfaBul(sayfalar, 'hizmet');
    const hizSatir = isaretliSatirlar(hs, GX.hizmet, [['paketler', 'Paketler']]);
    hizSatir.forEach(r => {
      const H = []; const k = kalemCoz(r.v('kalem')) || (metinV(r.v('ad')) ? KALEM.find(z => z[0] === 'diger') : null);
      if (!k) { A.hatalar.push(`Hizmetler ${r.no}. satır: hizmet boş`); return; }
      if (k[2] === 'otel') { A.hatalar.push(`Hizmetler ${r.no}. satır: otel bilgisi “Oteller” sayfasına yazılmalı`); return; }
      const yontem = metinV(r.v('yontem')) ? yontemCoz(r.v('yontem')) : k[2]; if (!yontem || yontem === 'otel') H.push(`hesaplama tanınamadı: “${metinV(r.v('yontem'))}”`);
      const pIds = isaretPaketleri(r, H);
      metinV(r.v('paketler')).split(/[,;]/).map(adDuzelt).filter(Boolean).forEach(pa => { if (/^(tum|tumu|hepsi|tum paketler)$/.test(sade(pa))) return; const p = pkBul(pa); if (!p) H.push(`paket bulunamadı: “${pa}”`); else if (!pIds.includes(p.id)) pIds.push(p.id); }); // eski biçim: virgüllü "Paketler" sütunu
      const pb = metinV(r.v('pb')) ? pbCoz(r.v('pb')) : (['otel', 'yemek'].includes(k[2]) ? 'SAR' : 'USD'); if (!pb) H.push('para birimi tanınamadı');
      const adet = sayiV(r.v('adet'), 'adet', H), gun = sayiV(r.v('gun'), 'gün', H), fiyat = sayiV(r.v('fiyat'), 'tahmini fiyat', H), gercekFiyat = sayiV(r.v('gercekFiyat'), 'gerçekleşen fiyat', H);
      const cf = sayiV(r.v('cocukFiyat'), 'çocuk birim fiyatı', H), bf = sayiV(r.v('bebekFiyat'), 'bebek birim fiyatı', H);
      if ((cf !== null || bf !== null) && !['kisi', 'yemek'].includes(yontem)) H.push('çocuk/bebek fiyatı yalnız “Kişi başı” veya “Kişi × yemek günü” hesaplamasında kullanılır');
      if (H.length) { A.hatalar.push(...H.map(h => `Hizmetler ${r.no}. satır: ${h}`)); return; }
      const ad = metinV(r.v('ad')) || k[1]; const firma = metinV(r.v('firma'));
      const anahtar = [k[0], sade(ad), sade(firma), [...pIds].sort().join(',')].join('|');
      if (hizPlan.some(x => x.anahtar === anahtar)) { A.hatalar.push(`Hizmetler ${r.no}. satır: aynı hizmet iki kez yazılmış (${ad})`); return; }
      const eski = mevcutM.find(m => m.yontem !== 'otel' && m.kalem === k[0] && sade(m.ad) === sade(ad) && JSON.stringify([...(m.paketler || [])].sort()) === JSON.stringify([...pIds].sort()));
      const yeni = { kalem: k[0], ad, firma, paketler: pIds, yontem, adet, gun, fiyat, gercekFiyat, pb, sehir: k[3] || (yontem === 'yemek' ? 'mekke' : ''), aciklama: metinV(r.v('aciklama')), tipFiyat: cf !== null || bf !== null ? { cocuk: cf, bebek: bf } : null };
      const fark = [];
      if (eski && yeni.tipFiyat) ['cocuk', 'bebek'].forEach(f => { if (yeni.tipFiyat[f] !== null && (!eski.tipFiyat || !girildi(eski.tipFiyat[f]) || num(eski.tipFiyat[f]) !== yeni.tipFiyat[f])) fark.push(f === 'cocuk' ? 'çocuk fiyatı' : 'bebek fiyatı'); });
      if (eski) { ['adet', 'gun', 'fiyat', 'gercekFiyat'].forEach(f => { if (yeni[f] !== null && (!girildi(eski[f]) || num(eski[f]) !== yeni[f])) fark.push(`${f === 'fiyat' ? 'tahmini fiyat' : f === 'gercekFiyat' ? 'gerçekleşen fiyat' : f} ${girildi(eski[f]) ? num(eski[f]) : 'boş'} → ${yeni[f]}`); });
        if (eski.yontem !== yontem) fark.push('hesaplama yöntemi'); if (eski.pb !== pb) fark.push(`para birimi ${PB_AD[eski.pb]} → ${PB_AD[pb]}`); if (sade(firma) && sade((firmaBul(eski.firmaId) || {}).ad) !== sade(firma)) fark.push('firma değişiyor'); }
      const x = { tur: 'hizmet', no: r.no, anahtar, yeni, eski, fark, durum: !eski ? 'yeni' : fark.length ? 'degisir' : 'ayni', notlar: fiyat === null && gercekFiyat === null ? ['fiyat boş (eksik görünecek)'] : [] };
      if (x.durum === 'degisir') A.degisiklikVar = true;
      hizPlan.push(x);
    });
    A.hizmet = hizPlan;
    // 5) Gün Gün Program: tarih + saat + başlık aynıysa aynı satır
    const mevcutPr = db.programlar.filter(x => x.grupId === g.id && aktif(x));
    const prPlan = [];
    isaretliSatirlar(sayfaBul(sayfalar, 'program'), GX.program).forEach(r => {
      const H = []; const tarih = tarihOku(r.v('tarih')); if (!tarih) H.push(tarih === null ? 'tarih okunamadı (GG.AA.YYYY)' : 'tarih boş');
      const saat = saatOku(r.v('saat')); if (saat === null) H.push('saat okunamadı (SS:DD)');
      const baslik = metinV(r.v('baslik')); if (!baslik) H.push('program başlığı boş');
      const pIds = isaretPaketleri(r, H);
      if (H.length) { A.hatalar.push(...H.map(h => `Gün Gün Program ${r.no}. satır: ${h}`)); return; }
      const anahtar = [tarih, saat || '', sade(baslik)].join('|');
      if (prPlan.some(x => x.anahtar === anahtar)) { A.hatalar.push(`Gün Gün Program ${r.no}. satır: aynı satır iki kez yazılmış (${baslik})`); return; }
      const yeni = { tarih, saat: saat || '', baslik, yer: metinV(r.v('yer')), konum: metinV(r.v('konum')), aciklama: metinV(r.v('aciklama')), paketler: pIds };
      const eski = mevcutPr.find(x => [x.tarih, x.saat || '', sade(x.baslik)].join('|') === anahtar);
      const fark = [];
      if (eski) { ['yer', 'konum', 'aciklama'].forEach(f => { if (yeni[f] && yeni[f] !== (eski[f] || '')) fark.push(f); }); if (JSON.stringify([...yeni.paketler].sort()) !== JSON.stringify([...(eski.paketler || [])].sort())) fark.push('paketler'); }
      const x = { no: r.no, anahtar, yeni, eski, fark, durum: !eski ? 'yeni' : fark.length ? 'degisir' : 'ayni' };
      if (x.durum === 'degisir') A.degisiklikVar = true;
      prPlan.push(x);
    });
    A.program = prPlan;
  } finally { db.paketler = asil; db.host.oteller = gOtel; }
  if (!A.paket.length && !mevcutPk.length) A.hatalar.push('Grupta paket yok ve “Paketler” sayfası boş');
  return A;
}

/* ---------- pencere ---------- */
ACT.grupExcelAc = () => {
  const g = grupBul(ST.grupId); if (!g) throw new Error('Önce grup seçin');
  if (!Yetki.var('maliyet_giris')) throw new Error('Grup Excel’i için paket ve maliyet girişi yetkisi gerekir');
  const p = pencere('Grup Excel’ini yükle – ' + grupAd(g), `<div data-gx>
    <div class="not" style="margin-bottom:10px">Tek dosya: <b>Paketler</b>, <b>Yolcular</b>, <b>Oteller</b> ve <b>Hizmetler</b> sayfaları. Dosyanız yoksa önce “Grup Excel’ini indir” ile hazır şablonu alın (grubun mevcut bilgileri içinde gelir).</div>
    ${alan('Excel dosyası (.xlsx)', '<input type="file" data-gxdosya accept=".xlsx,.xlsm">', 'gen')}</div>`, { butonlar: '<button class="btn ik" data-act="grupExcelIndir">Grup Excel’ini indir</button><button class="btn ik" data-kapat>Kapat</button>' });
  $('[data-gxdosya]', p).addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return; p._dosyaAd = f.name;
    try { const sayfalar = (await readAnyFile(f)).filter(s => s.rows && s.rows.length); p._sayfalar = sayfalar; p._A = grupExcelAnaliz(g, sayfalar); grupExcelCiz(p, g); }
    catch (er) { pMesaj(p, [er.message === 'XLSDEGIL' ? XLS_MSG : 'Dosya okunamadı: ' + er.message]); }
  });
};
function grupExcelCiz(p, g) {
  const A = p._A; const el = $('[data-gx]', p);
  const say = (l, d) => l.filter(x => x.durum === d).length;
  const W = A.yolcuW; const ys = W ? W.satirlar : [];
  const yS = d => ys.filter(s => s.durum === d).length;
  const satir = (b, l) => [b, say(l, 'yeni'), say(l, 'degisir'), say(l, 'ayni')];
  const yolcuSatiri = ['Yolcular', yS('yeni'), yS('onay'), yS('ayni'), [yS('guncelle') ? yS('guncelle') + ' yolcunun boş alanı doldurulacak' : '', yS('hata') ? yS('hata') + ' hatalı satır alınmaz' : '', yS('mukerrer') ? yS('mukerrer') + ' mükerrer satır alınmaz' : '', yS('yok') ? yS('yok') + ' kişi ana yönetimde yok' : ''].filter(Boolean).join(' · ')];
  const ozet = A.basit ? tablo([{ b: '' }, { b: 'Yeni', n: 1 }, { b: 'Değişecek (onayla)', n: 1 }, { b: 'Aynı', n: 1 }, { b: 'Not' }], [yolcuSatiri,
    ...(A.hazir ? [['Hazır paketten eklenecek paket', A.paket.filter(x => x.durum === 'yeni').length, '', '', A.hazir.join(', ') + ' · oteller ve ' + A.hizmet.filter(x => x.durum === 'yeni').length + ' hizmet kalemi hazır paketten']] : []),
    ['Muafiyet', A.basit.muafKalem, '', A.basit.muafToplam - A.basit.muaf, A.basit.muaf ? `${A.basit.muaf} yolcunun maliyetinden düşülecek` : ''],
    ['Yolcuya özel uçuş', A.basit.ucus, '', A.basit.ucusToplam - A.basit.ucus, A.basit.ucusToplam ? 'paketteki uçuştan farklı; misafir kendi uçuşunu görür' : 'herkes paketin uçuşuyla']], { id: 'gxOzet' }) : tablo([{ b: 'Sayfa' }, { b: 'Yeni', n: 1 }, { b: 'Değişecek (onayla)', n: 1 }, { b: 'Aynı', n: 1 }, { b: 'Not' }], [
    [...satir('Paketler', A.paket), A.otelYeni.length ? `${A.otelYeni.length} yeni otel ${Store.anaSistem.otellerFinansta ? 'finansın otel listesine' : 'ana yönetime'} eklenecek` : ''],
    yolcuSatiri,
    [...satir('Oteller (maliyet kalemi)', A.otel), A.otel.reduce((n, x) => n + x.o.odalar.length, 0) + ' oda satırı'],
    [...satir('Hizmetler (maliyet kalemi)', A.hizmet), ''],
    [...satir('Gün gün program', A.program), A.program.filter(x => x.yeni.paketler.length).length ? A.program.filter(x => x.yeni.paketler.length).length + ' satır pakete özel' : ''],
    ...(A.sirket ? [['Grup bilgileri', A.sirket.eski ? 0 : 1, A.sirket.eski ? 1 : 0, 0, `Şirket: ${A.sirket.eski ? sirketAdi(A.sirket.eski) + ' → ' : ''}${sirketAdi(A.sirket.yeni)}`]] : [])
  ], { id: 'gxOzet' });
  const ayrinti = [];
  A.paket.filter(x => x.durum !== 'ayni').forEach(x => ayrinti.push(`Paket “${x.yeni.ad}”: ${x.durum === 'yeni' ? 'yeni' : 'değişecek: ' + x.fark.join(', ')}`));
  A.otel.filter(x => x.durum !== 'ayni' || x.notlar.length).forEach(x => ayrinti.push(`${x.ad}: ${x.durum === 'yeni' ? 'yeni kalem' : x.durum === 'degisir' ? 'değişecek: ' + x.fark.join(', ') : 'aynı'}${x.notlar.length ? ' · ' + x.notlar.join(' · ') : ''}`));
  A.hizmet.filter(x => x.durum !== 'ayni' || x.notlar.length).forEach(x => ayrinti.push(`${x.yeni.ad}: ${x.durum === 'yeni' ? 'yeni kalem' : x.durum === 'degisir' ? 'değişecek: ' + x.fark.join(', ') : 'aynı'}${x.notlar.length ? ' · ' + x.notlar.join(' · ') : ''}`));
  A.program.filter(x => x.durum === 'degisir').forEach(x => ayrinti.push(`Program ${fdate(x.yeni.tarih)} ${x.yeni.saat} “${x.yeni.baslik}”: değişecek: ${x.fark.join(', ')}`));
  ys.filter(s => ['hata', 'onay', 'yok'].includes(s.durum)).slice(0, 60).forEach(s => ayrinti.push(`Yolcular ${s.satirNo}. satır ${s.etiket}: ${s.durum === 'hata' ? s.hatalar.join('; ') : s.durum === 'yok' ? 'ana yönetimde yok' : 'değişecek: ' + s.degisiklik.join('; ')}`));
  el.innerHTML = `<h3 style="margin-top:0">Önizleme</h3>${uyariKutusu(A.hatalar.slice(0, 40), 'hata')}${uyariKutusu(A.uyarilar)}${A.hatalar.length > 40 ? `<div class="not">… ve ${A.hatalar.length - 40} hata daha</div>` : ''}${ozet}
    ${ayrinti.length ? `<details ${ayrinti.length < 15 ? 'open' : ''}><summary class="not" style="cursor:pointer">Ayrıntılar (${ayrinti.length})</summary><ul style="font-size:13px;margin:6px 0 10px 18px;padding:0">${ayrinti.map(t => `<li>${esc(t)}</li>`).join('')}</ul></details>` : ''}
    ${A.degisiklikVar ? `<label style="display:flex;gap:8px;align-items:center;margin:10px 0"><input type="checkbox" data-gxdegis> Mevcut kayıtlardaki değişiklikleri de uygula (işaretlenmezse yalnız yeni kayıtlar eklenir ve boş alanlar doldurulur)</label>` : ''}
    <div class="not" style="margin:6px 0 10px">Hatalı satırlar alınmaz. Excel’de olmayan mevcut kayıtlar silinmez.</div>
    <div class="not" style="margin:6px 0 10px">Aktarım tek seferde yapılır; hata olursa hiçbir finans kaydı yazılmaz. Sonradan “Aktarım geçmişi”nden geri alınabilir.</div>
    <div class="arac">${Yetki.var('toplu_aktarim') ? '<button class="btn" data-gxuygula>Yönetici onayıyla aktar</button>' : '<span class="not">Aktarım için yönetici onayı gerekir; bu önizlemeyi yöneticiye iletin.</span>'}</div>`;
  if ($('[data-gxuygula]', el)) $('[data-gxuygula]', el).onclick = () => {
    const degis = !!($('[data-gxdegis]', el) || {}).checked;
    onayla(A.hazir && !A.basit ? 'Hazır paketleri ekle' : A.basit ? 'Yolcu Excel’ini uygula' : 'Grup Excel’ini uygula', `${A.hazir && !A.basit ? 'Seçilen paketler, oteller ve maliyetler' : A.basit ? 'Yolcular, muafiyetler ve uçuşlar' : 'Paketler, yolcular, otel ve hizmet maliyetleri'} ${grupAd(g)} grubuna işlenecek${degis ? ' (mevcut kayıtlardaki değişiklikler dahil)' : ''}. Onaylıyor musunuz?`, () => {
      grupExcelUygula(g, A, degis, p._dosyaAd).then(r => { p.remove(); ST.bolum = A.basit ? 'yolcu' : A.hazir ? 'paket' : 'ozet'; ciz(); bildir(r); }).catch(er => pMesaj(p, [er.message]));
    }, { dugme: 'Uygula' });
  };
}

/* ---------- uygulama (tek seferde) ----------
   1) Ana sisteme yeni kişiler eklenir (silme yok; hata olursa finansa hiçbir şey yazılmaz, tekrar yüklemede eşleşir).
   2) Bütün finans değişiklikleri bellekte yapılır ve TEK kayıtla sunucuya gönderilir; herhangi bir adımda hata
      olursa bellek eski hâline döner (yarım kayıt kalmaz). 3) Aktarım geçmişine önceki hâlle birlikte yazılır. */
async function grupExcelUygula(g, A, degis, dosyaAd) {
  Yetki.iste('toplu_aktarim'); Yetki.iste('maliyet_giris');
  if (A.hatalar.length && !A.paket.length && !A.yolcuW && !A.otel.length && !A.hizmet.length && !A.program.length) throw new Error('Aktarılacak geçerli satır yok');
  if (A.basit) Yetki.iste('maliyet_giris');
  const db = DB(); const ozet = { paket: 0, yolcu: 0, otel: 0, hizmet: 0, program: 0 };
  const W = A.yolcuW;
  const secilen = W ? W.satirlar.filter(s => ['yeni', 'guncelle'].includes(s.durum) || (s.durum === 'onay' && degis)) : [];
  // 1) ana sistem
  const finOtel = !!Store.anaSistem.otellerFinansta; const otelHarita = {};
  if (!finOtel && A.otelYeni.length) { for (const o of A.otelYeni) { const x = await Store.anaSistem.otelEkle({ ad: o.ad, sehir: o.sehir, ...(A.otelBilgi[sade(o.ad)] || {}) }); otelHarita[o.id] = x.id; } await Store.anaSistemYenile(); }
  const eklenen = secilen.length ? await yeniYolculariEkle(g, secilen) : [];
  // 2) finans (bellekte)
  anaSistemleEsitle(true);
  const once = Store.kopya();
  try {
    if (finOtel) A.otelYeni.forEach(o => { const x = finansOtelEkle(Store, { ad: o.ad, sehir: o.sehir, ...(A.otelBilgi[sade(o.ad)] || {}) }, true); otelHarita[o.id] = x.id; });
    Object.entries(A.otelBilgi).forEach(([ad, b]) => { const o = db.ekOteller.find(x => aktif(x) && sade(x.ad) === ad); if (o) OTEL_BILGI.forEach(f => { if (b[f] && (!o[f] || degis)) o[f] = b[f]; }); });
    const otelId = id => otelHarita[id] || id;
    if (A.sirket && (degis || !A.sirket.eski)) grupSirketAyarla(Store, g.id, A.sirket.yeni, true);
    const sid = (grupBul(g.id) || g).sirketId || (A.sirket ? A.sirket.yeni : '');
    // Paketler
    const pkHarita = {};
    A.paket.forEach(x => {
      const y = { ...x.yeni, mekkeOtelId: otelId(x.yeni.mekkeOtelId), medineOtelId: otelId(x.yeni.medineOtelId) };
      if (x.durum === 'yeni') { const p = { id: 'paket-' + uid(), grupId: g.id, sirketId: sid, durum: 'aktif', ...y }; if (p.sure === null) delete p.sure; db.paketler.push(p); pkHarita[x.geciciId] = p.id; ozet.paket++; }
      else if (x.durum === 'degisir') { const p = x.eski; const bos = f => !p[f];
        Object.entries(y).forEach(([f, v]) => {
          if (f === 'yemekGun') { p.yemekGun = p.yemekGun || {}; ['mekke', 'medine'].forEach(sh => { if (v[sh] !== null && (degis || !girildi(p.yemekGun[sh]))) p.yemekGun[sh] = v[sh]; }); }
          else if (f === 'satis') { p.satis = p.satis || {}; ['yetiskin', 'cocuk', 'bebek'].forEach(k => { if (v[k] !== null && (degis || !girildi(p.satis[k]))) p.satis[k] = v[k]; }); }
          else if (f === 'satisPb') { if (degis || !p.satisPb) p.satisPb = v; }
          else if (f === 'sure') { if (v !== null && (degis || !girildi(p.sure))) p.sure = v; }
          else if (v && (degis || bos(f))) p[f] = v; });
        ozet.paket++; }
    });
    const pid = id => pkHarita[id] || id;
    // Yolcular
    if (W && secilen.length) { W.satirlar.forEach(s => { if (s.F && s.F.paketId) s.F.paketId = pid(s.F.paketId); }); await yolcuSatirlariniUygula(W, secilen, { kaydetme: true, eklenen }); ozet.yolcu = secilen.length; }
    // satış bedeli boş olan yolculara paket bedeli (paket bedeli bu dosyada değiştiyse de yalnız boşlar dolar)
    if (A.paketSonra) A.paketSonra(db);   // hazır paket: oda tipine göre satış bedelleri
    db.katilim.filter(k => k.grupId === g.id && aktif(k) && k.paketId).forEach(paketSatisUygula);
    // Otel ve hizmet maliyetleri
    const kur = Kur.goruntu(); const kurTarihi = (Kur.son() || {}).tarih || bugun();
    A.otel.forEach(x => {
      if (x.durum === 'ayni') return;
      const o = x.o; const pId = pid(o.paket.id); const firmaId = o.firma ? firmaBulVeyaEkle(db, o.firma).id : '';
      const yeniOdalar = o.odalar.map(r => ({ id: 'oda-' + uid(), paketId: pId, oda: r.oda, kap: r.kap, adet: r.adet, ...(r.hesaplandi ? { otomatik: true } : {}), gecelik: r.gecelik, gercekGecelik: r.gercekGecelik, durum: 'aktif' }));
      if (x.durum === 'yeni') {
        db.maliyetler.push({ id: 'mal-' + uid(), grupId: g.id, sirketId: sid, kalem: x.kalem, ad: x.ad, firmaId, otelId: otelId(o.otelId), sehir: o.sehir, yontem: 'otel', paketler: [pId], odalar: yeniOdalar, ilaveGecelik: o.ilave, gercekIlaveGecelik: o.gercekIlave, fiyat: null, gercekFiyat: null, pb: o.pb, kur, kurTarihi, aciklama: 'Organizasyon Excel’inden', durum: 'aktif' });
        hizmetHatirla(db, x.ad, x.kalem); ozet.otel++;
      } else {
        const m = x.eski; m.odalar = m.odalar || [];
        o.odalar.forEach(r => { const e = m.odalar.find(z => aktif(z) && z.oda === r.oda && (z.paketId || pId) === pId && (r.oda !== 'ozel' || num(z.kap) === num(r.kap)));
          if (!e) m.odalar.push({ id: 'oda-' + uid(), paketId: pId, oda: r.oda, kap: r.kap, adet: r.adet, ...(r.hesaplandi ? { otomatik: true } : {}), gecelik: r.gecelik, gercekGecelik: r.gercekGecelik, durum: 'aktif' });
          else { if (!r.hesaplandi && (degis || !girildi(e.adet))) e.adet = r.adet; ['gecelik', 'gercekGecelik'].forEach(f => { if (r[f] !== null && (degis || !girildi(e[f]))) e[f] = r[f]; }); } });
        if (o.ilave !== null && (degis || !girildi(m.ilaveGecelik))) m.ilaveGecelik = o.ilave; if (o.gercekIlave !== null && (degis || !girildi(m.gercekIlaveGecelik))) m.gercekIlaveGecelik = o.gercekIlave;
        if (degis) { if (firmaId) m.firmaId = firmaId; m.pb = o.pb; } else if (!m.firmaId && firmaId) m.firmaId = firmaId;
        ozet.otel++;
      }
    });
    A.hizmet.forEach(x => {
      if (x.durum === 'ayni') return;
      const y = x.yeni; const firmaId = y.firma ? firmaBulVeyaEkle(db, y.firma).id : '';
      if (x.durum === 'yeni') {
        db.maliyetler.push({ id: 'mal-' + uid(), grupId: g.id, sirketId: sid, kalem: y.kalem, ad: y.ad, firmaId, otelId: '', sehir: y.sehir, yontem: y.yontem, paketler: y.paketler.map(pid), odalar: [], adet: y.adet, gun: y.gun, fiyat: y.fiyat, gercekFiyat: y.gercekFiyat, tipFiyat: y.tipFiyat, pb: y.pb, kur, kurTarihi, aciklama: y.aciklama || 'Organizasyon Excel’inden', durum: 'aktif' });
        hizmetHatirla(db, y.ad, y.kalem); ozet.hizmet++;
      } else {
        const m = x.eski;
        ['adet', 'gun', 'fiyat', 'gercekFiyat'].forEach(f => { if (y[f] !== null && (degis || !girildi(m[f]))) m[f] = y[f]; });
        if (y.tipFiyat) { m.tipFiyat = m.tipFiyat || {}; ['cocuk', 'bebek'].forEach(f => { if (y.tipFiyat[f] !== null && (degis || !girildi(m.tipFiyat[f]))) m.tipFiyat[f] = y.tipFiyat[f]; }); }
        if (degis) { m.yontem = y.yontem; m.pb = y.pb; if (m.pb !== y.pb) m.kur = kur; if (firmaId) m.firmaId = firmaId; } else if (!m.firmaId && firmaId) m.firmaId = firmaId;
        if (y.aciklama && !m.aciklama) m.aciklama = y.aciklama;
        ozet.hizmet++;
      }
    });
    // Gün gün program
    A.program.forEach(x => {
      if (x.durum === 'ayni') return;
      const y = { ...x.yeni, paketler: x.yeni.paketler.map(pid) };
      if (x.durum === 'yeni') { db.programlar.push({ id: 'prg-' + uid(), grupId: g.id, durum: 'aktif', ...y }); ozet.program++; }
      else { const e = x.eski; ['yer', 'konum', 'aciklama'].forEach(f => { if (y[f] && (degis || !e[f])) e[f] = y[f]; }); if (degis || !(e.paketler || []).length) e.paketler = y.paketler; ozet.program++; }
    });
    const ekSay = A.sonra ? A.sonra(db, degis) : 0;   // basit yolcu Excel’i: muafiyet ve yolcuya özel uçuş (aynı kayıtta)
    const metin = A.basit ? `${ozet.paket ? ozet.paket + ' hazır paket, ' : ''}${ozet.yolcu} yolcu${ekSay ? `, ${ekSay} muafiyet/uçuş bilgisi` : ''}` : `${ozet.paket} paket, ${ozet.yolcu} yolcu, ${ozet.otel} otel kalemi, ${ozet.hizmet} hizmet kalemi, ${ozet.program} program satırı`;
    const tur = A.hazir && !A.basit ? 'Hazır paketler' : A.basit ? 'Yolcu Excel’i' : 'Organizasyon Excel’i';
    aktarimKaydet(g, once, dosyaAd, tur + ': ' + metin, eklenen);
    Store.kaydet(tur + ': ' + metin);
    return `${tur} uygulandı: ${metin}${eklenen.length ? ` · ana yönetime ${eklenen.length} yeni kişi eklendi` : ''}`;
  } catch (e) { Store.geriAl(); Store.hostYenile(); throw e; }
}
