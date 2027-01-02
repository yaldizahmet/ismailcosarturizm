'use strict';
/* =====================================================================
   UMRE FİNANS V1.6 – EXCEL AKTARIMI
   Yolcu listesi (A–Z şablonu veya mevcut Excel dosyaları + sütun eşleştirme), tahsilat ve firma ödemesi yükleme.
   Kurallar: mevcut yolcuların kişisel bilgilerinin üzerine yazılmaz; eşleşen kayıtlar önizlemede gösterilir,
   dolu alanı değiştiren güncellemeler ancak işaretlenirse uygulanır; mükerrer kayıt oluşmaz.
   ===================================================================== */
const SABLON = [
  ['ad', 'Ad'], ['soyad', 'Soyad'], ['telefon', 'Telefon'], ['dogum', 'Doğum tarihi'], ['tc', 'TC kimlik numarası'], ['pasaport', 'Pasaport numarası'], ['pasaportGecerlilik', 'Pasaport geçerlilik tarihi'],
  ['uyruk', 'Uyruk'], ['paket', 'Paket adı'], ['tip', 'Yolcu tipi'], ['mekkeOtel', 'Mekke oteli'], ['mekkeGiris', 'Mekke giriş tarihi'], ['mekkeCikis', 'Mekke çıkış tarihi'], ['mekkeOda', 'Mekke oda tipi'], ['mekkeNo', 'Mekke oda numarası'],
  ['medineOtel', 'Medine oteli'], ['medineGiris', 'Medine giriş tarihi'], ['medineCikis', 'Medine çıkış tarihi'], ['medineOda', 'Medine oda tipi'], ['medineNo', 'Medine oda numarası'], ['mekkeYemek', 'Mekke yemek gün sayısı'], ['medineYemek', 'Medine yemek gün sayısı'],
  ['satis', 'Satış bedeli'], ['satisPb', 'Satış para birimi'], ['birlikte', 'Birlikte görüneceği kişi'], ['aciklama', 'Açıklama']
];
const AKTARIM_ALANLAR = {
  yolcu: [...SABLON, ['adSoyad', 'Ad soyad (tek sütun)']],
  tahsilat: [['adSoyad', 'Ad soyad'], ['tc', 'TC kimlik numarası'], ['pasaport', 'Pasaport numarası'], ['telefon', 'Telefon'], ['tarih', 'Tarih'], ['tur', 'İşlem (tahsilat/iade)'], ['tutar', 'Tutar'], ['pb', 'Para birimi'], ['hesap', 'Kasa / banka hesabı'], ['banka', 'Banka adı'], ['aciklama', 'Açıklama']],
  odeme: [['firma', 'Firma'], ['hizmet', 'Hizmet'], ['tarih', 'Tarih'], ['tutar', 'Tutar'], ['pb', 'Para birimi'], ['hesap', 'Kasa / banka hesabı'], ['gonderenBanka', 'Gönderen banka'], ['aliciBanka', 'Alıcı banka'], ['aliciAd', 'Alıcı hesap sahibi'], ['aliciIban', 'Alıcı IBAN'], ['aciklama', 'Açıklama']]
};
const ESANLAM = {
  ad: ['adi', 'isim', 'first name', 'name'], soyad: ['soyadi', 'soy isim', 'last name', 'surname'], adSoyad: ['ad soyad', 'adi soyadi', 'isim soyisim', 'yolcu', 'yolcu adi', 'musteri', 'ad soyadi'],
  telefon: ['tel', 'cep', 'cep telefonu', 'gsm', 'telefon no', 'phone', 'mobile'], dogum: ['dogum', 'dogum tarihi', 'birth date', 'd tarihi'], tc: ['tc', 'tc no', 'tc kimlik', 'tc kimlik no', 'tckn', 'kimlik no'],
  pasaport: ['pasaport', 'pasaport no', 'passport', 'passport no'], pasaportGecerlilik: ['pasaport gecerlilik', 'gecerlilik', 'gecerlilik tarihi', 'son gecerlilik', 'expiry'], uyruk: ['uyruk', 'nationality', 'ulke'],
  paket: ['paket', 'paket adi'], tip: ['yolcu tipi', 'tip', 'yolcu turu'], satis: ['satis', 'satis bedeli', 'ozel satis bedeli', 'satis fiyati', 'fiyat', 'ucret'], satisPb: ['satis para birimi', 'para birimi', 'doviz', 'pb'],
  birlikte: ['birlikte gorunecegi kisi', 'birlikte', 'refakat'], aciklama: ['aciklama', 'not', 'notlar'], tarih: ['tarih', 'islem tarihi', 'odeme tarihi', 'tahsilat tarihi'], tutar: ['tutar', 'miktar', 'odenen', 'tahsil edilen'],
  pb: ['para birimi', 'doviz', 'pb', 'kur'], hesap: ['hesap', 'kasa', 'kasa banka', 'kasa banka hesabi'], tur: ['islem', 'tur', 'islem turu'], banka: ['banka', 'banka adi'], firma: ['firma', 'tedarikci', 'firma adi'], hizmet: ['hizmet', 'hizmet adi', 'kalem'],
  gonderenBanka: ['gonderen banka'], aliciBanka: ['alici banka'], aliciAd: ['alici', 'alici hesap sahibi', 'hesap sahibi'], aliciIban: ['iban', 'alici iban', 'hesap no']
};
const pbCoz = v => { const s = sade(v); if (!s) return ''; if (['usd', 'dolar', '$'].includes(s) || s.includes('dolar')) return 'USD'; if (s === 'eur' || s.includes('euro') || s.includes('avro')) return 'EUR'; if (s === 'sar' || s.includes('riyal')) return 'SAR'; if (['tl', 'try', 'tr'].includes(s) || s.includes('lira')) return 'TRY'; return String(v).trim() === '$' ? 'USD' : String(v).trim() === '€' ? 'EUR' : String(v).trim() === '₺' ? 'TRY' : null; };
function tipCoz(v) { const s = sade(v); if (!s) return ''; if (s.startsWith('yetiskin') || s === 'adult' || s === 'buyuk') return 'yetiskin'; if (s.startsWith('cocuk') || s === 'child') return 'cocuk'; if (s.startsWith('bebek') || s === 'infant') return 'bebek'; if (s.includes('ucretsiz') || s === 'free') return 'ucretsiz'; if (s.startsWith('rehber')) return 'rehber'; if (s.startsWith('personel') || s.includes('gorevli')) return 'personel'; if (s.startsWith('diger')) return 'diger'; return null; }
function odaCoz(v) {
  const s = sade(v); if (!s) return { oda: '' };
  if (s.includes('ilave')) return { oda: 'ilave' }; if (s.includes('yataksiz')) return { oda: 'yataksiz' }; if (s.includes('konaklamasiz') || s.includes('konaklama yok')) return { oda: 'konaklamasiz' };
  const say = { tek: 1, single: 1, iki: 2, double: 2, cift: 2, uc: 3, triple: 3, dort: 4, quad: 4, bes: 5, alti: 6 };
  for (const [k, n] of Object.entries(say)) if (s === k || s.startsWith(k + ' ')) return { oda: ['tek', 'iki', 'uc', 'dort', 'bes', 'alti'][n - 1] };
  const m = s.match(/^(\d+)/); if (m) { const n = +m[1]; if (n >= 1 && n <= 6) return { oda: ['tek', 'iki', 'uc', 'dort', 'bes', 'alti'][n - 1] }; if (n > 6 && n < 30) return { oda: 'ozel', kap: n }; }
  return null;
}
/* Kişisel bilgilerin biçim kontrolü (Excel ve manuel girişte aynı kural) */
function yolcuSatiriDogrula(x) {
  const H = [], U = [];
  const y = { ad: adDuzelt(x.ad), soyad: adDuzelt(x.soyad), uyruk: adDuzelt(x.uyruk), birlikte: adDuzelt(x.birlikte) };
  if (!y.ad && !y.soyad) H.push('Ad soyad boş');
  const t = telefon(x.telefon); if (!t.ok) H.push('Telefon: ' + t.hata); y.telefon = t.ok ? t.goster : '';
  const yabanci = y.uyruk && !['tc', 'tr', 'turk', 'turkiye', 'turkish', 'turkiye cumhuriyeti'].includes(sade(y.uyruk));
  const tc = tcKimlik(x.tc); if (!tc.ok) H.push('TC: ' + tc.hata); else if (tc.uyari) U.push('TC: ' + tc.uyari); y.tc = tc.ok ? tc.deger : '';
  if (!y.tc && !yabanci && !x.pasaport) U.push('TC kimlik ve pasaport numarası yok');
  const p = pasaport(x.pasaport); if (!p.ok) H.push('Pasaport: ' + p.hata); else if (p.uyari) U.push(p.uyari); y.pasaport = p.ok ? p.deger : '';
  ['dogum', 'pasaportGecerlilik'].forEach(f => { const d = tarihOku(x[f]); if (d === null) H.push(`${f === 'dogum' ? 'Doğum tarihi' : 'Pasaport geçerlilik tarihi'} okunamadı (GG.AA.YYYY olmalı)`); y[f] = d || ''; });
  return { y, hatalar: H, uyarilar: U };
}
function yolcuEslesmeBul(grupId, y) {
  const ys = (DB().host.yolcular || []).filter(z => z.grupId === grupId);
  if (y.tc) { const e = ys.find(z => tcKimlik(z.tc).deger === y.tc); if (e) return { ...e, neden: 'aynı TC kimlik no' }; }
  if (y.pasaport) { const e = ys.find(z => pasaport(z.pasaport).deger === y.pasaport); if (e) return { ...e, neden: 'aynı pasaport no' }; }
  if (y.telefon) { const e = ys.find(z => sade(z.ad + ' ' + z.soyad) === sade(y.ad + ' ' + y.soyad) && telefon(z.telefon).wa === telefon(y.telefon).wa); if (e) return { ...e, neden: 'aynı ad soyad ve telefon' }; }
  if (y.dogum) { const l = ys.filter(z => sade(z.ad + ' ' + z.soyad) === sade(y.ad + ' ' + y.soyad) && z.dogum === y.dogum); if (l.length === 1) return { ...l[0], neden: 'aynı ad soyad ve doğum tarihi' }; }
  return null;
}

/* ---------- şablon ve liste dışa aktarma ---------- */
function sablonKitabi(g, satirlar) {
  const bk = XW.book(); const s = bk.add('Yolcular', { cols: SABLON.map(([k, b]) => Math.max(14, b.length + 2)), freeze: 2 });
  const metin = ['telefon', 'tc', 'pasaport', 'mekkeNo', 'medineNo'], tarih = ['dogum', 'pasaportGecerlilik', 'mekkeGiris', 'mekkeCikis', 'medineGiris', 'medineCikis'];
  SABLON.forEach(([k, b], c) => XW.put(s, 1, c, b, 'hdr')); s.heights[1] = 30;
  const n = Math.max(500, (satirlar || []).length + 50);
  for (let r = 2; r <= n + 1; r++) SABLON.forEach(([k], c) => { const v = satirlar && satirlar[r - 2] ? satirlar[r - 2][k] : undefined;
    if (tarih.includes(k)) XW.put(s, r, c, v ? XW.serial(v) : '', 'dat'); else if (metin.includes(k)) XW.put(s, r, c, v ?? '', 'txt'); else if (v !== undefined && v !== null && v !== '') XW.put(s, r, c, typeof v === 'number' ? v : String(v), typeof v === 'number' ? 'num' : 'tx'); });
  const a = bk.add('Açıklamalar', { cols: [34, 90] });
  const satir = [['Bu dosya', g ? `${grupAd(g)} grubu için yolcu aktarım şablonu` : 'Yolcu aktarım şablonu'], ['Zorunlu alan', 'Hiçbir alan zorunlu değildir. Eksik bilgiler sonradan tamamlanabilir.'],
    ['Telefon', 'Türkiye: 0533 198 07 81 (boşluklu, boşluksuz veya +90 ile yazılabilir). Yabancı: ülke koduyla +966 50 123 4567. Hücreler metin biçimindedir.'], ['TC kimlik numarası', '11 rakam, boşluksuz. Yabancı yolcular için boş bırakılabilir.'],
    ['Pasaport numarası', 'Harf ve rakam. Baştaki sıfırlar korunur. Hücreler metin biçimindedir.'], ['Tarihler', 'GG.AA.YYYY (ör. 10.01.2027)'],
    ['Paket adı', g ? DB().paketler.filter(p => p.grupId === g.id && aktif(p)).map(p => p.ad).join(' | ') || 'Grupta paket tanımlanmamış' : 'Gruptaki paket adıyla aynı yazılmalı'], ['Yolcu tipi', Object.values(YOLCU_TIP).map(t => t.ad).join(' | ')],
    ['Oda tipi', 'Tek, İki, Üç, Dört, Beş, Altı kişilik | 8 kişilik gibi özel kapasite | İlave yatak | Yataksız çocuk | Konaklamasız'], ['Otel ve tarihler', 'Paket seçildiğinde otel ve konaklama tarihleri paketten gelir. Excel’de farklı yazılmışsa önizlemede uyarı verilir.'],
    ['Yemek gün sayısı', 'Boş bırakılırsa paketteki yemek günü kullanılır.'], ['Satış para birimi', 'USD, EUR, SAR veya TL'], ['Mevcut yolcular', 'TC, pasaport veya ad soyad + telefon ile eşleşen yolcular yeniden kaydedilmez. Ana sistemdeki kişisel bilgileri değiştirilmez.']];
  satir.forEach(([x, y], i) => { XW.put(a, i + 1, 0, x, 'txB'); XW.put(a, i + 1, 1, y, 'tx'); });
  return XW.build(bk, 'Yolcu şablonu');
}
ACT.sablonIndir = () => { const g = grupBul(ST.grupId); indir(sablonKitabi(g), `Yolcu sablonu ${g ? g.kod || '' : ''}.xlsx`.replace(/\s+\./, '.')); };
ACT.yolcuListeXlsx = () => {
  Yetki.iste('excel_disa'); const g = grupBul(ST.grupId);
  const L = DB().katilim.filter(k => k.grupId === g.id && aktif(k)).map(k => { const y = yolcuBul(k.yolcuId), p = paketBul(k.paketId) || {}; const o = s => k[s] || {};
    const odaAd = x => !x.oda ? '' : x.oda === 'ozel' ? x.kap + ' kişilik' : (ODA[x.oda] || {}).ad || '';
    return { ad: y.ad, soyad: y.soyad, telefon: telefon(y.telefon).goster, dogum: y.dogum, tc: y.tc, pasaport: y.pasaport, pasaportGecerlilik: y.pasaportGecerlilik, uyruk: y.uyruk, paket: p.ad, tip: (YOLCU_TIP[k.tip] || {}).ad,
      mekkeOtel: (otelBul(p.mekkeOtelId) || {}).ad, mekkeGiris: p.mekkeGiris, mekkeCikis: p.mekkeCikis, mekkeOda: odaAd(o('mekke')), mekkeNo: o('mekke').no, medineOtel: (otelBul(p.medineOtelId) || {}).ad, medineGiris: p.medineGiris, medineCikis: p.medineCikis, medineOda: odaAd(o('medine')), medineNo: o('medine').no,
      mekkeYemek: p.id ? yemekGunu(k, p, 'mekke') : '', medineYemek: p.id ? yemekGunu(k, p, 'medine') : '', satis: girildi(k.satis) ? num(k.satis) : '', satisPb: PB_AD[k.satisPb || 'USD'], birlikte: y.birlikte, aciklama: k.not }; });
  indir(sablonKitabi(g, L), `Yolcu listesi ${g.kod || ''} ${bugun()}.xlsx`);
};

/* ---------- aktarım sihirbazı ---------- */
ACT.aktarimAc = d => {
  const tur = d.tur;
  if (tur === 'yolcu' && !ST.grupId) throw new Error('Önce grup seçin');
  if (tur === 'tahsilat') Yetki.iste('tahsilat_giris'); if (tur === 'odeme') Yetki.iste('firma_odeme');
  const W = { tur, grupId: ST.grupId, sayfalar: null, sayfa: 0, baslik: 0, eslesme: {}, satirlar: [] };
  const p = pencere({ yolcu: 'Excel’den yolcu yükle', tahsilat: 'Excel’den tahsilat yükle', odeme: 'Excel’den firma ödemesi yükle' }[tur], '<div data-iw></div>', { butonlar: '<button class="btn ik" data-kapat>Kapat</button>' });
  p._W = W; aktarimCiz(p);
};
function aktarimCiz(p) {
  const W = p._W; const el = $('[data-iw]', p);
  const grupSec = `<select data-iwgrup>${opt('', '— grup seçin —', W.grupId)}${gorunurGruplar().map(g => opt(g.id, grupAd(g), W.grupId)).join('')}</select>`;
  if (!W.sayfalar) {
    el.innerHTML = `<div class="ff">${W.tur !== 'yolcu' ? alan('Grup', grupSec) : ''}${alan('Excel veya CSV dosyası', '<input type="file" data-iwdosya accept=".xlsx,.xlsm,.csv,.txt,.xls,.htm,.html">', 'gen')}</div>
      <div class="not">Desteklenen: .xlsx, .csv (UTF-8 veya Türkçe Windows), Excel’in HTML biçimli .xls dosyaları. Eski ikili .xls dosyalarını Excel’de "Farklı Kaydet › Excel Çalışma Kitabı (.xlsx)" ile dönüştürün.</div>`;
    $('[data-iwdosya]', el).addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return; const g = $('[data-iwgrup]', el); if (g) W.grupId = g.value; W.dosyaAd = f.name;
      if (!W.grupId && W.tur !== 'odeme') { pMesaj(p, ['Önce grup seçin']); e.target.value = ''; return; }
      try { W.sayfalar = (await readAnyFile(f)).filter(s => s.rows && s.rows.length); if (!W.sayfalar.length) throw new Error('Dosyada veri bulunamadı'); W.sayfa = 0; basliktanEslestir(W); aktarimCiz(p); }
      catch (er) { pMesaj(p, [er.message === 'XLSDEGIL' ? XLS_MSG : 'Dosya okunamadı: ' + er.message]); }
    });
    return;
  }
  const rows = W.sayfalar[W.sayfa].rows; const bas = rows[W.baslik] || [];
  const alanlar = AKTARIM_ALANLAR[W.tur];
  analizEt(W);
  const say = st => W.satirlar.filter(s => s.durum === st).length;
  el.innerHTML = `<div class="ff">${W.sayfalar.length > 1 ? alan('Sayfa', `<select data-iwsayfa>${W.sayfalar.map((s, i) => opt(i, s.name, W.sayfa)).join('')}</select>`) : ''}${alan('Başlık satırı', `<select data-iwbaslik>${rows.slice(0, 15).map((r, i) => opt(i, (i + 1) + '. satır: ' + r.slice(0, 4).join(' | ').slice(0, 50), W.baslik)).join('')}</select>`)}</div>
    <h3>Sütun eşleştirme</h3><div class="ff">${alanlar.map(([k, b]) => alan(b, `<select data-iwesl="${k}">${opt('', '— yok —', W.eslesme[k] ?? '')}${bas.map((h, i) => opt(i, `${colName(i)}: ${h}`, W.eslesme[k] ?? '')).join('')}</select>`)).join('')}</div>
    <h3>Önizleme</h3><div class="not" data-iwozet style="margin-bottom:6px">${[['yeni', 'yeni'], ['guncelle', 'güncellenecek'], ['ayni', 'değişiklik yok'], ['onay', 'onay bekleyen'], ['mukerrer', 'mükerrer'], ['yok', 'ana sistemde yok'], ['hata', 'hatalı']].map(([k, t]) => `${t}: <b>${say(k)}</b>`).join(' · ')}</div>
    ${tablo([{ b: 'Satır' }, { b: 'Aktar' }, { b: 'Durum' }, { b: 'Kayıt' }, { b: 'Değişiklikler / notlar' }], W.satirlar.map((s, i) => [s.satirNo, ['hata', 'mukerrer', 'ayni', 'yok'].includes(s.durum) ? '' : `<input type="checkbox" data-iwal="${i}" ${s.al ? 'checked' : ''}>`, etk({ yeni: 'Yeni', guncelle: 'Güncelle', ayni: 'Değişiklik yok', onay: 'Onay gerekli', mukerrer: 'Mükerrer', yok: 'Ana sistemde yok', hata: 'Hata' }[s.durum], s.durum === 'hata' || s.durum === 'yok' ? 'hk' : s.durum === 'onay' || s.durum === 'mukerrer' ? 'uy' : 'ok'), esc(s.etiket), [...s.hatalar.map(x => `<span class="neg">${esc(x)}</span>`), ...s.degisiklik.map(esc), ...s.uyarilar.map(x => `<span class="not">${esc(x)}</span>`)].join('<br>')]), { bos: 'Veri satırı yok' })}
    <div class="arac"><button class="btn ik" data-iwtum>Onay gerekenlerin hepsini işaretle</button><button class="btn" data-iwaktar>Seçilenleri aktar</button></div>`;
  const yeniden = () => aktarimCiz(p);
  const ss = $('[data-iwsayfa]', el); if (ss) ss.onchange = () => { W.sayfa = +ss.value; W.baslik = 0; basliktanEslestir(W); yeniden(); };
  $('[data-iwbaslik]', el).onchange = e => { W.baslik = +e.target.value; basliktanEslestir(W, true); yeniden(); };
  $$('[data-iwesl]', el).forEach(s => s.onchange = () => { W.eslesme[s.dataset.iwesl] = s.value === '' ? undefined : +s.value; W.secim = null; yeniden(); });
  $$('[data-iwal]', el).forEach(c => c.onchange = () => { W.satirlar[+c.dataset.iwal].al = c.checked; (W.secim = W.secim || {})[W.satirlar[+c.dataset.iwal].satirNo] = c.checked; });
  $('[data-iwtum]', el).onclick = () => { W.satirlar.forEach(s => { if (s.durum === 'onay') { s.al = true; (W.secim = W.secim || {})[s.satirNo] = true; } }); yeniden(); };
  $('[data-iwaktar]', el).onclick = () => aktar(p).catch(e => pMesaj(p, [e.message]));
}
function basliktanEslestir(W, sadeceEsle) {
  const rows = W.sayfalar[W.sayfa].rows;
  if (!sadeceEsle) { let en = 0, enS = -1; rows.slice(0, 15).forEach((r, i) => { const s = esleSay(W.tur, r); if (s > enS) { enS = s; en = i; } }); W.baslik = en; }
  W.eslesme = {}; W.secim = null;
  const bas = (rows[W.baslik] || []).map(sade);
  AKTARIM_ALANLAR[W.tur].forEach(([k, b]) => { const adaylar = [sade(b), ...(ESANLAM[k] || [])]; let i = bas.findIndex(h => adaylar.includes(h)); if (i < 0) i = bas.findIndex(h => h && adaylar.some(a => a.length > 3 && h.startsWith(a))); if (i >= 0 && !Object.values(W.eslesme).includes(i)) W.eslesme[k] = i; });
  if (W.eslesme.adSoyad !== undefined && (W.eslesme.ad !== undefined || W.eslesme.soyad !== undefined)) delete W.eslesme.adSoyad;
}
function esleSay(tur, r) { const bas = (r || []).map(sade); return AKTARIM_ALANLAR[tur].filter(([k, b]) => bas.includes(sade(b)) || (ESANLAM[k] || []).some(a => bas.includes(a))).length; }
const deger = (W, r, k) => W.eslesme[k] === undefined ? undefined : r[W.eslesme[k]];
const satirBos = r => !r || !r.some(c => String(c ?? '').trim() !== '');

function analizEt(W) {
  const rows = W.sayfalar[W.sayfa].rows.slice(W.baslik + 1);
  W.satirlar = []; W._bekleyen = [];
  const gorulen = new Set();
  rows.forEach((r, i) => {
    if (satirBos(r)) return;
    const ilk = sade(r[0]); if (/^(toplam|genel toplam|ara toplam)$/.test(ilk)) return;
    const s = { satirNo: W.baslik + 2 + i, ham: r, hatalar: [], uyarilar: [], degisiklik: [], durum: 'yeni', al: true, etiket: '' };
    try { (W.tur === 'yolcu' ? analizYolcu : W.tur === 'tahsilat' ? analizTahsilat : analizOdeme)(W, r, s, gorulen); } catch (e) { s.hatalar.push(e.message); }
    if (s.hatalar.length) { s.durum = 'hata'; s.al = false; } else if (s.kayit) W._bekleyen.push(s.kayit);
    if (W.secim && W.secim[s.satirNo] !== undefined && !['hata', 'mukerrer', 'ayni', 'yok'].includes(s.durum)) s.al = W.secim[s.satirNo];
    W.satirlar.push(s);
  });
}
function analizYolcu(W, r, s, gorulen) {
  const g = grupBul(W.grupId); const v = k => deger(W, r, k);
  let ad = v('ad'), soyad = v('soyad');
  if (W.eslesme.adSoyad !== undefined && ad === undefined && soyad === undefined) { const p = adDuzelt(v('adSoyad')).split(' '); soyad = p.length > 1 ? p.pop() : ''; ad = p.join(' '); }
  const d = yolcuSatiriDogrula({ ad, soyad, telefon: v('telefon'), dogum: v('dogum'), tc: v('tc'), pasaport: v('pasaport'), pasaportGecerlilik: v('pasaportGecerlilik'), uyruk: v('uyruk'), birlikte: v('birlikte') });
  s.hatalar.push(...d.hatalar); s.uyarilar.push(...d.uyarilar); s.y = d.y; s.etiket = adDuzelt(d.y.ad + ' ' + d.y.soyad) + (d.y.tc ? ' · ' + d.y.tc : '') + (d.y.pasaport ? ' · ' + d.y.pasaport : '');
  const anahtar = [d.y.tc && 'tc:' + d.y.tc, d.y.pasaport && 'p:' + d.y.pasaport, d.y.telefon && 'at:' + sade(d.y.ad + d.y.soyad) + telefon(d.y.telefon).wa].filter(Boolean);
  if (anahtar.some(a => gorulen.has(a))) { s.durum = 'mukerrer'; s.al = false; s.uyarilar.unshift('Dosyada aynı kişi daha önce var; bu satır alınmaz'); return; }
  anahtar.forEach(a => gorulen.add(a));
  // finans alanları
  const F = {}; const paketAd = adDuzelt(v('paket'));
  let paket = null;
  if (paketAd) { paket = DB().paketler.find(p => p.grupId === g.id && aktif(p) && sade(p.ad) === sade(paketAd)); if (!paket) s.hatalar.push(`Paket bulunamadı: "${paketAd}" (gruptaki paketler: ${DB().paketler.filter(p => p.grupId === g.id && aktif(p)).map(p => p.ad).join(', ') || 'yok'})`); else F.paketId = paket.id; }
  const tip = v('tip'); if (girildi(tip) && String(tip).trim()) { const t = tipCoz(tip); if (t === null) s.hatalar.push(`Yolcu tipi tanınamadı: "${tip}"`); else F.tip = t; }
  ['mekke', 'medine'].forEach(sh => {
    const o = v(sh + 'Oda'); if (girildi(o) && String(o).trim()) { const c = odaCoz(o); if (!c) s.hatalar.push(`${SEHIR[sh]} oda tipi tanınamadı: "${o}"`); else F[sh] = { oda: c.oda, kap: c.kap || null }; }
    const no = v(sh + 'No'); if (girildi(no) && String(no).trim()) (F[sh] = F[sh] || {}).no = String(no).trim();
    const pk = paket || paketBul((W._mevcutKat || {}).paketId);
    const otel = adDuzelt(v(sh + 'Otel')); if (otel && pk) { const po = otelBul(pk[sh + 'OtelId']); if (!po || sade(po.ad) !== sade(otel)) s.uyarilar.push(`${SEHIR[sh]} oteli pakettekinden farklı ("${otel}"); paketteki otel kullanılır`); }
    ['Giris', 'Cikis'].forEach(gc => { const t = tarihOku(v(sh + gc)); if (t === null) s.hatalar.push(`${SEHIR[sh]} ${gc === 'Giris' ? 'giriş' : 'çıkış'} tarihi okunamadı`); else if (t && pk && pk[sh + gc] && t !== pk[sh + gc]) s.uyarilar.push(`${SEHIR[sh]} ${gc === 'Giris' ? 'giriş' : 'çıkış'} tarihi paketten farklı (${fdate(t)}); paket tarihi ${fdate(pk[sh + gc])} kullanılır`); });
    const yg = v(sh + 'Yemek'); if (girildi(yg) && String(yg).trim() !== '') { const n = sayi(yg); if (n === null || isNaN(n) || n < 0) s.hatalar.push(`${SEHIR[sh]} yemek gün sayısı geçersiz`); else { const varsay = pk ? yemekGunu({}, pk, sh) : null; if (n !== varsay) (F.yemek = F.yemek || {})[sh] = n; } }
  });
  const sat = v('satis'); if (girildi(sat) && String(sat).trim() !== '') { const n = sayi(sat); if (n === null || isNaN(n) || n < 0) s.hatalar.push('Satış bedeli geçersiz'); else F.satis = n; }
  const spb = v('satisPb'); if (girildi(spb) && String(spb).trim()) { const p = pbCoz(spb); if (!p) s.hatalar.push(`Para birimi tanınamadı: "${spb}"`); else F.satisPb = p; }
  if (F.satis !== undefined && !F.satisPb) F.satisPb = 'USD';
  const ac = adDuzelt(v('aciklama')); if (ac) F.not = ac;
  s.F = F;
  if (s.hatalar.length) return;
  // eşleşme
  const es = yolcuEslesmeBul(g.id, d.y);
  if (!es) {
    const ayniAd = (DB().host.yolcular || []).filter(z => z.grupId === g.id && sade(z.ad + ' ' + z.soyad) === sade(d.y.ad + ' ' + d.y.soyad));
    if (ayniAd.length) s.uyarilar.push('Grupta aynı isimde başka kişi var; farklı kişi kabul edilip ayrı kaydedilecek');
    if (Store.anaSistem.kimlikFinansta) { const km = {}; KIMLIK_ALAN.forEach(f => { if (d.y[f]) km[f] = d.y[f]; }); if (Object.keys(km).length) F.kimlik = km; }
    if (!Store.anaSistem.yolcuEkle) { s.durum = 'yok'; s.al = false; s.uyarilar.unshift('Bu kişi ana yönetimde bu grupta kayıtlı değil. Önce ana yönetimin Katılımcılar ekranından ekleyin.'); return; }
    s.durum = 'yeni'; s.degisiklik.push('Yeni yolcu ana yönetime eklenecek'); return;
  }
  s.yolcuId = es.id; s.etiket += ` (eşleşti: ${es.neden})`;
  const kimlikF = !!Store.anaSistem.kimlikFinansta;
  if (kimlikF) { const km = {}; KIMLIK_ALAN.forEach(f => { if (d.y[f]) km[f] = d.y[f]; }); if (Object.keys(km).length) F.kimlik = km; }
  ['telefon', 'tc', 'pasaport', 'dogum', 'pasaportGecerlilik'].filter(f => !(kimlikF && KIMLIK_ALAN.includes(f))).forEach(f => { const a = f === 'telefon' ? telefon(es.telefon).wa : String(es[f] || ''), b = f === 'telefon' ? telefon(d.y.telefon).wa : String(d.y[f] || ''); if (b && a && a !== b) s.uyarilar.push(`${f}: Excel’deki değer ana sistemdekinden farklı; ana sistemdeki korunur`); });
  const k = DB().katilim.find(x => x.yolcuId === es.id && x.grupId === g.id);
  const bos = v2 => v2 === undefined || v2 === null || v2 === '';
  let uzerineYaz = false;
  const kars = (ad2, eski, yeni, yaz) => { if (yeni === undefined) return; if (JSON.stringify(eski ?? null) === JSON.stringify(yeni)) return; if (!bos(eski) && !(typeof eski === 'object' && eski && !Object.values(eski).some(z => !bos(z)))) uzerineYaz = true; s.degisiklik.push(`${ad2}: ${yaz(eski) || 'boş'} → ${yaz(yeni)}`); };
  const pkA = id => (paketBul(id) || {}).ad || '';
  const odaA = o => !o || !o.oda ? '' : (o.oda === 'ozel' ? o.kap + ' kişilik' : (ODA[o.oda] || {}).ad) + (o.no ? ' oda ' + o.no : '');
  if (k) {
    kars('Paket', k.paketId || '', F.paketId, pkA); kars('Yolcu tipi', k.tip === 'yetiskin' && !k.olusturmaAktarim && !girildi(k.satis) && !k.paketId ? '' : k.tip, F.tip, t => (YOLCU_TIP[t] || {}).ad || '');
    ['mekke', 'medine'].forEach(sh => { if (F[sh]) { const yeni = { ...(k[sh] || {}), ...F[sh] }; kars(SEHIR[sh] + ' oda', k[sh] && k[sh].oda ? k[sh] : null, yeni, odaA); F[sh] = yeni; } });
    if (F.yemek) ['mekke', 'medine'].forEach(sh => { if (F.yemek[sh] !== undefined) kars(SEHIR[sh] + ' yemek günü', (k.yemek || {})[sh], F.yemek[sh], x => x === null || x === undefined ? '' : String(x)); });
    kars('Satış', girildi(k.satis) ? num(k.satis) + ' ' + (k.satisPb || 'USD') : '', F.satis !== undefined ? F.satis + ' ' + F.satisPb : undefined, x => String(x).replace('TRY', 'TL'));
    if (F.not) kars('Açıklama', k.not || '', F.not, x => x);
    if (F.kimlik) [['tc', 'TC'], ['pasaport', 'Pasaport'], ['pasaportGecerlilik', 'Pasaport geçerlilik'], ['uyruk', 'Uyruk']].forEach(([f, b]) => { if (F.kimlik[f] !== undefined) kars(b, (k.kimlik || {})[f] || '', F.kimlik[f], x => f === 'pasaportGecerlilik' ? fdate(x) : x); });
  } else s.degisiklik.push('Finans kaydı oluşturulacak');
  if (!s.degisiklik.length) { s.durum = 'ayni'; s.al = false; return; }
  s.durum = uzerineYaz ? 'onay' : 'guncelle'; s.al = !uzerineYaz;
  if (uzerineYaz) s.uyarilar.unshift('Dolu alan değişecek; aktarmak için işaretleyin');
}
function kisiBul(grupId, x) {
  const ks = DB().katilim.filter(k => k.grupId === grupId);
  const tc = tcKimlik(x.tc).deger, pa = pasaport(x.pasaport).deger;
  if (tc) { const k = ks.find(k => tcKimlik(yolcuBul(k.yolcuId).tc).deger === tc); if (k) return k; }
  if (pa) { const k = ks.find(k => pasaport(yolcuBul(k.yolcuId).pasaport).deger === pa); if (k) return k; }
  const ad = sade(x.adSoyad); if (!ad) return null;
  const l = ks.filter(k => sade(kisiAd(k)) === ad);
  if (l.length > 1) { const t = telefon(x.telefon).wa; const z = t && l.filter(k => telefon(yolcuBul(k.yolcuId).telefon).wa === t); if (z && z.length === 1) return z[0]; throw new Error('Aynı isimde birden fazla yolcu var; TC, pasaport veya telefon sütunu ekleyin'); }
  return l[0] || null;
}
const hesapBulAd = (ad, sirketId) => { const s = sade(ad); return DB().hesaplar.find(h => aktif(h) && (!sirketId || h.sirketId === sirketId) && Yetki.sirketVar(h.sirketId) && (sade(h.ad) === s || sade(h.iban) === s)); };
function analizTahsilat(W, r, s) {
  const v = k => deger(W, r, k); const g = grupBul(W.grupId);
  const k = kisiBul(g.id, { adSoyad: v('adSoyad'), tc: v('tc'), pasaport: v('pasaport'), telefon: v('telefon') });
  if (!k) { s.hatalar.push('Yolcu grupta bulunamadı'); s.etiket = adDuzelt(v('adSoyad')); return; }
  s.etiket = kisiAd(k);
  const tarih = tarihOku(v('tarih')); const tutar = sayi(v('tutar'));
  const h = hesapBulAd(v('hesap'), g.sirketId); if (!h) s.hatalar.push(`Hesap bulunamadı: "${v('hesap') ?? ''}" (${g ? sirketAdi(g.sirketId) : ''} hesaplarından biri olmalı)`);
  const pb = girildi(v('pb')) && String(v('pb')).trim() ? pbCoz(v('pb')) : h && h.pb; if (!pb) s.hatalar.push('Para birimi tanınamadı');
  const tur = sade(v('tur')).startsWith('iade') ? 'iade' : 'tahsilat';
  if (!tarih) s.hatalar.push('Tarih okunamadı'); if (tutar === null || isNaN(tutar)) s.hatalar.push('Tutar okunamadı');
  if (s.hatalar.length) return;
  const t = { id: 'tah-' + uid(), sirketId: g.sirketId, katilimId: k.id, yolcuId: k.yolcuId, grupId: g.id, tarih, tur, tutar: Math.abs(tutar), pb, kur: Kur.goruntu(pb), kurTarihi: (Kur.son() || {}).tarih || '', kurKaynak: (Kur.son() || {}).kaynak || '', yontem: h.tur === 'banka' ? 'banka' : 'nakit', hesapId: h.id, banka: adDuzelt(v('banka')) || h.banka || '', aciklama: adDuzelt(v('aciklama')), durum: 'aktif', kaynak: 'excel' };
  const c = kontrolTahsilat({ ...DB(), tahsilatlar: [...DB().tahsilatlar, ...(W._bekleyen || [])] }, t);
  s.hatalar.push(...c.hatalar); s.uyarilar.push(...c.uyarilar); s.kayit = t;
  s.degisiklik.push(`${fdate(tarih)} · ${tur === 'iade' ? 'İade' : 'Tahsilat'} ${para(t.tutar, pb)} → ${h.ad}`);
  if (c.uyarilar.some(u => u.includes('mükerrer'))) { s.durum = 'onay'; s.al = false; } else s.durum = 'yeni';
}
function analizOdeme(W, r, s) {
  const v = k => deger(W, r, k);
  const fAd = adDuzelt(v('firma')); const f = DB().firmalar.find(x => aktif(x) && sade(x.ad) === sade(fAd));
  s.etiket = fAd; if (!f) { s.hatalar.push(fAd ? `Firma kayıtlı değil: "${fAd}". Önce grup maliyetlerinde bu firmayı kullanın.` : 'Firma boş'); return; }
  const tarih = tarihOku(v('tarih')); const tutar = sayi(v('tutar'));
  const h = hesapBulAd(v('hesap')); if (!h) s.hatalar.push(`Hesap bulunamadı: "${v('hesap') ?? ''}"`);
  const pb = girildi(v('pb')) && String(v('pb')).trim() ? pbCoz(v('pb')) : h && h.pb; if (!pb) s.hatalar.push('Para birimi tanınamadı');
  if (!tarih) s.hatalar.push('Tarih okunamadı'); if (!(tutar > 0)) s.hatalar.push('Tutar okunamadı');
  if (s.hatalar.length) return;
  const o = { id: 'ode-' + uid(), firmaId: f.id, sirketId: h.sirketId, tarih, tutar, pb, kur: Kur.goruntu(pb), kurTarihi: (Kur.son() || {}).tarih || '', kurKaynak: (Kur.son() || {}).kaynak || '', yontem: h.tur === 'banka' ? 'banka' : 'nakit', hesapId: h.id, gonderenBanka: adDuzelt(v('gonderenBanka')) || h.banka || '', aliciBanka: adDuzelt(v('aliciBanka')) || f.banka || '', aliciAd: adDuzelt(v('aliciAd')) || f.hesapSahibi || '', aliciIban: String(v('aliciIban') || f.iban || '').replace(/\s/g, '').toUpperCase(), aciklama: adDuzelt(v('aciklama')), grupId: W.grupId || '', dagitim: [], durum: 'aktif', kaynak: 'excel' };
  const hz = adDuzelt(v('hizmet'));
  if (hz) {
    const aday = firmaHizmetleri({ grupId: W.grupId }).filter(x => x.r.m.firmaId === f.id && sade(x.r.m.ad) === sade(hz) && x.hd.kalanPb !== null && x.hd.kalanPb > 0.005);
    if (!aday.length) s.uyarilar.push(`"${hz}" için açık borç bulunamadı; ödeme avans olarak kaydedilecek`);
    else if (aday.length > 1 && !W.grupId) s.uyarilar.push(`"${hz}" birden fazla grupta var; grup seçerek yükleyin. Avans olarak kaydedilecek`);
    else { const x = aday[0]; const ihtiyac = cevir(x.hd.kalanPb, x.r.m.pb, pb, o.kur); const ver = Math.min(ihtiyac, tutar); o.dagitim.push({ maliyetId: x.r.m.id, tutar: r2(ver) }); if (!o.grupId) o.grupId = x.g.id; }
  }
  const c = kontrolOdeme({ ...DB(), odemeler: [...DB().odemeler, ...(W._bekleyen || [])] }, o);
  s.hatalar.push(...c.hatalar); s.uyarilar.push(...c.uyarilar.filter(u => !u.includes('avans olarak izlenecek') || !hz)); s.kayit = o;
  s.degisiklik.push(`${fdate(tarih)} · ${para(tutar, pb)} → ${o.dagitim.length ? o.dagitim.map(d => DB().maliyetler.find(m => m.id === d.maliyetId).ad + ' ' + para(d.tutar, pb)).join(', ') : 'avans'}`);
  if (c.uyarilar.some(u => u.includes('mükerrer'))) { s.durum = 'onay'; s.al = false; } else s.durum = 'yeni';
}
async function aktar(p) {
  const W = p._W; if (W.tur === 'yolcu') Yetki.iste('toplu_aktarim'); const secilen = W.satirlar.filter(s => s.al && !['hata', 'mukerrer', 'ayni', 'yok'].includes(s.durum));
  if (!secilen.length) throw new Error('Aktarılacak satır seçilmedi');
  onayla('Aktarımı onaylayın', `${secilen.length} satır aktarılacak. Onaylıyor musunuz?`, () => { aktarUygula(p, W, secilen).catch(e => pMesaj(p, [e.message])); }, { dugme: 'Aktar' });
}
async function aktarUygula(p, W, secilen) {
  const g = grupBul(W.grupId);
  if (W.tur === 'yolcu') {
    const eklenen = await yeniYolculariEkle(g, secilen);
    const once = Store.kopya();
    try { await yolcuSatirlariniUygula(W, secilen, { kaydetme: true, eklenen }); aktarimKaydet(g, once, W.dosyaAd, `Yolcu Excel’i: ${secilen.length} satır`, eklenen); Store.kaydet(`Excel yolcu aktarımı: ${secilen.length} satır`); }
    catch (e) { Store.geriAl(); Store.hostYenile(); throw e; }
  } else {
    W._bekleyen = [];
    const once = Store.kopya();
    const tablo2 = W.tur === 'tahsilat' ? 'tahsilatlar' : 'odemeler';
    secilen.forEach(s => { DB()[tablo2].push(s.kayit); W._bekleyen.push(s.kayit); });
    aktarimKaydet(g || null, once, W.dosyaAd, `${W.tur === 'tahsilat' ? 'Tahsilat' : 'Ödeme'} Excel’i: ${secilen.length} kayıt`, []);
    Store.kaydet(`Excel ${W.tur === 'tahsilat' ? 'tahsilat' : 'ödeme'} aktarımı: ${secilen.length} kayıt`);
  }
  p.remove(); ciz(); bildir(`${secilen.length} satır aktarıldı`);
}

/* ---------------- AKTARIM GEÇMİŞİ VE GERİ ALMA ----------------
   Her Excel aktarımı tek kayıtla yazılır ve önceki hâl saklanır. Geri almada:
   - aktarımla eklenen kayıtlar iptal edilir (silinmez); eklenen yolcunun finans kaydı boş hâline döner,
   - değiştirilen kayıtlar aktarım öncesi hâline döner.
   Aktarımdan sonra elle değişmiş ya da tahsilat/ödeme bağlanmış kayıt varsa geri alma yapılmaz (hiçbiri değişmez).
   Ana yönetime eklenen kişiler grupta kalır (silme yoktur); geri almada adları bildirilir. */
const DAMGA = ['olusturan', 'olusturma', 'guncelleyen', 'guncelleme'];
function kayitIzi(r) {
  const x = {}; Object.keys(r || {}).sort().forEach(k => { if (!DAMGA.includes(k)) x[k] = r[k]; });
  const s = JSON.stringify(x); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + ':' + s.length;
}
function aktarimKaydet(g, once, dosyaAd, ozet, eklenen) {
  if (!Yetki.var('toplu_aktarim')) return null;   // geçmiş ve geri alma yönetici aktarımları için (sunucu da yalnız yöneticiye izin verir)
  const db = DB(); const degisim = {}; let n = 0;
  FIN_TABLOLAR.filter(t => t !== 'aktarimlar').forEach(t => {
    const o = new Map((once[t] || []).map(r => [r.id, r]));
    (db[t] || []).forEach(r => { const e = o.get(r.id); if (e && JSON.stringify(e) === JSON.stringify(r)) return;
      (degisim[t] = degisim[t] || []).push({ id: r.id, once: e ? JSON.parse(JSON.stringify(e)) : null, iz: kayitIzi(r) }); n++; });
  });
  if (!n) return null;
  const u = Store.kullanici();
  const a = { id: 'akt-' + uid(), grupId: g ? g.id : '', zaman: new Date().toISOString(), kullaniciId: u.id, kullanici: u.ad, dosya: dosyaAd || '', ozet, kayitSayisi: n, anaSistemeEklenen: eklenen || [], degisim, durum: 'aktif' };
  db.aktarimlar.push(a);
  return a;
}
function aktarimGeriAl(aId, neden) {
  Yetki.iste('toplu_aktarim');
  const db = DB(); const a = db.aktarimlar.find(x => x.id === aId);
  if (!a || a.durum !== 'aktif') throw new Error('Bu aktarım zaten geri alınmış');
  if (db.aktarimlar.some(x => x.durum === 'aktif' && x.grupId === a.grupId && x.zaman > a.zaman)) throw new Error('Bu gruba daha sonra başka aktarım yapılmış; önce en son aktarımı geri alın');
  const H = []; const bul = (t, id) => (db[t] || []).find(x => x.id === id);
  Object.entries(a.degisim).forEach(([t, l]) => l.forEach(d => { const r = bul(t, d.id); if (!r) H.push(`${TABLO_AD[t]} kaydı bulunamadı`); else if (kayitIzi(r) !== d.iz) H.push(`${TABLO_AD[t]}: ${r.ad || r.baslik || (t === 'katilim' ? kisiAd(r) : r.id)} aktarımdan sonra değişmiş`); }));
  const ekle = t => new Set((a.degisim[t] || []).filter(d => !d.once).map(d => d.id));
  const dokunulan = t => new Set((a.degisim[t] || []).map(d => d.id));
  const ekFirma = ekle('firmalar'), ekTah = ekle('tahsilatlar'), ekOde = ekle('odemeler'), dKat = dokunulan('katilim'), dMal = dokunulan('maliyetler');
  const sonra = r => !r.olusturma || r.olusturma >= a.zaman;   // aktarımdan sonra girilmiş kayıt
  db.tahsilatlar.filter(t => aktif(t) && !ekTah.has(t.id) && dKat.has(t.katilimId) && sonra(t)).forEach(t => H.push(`${kisiAd(katilimBul(t.katilimId) || {})}: aktarımdan sonra tahsilat girilmiş`));
  db.odemeler.filter(o => aktif(o) && !ekOde.has(o.id) && sonra(o) && ((o.dagitim || []).some(x => dMal.has(x.maliyetId)) || ekFirma.has(o.firmaId))).forEach(o => H.push(`${(firmaBul(o.firmaId) || {}).ad || 'Firma'}: aktarımdan sonra ödeme yapılmış`));
  if (H.length) throw new Error('Geri alınamadı, hiçbir kayıt değişmedi: ' + [...new Set(H)].slice(0, 8).join('; ') + (H.length > 8 ? ` … ve ${H.length - 8} kayıt daha` : ''));
  const zaman = new Date().toISOString(); const u = Store.kullanici();
  try {
    Object.entries(a.degisim).forEach(([t, l]) => l.forEach(d => {
      const r = bul(t, d.id);
      if (d.once) { Object.keys(r).forEach(k => { if (!DAMGA.includes(k)) delete r[k]; }); Object.assign(r, JSON.parse(JSON.stringify(d.once))); }
      else if (t === 'katilim') { ['paketId', 'satis', 'kimlik', 'satisKaynak', 'not'].forEach(k => delete r[k]); Object.assign(r, { paketId: '', tip: 'yetiskin', satis: null, mekke: {}, medine: {}, yemek: {}, hizmetDisi: {}, ozelFiyat: {} }); }
      else Object.assign(r, { durum: 'iptal', iptalNedeni: 'Excel aktarımı geri alındı: ' + neden, iptalTarihi: zaman, iptalEden: u.id });
    }));
    Object.assign(a, { durum: 'geri_alindi', geriAlma: { zaman, kullaniciId: u.id, kullanici: u.ad, neden } });
    Store.kaydet('Excel aktarımı geri alındı: ' + neden);
  } catch (e) { Store.geriAl(); Store.hostYenile(); throw e; }
  return a;
}
ACT.aktarimGecmisi = () => {
  const g = grupBul(ST.grupId); const l = DB().aktarimlar.filter(a => a.grupId === (g ? g.id : '')).slice().reverse();
  const sonAktif = l.find(a => a.durum === 'aktif');
  pencere('Aktarım geçmişi' + (g ? ' – ' + grupAd(g) : ''), `<div class="not" style="margin-bottom:8px">Her Excel aktarımı tek seferde yazılır ve önceki hâl saklanır. Geri almada eklenen kayıtlar iptal edilir, değişenler önceki hâline döner; hiçbir kayıt silinmez. Ana yönetime eklenen kişiler grupta kalır.</div>` +
    tablo([{ b: 'Zaman' }, { b: 'Kullanıcı' }, { b: 'Dosya' }, { b: 'Özet' }, { b: 'Kayıt', n: 1 }, { b: 'Durum' }, { b: '' }], l.map(a => [esc(a.zaman.slice(0, 16).replace('T', ' ')), esc(a.kullanici || ''), esc(a.dosya || ''), esc(a.ozet || '') + (a.anaSistemeEklenen && a.anaSistemeEklenen.length ? `<div class="not">Ana yönetime eklenen: ${a.anaSistemeEklenen.length} kişi</div>` : ''), a.kayitSayisi,
      a.durum === 'aktif' ? etk('Uygulandı', 'ok') : etk('Geri alındı', 'uy') + (a.geriAlma ? `<div class="not">${esc(a.geriAlma.kullanici || '')} · ${esc((a.geriAlma.zaman || '').slice(0, 16).replace('T', ' '))}<br>${esc(a.geriAlma.neden || '')}</div>` : ''),
      a === sonAktif && Yetki.var('toplu_aktarim') ? `<button class="btn lnk kr" data-act="aktarimGeriAl" data-id="${a.id}">Geri al</button>` : '']), { bos: 'Aktarım yok', kart: true }), { kaydetYazi: null });
};
ACT.aktarimGeriAl = d => {
  nedenSor('Aktarımı geri al', 'Bu aktarımla eklenen kayıtlar iptal edilir, değiştirilen kayıtlar önceki hâline döner. Kayıtlar silinmez ve işlem geçmişinde kalır.', neden => {
    try { const a = aktarimGeriAl(d.id, neden); $$('.perde').forEach(x => x.remove()); ciz(); bildir('Aktarım geri alındı' + (a.anaSistemeEklenen.length ? `. Ana yönetime eklenen ${a.anaSistemeEklenen.length} kişi grupta kaldı; gerekirse admin panelinden çıkarın: ${a.anaSistemeEklenen.slice(0, 5).join(', ')}${a.anaSistemeEklenen.length > 5 ? '…' : ''}` : '')); }
    catch (e) { bildir(e.message, true); }
  }, { dugme: 'Geri al' });
};
/* Yolcu satırlarını uygular: yeni kişiyi ana sisteme ekler (izin varsa), finans alanlarını doldurur */
/* Yeni kişileri ana sisteme ekler (geri alınamaz, tekrar yüklemede eşleşir). Hata olursa finansa hiçbir şey yazılmaz. */
async function yeniYolculariEkle(g, secilen) {
  const yeniler = secilen.filter(s => s.durum === 'yeni' && !s.yolcuId); const eklenen = [];
  for (const s of yeniler) {
    try { const y = await Store.anaSistem.yolcuEkle({ ...s.y, grupId: g.id }); s.yolcuId = y.id; eklenen.push(adDuzelt(s.y.ad + ' ' + s.y.soyad)); }
    catch (e) { if (eklenen.length) await Store.anaSistemYenile(); throw new Error(`${e.message}. Finans kayıtlarına hiçbir şey yazılmadı.${eklenen.length ? ` Bu aktarımda ana yönetime eklenen ${eklenen.length} kişi grupta kaldı; dosyayı yeniden yüklediğinizde eşleşir.` : ''}`); }
  }
  if (yeniler.length) await Store.anaSistemYenile();
  return eklenen;
}
async function yolcuSatirlariniUygula(W, secilen, ops = {}) {
    if (!Yetki.var('satis_giris') && !Yetki.var('maliyet_giris')) throw new Error('Yetkiniz yok');
    const g = grupBul(W.grupId);
    const eklenen = ops.eklenen || await yeniYolculariEkle(g, secilen);
    anaSistemleEsitle(true);
    try {
      for (const s of secilen) {
        const k = DB().katilim.find(x => x.yolcuId === s.yolcuId && x.grupId === g.id); if (!k) throw new Error('Finans kaydı bulunamadı: ' + s.etiket);
        const F = s.F;
        if (F.paketId) k.paketId = F.paketId; if (F.tip) { k.tip = F.tip; k.tipKaynak = 'elle'; }
        ['mekke', 'medine'].forEach(sh => { if (F[sh]) { k[sh] = { ...(k[sh] || {}), ...F[sh] }; if (F[sh].oda) delete k[sh].odaKaynak; } });  // Excel'de yazılan oda tipi ana yönetimdekinin önüne geçer
        if (F.yemek) k.yemek = { ...(k.yemek || {}), ...F.yemek };
        if (F.satis !== undefined && Yetki.var('satis_giris') && !(girildi(k.satis) && yakin(num(k.satis), F.satis) && (k.satisPb || 'USD') === F.satisPb)) { k.satis = F.satis; k.satisPb = F.satisPb; k.kur = Kur.goruntu(); k.kurTarihi = (Kur.son() || {}).tarih || ''; k.satisKaynak = 'elle'; }
        if (F.not) k.not = F.not;
        if (F.kimlik && Store.anaSistem.kimlikFinansta) k.kimlik = { ...(k.kimlik || {}), ...F.kimlik };
        if (F.satis === undefined) paketSatisUygula(k);
      }
      if (!ops.kaydetme) Store.kaydet(`Excel yolcu aktarımı: ${secilen.length} satır`);
    } catch (e) { if (!ops.kaydetme) { Store.geriAl(); Store.hostYenile(); } throw e; }
    return eklenen;
}
