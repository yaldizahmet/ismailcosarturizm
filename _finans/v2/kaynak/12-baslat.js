'use strict';
/* =====================================================================
   UMRE FİNANS V1.6 – DIŞ ARAYÜZ (ana yönetime yerleştirme noktası)
   window.UmreFinans.baslat({ kok, adapter, anaSistem, gorunum: 'finans' | 'grup', grupId })
   - gorunum 'finans': beş ana menülü finans ekranı (ana yönetimdeki Finans ve Maliyet menüsüne bağlanır)
   - gorunum 'grup'  : yalnız Grup Maliyetleri paneli (ana yönetimdeki Grup Düzenle ekranının altına)
   Aynı sayfada tek örnek çalışır.
   ===================================================================== */
/* Misafir uygulaması için paket bilgisi: maliyet, kâr, firma ve fiyat bilgisi İÇERMEZ */
function misafirPaketBilgisi(db, yolcuId) {
  const k = (db.katilim || []).find(x => x.yolcuId === yolcuId && aktif(x)); if (!k) return null;
  const p = (db.paketler || []).find(x => x.id === k.paketId);
  // program: pakete özel satırlar + işaretsiz (bütün paketlere ait) satırlar; başka paketin satırı verilmez
  const program = (db.programlar || []).filter(x => x.grupId === k.grupId && aktif(x) && (!(x.paketler || []).length || (p && x.paketler.includes(p.id))))
    .sort((a, b) => (a.tarih + (a.saat || '')).localeCompare(b.tarih + (b.saat || ''))).map(x => ({ tarih: x.tarih, saat: x.saat || '', baslik: x.baslik, yer: x.yer || '', konum: x.konum || '', aciklama: x.aciklama || '' }));
  if (!p) return { paket: null, program };
  const otel = id => { const o = (db.host.oteller || []).find(x => x.id === id); return o ? { ad: o.ad, adres: o.adres, adresAr: o.adresAr, telefon: o.telefon, harita: o.harita, konum: o.konum } : null; };
  const ucus = y => ({ no: p['ucus' + y + 'No'] || '', guzergah: p['ucus' + y + 'Guzergah'] || '', tarih: p['ucus' + y + 'Tarih'] || '', kalkis: p['ucus' + y + 'Kalkis'] || '', varis: p['ucus' + y + 'Varis'] || '', yazi: ucusYazi(p, y) });
  return { paket: { id: p.id, ad: p.ad, gidis: p.gidis, donus: p.donus, ucusGidis: ucusYazi(p, 'Gidis'), ucusDonus: ucusYazi(p, 'Donus'), gidisUcusu: ucus('Gidis'), donusUcusu: ucus('Donus'), dahilHizmetler: paketHizmetAdlari(db, p.id), not: p.hizmetler || '' },
    mekke: { otel: otel(p.mekkeOtelId), giris: p.mekkeGiris, cikis: p.mekkeCikis, gece: paketGece(p, 'mekke'), oda: (k.mekke || {}).oda ? (ODA[k.mekke.oda] || {}).ad : '', odaNo: (k.mekke || {}).no || '' },
    medine: { otel: otel(p.medineOtelId), giris: p.medineGiris, cikis: p.medineCikis, gece: paketGece(p, 'medine'), oda: (k.medine || {}).oda ? (ODA[k.medine.oda] || {}).ad : '', odaNo: (k.medine || {}).no || '' }, program };
}
const UmreFinans = {
  surum: SURUM,
  async baslat({ kok, adapter, anaSistem, gorunum = 'finans', grupId = '', ekran = '' }) {
    if (!adapter || !anaSistem) throw new Error('UmreFinans.baslat: adapter ve anaSistem zorunludur');
    UI.kok = typeof kok === 'string' ? document.querySelector(kok) : kok;
    if (!UI.kok) throw new Error('UmreFinans.baslat: kök öğe bulunamadı');
    UI.kok.classList.add('uf'); UI.gorunum = gorunum; ST.grupId = grupId; if (gorunum === 'grup') ST.bolum = 'ozet'; if (ekran === 'hazir') ST.menu = 'hazir';
    await Store.baslat({ adapter, anaSistem });
    Store.hataDinleyici = e => bildir('Kayıt sunucuya yazılamadı: ' + e.message + ' – Sayfayı yenileyip işlemi kontrol edin.', true);
    if (!UI.bagli) { olaylariBagla(); UI.bagli = true; }
    if (Yetki.var('finans_goruntule')) anaSistemleEsitle();
    ciz();
    return this;
  },
  async yenile() { await Store.anaSistemYenile(); if (Yetki.var('finans_goruntule')) anaSistemleEsitle(); ciz(); },
  grupMaliyetleriniAc(kok, grupId, ops) { return this.baslat({ ...ops, kok, gorunum: 'grup', grupId }); },
  aktarim: { aktarimGeriAl: typeof aktarimGeriAl === 'function' ? aktarimGeriAl : null },
  motor: { grupHesapla, genelDurum, yolcuDurum, hizmetDurum, hesapOzet, rapor, telefon, tcKimlik, pasaport, misafirPaketBilgisi, paketSatisFiyati },
  adaptorler: { LocalAdapter, MemoryAdapter, OrnekAnaSistem }, bosVeri,
  Store, Yetki
};
if (typeof window !== 'undefined') window.UmreFinans = UmreFinans;
