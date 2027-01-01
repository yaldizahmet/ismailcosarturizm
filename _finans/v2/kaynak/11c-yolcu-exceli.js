'use strict';
/* =====================================================================
   UMRE FİNANS – TEK VE BASİT YOLCU EXCEL'İ (günlük kullanım)
   Tek sayfa, 21 sütun. Paket, oteller, program ve maliyetler grupta hazırlandıktan sonra yolcular bu dosyayla yüklenir.
   Otel, otel/yemek/vize maliyeti, firma ve program Excel'e yazılmaz; hepsi paketten gelir.
   - Paket, oda tipi ve muaf hizmet açılır listeden seçilir. Muaf hizmet yalnız yolcunun paketinde varsa kabul edilir;
     aynı hizmet iki kez düşülmez. Üçten fazla muafiyet kişi kartından eklenir.
   - Uçuş sütunları paketin uçuşuyla kendiliğinden dolar (formül); yalnız farklı olan yolcu için değiştirilir.
     Paketten farklı uçuş yolcuya özel kaydedilir ve misafir uygulamasında o görünür.
   - Yolcu tipi doğum tarihinden bulunur (gidişte 2 yaş altı bebek, 12 yaş altı çocuk); ücretsiz yolcu / personel
     kişi kartından seçilir ve Excel yeniden yüklenince değişmez.
   - Yükleme, kapsamlı Organizasyon Excel’inin aynı önizleme / onay / tek seferde aktarım / geri alma yolunu kullanır.
   ===================================================================== */
const YX = [['ad', 'Ad'], ['soyad', 'Soyad'], ['tc', 'TC kimlik numarası'], ['pasaport', 'Pasaport numarası'], ['pasaportGecerlilik', 'Pasaport geçerlilik tarihi'],
  ['dogum', 'Doğum tarihi'], ['telefon', 'Telefon numarası'], ['paket', 'Paket'], ['oda', 'Oda tipi'], ['satis', 'Kişiye verilen satış fiyatı'],
  ['muaf1', 'Muaf hizmet 1'], ['muaf2', 'Muaf hizmet 2'], ['muaf3', 'Muaf hizmet 3'],
  ['GidisTarih', 'Gidiş uçuş tarihi'], ['GidisKalkis', 'Gidiş kalkış saati'], ['GidisInisTarih', 'Gidiş iniş tarihi'], ['GidisVaris', 'Gidiş iniş saati'],
  ['DonusTarih', 'Dönüş uçuş tarihi'], ['DonusKalkis', 'Dönüş kalkış saati'], ['DonusInisTarih', 'Dönüş iniş tarihi'], ['DonusVaris', 'Dönüş iniş saati']];
const YX_UCUS = ['GidisTarih', 'GidisKalkis', 'GidisInisTarih', 'GidisVaris', 'DonusTarih', 'DonusKalkis', 'DonusInisTarih', 'DonusVaris'];
const YX_TARIH = ['pasaportGecerlilik', 'dogum', 'GidisTarih', 'GidisInisTarih', 'DonusTarih', 'DonusInisTarih'];
const YX_AD = 'Yolcular';
/* Paketin uçuş değeri (iniş tarihi pakette yoksa uçuş tarihi) */
const paketUcus = (p, f) => { if (!p) return ''; const y = f.startsWith('Gidis') ? 'Gidis' : 'Donus', a = f.slice(y.length); return a === 'InisTarih' ? (p['ucus' + y + 'InisTarih'] || p['ucus' + y + 'Tarih'] || '') : (p['ucus' + y + a] || ''); };
const yolcuUcus = (k, f) => ((k && k.ucus) || {})[f] || paketUcus(paketBul(k && k.paketId), f);
/* Bir yolcunun paketinde geçerli hizmetler (otel hariç) */
const paketHizmetleri = (g, pid) => DB().maliyetler.filter(m => m.grupId === g.id && aktif(m) && m.yontem !== 'otel' && (!(m.paketler || []).length || m.paketler.includes(pid)));
const hizmetAdlari = g => [...new Set(DB().maliyetler.filter(m => m.grupId === g.id && aktif(m) && m.yontem !== 'otel').map(m => m.ad))];
function yasHesapla(dogum, tarih) { if (!dogum || !tarih) return null; let y = +tarih.slice(0, 4) - +dogum.slice(0, 4); if (tarih.slice(5) < dogum.slice(5)) y--; return y; }

/* ---------- şablon / dolu dosya ---------- */
function yolcuExcelKitabi(g, dolu) {
  const db = DB(); const bk = XW.book();
  const ps = db.paketler.filter(p => p.grupId === g.id && aktif(p));
  const S = bk.add(YX_AD, { cols: YX.map(([k, b]) => Math.max(12, Math.min(26, b.length + 2))), freeze: 2 });
  YX.forEach(([k, b], c) => XW.put(S, 1, c, b, 'hdr')); S.heights[1] = 32;
  const ks = dolu ? db.katilim.filter(k => k.grupId === g.id && aktif(k)) : [];
  const satisG = Yetki.var('satis_giris');
  const n = Math.max(ks.length + 50, 200);
  const cP = YX.findIndex(x => x[0] === 'paket');
  // Gizli liste sayfası: paketler + uçuşları, oda tipleri, hizmetler
  const L = bk.add('Listeler', { gizli: true, cols: [26, 12, 10, 12, 10, 12, 10, 12, 10, 4, 20, 4, 30] });
  ['Paket', ...YX_UCUS.map(f => YX.find(x => x[0] === f)[1])].forEach((b, c) => XW.put(L, 1, c, b, 'hdr'));
  const hazirAd = hazirPaketler().filter(h => !ps.some(p => sade(p.ad) === sade(h.ad))).map(h => h.ad);
  hazirAd.forEach((a, i) => XW.put(L, ps.length + i + 2, 0, a, 'tx'));
  ps.forEach((p, i) => { XW.put(L, i + 2, 0, p.ad, 'tx'); YX_UCUS.forEach((f, j) => { const v = paketUcus(p, f); if (YX_TARIH.includes(f)) XW.put(L, i + 2, j + 1, v ? XW.serial(v) : '', 'dat'); else XW.put(L, i + 2, j + 1, v, 'txt'); }); });
  const odalar = Object.values(ODA).filter(o => o.kap !== null || o.ilave || o.yok).map(o => o.ad);
  XW.put(L, 1, 10, 'Oda tipi', 'hdr'); odalar.forEach((v, i) => XW.put(L, i + 2, 10, v, 'tx'));
  const hiz = hizmetAdlari(g); XW.put(L, 1, 12, 'Hizmet', 'hdr'); hiz.forEach((v, i) => XW.put(L, i + 2, 12, v, 'tx'));
  const son = Math.max(2, ps.length + hazirAd.length + 1);
  for (let r = 0; r < n; r++) {
    const k = ks[r]; const y = k ? yolcuBul(k.yolcuId) : null; const p = k ? paketBul(k.paketId) : null;
    const muaf = k ? paketHizmetleri(g, k.paketId).filter(m => (k.hizmetDisi || {})[m.id]).map(m => m.ad) : [];
    const deg = { ad: y && y.ad, soyad: y && y.soyad, tc: y && y.tc, pasaport: y && y.pasaport, pasaportGecerlilik: y && y.pasaportGecerlilik, dogum: y && y.dogum, telefon: y ? telefon(y.telefon).goster : '',
      paket: p ? p.ad : '', oda: k ? odaAdi((k.mekke || {}).oda || (k.medine || {}).oda, (k.mekke || {}).kap) : '',
      satis: k && satisG && girildi(k.satis) && k.satisKaynak !== 'paket' ? num(k.satis) : '', muaf1: muaf[0] || '', muaf2: muaf[1] || '', muaf3: muaf[2] || '' };
    YX.forEach(([f], c) => {
      const R = r + 2;
      if (YX_UCUS.includes(f)) {   // paketin uçuşu (formül); yolcuya özel uçuş varsa değer yazılır
        const ozel = k && k.ucus && k.ucus[f];
        const j = YX_UCUS.indexOf(f) + 2; const formul = `IF($${colName(cP)}${R}="","",IFERROR(VLOOKUP($${colName(cP)}${R},Listeler!$A$2:$I$${son},${j},FALSE),""))`;
        const v = k ? yolcuUcus(k, f) : '';
        if (YX_TARIH.includes(f)) XW.put(S, R, c, ozel ? XW.serial(v) : XW.F(formul, v ? XW.serial(v) : ''), 'dat');
        else XW.put(S, R, c, ozel ? v : XW.F(formul, v || ''), 'txt');
        return;
      }
      const v = deg[f];
      if (YX_TARIH.includes(f)) XW.put(S, R, c, v ? XW.serial(v) : '', 'dat');
      else if (['tc', 'pasaport', 'telefon'].includes(f)) XW.put(S, R, c, v || '', 'txt');
      else if (v !== undefined && v !== null && v !== '') XW.put(S, R, c, typeof v === 'number' ? v : String(v), typeof v === 'number' ? 'num' : 'tx');
    });
  }
  const sec = (k, ref) => { const c = YX.findIndex(x => x[0] === k); XW.liste(S, `${colName(c)}2:${colName(c)}${n + 1}`, ref); };
  sec('paket', `Listeler!$A$2:$A$${son}`); sec('oda', `Listeler!$K$2:$K$${odalar.length + 1}`);
  ['muaf1', 'muaf2', 'muaf3'].forEach(k => sec(k, `Listeler!$M$2:$M$${Math.max(2, hiz.length + 1)}`));
  const a = bk.add('Açıklamalar', { cols: [28, 110] });
  [['Bu dosya', `${grupAd(g)} grubunun yolcu listesi. Doldurup Finans ve Maliyet › grup › “Yolcu Excel’ini yükle” ile yükleyin. Önce önizleme gösterilir; onaylayınca tek seferde aktarılır ve “Aktarım geçmişi”nden geri alınabilir.`],
   ['Paketten gelenler', 'Otel, konaklama tarihleri, program, yemek, vize ve diğer hizmet maliyetleri ile firmalar paketten gelir; buraya yazılmaz.'],
   ['Paket', 'Açılır listeden seçin: ' + (ps.map(p => p.ad).join(', ') || 'grupta henüz paket yok') + (hazirAd.length ? '. Hazır paketler de listededir (' + hazirAd.join(', ') + '); grupta olmayan hazır paket seçilirse yüklemede gruba eklenir: tarihler grubun gidiş tarihinden (ya da ilk yolcunun gidiş uçuşundan), oteller ve maliyetler hazır paketten gelir.' : '')],
   ['Oda tipi', 'Açılır listeden seçin (Mekke ve Medine için aynı oda tipi).'],
   ['Kişiye verilen satış fiyatı', 'Boşsa paketin satış bedeli yazılır. Para birimi paketin satış para birimidir.'],
   ['Muaf hizmet 1–3', 'Yolcunun almayacağı hizmet (ör. vizesi var → Vize). Yalnız yolcunun paketinde olan hizmet kabul edilir, aynı hizmet iki kez düşülmez. Daha fazlası kişi kartından eklenir. Muafiyet kişinin maliyetinden düşer; satış fiyatı değişmez.'],
   ['Uçuş', 'Paket seçilince paketin uçuşu kendiliğinden gelir. Yalnız farklı uçan yolcu için değiştirin; o yolcuya özel kaydedilir ve misafir uygulamasında görünür.'],
   ['Yolcu tipi', 'Doğum tarihinden bulunur: gidişte 2 yaşından küçük bebek, 12 yaşından küçük çocuk. Ücretsiz yolcu ve personel kişi kartından seçilir.'],
   ['Biçimler', 'Tarih GG.AA.YYYY, saat SS:DD. Telefon 05XX XXX XX XX (yabancı numara ülke koduyla, ör. +966 50 123 4567). TC 11 hane. Pasaport harf ve rakam.'],
   ['Yeniden yükleme', 'Aynı dosya tekrar yüklenirse mükerrer kayıt oluşmaz. Dolu bir bilgiyi değiştiren satırlar önizlemede gösterilir ve onaylanırsa uygulanır. Excel’de olmayan kayıtlar silinmez.']
  ].forEach(([x, y], i) => { XW.put(a, i + 1, 0, x, 'txB'); XW.put(a, i + 1, 1, y, 'tx'); });
  return XW.build(bk, 'Yolcu Excel');
}
ACT.yolcuExcelIndir = d => { const g = grupBul(ST.grupId); if (!g) throw new Error('Önce grup seçin'); const dolu = d.dolu === '1';
  indir(yolcuExcelKitabi(g, dolu), `Yolcu Excel ${g.kod || ''}${dolu ? '' : ' bos'}.xlsx`.replace(/\s+\./, '.')); };

/* ---------- okuma: basit sayfa → mevcut aktarım yolu ---------- */
function yolcuExcelAnaliz(g, sayfalar) {
  const sayfa = sayfalar.find(s => sade(s.name) === sade(YX_AD)) || sayfalar[0];
  const satirlar = sayfaSatirlari(sayfa, YX);
  const db = DB(); const ekHata = [], ek = [];
  const basliklar = SABLON.map(x => x[1]);
  const rows = [basliklar];
  // grupta olmayan ama hazır paketlerde olan paket adı → paket hazır paketten oluşturulur (ilk satırın uçuşu paketin uçuşu olur)
  const hazirSecim = {};
  const ucusOku = v => { const u = {}; YX_UCUS.forEach(f => { const ham = v(f); const t = YX_TARIH.includes(f) ? tarihOku(ham) : saatOku(ham); if (t) u[f] = t; }); return u; };
  satirlar.forEach(r => { const pAd = metinV(r.v('paket')); if (!pAd || db.paketler.some(x => x.grupId === g.id && aktif(x) && sade(x.ad) === sade(pAd))) return;
    const h = hazirBul(pAd); if (!h || hazirSecim[sade(pAd)]) return;
    const u = ucusOku(r.v);
    hazirSecim[sade(pAd)] = { h, ad: h.ad, gidis: u.GidisTarih || g.baslangic, mekkeOtel: h.mekkeOtel, medineOtel: h.medineOtel, ucus: u,
      sahte: { ad: h.ad, gidis: u.GidisTarih || g.baslangic, satisPb: h.satisPb, ...Object.fromEntries(YX_UCUS.map(f => { const y = f.startsWith('Gidis') ? 'Gidis' : 'Donus'; return ['ucus' + y + f.slice(y.length), u[f] || '']; })) } }; });
  Object.values(hazirSecim).forEach(x => { if (!x.gidis) ekHata.push(`“${x.ad}” hazır paketi için grubun gidiş tarihi yok (admin panelinden girin)`);
    ['mekke', 'medine'].forEach(sh => { if (num(x.h[sh + 'Gece']) && !x[sh + 'Otel']) ekHata.push(`“${x.ad}” hazır paketinde varsayılan ${SEHIR[sh]} oteli yok; paketi “Hazır paketten ekle” ile otel seçerek ekleyin`); }); });
  satirlar.forEach(r => {
    const v = k => r.v(k); const H = [];
    const d = yolcuSatiriDogrula({ ad: v('ad'), soyad: v('soyad'), telefon: v('telefon'), dogum: v('dogum'), tc: v('tc'), pasaport: v('pasaport'), pasaportGecerlilik: v('pasaportGecerlilik') });
    const pAd = metinV(v('paket')); const p = pAd ? db.paketler.find(x => x.grupId === g.id && aktif(x) && sade(x.ad) === sade(pAd)) : null;
    const es = d.hatalar.length ? null : yolcuEslesmeBul(g.id, d.y);
    const k = es ? db.katilim.find(x => x.yolcuId === es.id && x.grupId === g.id && aktif(x)) : null;
    const hz = !p && pAd ? hazirSecim[sade(pAd)] : null;
    const pk = p || (hz ? hz.sahte : null) || (k ? paketBul(k.paketId) : null);
    const pkHizmet = p || (!hz && pk) ? paketHizmetleri(g, pk.id).map(m => m.ad) : hz ? (hz.h.hizmetler || []).map(x => x.ad) : [];
    // muafiyet: yalnız paketteki hizmet, tekrar yok
    const muaf = [];
    ['muaf1', 'muaf2', 'muaf3'].forEach(f => { const ad = metinV(v(f)); if (!ad) return;
      if (!pk) { H.push(`“${ad}” muafiyeti için paket seçilmeli`); return; }
      const m = pkHizmet.find(x => sade(x) === sade(ad));
      if (!m) { H.push(`“${ad}” hizmeti ${pk.ad} paketinde yok; muaf tutulamaz`); return; }
      if (muaf.includes(sade(m))) { H.push(`“${ad}” iki kez yazılmış`); return; } muaf.push(sade(m)); });
    // uçuş: paketten farklı olanlar yolcuya özel
    const ucus = {};
    YX_UCUS.forEach(f => { const ham = v(f); const t = YX_TARIH.includes(f) ? tarihOku(ham) : saatOku(ham);
      if (t === null) { H.push(`${YX.find(x => x[0] === f)[1]} okunamadı (${YX_TARIH.includes(f) ? 'GG.AA.YYYY' : 'SS:DD'})`); return; }
      if (t && t !== paketUcus(pk, f)) ucus[f] = t; });
    const ad = adDuzelt(d.y.ad + ' ' + d.y.soyad) || `${r.no}. satır`;
    if (H.length) { ekHata.push(...H.map(h => `Yolcular ${r.no}. satır (${ad}): ${h} – satır alınmadı`)); return; }   // hatalı satır hiç alınmaz
    // yolcu tipi yalnız yeni yolcu için doğumdan (mevcut ücretsiz/personel değişmesin)
    const tip = k ? '' : (YOLCU_TIP[tipDogumdan(d.y.dogum, (pk && (pk.gidis || pk.ucusGidisTarih)) || g.baslangic || bugun())] || {}).ad;
    const oda = metinV(v('oda')); const sat = v('satis');
    const satir = { ad: v('ad'), soyad: v('soyad'), telefon: v('telefon'), dogum: v('dogum'), tc: v('tc'), pasaport: v('pasaport'), pasaportGecerlilik: v('pasaportGecerlilik'), paket: pAd, tip, mekkeOda: oda, medineOda: oda,
      satis: girildi(sat) && String(sat).trim() !== '' ? sat : '', satisPb: girildi(sat) && String(sat).trim() !== '' ? PB_AD[(pk && pk.satisPb) || 'USD'] : '' };
    rows.push(SABLON.map(([key]) => satir[key] ?? ''));
    const muafId = k && k.paketId ? paketHizmetleri(g, k.paketId).filter(m => muaf.includes(sade(m.ad))).map(m => m.id) : [];
    const yeniMuaf = k && !hz ? muaf.filter(a => !muafId.some(id => (k.hizmetDisi || {})[id] && sade((DB().maliyetler.find(m => m.id === id) || {}).ad) === a)).length : muaf.length;
    const ucusFarkli = JSON.stringify(ucus) !== JSON.stringify((k && k.ucus) || {}) && Object.keys(ucus).length > 0;
    ek.push({ y: d.y, muaf, ucus, yeniMuaf, ucusFarkli, hata: false });
  });
  const secim = Object.values(hazirSecim);
  const A = grupExcelAnaliz(g, [...(secim.length ? hazirSayfalari(secim) : []), { name: 'Yolcular', rows }]);
  if (secim.length) { A.hazir = secim.map(x => x.ad); A.paketSonra = hazirPaketSonra(g, secim); }
  A.hatalar = A.hatalar.filter(h => !/Paketler.*sayfası boş/.test(h)).concat(ekHata);
  A.basit = { muaf: ek.filter(e => e.yeniMuaf).length, muafKalem: ek.reduce((n, e) => n + e.yeniMuaf, 0), muafToplam: ek.filter(e => e.muaf.length).length, ucus: ek.filter(e => e.ucusFarkli).length, ucusToplam: ek.filter(e => Object.keys(e.ucus).length).length };
  // aktarımın içinde (aynı kayıt, aynı geri alma) çalışır
  A.sonra = (db2, degis) => { let n = 0;
    ek.filter(e => !e.hata).forEach(e => { const es = yolcuEslesmeBul(g.id, e.y); if (!es) return; const k = db2.katilim.find(x => x.yolcuId === es.id && x.grupId === g.id && aktif(x)); if (!k) return;
      if (e.muaf.length) { k.hizmetDisi = { ...(k.hizmetDisi || {}) }; paketHizmetleri(g, k.paketId).filter(m => e.muaf.includes(sade(m.ad))).forEach(m => { if (!k.hizmetDisi[m.id]) { k.hizmetDisi[m.id] = true; n++; } }); }
      if (Object.keys(e.ucus).length) { if (degis || !k.ucus || !Object.keys(k.ucus).length) { k.ucus = { ...e.ucus }; n++; } }
      else if (k.ucus && degis) { delete k.ucus; n++; } });
    return n; };
  return A;
}
ACT.yolcuExcelAc = () => {
  const g = grupBul(ST.grupId); if (!g) throw new Error('Önce grup seçin');
  if (!Yetki.var('maliyet_giris')) throw new Error('Yolcu Excel’i için paket ve maliyet girişi yetkisi gerekir');
  if (!DB().paketler.some(p => p.grupId === g.id && aktif(p)) && !hazirPaketler().length) throw new Error('Önce bu gruba paket tanımlayın (Paketler sekmesi) ya da hazır paket oluşturun; yolcular paketlere göre yüklenir');
  const p = pencere('Yolcu Excel’ini yükle – ' + grupAd(g), `<div data-gx>
    <div class="not" style="margin-bottom:10px">Tek sayfalık yolcu listesi. Dosyanız yoksa “Boş yolcu Excel’i” ile bu grubun paketleri hazır gelen şablonu indirin.</div>
    ${alan('Excel dosyası (.xlsx)', '<input type="file" data-gxdosya accept=".xlsx,.xlsm">', 'gen')}</div>`, { butonlar: '<button class="btn ik" data-act="yolcuExcelIndir" data-dolu="0">Boş yolcu Excel’i</button><button class="btn ik" data-kapat>Kapat</button>' });
  $('[data-gxdosya]', p).addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return; p._dosyaAd = f.name;
    try { const sayfalar = (await readAnyFile(f)).filter(s => s.rows && s.rows.length); p._A = yolcuExcelAnaliz(g, sayfalar); grupExcelCiz(p, g); }
    catch (er) { pMesaj(p, [er.message === 'XLSDEGIL' ? XLS_MSG : 'Dosya okunamadı: ' + er.message]); }
  });
};
