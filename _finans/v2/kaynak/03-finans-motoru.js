'use strict';
/* =====================================================================
   UMRE FİNANS V1.6 – KATMAN 3: FİNANS MOTORU (saf hesaplama, DOM yok)
   - Yolcu borcu = katılım kaydındaki satış bedeli (ayrı borç kaydı yok → mükerrer borç oluşamaz).
   - Firma borcu = maliyet kaleminin güncel toplamı (ayrı borç kaydı yok → mükerrer borç oluşamaz).
   - Tahsilat ve ödemeler kendi kur görüntüsüyle saklanır; geçmiş kayıtlar yeni kurla değişmez.
   - Kayıtlar silinmez; "iptal" durumu ve iptal nedeniyle işaretlenir.
   ===================================================================== */
const TAHSILAT_TUR = { tahsilat: 'Tahsilat', iade: 'İade (yolcuya geri ödeme)' };
const YONTEM_ODEME = { nakit: 'Nakit', banka: 'Banka' };
const isaret = t => t.tur === 'iade' ? -1 : 1;

/* ---------- YOLCU ---------- */
function tahsilatUSD(t) { return isaret(t) * usdOf(num(t.tutar), t.pb, t.kur); }
function yolcuTahsilatlari(db, katilimId) { return (db.tahsilatlar || []).filter(t => t.katilimId === katilimId); }
function yolcuDurum(db, k, G) {
  const y = G && G.yolcular[k.id];
  const iptal = k.durum === 'iptal';
  const satisPb = k.satisPb || 'USD';
  const satis = iptal ? (girildi(k.iptalBedeli) ? num(k.iptalBedeli) : 0) : (girildi(k.satis) ? num(k.satis) : null);
  const satisUSD = satis === null ? null : usdOf(satis, satisPb, k.kur);
  const ts = yolcuTahsilatlari(db, k.id).filter(aktif);
  const tahsilUSD = sum(ts, tahsilatUSD);
  const tahsilPb = sum(ts, t => isaret(t) * cevir(num(t.tutar), t.pb, satisPb, t.kur));
  return {
    k, iptal, satis, satisPb, satisUSD, tahsilUSD, tahsilPb,
    kalanUSD: satisUSD === null ? null : satisUSD - tahsilUSD,
    kalanPb: satis === null ? null : satis - tahsilPb,
    fazla: satisUSD !== null && tahsilUSD - satisUSD > 0.005,
    maliyetUSD: y ? y.guncel : null, karUSD: y && satisUSD !== null ? satisUSD - y.guncel : null, kesin: y ? y.kesin && !y.eksik : false
  };
}

/* ---------- FİRMA / HİZMET ---------- */
function odemeUSD(o) { return usdOf(num(o.tutar), o.pb, o.kur); }
function dagitimlar(db, maliyetId) {
  const out = [];
  (db.odemeler || []).filter(aktif).forEach(o => (o.dagitim || []).forEach(d => { if (d.maliyetId === maliyetId) out.push({ o, d }); }));
  return out;
}
/* Hizmet (maliyet kalemi) borç durumu. Borç kalemin para biriminde izlenir; kur farkı ayrı hesaplanır. */
function hizmetDurum(db, r) {
  const m = r.m;
  const ds = dagitimlar(db, m.id);
  const odenenUSD = sum(ds, x => usdOf(num(x.d.tutar), x.o.pb, x.o.kur));
  const odenenPb = sum(ds, x => cevir(num(x.d.tutar), x.o.pb, m.pb, x.o.kur));
  const borcPb = r.toplam;                 // null → eksik
  const kalanPb = borcPb === null ? null : borcPb - odenenPb;
  const kalanUSD = kalanPb === null ? null : usdOf(kalanPb, m.pb, m.kur);
  const kurFarkiUSD = usdOf(odenenPb, m.pb, m.kur) - odenenUSD; // + → kur lehimize, − → aleyhimize
  const durum = borcPb === null ? 'eksik' : kalanPb <= 0.005 ? (kalanPb < -0.005 ? 'fazla' : 'odendi') : odenenPb > 0.005 ? 'kismi' : 'odenmedi';
  return { r, m, borcPb, borcUSD: r.toplamUSD, odenenPb, odenenUSD, kalanPb, kalanUSD, kurFarkiUSD, durum, odemeler: ds };
}
const ODEME_DURUM = { odenmedi: 'Ödenmedi', kismi: 'Kısmen ödendi', odendi: 'Ödendi', fazla: 'Fazla ödendi', eksik: 'Tutar eksik' };
function odemeDagitilan(o) { return sum(o.dagitim || [], d => num(d.tutar)); }
function odemeAvans(o) { return num(o.tutar) - odemeDagitilan(o); } // mahsup edilmemiş kısım (ödeme para biriminde)

/* ---------- KASA VE BANKA ---------- */
function hesapHareketleri(db, hesapId) {
  const h = (db.hesaplar || []).find(x => x.id === hesapId); if (!h) return [];
  const L = [];
  const yolcuAd = kId => { const k = (db.katilim || []).find(x => x.id === kId); const y = k && (db.host.yolcular || []).find(x => x.id === k.yolcuId); return y ? adDuzelt(y.ad + ' ' + y.soyad) : ''; };
  const firmaAd = id => ((db.firmalar || []).find(f => f.id === id) || {}).ad || '';
  if (num(h.acilis)) L.push({ tarih: h.acilisTarihi || '', tur: 'Açılış bakiyesi', aciklama: '', giris: num(h.acilis) > 0 ? num(h.acilis) : 0, cikis: num(h.acilis) < 0 ? -num(h.acilis) : 0, grupId: '', ilgili: '', kaynak: 'acilis' });
  (db.tahsilatlar || []).filter(t => aktif(t) && t.hesapId === hesapId).forEach(t => L.push({ tarih: t.tarih, tur: t.tur === 'iade' ? 'Yolcu iadesi' : 'Yolcu tahsilatı', aciklama: t.aciklama || '', giris: t.tur === 'iade' ? 0 : num(t.tutar), cikis: t.tur === 'iade' ? num(t.tutar) : 0, grupId: t.grupId, ilgili: yolcuAd(t.katilimId), kaynak: 'tahsilat', id: t.id }));
  (db.odemeler || []).filter(o => aktif(o) && o.hesapId === hesapId).forEach(o => L.push({ tarih: o.tarih, tur: 'Firma ödemesi', aciklama: o.aciklama || '', giris: 0, cikis: num(o.tutar), grupId: o.grupId || '', ilgili: firmaAd(o.firmaId), kaynak: 'odeme', id: o.id }));
  (db.transferler || []).filter(aktif).forEach(t => {
    if (t.kaynakId === hesapId) L.push({ tarih: t.tarih, tur: 'Transfer (çıkış)', aciklama: t.aciklama || '', giris: 0, cikis: num(t.tutar), grupId: '', ilgili: ((db.hesaplar.find(x => x.id === t.hedefId)) || {}).ad || '', kaynak: 'transfer', id: t.id });
    if (t.hedefId === hesapId) L.push({ tarih: t.tarih, tur: 'Transfer (giriş)', aciklama: t.aciklama || '', giris: girildi(t.hedefTutar) ? num(t.hedefTutar) : num(t.tutar), cikis: 0, grupId: '', ilgili: ((db.hesaplar.find(x => x.id === t.kaynakId)) || {}).ad || '', kaynak: 'transfer', id: t.id });
  });
  (db.digerHareket || []).filter(d => aktif(d) && d.hesapId === hesapId).forEach(d => L.push({ tarih: d.tarih, tur: d.yon === 'giris' ? 'Diğer gelir' : 'Diğer gider', aciklama: d.aciklama || '', giris: d.yon === 'giris' ? num(d.tutar) : 0, cikis: d.yon === 'giris' ? 0 : num(d.tutar), grupId: d.grupId || '', ilgili: '', kaynak: 'diger', id: d.id }));
  L.sort((a, b) => (a.kaynak === 'acilis' ? -1 : b.kaynak === 'acilis' ? 1 : String(a.tarih).localeCompare(String(b.tarih))));
  let b = 0; L.forEach(x => { b += x.giris - x.cikis; x.bakiye = b; });
  return L;
}
function hesapOzet(db, hesapId) {
  const L = hesapHareketleri(db, hesapId);
  return { acilis: sum(L.filter(x => x.kaynak === 'acilis'), x => x.giris - x.cikis), giris: sum(L.filter(x => x.kaynak !== 'acilis'), x => x.giris), cikis: sum(L.filter(x => x.kaynak !== 'acilis'), x => x.cikis), bakiye: L.length ? L[L.length - 1].bakiye : 0, hareket: L };
}

/* ---------- GENEL DURUM ----------
   Kâr = Toplam satış − Toplam maliyet
   Kalan alacak = Toplam satış − Net tahsilat
   Kalan firma borcu = Toplam firma maliyeti − Mahsup edilen net firma ödemeleri
   Net para girişi = Net tahsilat − Net firma ödemeleri (kasa/banka bakiyesi değildir) */
function genelDurum(db, secim = {}) {
  const gruplar = (db.host.gruplar || []).filter(g => (!secim.grupId || g.id === secim.grupId) && (!secim.sirketId || g.sirketId === secim.sirketId));
  const R = { satis: 0, maliyet: 0, kar: 0, tahsil: 0, kalanAlacak: 0, odenen: 0, mahsup: 0, kalanBorc: 0, netGiris: 0, eksikKalem: 0, satisEksik: 0, borclu: 0, devreden: 0, kesin: true, gruplar: [] };
  gruplar.forEach(g => {
    const G = grupHesapla(db, g.id);
    const ks = (db.katilim || []).filter(k => k.grupId === g.id);
    const yd = ks.map(k => yolcuDurum(db, k, G));
    const satis = sum(yd, y => y.satisUSD || 0) ;
    const tahsil = sum(yd, y => y.tahsilUSD);
    const hd = Object.values(G.kalemler).map(r => hizmetDurum(db, r));
    const mahsup = sum(hd, h => h.odenenUSD);
    // gruba bağlı ödemelerin mahsup edilmemiş (avans) kısmı
    const avans = sum((db.odemeler || []).filter(o => aktif(o) && o.grupId === g.id), o => usdOf(odemeAvans(o), o.pb, o.kur));
    const odenen = mahsup + avans;
    const borclu = yd.filter(y => !y.iptal && y.kalanUSD > 0.005).length;
    const ga = (db.grupAyarlari || []).find(a => a.id === g.id) || {}; const devreden = sum((ga.devreden || []).filter(aktif), d => usdOf(num(d.tutar), d.pb || 'USD', d.kur));
    const x = { grup: g, G, borclu, devreden, satis, maliyet: G.maliyet, kar: G.kesin ? satis - G.maliyet : null, tahsil, kalanAlacak: satis - tahsil, odenen, mahsup, avans, kalanBorc: G.maliyet - mahsup, netGiris: tahsil - odenen, eksikKalem: G.eksikKalem, satisEksik: G.satisEksik, kesin: G.kesin };
    R.gruplar.push(x);
    ['satis', 'maliyet', 'tahsil', 'kalanAlacak', 'odenen', 'mahsup', 'kalanBorc', 'netGiris', 'eksikKalem', 'satisEksik', 'borclu', 'devreden'].forEach(f => R[f] += x[f]);
    if (!x.kesin) R.kesin = false;
    R.kar = R.kar === null || x.kar === null ? null : R.kar + x.kar;
  });
  return R;
}

/* ---------- KONTROLLER (kayıttan önce) ---------- */
function kontrolTahsilat(db, t) {
  const H = [], U = [];
  const h = (db.hesaplar || []).find(x => x.id === t.hesapId);
  const k = (db.katilim || []).find(x => x.id === t.katilimId);
  if (!k) H.push('Yolcu seçilmemiş');
  if (!h) H.push('Kasa veya banka hesabı seçilmemiş');
  if (!t.tarih) H.push('Tarih girilmemiş');
  if (!(num(t.tutar) > 0)) H.push('Tutar sıfırdan büyük olmalı');
  if (h && t.pb !== h.pb) H.push(`Seçilen hesap ${PB_AD[h.pb]} hesabı; tahsilat ${PB_AD[h.pb]} olarak girilmeli`);
  if (!(kurDeger(t.kur, t.pb) > 0) || (k && !(kurDeger(t.kur, k.satisPb || 'USD') > 0))) H.push('Döviz kuru girilmemiş');
  const g = k && (db.host.gruplar || []).find(x => x.id === k.grupId);
  if (g && g.sirketFinansta && !g.sirketId) H.push('Grubun şirketi seçilmemiş; önce Grup Maliyetleri ekranının üstünden şirketi seçin');
  if (h && g && g.sirketId && h.sirketId !== g.sirketId) H.push('Hesap, grubun bağlı olduğu şirkete ait değil');
  if (t.yontem === 'banka' && h && h.tur !== 'banka') U.push('Yöntem banka ama seçilen hesap kasa');
  const ayni = (db.tahsilatlar || []).filter(x => aktif(x) && x.id !== t.id && x.katilimId === t.katilimId && x.tarih === t.tarih && yakin(num(x.tutar), num(t.tutar)) && x.pb === t.pb && x.tur === t.tur);
  if (ayni.length) U.push('Aynı yolcu için aynı gün, aynı tutarda kayıt var (mükerrer olabilir)');
  if (k && t.tur === 'iade') { const d = yolcuDurum(db, k); if (usdOf(num(t.tutar), t.pb, t.kur) - d.tahsilUSD > 0.005) H.push('İade tutarı yolcudan alınan net tahsilattan büyük'); }
  return { hatalar: H, uyarilar: U };
}
function kontrolOdeme(db, o, G_by) {
  const H = [], U = [];
  const h = (db.hesaplar || []).find(x => x.id === o.hesapId);
  if (!o.firmaId) H.push('Firma seçilmemiş');
  if (!h) H.push('Ödemenin çıktığı kasa veya banka hesabı seçilmemiş');
  if (!o.tarih) H.push('Tarih girilmemiş');
  if (!(num(o.tutar) > 0)) H.push('Tutar sıfırdan büyük olmalı');
  if (h && o.pb !== h.pb) H.push(`Seçilen hesap ${PB_AD[h.pb]} hesabı; ödeme ${PB_AD[h.pb]} olarak girilmeli`);
  if (!(kurDeger(o.kur, o.pb) > 0)) H.push('Döviz kuru girilmemiş');
  const dag = (o.dagitim || []).filter(d => num(d.tutar) !== 0);
  if (dag.some(d => num(d.tutar) < 0)) H.push('Dağıtım tutarı negatif olamaz');
  if (odemeDagitilan(o) - num(o.tutar) > 0.005) H.push('Hizmetlere dağıtılan toplam ödeme tutarını aşıyor');
  const ids = dag.map(d => d.maliyetId); if (new Set(ids).size !== ids.length) H.push('Aynı hizmet dağıtımda birden fazla kez seçilmiş');
  dag.forEach(d => {
    const m = (db.maliyetler || []).find(x => x.id === d.maliyetId);
    if (!m) { H.push('Dağıtımda bulunamayan hizmet var'); return; }
    if (m.durum === 'iptal') H.push(`${m.ad}: iptal edilmiş hizmete ödeme dağıtılamaz`);
    if (h && m.sirketId && m.sirketId !== h.sirketId) H.push(`${m.ad}: hizmet başka şirkete ait; ödeme o şirketin hesabından yapılmalı`);
    if (m.firmaId && o.firmaId && m.firmaId !== o.firmaId) U.push(`${m.ad}: hizmet başka firmaya kayıtlı`);
    if (!(kurDeger(o.kur, m.pb) > 0)) H.push(`${m.ad}: ödemenin kur bilgisinde ${PB_AD[m.pb]} kuru yok`);
    const G = G_by ? G_by(m.grupId) : grupHesapla(db, m.grupId);
    const r = G.kalemler[m.id];
    if (r) {
      const once = hizmetDurum({ ...db, odemeler: (db.odemeler || []).filter(x => x.id !== o.id) }, r);
      const bu = cevir(num(d.tutar), o.pb, m.pb, o.kur);
      if (once.kalanPb !== null && bu - once.kalanPb > 0.005) U.push(`${m.ad}: dağıtılan tutar kalan borçtan ${para(bu - once.kalanPb, m.pb)} fazla`);
    }
  });
  if (!dag.length) U.push('Ödeme hiçbir hizmete dağıtılmadı; avans olarak izlenecek');
  const ayni = (db.odemeler || []).filter(x => aktif(x) && x.id !== o.id && x.firmaId === o.firmaId && x.tarih === o.tarih && yakin(num(x.tutar), num(o.tutar)) && x.pb === o.pb);
  if (ayni.length) U.push('Aynı firmaya aynı gün, aynı tutarda ödeme var (mükerrer olabilir)');
  return { hatalar: H, uyarilar: U };
}
function kontrolTransfer(db, t) {
  const H = [];
  const a = (db.hesaplar || []).find(x => x.id === t.kaynakId), b = (db.hesaplar || []).find(x => x.id === t.hedefId);
  if (!a || !b) H.push('Kaynak ve hedef hesap seçilmeli');
  if (a && b && a.id === b.id) H.push('Kaynak ve hedef hesap aynı olamaz');
  if (a && b && a.sirketId !== b.sirketId) H.push('Şirketler arası transfer bu ekrandan yapılamaz (şirket ayrımı)');
  if (!(num(t.tutar) > 0)) H.push('Tutar sıfırdan büyük olmalı');
  if (a && b && a.pb !== b.pb && !(num(t.hedefTutar) > 0)) H.push('Farklı para birimli hesaplar arasında hedef tutarı girilmeli');
  if (!t.tarih) H.push('Tarih girilmemiş');
  return { hatalar: H, uyarilar: [] };
}
function kontrolMaliyet(db, m) {
  const H = [], U = [];
  if (!m.ad) H.push('Hizmet adı girilmemiş');
  if (!m.yontem) H.push('Hesaplama yöntemi seçilmemiş');
  if (!PB.includes(m.pb)) H.push('Para birimi seçilmemiş');
  if (!(kurDeger(m.kur, m.pb) > 0)) H.push('Döviz kuru girilmemiş');
  const ayni = (db.maliyetler || []).filter(x => aktif(x) && x.id !== m.id && x.grupId === m.grupId && x.kalem === m.kalem && (x.firmaId || '') === (m.firmaId || '') && (x.otelId || '') === (m.otelId || '') && JSON.stringify([...(x.paketler || [])].sort()) === JSON.stringify([...(m.paketler || [])].sort()));
  if (ayni.length) U.push('Bu grupta aynı paketler için aynı firmadan aynı hizmet zaten var (aynı maliyet iki kez hesaplanabilir)');
  ['fiyat', 'gercekFiyat', 'ilaveGecelik', 'gercekIlaveGecelik'].forEach(f => { if (girildi(m[f]) && num(m[f]) < 0) H.push('Fiyat negatif olamaz'); });
  (m.odalar || []).forEach(r => { if (num(r.adet) < 0 || (girildi(r.gecelik) && num(r.gecelik) < 0)) H.push('Oda adedi veya fiyatı negatif olamaz'); });
  return { hatalar: [...new Set(H)], uyarilar: U };
}
/* Maliyet kalemi iptali: üzerine ödeme dağıtılmışsa önce dağıtım başka hizmete aktarılmalı */
function maliyetIptalEdilebilir(db, m) { const ds = dagitimlar(db, m.id); return ds.length ? `Bu hizmete ${ds.length} ödeme dağıtılmış. Önce ödeme dağıtımını değiştirin.` : ''; }
/* Yolcu katılımının iptali: tahsilatlar korunur, satış yerine iptal bedeli (varsa) borç olur */
