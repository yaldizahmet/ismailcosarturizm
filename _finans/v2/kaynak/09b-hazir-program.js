'use strict';
/* =====================================================================
   UMRE FİNANS – HAZIR PROGRAMLAR (gün sırasına göre program şablonları)
   Bir grubun programı "Programı şablon olarak kaydet" ile 1. gün, 2. gün… şeklinde saklanır; başka bir gruba
   "Hazır program seç" ile 1. gün tarihi verilerek kopyalanır. Şablon değişikliği eski grupları etkilemez.
   Pakete özel satır paket adıyla saklanır; uygulanan grupta aynı adlı paket varsa ona, yoksa bütün paketlere uygulanır.
   Kayıtlar silinmez, iptal edilir (sunucu kuralı).
   ===================================================================== */
/* ---------------- HAZIR PROGRAM ŞABLONLARI ----------------
   Satır: { gun (1 = başlangıç günü), saat, baslik, yer, konum, aciklama, paketAdlari: [paket adı] }
   Uygulamada: tarih = başlangıç + (gün − 1). Satırın paket adı varsa gruptaki aynı adlı paketlere, yoksa bütün paketlere. */
const programSablonlari = () => (DB().programSablonlari || []).filter(aktif);
function grupBaslangici(g) { return (DB().paketler.filter(p => p.grupId === g.id && aktif(p) && p.gidis).map(p => p.gidis).sort()[0]) || g.baslangic || ''; }
/* "13 gece 14 gün (2)" ile "13 gece 14 gün" aynı sayılır (aynı hazır paketten açılmış paketler) */
const paketKokAdi = a => sade(String(a || '').replace(/\s*\(\d+\)$/, ''));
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
        const adlar = (r.paketAdlari || []).map(paketKokAdi); const pk = adlar.length ? ps.filter(p => adlar.includes(paketKokAdi(p.ad))).map(p => p.id) : [];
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
    <div class="not">${l.length} satır gün sırasıyla (1. gün, 2. gün…) kaydedilir. Pakete özel satırlar paket adıyla saklanır; başka grupta aynı adlı pakete uygulanır, yoksa ortak olur.</div>`, {
    kaydetYazi: 'Şablonu kaydet', kaydet: el => {
      const v = oku(el); const ad = adDuzelt(v.ad); const H = [];
      if (!ad) H.push('Şablon adı girilmemiş'); if (!v.baslangic) H.push('1. gün tarihini girin');
      if (programSablonlari().some(s => sade(s.ad) === sade(ad))) H.push('Bu adla başka bir hazır program var');
      const once = l.filter(x => x.tarih < v.baslangic); if (v.baslangic && once.length) H.push(`${once.length} satır 1. günden önce; 1. günü daha erken seçin`);
      if (H.length) { pMesaj(el, H); return false; }
      const satirlar = l.slice().sort((a, b) => (a.tarih + (a.saat || '')).localeCompare(b.tarih + (b.saat || ''))).map(x => {
        const adlar = (x.paketler || []).map(id => (paketBul(id) || {}).ad).filter(Boolean);
        return { gun: gunFarki(v.baslangic, x.tarih) + 1, saat: x.saat || '', baslik: x.baslik, yer: x.yer || '', konum: x.konum || '', aciklama: x.aciklama || '', paketAdlari: [...new Set(adlar.map(a => a.replace(/\s*\(\d+\)$/, '')))] };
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
