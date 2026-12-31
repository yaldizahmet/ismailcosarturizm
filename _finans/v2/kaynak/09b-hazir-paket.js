'use strict';
/* =====================================================================
   UMRE FİNANS V2.1 – HAZIR PAKETLER, HAZIR PROGRAMLAR, BASİT EXCEL
   Amaç: veri girişini azaltmak. Yeni menü yok; her şey mevcut Paketler, Program ve Yolcular ekranlarında.
   - Hazır paket şablonu (paketSablonlari): ad, tür, Mekke/Medine gece, başlangıç şehri. Otel ve fiyat şablona sabitlenmez.
     Seçilince gruba KOPYA paket açılır; şablonu değiştirmek eski paketleri etkilemez.
   - Hazır program şablonu (programSablonlari): satırlar tarih yerine gün sırasıyla (1. gün, 2. gün…).
     Uygulanınca gruba kopya satırlar eklenir; şablon değişikliği eski grupları etkilemez.
   - Basit Excel: tek sayfa, 18 sütun; otel, tarih, yemek, uçuş, program ve hizmet maliyetleri paketten gelir.
   Kayıtlar silinmez, iptal edilir (sunucu kuralı).
   ===================================================================== */
const VARSAYILAN_PAKET_SABLONLARI = [
  { id: 'psab-8', ad: '7 gece 8 gün', mekkeGece: 5, medineGece: 2 },
  { id: 'psab-10', ad: '9 gece 10 gün', mekkeGece: 7, medineGece: 2 },
  { id: 'psab-14', ad: '13 gece 14 gün', mekkeGece: 10, medineGece: 3 },
  { id: 'psab-20', ad: '19 gece 20 gün', mekkeGece: 16, medineGece: 3 },
  { id: 'psab-21', ad: '20 gece 21 gün', mekkeGece: 17, medineGece: 3 },
  { id: 'psab-ozel', ad: 'Özel süreli', mekkeGece: null, medineGece: null, ozel: true }
].map(s => ({ tur: 'standart', ilkSehir: 'mekke', durum: 'aktif', ...s }));
/* Hazır paket seçildiğinde grupta hiç hizmet yoksa listelenen standart hizmetler (fiyatsız: "eksik" görünür, sıfır sayılmaz) */
const STANDART_HIZMETLER = [['mekke_otel'], ['medine_otel'], ['mekke_yemek'], ['medine_yemek'], ['ucak'], ['vize'], ['diyanet'], ['tren'],
  ['transfer_havalimani', 'Transfer'], ['ziyaret_turu', 'Ziyaretler'], ['rehberlik'], ['sigorta'], ['diger', 'Diğer özel hizmetler']];

/* Görünen şablon listesi: kayıtlı şablon yoksa başlangıç şablonları (ilk değişiklikte kayda geçer) */
function paketSablonlari() { const l = DB().paketSablonlari || []; return (l.length ? l : VARSAYILAN_PAKET_SABLONLARI).filter(aktif); }
function paketSablonBul(id) { return (DB().paketSablonlari.length ? DB().paketSablonlari : VARSAYILAN_PAKET_SABLONLARI).find(s => s.id === id); }
function paketSablonlariniHazirla() { if (!DB().paketSablonlari.length) DB().paketSablonlari.push(...VARSAYILAN_PAKET_SABLONLARI.map(s => ({ ...s }))); }
const sablonGeceYaz = s => s.ozel ? 'Serbest' : `${num(s.mekkeGece)} + ${num(s.medineGece)} gece`;
const sablonSiraYaz = s => s.ilkSehir === 'medine' ? 'Önce Medine' : 'Önce Mekke';
/* Grupta aynı adlı paket varsa "(2)", "(3)" eklenir (aynı şablondan farklı otellerle birden fazla paket) */
function benzersizPaketAdi(g, ad) {
  const var_ = new Set(DB().paketler.filter(p => p.grupId === g.id && aktif(p)).map(p => sade(p.ad)));
  if (!var_.has(sade(ad))) return ad;
  for (let i = 2; i < 100; i++) if (!var_.has(sade(`${ad} (${i})`))) return `${ad} (${i})`;
  return ad + ' ' + uid().slice(-4);
}
/* Grupta hiç hizmet yoksa standart hizmetleri fiyatsız ekler; eklenen sayısını döndürür (kaydetmez) */
function standartHizmetleriEkle(g) {
  if (DB().maliyetler.some(m => m.grupId === g.id && aktif(m))) return 0;
  let n = 0;
  STANDART_HIZMETLER.forEach(([kalem, ad]) => { const k = KALEM.find(z => z[0] === kalem); if (!k) return;
    const pb = ['otel', 'yemek'].includes(k[2]) ? 'SAR' : 'USD';
    DB().maliyetler.push({ id: 'mal-' + uid(), grupId: g.id, kalem, ad: ad || k[1], firmaId: '', otelId: '', sehir: k[3] || '', yontem: k[2], sirketId: g.sirketId || '', pb, kur: Kur.goruntu(pb), kurTarihi: (Kur.son() || {}).tarih || bugun(),
      paketler: [], odalar: [], ilaveGecelik: null, gercekIlaveGecelik: null, fiyat: null, gercekFiyat: null, adet: null, gun: null, aciklama: '', tipFiyat: null, durum: 'aktif', kaynak: 'hazir_paket' });
    hizmetHatirla(DB(), ad || k[1], kalem); n++; });
  return n;
}

/* ---------------- HAZIR PAKET SEÇ ---------------- */
ACT.hazirPaketSec = () => {
  Yetki.iste('maliyet_giris');
  const g = grupBul(ST.grupId); if (!g) throw new Error('Önce grup seçin');
  const l = paketSablonlari();
  pencere('Hazır paket seç – ' + grupAd(g), `<div class="not" style="margin-bottom:8px">Seçtiğiniz hazır paketin bir kopyası bu gruba açılır. Gidiş tarihi ve gece sayılarından otel tarihleri önerilir; otelleri bu grup için seçersiniz. Şablonu sonradan değiştirmek bu paketi ve eski grupları etkilemez.</div>` +
    tablo([{ b: 'Hazır paket' }, { b: 'Tür' }, { b: 'Mekke / Medine' }, { b: 'Başlangıç' }, { b: '' }],
      l.map(s => [esc(s.ad), esc(PAKET_TUR[s.tur] || ''), esc(sablonGeceYaz(s)), esc(s.ozel ? 'Serbest' : sablonSiraYaz(s)),
        `<button class="btn" data-act="hazirPaketKullan" data-id="${esc(s.id)}">Seç</button> <button class="btn lnk" data-act="paketSablonDuzenle" data-id="${esc(s.id)}">Şablonu düzenle</button>`]), { bos: 'Hazır paket şablonu yok. "Yeni şablon" ile ekleyin.' }) +
    `<div class="arac" style="margin-top:8px"><button class="btn ik" data-act="paketSablonYeni">Yeni şablon</button></div>`, { butonlar: '<button class="btn ik" data-kapat>Kapat</button>' });
};
ACT.hazirPaketKullan = d => {
  Yetki.iste('maliyet_giris');
  const g = grupBul(ST.grupId); const s = paketSablonBul(d.id); if (!g || !s) throw new Error('Şablon bulunamadı');
  $$('.perde').forEach(x => x.remove());
  const n = standartHizmetleriEkle(g);
  if (n) { Store.kaydet(`Hazır paket: ${n} standart hizmet listelendi (fiyatsız)`); bildir(`${n} standart hizmet listelendi. Kullanmadıklarınızın işaretini paket formunda kaldırın; fiyatlar Maliyetler bölümünde girilir.`); }
  const gidis = (DB().paketler.filter(p => p.grupId === g.id && aktif(p) && p.gidis).map(p => p.gidis).sort()[0]) || g.baslangic || '';
  const taslak = { grupId: g.id, ad: benzersizPaketAdi(g, s.ad), tur: s.tur || 'standart', gidis, ilkSehir: s.ilkSehir || 'mekke', yemekGun: {},
    mekkeGece: s.ozel ? null : s.mekkeGece, medineGece: s.ozel ? null : s.medineGece, sure: s.ozel ? null : num(s.mekkeGece) + num(s.medineGece) + 1, sablonId: s.id, sablonAd: s.ad };
  paketAc(null, g, taslak);
};

/* ---------------- ŞABLON YÖNETİMİ ---------------- */
function paketSablonFormu(s) {
  s = s || { tur: 'standart', ilkSehir: 'mekke' };
  return `<div class="ff">${alan('Şablon adı', giris('ad', s.ad, 'placeholder="ör. 13 gece 14 gün"'))}${alan('Paket türü', `<select name="tur">${secenek(PAKET_TUR, s.tur || 'standart')}</select>`)}
    ${alan('Mekke gece', sayiGiris('mekkeGece', s.mekkeGece, 'placeholder="boş: serbest"'))}${alan('Medine gece', sayiGiris('medineGece', s.medineGece, 'placeholder="boş: serbest"'))}
    ${alan('Başlangıç şehri', `<select name="ilkSehir">${opt('mekke', 'Önce Mekke, sonra Medine', s.ilkSehir || 'mekke')}${opt('medine', 'Önce Medine, sonra Mekke', s.ilkSehir || 'mekke')}</select>`)}
    <div class="gen not">Otel ve fiyat şablona yazılmaz; her grupta ayrıca seçilir. Gece sayıları boşsa "özel süreli" paket olur.</div></div>`;
}
function paketSablonOku(el, eski) {
  const v = oku(el); const H = [];
  const ad = adDuzelt(v.ad); if (!ad) H.push('Şablon adı girilmemiş');
  if (paketSablonlari().some(x => x.id !== (eski && eski.id) && sade(x.ad) === sade(ad))) H.push('Bu adla başka bir şablon var');
  const mg = sayiOku(v.mekkeGece), dg = sayiOku(v.medineGece);
  [[mg, 'Mekke'], [dg, 'Medine']].forEach(([n, b]) => { if (n !== null && (n < 0 || n !== Math.round(n))) H.push(`${b} gece sayısı tam sayı olmalı`); });
  return { H, x: { ad, tur: v.tur || 'standart', mekkeGece: mg, medineGece: dg, ilkSehir: v.ilkSehir || 'mekke', ozel: mg === null && dg === null } };
}
ACT.paketSablonYeni = () => {
  Yetki.iste('maliyet_giris');
  pencere('Yeni hazır paket şablonu', paketSablonFormu(null), { kaydetYazi: 'Şablonu kaydet', kaydet: el => {
    const { H, x } = paketSablonOku(el); if (H.length) { pMesaj(el, H); return false; }
    paketSablonlariniHazirla(); DB().paketSablonlari.push({ id: 'psab-' + uid(), ...x, durum: 'aktif' });
    Store.kaydet('Hazır paket şablonu eklendi: ' + x.ad); bildir('Şablon kaydedildi'); $$('.perde').forEach(p => p.remove()); ACT.hazirPaketSec();
  } });
};
ACT.paketSablonDuzenle = d => {
  Yetki.iste('maliyet_giris');
  const s0 = paketSablonBul(d.id); if (!s0) throw new Error('Şablon bulunamadı');
  pencere('Hazır paket şablonu – ' + s0.ad, paketSablonFormu(s0), {
    kaydetYazi: 'Şablonu kaydet', butonlar: `<button class="btn ik kr" data-act="paketSablonIptal" data-id="${esc(s0.id)}">Şablonu iptal et</button>`,
    kaydet: el => {
      const { H, x } = paketSablonOku(el, s0); if (H.length) { pMesaj(el, H); return false; }
      paketSablonlariniHazirla(); Object.assign(DB().paketSablonlari.find(s => s.id === s0.id), x);
      Store.kaydet('Hazır paket şablonu düzenlendi: ' + x.ad); bildir('Şablon kaydedildi. Daha önce açılmış paketler değişmedi.'); $$('.perde').forEach(p => p.remove()); ACT.hazirPaketSec();
    }
  });
};
ACT.paketSablonIptal = d => {
  Yetki.iste('maliyet_giris');
  const s0 = paketSablonBul(d.id); if (!s0) throw new Error('Şablon bulunamadı');
  nedenSor('Şablonu iptal et – ' + s0.ad, 'Şablon listeden kalkar. Bu şablondan açılmış paketler değişmez.', neden => {
    paketSablonlariniHazirla(); Store.iptal('paketSablonlari', s0.id, neden); $$('.perde').forEach(p => p.remove()); bildir('Şablon iptal edildi'); ACT.hazirPaketSec();
  });
};
/* Paket formundaki "Şablon olarak kaydet": yapı (ad, tür, gece, şehir sırası) şablona yazılır; otel, tarih ve fiyat yazılmaz */
ACT.paketSablonKaydet = (d, a) => {
  Yetki.iste('maliyet_giris');
  const el = a.closest('.perde'); const v = oku(el);
  const gece = s => { const n = sayiOku(v[s + 'Gece']); return n !== null ? n : (v[s + 'Giris'] && v[s + 'Cikis'] ? gunFarki(v[s + 'Giris'], v[s + 'Cikis']) : null); };
  const mg = gece('mekke'), dg = gece('medine');
  const ad0 = adDuzelt(String(v.ad || '').replace(/\s*\(\d+\)$/, '')) || (mg !== null || dg !== null ? `${num(mg) + num(dg)} gece ${num(mg) + num(dg) + 1} gün` : '');
  if (!ad0) throw new Error('Önce paket adını girin');
  const ayni = paketSablonlari().find(s => sade(s.ad) === sade(ad0));
  const kaydet = () => {
    paketSablonlariniHazirla();
    const x = { ad: ad0, tur: v.tur || 'standart', mekkeGece: mg, medineGece: dg, ilkSehir: v.ilkSehir || 'mekke', ozel: mg === null && dg === null };
    if (ayni) Object.assign(DB().paketSablonlari.find(s => s.id === ayni.id) || DB().paketSablonlari.find(s => sade(s.ad) === sade(ad0)), x);
    else DB().paketSablonlari.push({ id: 'psab-' + uid(), ...x, durum: 'aktif' });
    Store.kaydet((ayni ? 'Hazır paket şablonu güncellendi: ' : 'Paket şablon olarak kaydedildi: ') + ad0); bildir(`"${ad0}" hazır paketlere ${ayni ? 'güncellenerek ' : ''}kaydedildi. Otel, tarih ve fiyat şablona yazılmadı.`);
  };
  if (ayni) onayla('Şablonu güncelle', `"${ad0}" adında hazır paket zaten var. Gece sayıları ve tür bu paketteki gibi güncellensin mi? Daha önce açılmış paketler değişmez.`, kaydet, { dugme: 'Güncelle' });
  else kaydet();
};

/* ---------------- HAZIR PROGRAM ŞABLONLARI ----------------
   Satır: { gun (1 = başlangıç günü), saat, baslik, yer, konum, aciklama, paketSablonlari: [hazır paket şablonu id] }
   Uygulamada: tarih = başlangıç + (gün − 1). Satırın hazır paket işareti varsa gruptaki o şablondan açılmış paketlere, yoksa bütün paketlere. */
const programSablonlari = () => (DB().programSablonlari || []).filter(aktif);
function grupBaslangici(g) { return (DB().paketler.filter(p => p.grupId === g.id && aktif(p) && p.gidis).map(p => p.gidis).sort()[0]) || g.baslangic || ''; }
const gunEkleIso = (t, n) => { const d = new Date(t + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
ACT.hazirProgramSec = () => {
  Yetki.iste('maliyet_giris');
  const g = grupBul(ST.grupId); if (!g) throw new Error('Önce grup seçin');
  const l = programSablonlari();
  if (!l.length) throw new Error('Kayıtlı hazır program yok. Bir grubun programını girip "Programı şablon olarak kaydet" ile oluşturun.');
  pencere('Hazır program seç – ' + grupAd(g), `<div class="ff">${alan('Hazır program', `<select name="sablon">${l.map(s => opt(s.id, `${s.ad} (${(s.satirlar || []).length} satır)`)).join('')}</select>`)}${alan('1. gün', tarihGiris('baslangic', grupBaslangici(g)))}</div>
    <div class="not">Satırlar bu tarihten itibaren gün sırasına göre tarihlenir. Aynı tarih, saat ve başlıklı satır zaten varsa tekrar eklenmez. Eklenen satırları sonra tek tek düzenleyebilirsiniz; şablon değişmez.</div>
    <div class="arac" style="margin-top:8px">${l.map(s => `<button class="btn lnk" data-act="programSablonYonet" data-id="${esc(s.id)}">${esc(s.ad)}: adı / iptal</button>`).join(' ')}</div>`, {
    kaydetYazi: 'Programı ekle', kaydet: el => {
      const v = oku(el); const s = l.find(x => x.id === v.sablon); if (!s) { pMesaj(el, ['Hazır program seçin']); return false; }
      if (!v.baslangic) { pMesaj(el, ['1. gün tarihini girin']); return false; }
      const ps = DB().paketler.filter(p => p.grupId === g.id && aktif(p));
      const var_ = new Set(DB().programlar.filter(x => x.grupId === g.id && aktif(x)).map(x => x.tarih + '|' + (x.saat || '') + '|' + sade(x.baslik)));
      let n = 0, atla = 0;
      (s.satirlar || []).forEach(r => {
        const tarih = gunEkleIso(v.baslangic, Math.max(1, num(r.gun)) - 1); const a = tarih + '|' + (r.saat || '') + '|' + sade(r.baslik);
        if (var_.has(a)) { atla++; return; } var_.add(a);
        const pk = (r.paketSablonlari || []).length ? ps.filter(p => r.paketSablonlari.includes(p.sablonId)).map(p => p.id) : [];
        DB().programlar.push({ id: 'prg-' + uid(), grupId: g.id, tarih, saat: r.saat || '', baslik: r.baslik, yer: r.yer || '', konum: r.konum || '', aciklama: r.aciklama || '', paketler: pk.length === ps.length ? [] : pk, durum: 'aktif', sablonId: s.id }); n++;
      });
      if (!n) { pMesaj(el, ['Eklenecek yeni satır yok (hepsi zaten var)']); return false; }
      Store.kaydet(`Hazır program eklendi: ${s.ad} (${n} satır)`); bildir(`${n} program satırı eklendi${atla ? `, ${atla} satır zaten vardı` : ''}.`);
    }
  });
};
ACT.programSablonKaydet = () => {
  Yetki.iste('maliyet_giris');
  const g = grupBul(ST.grupId); const l = DB().programlar.filter(x => x.grupId === g.id && aktif(x));
  if (!l.length) throw new Error('Bu grupta program satırı yok');
  pencere('Programı şablon olarak kaydet', `<div class="ff">${alan('Şablon adı', giris('ad', '', 'placeholder="ör. Standart 14 gün umre programı"'))}${alan('1. gün', tarihGiris('baslangic', grupBaslangici(g) || l.map(x => x.tarih).sort()[0]))}</div>
    <div class="not">${l.length} satır gün sırasıyla (1. gün, 2. gün…) kaydedilir. Pakete özel satırlar, paket hazır paketten açılmışsa o hazır pakete bağlanır; değilse ortak satır olur.</div>`, {
    kaydetYazi: 'Şablonu kaydet', kaydet: el => {
      const v = oku(el); const ad = adDuzelt(v.ad); const H = [];
      if (!ad) H.push('Şablon adı girilmemiş'); if (!v.baslangic) H.push('1. gün tarihini girin');
      if (programSablonlari().some(s => sade(s.ad) === sade(ad))) H.push('Bu adla başka bir hazır program var');
      const once = l.filter(x => x.tarih < v.baslangic); if (v.baslangic && once.length) H.push(`${once.length} satır 1. günden önce; 1. günü daha erken seçin`);
      if (H.length) { pMesaj(el, H); return false; }
      const satirlar = l.slice().sort((a, b) => (a.tarih + (a.saat || '')).localeCompare(b.tarih + (b.saat || ''))).map(x => {
        const sab = (x.paketler || []).map(id => (paketBul(id) || {}).sablonId).filter(Boolean);
        return { gun: gunFarki(v.baslangic, x.tarih) + 1, saat: x.saat || '', baslik: x.baslik, yer: x.yer || '', konum: x.konum || '', aciklama: x.aciklama || '', paketSablonlari: sab.length === (x.paketler || []).length ? [...new Set(sab)] : [] };
      });
      DB().programSablonlari.push({ id: 'prsab-' + uid(), ad, satirlar, kaynakGrupId: g.id, durum: 'aktif' });
      Store.kaydet('Hazır program kaydedildi: ' + ad); bildir(`"${ad}" hazır programlara kaydedildi (${satirlar.length} satır).`);
    }
  });
};
ACT.programSablonYonet = d => {
  Yetki.iste('maliyet_giris');
  const s = programSablonlari().find(x => x.id === d.id); if (!s) throw new Error('Hazır program bulunamadı');
  $$('.perde').forEach(x => x.remove());
  pencere('Hazır program – ' + s.ad, `<div class="ff">${alan('Şablon adı', giris('ad', s.ad))}</div>` + tablo([{ b: 'Gün' }, { b: 'Saat' }, { b: 'Program' }, { b: 'Yer' }],
    (s.satirlar || []).map(r => [r.gun + '. gün', esc(r.saat || ''), esc(r.baslik), esc(r.yer || '')]), { bos: 'Satır yok' }) +
    `<div class="not">İçeriği değiştirmek için programı bir gruba ekleyip düzenleyin ve yeni adla şablon olarak kaydedin. Daha önce eklenmiş gruplar değişmez.</div>`, {
    kaydetYazi: 'Adı kaydet', butonlar: `<button class="btn ik kr" data-act="programSablonIptal" data-id="${esc(s.id)}">Şablonu iptal et</button>`,
    kaydet: el => { const ad = adDuzelt(oku(el).ad); if (!ad) { pMesaj(el, ['Şablon adı girilmemiş']); return false; }
      if (programSablonlari().some(x => x.id !== s.id && sade(x.ad) === sade(ad))) { pMesaj(el, ['Bu adla başka bir hazır program var']); return false; }
      s.ad = ad; Store.kaydet('Hazır program adı değişti: ' + ad); bildir('Kaydedildi'); }
  });
};
ACT.programSablonIptal = d => {
  Yetki.iste('maliyet_giris');
  const s = programSablonlari().find(x => x.id === d.id); if (!s) throw new Error('Hazır program bulunamadı');
  nedenSor('Hazır programı iptal et – ' + s.ad, 'Şablon listeden kalkar. Daha önce eklendiği grupların programı değişmez.', neden => { Store.iptal('programSablonlari', s.id, neden); $$('.perde').forEach(x => x.remove()); bildir('Hazır program iptal edildi'); });
};

/* ---------------- BASİT EXCEL (tek sayfa) ----------------
   Paket, yolcu tipi ve oda tipleri açılır listeden. Paket listesi gruptaki paketlerden.
   Gruptaki mevcut yolcular dolu gelir: dosya düzenlenip tekrar yüklenebilir (mükerrer kayıt oluşmaz).
   Yükleme mevcut "Excel yükle" sihirbazıyla yapılır (önizleme, onay, mükerrer engeli, aktarım geçmişi ve geri alma). */
const BASIT_SABLON = [['ad', 'Ad'], ['soyad', 'Soyad'], ['telefon', 'Telefon'], ['tc', 'TC kimlik numarası'], ['pasaport', 'Pasaport numarası'], ['pasaportGecerlilik', 'Pasaport geçerlilik tarihi'],
  ['dogum', 'Doğum tarihi'], ['uyruk', 'Uyruk'], ['paket', 'Paket'], ['tip', 'Yolcu tipi'], ['mekkeOda', 'Mekke oda tipi'], ['medineOda', 'Medine oda tipi'], ['mekkeNo', 'Mekke oda numarası'],
  ['medineNo', 'Medine oda numarası'], ['satis', 'Özel satış bedeli'], ['satisPb', 'Satış para birimi'], ['birlikte', 'Birlikte görüneceği kişi'], ['aciklama', 'Açıklama']];
function basitExcelKitabi(g) {
  const db = DB(); const bk = XW.book();
  const ps = db.paketler.filter(p => p.grupId === g.id && aktif(p));
  const odaAd = o => !o || !o.oda ? '' : o.oda === 'ozel' ? (o.kap ? o.kap + ' kişilik' : 'Özel kapasite') : (ODA[o.oda] || {}).ad || '';
  const satisG = Yetki.var('satis_giris');
  const satirlar = db.katilim.filter(k => k.grupId === g.id && aktif(k)).map(k => { const y = yolcuBul(k.yolcuId), p = paketBul(k.paketId) || {};
    const ozel = satisG && girildi(k.satis) && k.satisKaynak !== 'paket';
    return { ad: y.ad, soyad: y.soyad, telefon: telefon(y.telefon).goster || y.telefon || '', tc: y.tc || '', pasaport: y.pasaport || '', pasaportGecerlilik: y.pasaportGecerlilik || '', dogum: y.dogum || '', uyruk: y.uyruk || '',
      paket: p.ad || '', tip: k.paketId || k.tip !== 'yetiskin' ? (YOLCU_TIP[k.tip] || {}).ad || '' : '', mekkeOda: odaAd(k.mekke), medineOda: odaAd(k.medine), mekkeNo: (k.mekke || {}).no || '', medineNo: (k.medine || {}).no || '',
      satis: ozel ? num(k.satis) : '', satisPb: ozel ? PB_AD[k.satisPb || 'USD'] : '', birlikte: y.birlikte || '', aciklama: k.not || '' }; })
    .sort((a, b) => adDuzelt(a.ad + ' ' + a.soyad).localeCompare(adDuzelt(b.ad + ' ' + b.soyad), 'tr'));
  const s = bk.add('Yolcular', { cols: BASIT_SABLON.map(([k, b]) => Math.max(14, b.length + 3)), freeze: 2 });
  const metin = ['telefon', 'tc', 'pasaport', 'mekkeNo', 'medineNo'], tarih = ['dogum', 'pasaportGecerlilik'];
  BASIT_SABLON.forEach(([k, b], c) => XW.put(s, 1, c, b, 'hdr')); s.heights[1] = 30;
  const n = Math.max(300, satirlar.length + 100);
  for (let r = 2; r <= n + 1; r++) BASIT_SABLON.forEach(([k], c) => { const v = satirlar[r - 2] ? satirlar[r - 2][k] : undefined;
    if (tarih.includes(k)) XW.put(s, r, c, v ? XW.serial(v) : '', 'dat');
    else if (metin.includes(k)) XW.put(s, r, c, v ?? '', 'txt');   // metin hücresi: baştaki sıfırlar kaybolmaz
    else if (v !== undefined && v !== null && v !== '') XW.put(s, r, c, typeof v === 'number' ? v : String(v), typeof v === 'number' ? 'num' : 'tx'); });
  const L = bk.add('Listeler', { gizli: true, cols: [30, 18, 22, 10] });
  const LST = [['Paket', ps.map(p => p.ad)], ['Yolcu tipi', Object.values(YOLCU_TIP).map(t => t.ad)], ['Oda tipi', Object.values(ODA).filter(o => o.kap !== null || o.ilave || o.yok).map(o => o.ad)], ['Para birimi', ['USD', 'EUR', 'SAR', 'TL']]];
  const ref = {};
  LST.forEach(([b, l], c) => { XW.put(L, 1, c, b, 'hdr'); l.forEach((v, i) => XW.put(L, i + 2, c, v, 'tx')); ref[b] = `Listeler!$${colName(c)}$2:$${colName(c)}$${Math.max(2, l.length + 1)}`; });
  const sec = (k, f, serbest) => { const c = BASIT_SABLON.findIndex(x => x[0] === k); XW.liste(s, `${colName(c)}2:${colName(c)}${n + 1}`, f, serbest); };
  if (ps.length) sec('paket', ref['Paket']); sec('tip', ref['Yolcu tipi']); sec('mekkeOda', ref['Oda tipi'], true); sec('medineOda', ref['Oda tipi'], true); sec('satisPb', ref['Para birimi']);
  const a = bk.add('Açıklamalar', { cols: [30, 100] });
  [['Bu dosya', `${grupAd(g)} – basit yolcu listesi (tek sayfa). Doldurup Grup › Yolcular › “Excel yükle” ile yükleyin. Yüklemeden önce önizleme gösterilir.`],
   ['Paketten gelenler', 'Otel, konaklama tarihleri, yemek günleri, uçuşlar, program ve hizmet maliyetleri yolcunun paketinden gelir; burada yazılmaz.'],
   ['Paket', ps.length ? 'Açılır listeden: ' + ps.map(p => p.ad).join(' | ') : 'Bu grupta henüz paket yok. Önce Paketler bölümünden “Hazır paket seç” ile paket açın.'],
   ['Yolcu tipi', Object.values(YOLCU_TIP).map(t => t.ad).join(' | ') + '. Boşsa yetişkin.'],
   ['Oda tipi', 'Açılır listeden. Listede yoksa “8 kişilik” gibi yazılabilir.'],
   ['Özel satış bedeli', 'Boş bırakılırsa paketin bedeli yazılır (yolcu tipi ve oda tipine göre). Yalnız kişiye özel fiyat için doldurun.'],
   ['Telefon, TC, pasaport', 'Hücreler metin biçimindedir; baştaki sıfırlar kaybolmaz. Telefon: 0533 198 07 81, yabancı numara ülke koduyla (+966 …). TC 11 hane.'],
   ['Tarihler', 'GG.AA.YYYY (ör. 10.01.2027)'],
   ['Mevcut yolcular', 'Gruptaki yolcular dosyada dolu gelir. TC, pasaport veya ad soyad + telefonla eşleşen kişi yeniden kaydedilmez; aynı dosyayı tekrar yüklemek mükerrer kayıt oluşturmaz.'],
   ['Kişiye özel farklılık', 'Farklı otel, tarih, yemek günü veya hizmet gerekiyorsa yükledikten sonra yolcu kartından “Paket / oda / satış düzenle” ile değiştirin.'],
   ['Kapsamlı Excel', 'Paket, otel, uçuş, hizmet ve programı da Excel’le girmek isterseniz grup ekranındaki “Kapsamlı Excel’i indir” (7 sayfa) kullanılır. İkisi aynı kayıtlara yazar.']
  ].forEach(([x, y], i) => { XW.put(a, i + 1, 0, x, 'txB'); XW.put(a, i + 1, 1, y, 'tx'); });
  return XW.build(bk, 'Basit yolcu Excel');
}
ACT.basitExcelIndir = () => { const g = grupBul(ST.grupId); if (!g) throw new Error('Önce grup seçin'); indir(basitExcelKitabi(g), `Basit yolcu Excel ${g.kod || ''}.xlsx`.replace(' .', '.')); };
