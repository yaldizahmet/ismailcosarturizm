'use strict';
/* =====================================================================
   UMRE FİNANS V1.6 – KATMAN 7: RAPORLAR (saf; tablo verisi üretir, DOM yok)
   Her rapor: { ad, kolonlar:[{b, t:'t'|'p'|'d'|'s'}], satirlar:[[...]], toplam:[...]|null, not }
   t: t=metin, p=para (sayı), d=tarih (YYYY-AA-GG), s=sayı
   Kâr marjı, yüzde ve grafik kullanılmaz (V1.6 kuralı).
   ===================================================================== */
const RAPORLAR = {
  grup: 'Grup kâr-zarar raporu', paket: 'Paket maliyet ve kâr raporu', kisi: 'Kişi başı maliyet ve kâr raporu',
  yolcu: 'Yolcu borç ve tahsilat raporu', firma: 'Firma borç ve ödeme raporu', hizmet: 'Hizmet bazında maliyet raporu',
  kasa: 'Kasa ve banka hareketleri', doviz: 'Döviz bazında hesap bakiyeleri', denetim: 'İşlem geçmişi'
};
const RAPOR_YETKI = { grup: ['kar_zarar', 'alis_fiyati'], paket: ['kar_zarar', 'alis_fiyati'], kisi: ['kar_zarar', 'alis_fiyati'], yolcu: [], firma: ['alis_fiyati'], hizmet: ['alis_fiyati'], kasa: ['kasa_banka'], doviz: ['kasa_banka'], denetim: ['iptal_islem'] };

function raporGruplari(db, f) {
  return (db.host.gruplar || []).filter(g => (!f.grupId || g.id === f.grupId) && (!f.sirketId || g.sirketId === f.sirketId)
    && (!f.bas || !g.bitis || g.bitis >= f.bas) && (!f.bit || !g.baslangic || g.baslangic <= f.bit));
}
const sirketAd = (db, id) => ((db.sirketler || []).find(s => s.id === id) || {}).ad || id || '';
const firmaAdi = (db, id) => ((db.firmalar || []).find(x => x.id === id) || {}).ad || 'Firma seçilmemiş';
const durumYazi = (kesin, eksik) => eksik ? 'Eksik maliyet var – kesin değil' : kesin ? 'Kesin' : 'Tahmini maliyet içeriyor';

function rapor(db, tur, f = {}) {
  const gr = raporGruplari(db, f);
  const R = { ad: RAPORLAR[tur], kolonlar: [], satirlar: [], toplam: null, not: '' };
  const K = (...a) => a.map(x => typeof x === 'string' ? { b: x, t: 't' } : x);
  const P = b => ({ b, t: 'p' }), S = b => ({ b, t: 's' }), D = b => ({ b, t: 'd' });
  if (tur === 'grup') {
    R.kolonlar = K('Grup kodu', 'Grup', 'Şirket', S('Ücretli'), S('Ücretsiz'), S('Personel'), P('Satış USD'), P('Tahmini maliyet USD'), P('Gerçekleşen maliyet USD'), P('Güncel maliyet USD'), P('Boş yatak USD'), P('Kâr / zarar USD'), 'Durum');
    gr.forEach(g => { const G = grupHesapla(db, g.id); R.satirlar.push([g.kod || '', g.ad || '', sirketAd(db, g.sirketId), G.kisi.ucretli, G.kisi.ucretsiz, G.kisi.personel, G.satis, G.tahmini, G.gercek, G.maliyet, G.bos, G.kar, durumYazi(G.kesin, G.eksikKalem > 0 || G.satisEksik > 0)]); });
    R.toplam = ['Toplam', '', '', ...[3, 4, 5, 6, 7, 8, 9, 10, 11].map(i => sum(R.satirlar, r => r[i])), ''];
  } else if (tur === 'paket') {
    R.kolonlar = K('Grup', 'Paket', S('Ücretli'), S('Ücretsiz'), S('Personel'), P('Satış USD'), P('Maliyet USD'), P('Boş yatak USD'), P('Kâr / zarar USD'), P('Kişi başı maliyet USD'), 'Durum');
    gr.forEach(g => { const G = grupHesapla(db, g.id); Object.values(G.paketler).filter(p => !f.paketId || p.id === f.paketId).forEach(p => R.satirlar.push([g.kod || g.ad, p.ad, p.kisi.ucretli, p.kisi.ucretsiz, p.kisi.personel, p.satis, p.maliyet, p.bos, p.kar, p.toplamKisi ? p.maliyet / p.toplamKisi : 0, durumYazi(p.kesin, p.eksik || p.satisEksik > 0)])); });
    R.toplam = ['Toplam', '', ...[2, 3, 4, 5, 6, 7, 8].map(i => sum(R.satirlar, r => r[i])), '', ''];
    R.not = 'Paket maliyetine o paketin boş yatak maliyeti dahildir. Hiçbir pakete dağıtılamayan ortak maliyetler grup raporunda görünür.';
  } else if (tur === 'kisi') {
    R.kolonlar = K('Ad soyad', 'Grup', 'Paket', 'Yolcu tipi', 'Sınıf', P('Satış USD'), P('Tahmini maliyet USD'), P('Gerçekleşen maliyet USD'), P('Güncel maliyet USD'), P('Kâr / zarar USD'), 'Durum');
    gr.forEach(g => { const G = grupHesapla(db, g.id); Object.values(G.yolcular).filter(y => !f.paketId || y.k.paketId === f.paketId).forEach(y => R.satirlar.push([y.ad, g.kod || g.ad, ((db.paketler || []).find(p => p.id === y.k.paketId) || {}).ad || 'Paket seçilmemiş', (YOLCU_TIP[y.k.tip] || {}).ad || '', SINIF[y.sinif], y.satisUSD, y.tahmini, y.gercek, y.guncel, y.kar, durumYazi(y.kesin, y.eksik || y.satisEksik)])); });
    R.toplam = ['Toplam', '', '', '', '', ...[5, 6, 7, 8, 9].map(i => sum(R.satirlar, r => r[i] || 0)), ''];
  } else if (tur === 'yolcu') {
    R.kolonlar = K('Ad soyad', 'Grup', 'Paket', 'Satış para birimi', P('Satış'), P('Tahsil edilen'), P('Kalan'), P('Satış USD'), P('Tahsil USD'), P('Kalan USD'), 'Durum');
    gr.forEach(g => (db.katilim || []).filter(k => k.grupId === g.id && (!f.paketId || k.paketId === f.paketId)).forEach(k => {
      const d = yolcuDurum(db, k); const y = (db.host.yolcular || []).find(x => x.id === k.yolcuId) || {};
      R.satirlar.push([adDuzelt((y.ad || '') + ' ' + (y.soyad || '')), g.kod || g.ad, ((db.paketler || []).find(p => p.id === k.paketId) || {}).ad || '', PB_AD[d.satisPb], d.satis, d.tahsilPb, d.kalanPb, d.satisUSD, d.tahsilUSD, d.kalanUSD, d.iptal ? 'İptal' : d.satis === null ? 'Satış bedeli girilmemiş' : d.fazla ? 'Fazla ödeme' : d.kalanUSD <= 0.005 ? 'Ödendi' : d.tahsilUSD > 0 ? 'Kısmen ödendi' : 'Ödenmedi']);
    }));
    R.toplam = ['Toplam', '', '', '', '', '', '', ...[7, 8, 9].map(i => sum(R.satirlar, r => r[i] || 0)), ''];
    R.not = 'Satış, tahsil ve kalan sütunları yolcunun satış para birimindedir; toplamlar yalnızca USD sütunlarında alınır.';
  } else if (tur === 'firma' || tur === 'hizmet') {
    const satir = [];
    gr.forEach(g => { const G = grupHesapla(db, g.id); Object.values(G.kalemler).forEach(r => { if (f.firmaId && r.m.firmaId !== f.firmaId) return; if (f.paketId && r.m.paketler && r.m.paketler.length && !r.m.paketler.includes(f.paketId)) return; satir.push({ g, G, r, h: hizmetDurum(db, r) }); }); });
    const paketAd = m => m.paketler && m.paketler.length ? m.paketler.map(id => ((db.paketler || []).find(p => p.id === id) || {}).ad).join(', ') : 'Tüm paketler';
    if (tur === 'firma') {
      R.kolonlar = K('Firma', 'Grup', 'Hizmet', 'Paketler', 'Para birimi', P('Borç'), P('Ödenen'), P('Kalan'), P('Kalan USD'), P('Kur farkı USD'), 'Durum');
      satir.sort((a, b) => firmaAdi(db, a.r.m.firmaId).localeCompare(firmaAdi(db, b.r.m.firmaId), 'tr'));
      satir.forEach(x => R.satirlar.push([firmaAdi(db, x.r.m.firmaId), x.g.kod || x.g.ad, x.r.m.ad, paketAd(x.r.m), PB_AD[x.r.m.pb], x.h.borcPb, x.h.odenenPb, x.h.kalanPb, x.h.kalanUSD, x.h.kurFarkiUSD, ODEME_DURUM[x.h.durum]]));
      R.toplam = ['Toplam', '', '', '', '', '', '', '', sum(R.satirlar, r => r[8] || 0), sum(R.satirlar, r => r[9] || 0), ''];
      R.not = 'Kur farkı: hizmet borcunun kayıtlı kurla USD karşılığı ile ödeme günü kuruyla ödenen USD arasındaki fark. Artı değer şirket lehinedir.';
    } else {
      R.kolonlar = K('Hizmet', 'Kalem', 'Grup', 'Paketler', 'Firma', 'Yöntem', S('Hizmet alan kişi'), P('Tahmini USD'), P('Gerçekleşen USD'), P('Güncel USD'), 'Durum');
      satir.forEach(x => R.satirlar.push([x.r.m.ad, KALEM_AD[x.r.m.kalem] || '', x.g.kod || x.g.ad, paketAd(x.r.m), firmaAdi(db, x.r.m.firmaId), YONTEM[x.r.m.yontem] || '', x.r.alan, x.r.tahminiUSD, x.r.gercekUSD, x.r.toplamUSD, x.r.durum === 'gercek' ? 'Gerçekleşen' : x.r.durum === 'tahmini' ? 'Tahmini' : 'Eksik: ' + x.r.eksik.join('; ')]));
      R.toplam = ['Toplam', '', '', '', '', '', '', sum(R.satirlar, r => r[7] || 0), sum(R.satirlar, r => r[8] || 0), sum(R.satirlar, r => r[9] || 0), ''];
    }
  } else if (tur === 'kasa') {
    R.kolonlar = K('Hesap', 'Para birimi', D('Tarih'), 'İşlem', 'İlgili yolcu / firma', 'Grup', 'Açıklama', P('Giriş'), P('Çıkış'), P('Bakiye'));
    (db.hesaplar || []).filter(h => (!f.sirketId || h.sirketId === f.sirketId) && (!f.hesapId || h.id === f.hesapId)).forEach(h => hesapHareketleri(db, h.id).forEach(x => {
      if (f.bas && x.tarih && x.tarih < f.bas) return; if (f.bit && x.tarih && x.tarih > f.bit) return; if (f.grupId && x.grupId !== f.grupId) return;
      const g = (db.host.gruplar || []).find(z => z.id === x.grupId);
      R.satirlar.push([h.ad, PB_AD[h.pb], x.tarih, x.tur, x.ilgili, g ? g.kod || g.ad : '', x.aciklama, x.giris, x.cikis, x.bakiye]);
    }));
    R.not = 'Bakiye sütunu hesabın kendi para birimindedir.';
  } else if (tur === 'doviz') {
    R.kolonlar = K('Hesap', 'Şirket', 'Tür', 'Para birimi', P('Açılış'), P('Giriş'), P('Çıkış'), P('Bakiye'));
    (db.hesaplar || []).filter(h => aktif(h) && (!f.sirketId || h.sirketId === f.sirketId)).forEach(h => { const o = hesapOzet(db, h.id); R.satirlar.push([h.ad, sirketAd(db, h.sirketId), h.tur === 'banka' ? 'Banka' : 'Kasa', PB_AD[h.pb], o.acilis, o.giris, o.cikis, o.bakiye]); });
    PB.forEach(pb => { const s = R.satirlar.filter(r => r[3] === PB_AD[pb]); if (s.length) R.satirlar.push([`${PB_AD[pb]} toplamı`, '', '', PB_AD[pb], sum(s, r => r[4]), sum(s, r => r[5]), sum(s, r => r[6]), sum(s, r => r[7])]); });
    R.not = 'Farklı para birimleri birbirine eklenmez; her para birimi ayrı toplanır.';
  } else if (tur === 'denetim') {
    R.kolonlar = K('Zaman', 'Kullanıcı', 'Kayıt türü', 'İşlem', 'Kayıt', 'Neden', 'Değişen alanlar');
    (db.denetim || []).slice().reverse().filter(d => (!f.bas || d.zaman.slice(0, 10) >= f.bas) && (!f.bit || d.zaman.slice(0, 10) <= f.bit)).forEach(d => {
      const alanlar = d.once ? Object.keys(d.sonra || {}).filter(k => !['guncelleme', 'guncelleyen'].includes(k) && JSON.stringify(d.once[k]) !== JSON.stringify(d.sonra[k])).join(', ') : 'yeni kayıt';
      R.satirlar.push([d.zaman.replace('T', ' ').slice(0, 19), d.kullanici || d.kullaniciId, TABLO_AD[d.tablo] || d.tablo, d.islem, d.kayitId, d.neden || '', alanlar]);
    });
  }
  return R;
}
