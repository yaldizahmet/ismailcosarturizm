'use strict';
/* =====================================================================
   UMRE FİNANS V1.6 – YOLCU TAHSİLATLARI, FİRMA ÖDEMELERİ, KASA VE BANKA, RAPORLAR
   ===================================================================== */
const hesapSecici = (sirketId, sec, ad = 'hesapId') => `<select name="${ad}">${opt('', '— hesap seçin —', sec)}${DB().hesaplar.filter(h => aktif(h) && (!sirketId || h.sirketId === sirketId) && Yetki.sirketVar(h.sirketId)).map(h => opt(h.id, `${h.ad} (${PB_AD[h.pb]}${h.tur === 'banka' ? ' · banka' : ' · kasa'})`, sec)).join('')}</select>`;
function dekontOku(dosya) {
  return new Promise((res, rej) => {
    if (!dosya) return res(null);
    if (Store.adapter.dekontYukle) return Store.adapter.dekontYukle(dosya).then(yol => res({ ad: dosya.name, yol, depo: !!Store.adapter.dekontAc })).catch(rej);
    if (dosya.size > 400 * 1024) return res({ ad: dosya.name, not: 'Dosya 400 KB üzerinde; yalnız adı kaydedildi (test ortamı)' });
    const r = new FileReader(); r.onload = () => res({ ad: dosya.name, veri: r.result }); r.onerror = () => rej(new Error('Dekont okunamadı')); r.readAsDataURL(dosya);
  });
}
const dekontBag = x => x && x.dekont ? (x.dekont.depo ? `<button type="button" class="btn lnk" data-act="dekontAc" data-yol="${esc(x.dekont.yol)}">${esc(x.dekont.ad)}</button>` : x.dekont.veri || x.dekont.yol ? `<a class="btn lnk" href="${esc(x.dekont.veri || x.dekont.yol)}" target="_blank" rel="noopener" download="${esc(x.dekont.ad)}">${esc(x.dekont.ad)}</a>` : esc(x.dekont.ad)) : '';

/* ---------------- YOLCU TAHSİLATLARI ---------------- */
function tahsilatTablosu(ts, kisa) {
  const y = Yetki.var('iptal_islem');
  return tablo([{ b: 'Tarih' }, ...(kisa ? [] : [{ b: 'Yolcu' }, { b: 'Grup' }]), { b: 'Tür' }, { b: 'Tutar', n: 1 }, { b: 'Kur', n: 1 }, { b: 'USD', n: 1 }, { b: 'Hesap' }, { b: 'Banka' }, { b: 'Açıklama' }, { b: 'Dekont' }, { b: 'Kaydeden' }, { b: '' }],
    ts.slice().sort((a, b) => String(b.tarih).localeCompare(String(a.tarih))).map(t => { const k = katilimBul(t.katilimId);
      return { cls: t.durum === 'iptal' ? 'iptal' : '', h: [fdate(t.tarih), ...(kisa ? [] : [k ? `<a class="btn lnk" data-act="kartAc" data-id="${k.id}">${esc(kisiAd(k))}</a>` : '—', esc(grupAd(grupBul(t.grupId)))]), t.tur === 'iade' ? etk('İade', 'hk') : 'Tahsilat' + (t.durum !== 'iptal' ? ` <button class="btn lnk" data-act="makbuzAc" data-id="${esc(t.id)}">makbuz${t.makbuzNo ? ' ' + esc(t.makbuzNo) : ''}</button>` : ''), `<span class="${t.tur === 'iade' ? 'neg' : ''}">${para(isaret(t) * num(t.tutar), t.pb)}</span>`, t.pb === 'USD' ? '' : fmt(kurDeger(t.kur, t.pb), 4), para(tahsilatUSD(t)), esc((hesapBul(t.hesapId) || {}).ad || ''), esc(t.banka || ''), esc(t.aciklama || '') + (t.durum === 'iptal' ? `<div class="not">İptal: ${esc(t.iptalNedeni || '')}</div>` : ''), dekontBag(t), `<span class="not">${esc(t.olusturan || '')}<br>${esc((t.olusturma || '').slice(0, 16).replace('T', ' '))}</span>`, y && t.durum !== 'iptal' ? `<button class="btn lnk kr" data-act="kayitIptal" data-t="tahsilatlar" data-id="${t.id}">İptal</button>` : ''] }; }), { kart: true, bos: 'Tahsilat kaydı yok' });
}
UI.ekranlar.tahsilat = function () {
  const gr = gorunurGruplar(); const grIds = new Set(gr.map(g => g.id));
  const ps = ST.grupId ? DB().paketler.filter(p => p.grupId === ST.grupId && aktif(p)) : [];
  const ara = sade(ST.ara);
  const Gc = {}; const GH = id => Gc[id] || (Gc[id] = grupHesapla(DB(), id));
  let ks = DB().katilim.filter(k => grIds.has(k.grupId) && (!ST.grupId || k.grupId === ST.grupId) && (!ST.paketId || k.paketId === ST.paketId));
  if (ara) ks = ks.filter(k => { const y = yolcuBul(k.yolcuId); return sade([y.ad, y.soyad, y.telefon, y.tc, y.pasaport].join(' ')).includes(ara); });
  const liste = ks.map(k => ({ k, d: yolcuDurum(DB(), k) })).filter(x => !ST.durum || (ST.durum === 'borclu' && x.d.kalanUSD > 0.005) || (ST.durum === 'odendi' && x.d.kalanUSD !== null && Math.abs(x.d.kalanUSD) <= 0.005) || (ST.durum === 'fazla' && x.d.fazla) || (ST.durum === 'satisyok' && x.d.satis === null));
  const yetki = Yetki.var('tahsilat_giris');
  let h = `<h2>Yolcu Tahsilatları</h2><div class="arac">${alan('Grup', grupSecici())}${ST.grupId ? alan('Paket', `<select data-ch="paketId">${opt('', 'Tüm paketler', ST.paketId)}${ps.map(p => opt(p.id, p.ad, ST.paketId)).join('')}</select>`) : ''}
   ${alan('Durum', `<select data-ch="durum">${opt('', 'Hepsi', ST.durum)}${opt('borclu', 'Borcu olanlar', ST.durum)}${opt('odendi', 'Ödemesi tamamlananlar', ST.durum)}${opt('fazla', 'Fazla ödeme', ST.durum)}${opt('satisyok', 'Satış bedeli girilmemiş', ST.durum)}</select>`)}
   ${alan('Ara (ad, telefon, TC, pasaport)', `<input data-ara value="${esc(ST.ara)}">`)}${yetki ? '<button class="btn ik" data-act="aktarimAc" data-tur="tahsilat">Excel’den tahsilat yükle</button>' : ''}${Yetki.var('excel_disa') ? '<button class="btn ik" data-act="raporXlsx" data-r="yolcu">Excel’e aktar</button>' : ''}</div>
   <div class="not" style="margin-bottom:8px">Yolcular ve satış bedelleri Gruplar bölümünden otomatik gelir. Burada yeniden yolcu veya borç kaydı açılmaz.</div>`;
  h += tablo([{ b: 'Ad soyad' }, { b: 'Grup' }, { b: 'Paket' }, { b: 'Satış bedeli', n: 1 }, { b: 'Tahsil edilen', n: 1 }, { b: 'Kalan borç', n: 1 }, { b: 'Kalan USD', n: 1 }, { b: '' }],
    liste.map(({ k, d }) => ({ cls: k.durum === 'iptal' ? 'iptal' : '', h: [`<a class="btn lnk" data-act="kartAc" data-id="${k.id}">${esc(kisiAd(k))}</a>`, esc((grupBul(k.grupId) || {}).kod || grupAd(grupBul(k.grupId))), esc((paketBul(k.paketId) || {}).ad || ''), d.satis === null ? sUSD(null) : para(d.satis, d.satisPb), para(d.tahsilPb, d.satisPb), d.kalanPb === null ? '—' : `<span class="${d.kalanPb < -0.005 ? 'neg' : ''}">${para(d.kalanPb, d.satisPb)}</span>${d.fazla ? ' ' + etk('fazla ödeme', 'uy') : ''}`, d.kalanUSD === null ? '—' : para(d.kalanUSD), yetki && k.durum !== 'iptal' ? `<button class="btn lnk" data-act="tahsilatYeni" data-k="${k.id}">Tahsilat</button>` : (yetki && d.tahsilUSD > 0 ? `<button class="btn lnk" data-act="tahsilatYeni" data-k="${k.id}" data-iade="1">İade</button>` : '')] })),
    { kart: true, bos: 'Yolcu bulunamadı', toplam: ['Toplam (USD)', '', '', sUSD(sum(liste, x => x.d.satisUSD || 0)), sUSD(sum(liste, x => x.d.tahsilUSD)), '', sUSD(sum(liste, x => x.d.kalanUSD || 0)), ''] });
  const ts = DB().tahsilatlar.filter(t => grIds.has(t.grupId) && (!ST.grupId || t.grupId === ST.grupId));
  h += `<h3>Son tahsilat ve iadeler</h3>` + tahsilatTablosu(ts.slice(-200));
  return h;
};
ACT.tahsilatYeni = d => {
  Yetki.iste('tahsilat_giris');
  const k = katilimBul(d.k); const g = grupBul(k.grupId); const dd = yolcuDurum(DB(), k);
  $$('.perde').forEach(x => x.remove());
  const ilkHesap = DB().hesaplar.find(h => aktif(h) && h.sirketId === g.sirketId && h.pb === (k.satisPb || 'USD'));
  const pen = pencere((d.iade ? 'İade – ' : 'Tahsilat – ') + kisiAd(k), `<div class="uyari" style="background:#F5F7FB;border-color:var(--cizgi);color:inherit">Satış: <b>${dd.satis === null ? 'girilmemiş' : para(dd.satis, dd.satisPb)}</b> · Tahsil edilen: <b>${para(dd.tahsilPb, dd.satisPb)}</b> · Kalan: <b>${dd.kalanPb === null ? '—' : para(dd.kalanPb, dd.satisPb)}</b></div>
   <div class="ff">${alan('İşlem', `<select name="tur">${opt('tahsilat', 'Tahsilat (peşin, parçalı, avans)', d.iade ? 'iade' : 'tahsilat')}${opt('iade', 'İade (yolcuya geri ödeme)', d.iade ? 'iade' : 'tahsilat')}</select>`)}${alan('Tarih', tarihGiris('tarih', bugun()))}
    ${alan('Kasa / banka hesabı', hesapSecici(g.sirketId, ilkHesap && ilkHesap.id))}${alan('Tutar', sayiGiris('tutar', ''))}${alan('Para birimi', pbSec(ilkHesap ? ilkHesap.pb : 'USD'))}${kurAlani(ilkHesap ? ilkHesap.pb : 'USD')}
    ${alan('Nakit / banka', `<select name="yontem">${secenek(YONTEM_ODEME, ilkHesap && ilkHesap.tur === 'banka' ? 'banka' : 'nakit')}</select>`)}${alan('Banka adı', giris('banka', ilkHesap ? ilkHesap.banka : ''))}
    ${alan('Açıklama', giris('aciklama', ''), 'gen')}${alan('Dekont (isteğe bağlı)', '<input type="file" name="dekont" accept="image/*,application/pdf">', 'gen')}<div class="gen not" data-cevir></div></div>`, {
    kaydetYazi: 'Kaydet', kaydet: el => {
      const v = oku(el);
      const t = { id: 'tah-' + uid(), sirketId: g.sirketId, katilimId: k.id, yolcuId: k.yolcuId, grupId: k.grupId, tarih: v.tarih, tur: v.tur, tutar: sayiOku(v.tutar), pb: v.pb, kur: Kur.goruntu(v.pb, v.kur), kurTarihi: (Kur.son() || {}).tarih || '', kurKaynak: (Kur.son() || {}).kaynak || '', yontem: v.yontem, hesapId: v.hesapId, banka: v.banka, aciklama: v.aciklama, durum: 'aktif', kaynak: 'ekran' };
      const c = kontrolTahsilat(DB(), t); if (c.hatalar.length) { pMesaj(el, c.hatalar, c.uyarilar); return false; }
      if (!uyariOnayi(el, c.uyarilar)) return false;
      const btn = $('[data-kaydet]', el); btn.disabled = true; // çift tıklamada mükerrer kayıt oluşmaz
      dekontOku(v.dekont).then(dk => { if (dk) t.dekont = dk; if (t.tur === 'tahsilat') t.makbuzNo = sonrakiMakbuzNo(); DB().tahsilatlar.push(t); Store.kaydet(t.tur === 'iade' ? 'Yolcu iadesi' : 'Yolcu tahsilatı'); el.remove(); ciz(); bildir('Kaydedildi. Yolcu borcu ve hesap bakiyesi güncellendi.'); if (t.makbuzNo) ACT.makbuzAc({ id: t.id }); }).catch(e => { btn.disabled = false; pMesaj(el, [e.message]); });
      return false;
    }, acilinca: p => {
      kurGuncelleBagla(p);
      const cev = () => { try { const v = oku(p); const tut = sayiOku(v.tutar); const kur = Kur.goruntu(v.pb, v.kur); $('[data-cevir]', p).textContent = tut ? `≈ ${para(usdOf(tut, v.pb, kur))} · ≈ ${para(cevir(tut, v.pb, dd.satisPb, kur), dd.satisPb)} (satış para birimi)` : ''; } catch (e) { } };
      p.addEventListener('input', cev); p.addEventListener('change', e => { if (e.target.name === 'hesapId') { const h = hesapBul(e.target.value); if (h) { $('[name=pb]', p).value = h.pb; $('[name=pb]', p).dispatchEvent(new Event('change')); $('[name=yontem]', p).value = h.tur === 'banka' ? 'banka' : 'nakit'; if (h.banka) $('[name=banka]', p).value = h.banka; } } cev(); });
    }
  });
};
ACT.kayitIptal = d => {
  Yetki.iste(d.t === 'programlar' ? 'maliyet_giris' : 'iptal_islem');
  nedenSor('Kaydı iptal et – ' + (TABLO_AD[d.t] || ''), 'Kayıt silinmez; iptal edildi olarak işaretlenir, bakiyelerden çıkar ve işlem geçmişinde kalır.', neden => { Store.iptal(d.t, d.id, neden); $$('.perde').forEach(x => x.remove()); bildir(d.t === 'programlar' ? 'Program satırı iptal edildi' : 'Kayıt iptal edildi; bakiyeler güncellendi.'); if (d.t === 'programlar') ciz(); });
};

/* ---------------- FİRMA ÖDEMELERİ ---------------- */
function firmaHizmetleri(f = {}) {
  const gr = gorunurGruplar().filter(g => !f.grupId || g.id === f.grupId);
  const L = [];
  gr.forEach(g => { const G = grupHesapla(DB(), g.id); Object.values(G.kalemler).forEach(r => { if (f.paketId && r.m.paketler && r.m.paketler.length && !r.m.paketler.includes(f.paketId)) return; if (f.kalem && r.m.kalem !== f.kalem) return; const hd = hizmetDurum(DB(), r); if (f.durum && hd.durum !== f.durum) return; L.push({ g, G, r, hd }); }); });
  return L;
}
UI.ekranlar.odeme = function () {
  if (!Yetki.var('alis_fiyati') && !Yetki.var('firma_odeme')) return `<h2>Firma Ödemeleri</h2><div class="hata">Firma borçlarını görme yetkiniz yok.</div>`;
  const ps = ST.grupId ? DB().paketler.filter(p => p.grupId === ST.grupId && aktif(p)) : [];
  const L = firmaHizmetleri({ grupId: ST.grupId, paketId: ST.paketId, kalem: ST.kalem, durum: ST.durum });
  const firmalar = DB().firmalar.filter(aktif).filter(f => !ST.firmaId || f.id === ST.firmaId);
  let h = `<h2>Firma Ödemeleri</h2><div class="arac">${alan('Grup', grupSecici())}${ST.grupId ? alan('Paket', `<select data-ch="paketId">${opt('', 'Tüm paketler', ST.paketId)}${ps.map(p => opt(p.id, p.ad, ST.paketId)).join('')}</select>`) : ''}
    ${alan('Firma', `<select data-ch="firmaId">${opt('', 'Tüm firmalar', ST.firmaId)}${DB().firmalar.filter(aktif).map(f => opt(f.id, f.ad, ST.firmaId)).join('')}</select>`)}${alan('Hizmet', `<select data-ch="kalem">${opt('', 'Tüm hizmetler', ST.kalem)}${KALEM.map(k => opt(k[0], k[1], ST.kalem)).join('')}</select>`)}
    ${alan('Ödeme durumu', `<select data-ch="durum">${opt('', 'Hepsi', ST.durum)}${Object.entries(ODEME_DURUM).map(([k, v]) => opt(k, v, ST.durum)).join('')}</select>`)}
    ${Yetki.var('firma_odeme') ? '<button class="btn ik" data-act="aktarimAc" data-tur="odeme">Excel’den ödeme yükle</button>' : ''}${Yetki.var('excel_disa') ? '<button class="btn ik" data-act="raporXlsx" data-r="firma">Excel’e aktar</button>' : ''}</div>
    <div class="not" style="margin-bottom:8px">Firma borçları Grup Maliyetleri’ndeki hizmetlerden otomatik oluşur. Her hizmetin borcu ve ödemesi ayrı izlenir; firma toplamı hizmetlerin toplamıdır.</div>`;
  const kol = [{ b: 'Hizmet' }, { b: 'Grup / paket' }, { b: 'Borç', n: 1 }, { b: 'Ödenen', n: 1 }, { b: 'Kalan', n: 1 }, { b: 'Kalan USD', n: 1 }, { b: 'Durum' }];
  const satirlar = [];
  const grupla = id => L.filter(x => (x.r.m.firmaId || '') === id);
  const yaz = (ad, id, liste) => {
    if (!liste.length && !id) return;
    const avans = id ? sum(DB().odemeler.filter(o => aktif(o) && o.firmaId === id && (!ST.grupId || o.grupId === ST.grupId || (o.dagitim || []).some(d => liste.some(x => x.r.m.id === d.maliyetId)))), o => usdOf(odemeAvans(o), o.pb, o.kur)) : 0;
    if (!liste.length && !avans) return;
    satirlar.push({ cls: 'firma', h: [esc(ad), '', '', '', '', '', id ? `${Yetki.var('firma_odeme') ? `<button class="btn lnk" data-act="odemeYeni" data-f="${id}">Ödeme yap</button>` : ''}<button class="btn lnk" data-act="odemeGecmisi" data-f="${id}">Ödeme geçmişi</button>${Yetki.var('firma_odeme') ? `<button class="btn lnk" data-act="firmaBilgi" data-f="${id}">Firma bilgileri</button>` : ''}` : ''] });
    liste.forEach(x => satirlar.push([esc(x.r.m.ad), esc(x.g.kod || x.g.ad) + `<div class="not">${x.r.m.paketler && x.r.m.paketler.length ? x.r.m.paketler.map(p => esc((paketBul(p) || {}).ad || '')).join(', ') : 'Tüm paketler'}</div>`, x.hd.borcPb === null ? etk('tutar eksik', 'hk') : para(x.hd.borcPb, x.r.m.pb) + (x.r.durum === 'tahmini' ? ' ' + etk('tahmini', 'uy') : ''), para(x.hd.odenenPb, x.r.m.pb), x.hd.kalanPb === null ? '—' : para(x.hd.kalanPb, x.r.m.pb), x.hd.kalanUSD === null ? '—' : para(x.hd.kalanUSD), etk(ODEME_DURUM[x.hd.durum], x.hd.durum === 'odendi' ? 'ok' : x.hd.durum === 'eksik' || x.hd.durum === 'fazla' ? 'hk' : 'uy')]));
    const pbs = [...new Set(liste.map(x => x.r.m.pb))];
    const tekPb = pbs.length === 1 ? pbs[0] : null;
    satirlar.push({ cls: 'top', h: ['Toplam' + (tekPb ? '' : ' (USD)'), '', tekPb ? para(sum(liste, x => x.hd.borcPb || 0), tekPb) : para(sum(liste, x => x.hd.borcUSD || 0)), tekPb ? para(sum(liste, x => x.hd.odenenPb), tekPb) : para(sum(liste, x => x.hd.odenenUSD)), tekPb ? para(sum(liste, x => x.hd.kalanPb || 0), tekPb) : '', para(sum(liste, x => x.hd.kalanUSD || 0)), liste.some(x => x.hd.durum === 'eksik') ? etk('eksik tutar var', 'hk') : ''] });
    if (avans > 0.005) satirlar.push(['Mahsup edilmemiş avans', '', '', para(avans), '', '', etk('avans', 'uy')]);
  };
  firmalar.forEach(f => yaz(f.ad, f.id, grupla(f.id)));
  if (!ST.firmaId) yaz('Firma seçilmemiş hizmetler', '', grupla(''));
  h += satirlar.length ? tablo(kol, satirlar) : tablo(kol, [], { bos: 'Bu seçimde firma borcu yok' });
  return h;
};
ACT.firmaBilgi = d => {
  const f = firmaBul(d.f);
  pencere('Firma bilgileri – ' + f.ad, `<div class="ff">${alan('Firma adı', giris('ad', f.ad))}${alan('Telefon', giris('telefon', f.telefon))}${alan('Banka', giris('banka', f.banka))}${alan('Hesap sahibi', giris('hesapSahibi', f.hesapSahibi))}${alan('IBAN / hesap no', giris('iban', f.iban), 'gen')}${alan('Not', giris('not', f.not), 'gen')}</div>`, {
    kaydet: el => { Yetki.iste('firma_odeme'); const v = oku(el); if (!adDuzelt(v.ad)) { pMesaj(el, ['Firma adı boş olamaz']); return false; } if (DB().firmalar.some(x => x.id !== f.id && aktif(x) && sade(x.ad) === sade(v.ad))) { pMesaj(el, ['Bu adla başka firma var']); return false; } Object.assign(f, { ad: adDuzelt(v.ad), telefon: v.telefon, banka: v.banka, hesapSahibi: v.hesapSahibi, iban: String(v.iban || '').replace(/\s/g, '').toUpperCase(), not: v.not }); Store.kaydet('Firma bilgisi'); }
  });
};
function odemeFormu(f, o) {
  const acik = firmaHizmetleri({}).filter(x => x.r.m.firmaId === f.id && (x.hd.durum !== 'odendi' || (o && (o.dagitim || []).some(d => d.maliyetId === x.r.m.id))));
  const dag = id => { const d = o && (o.dagitim || []).find(z => z.maliyetId === id); return d ? String(d.tutar).replace('.', ',') : ''; };
  const kilit = o ? 'readonly title="Kaydedilmiş ödemenin tutarı değiştirilemez; gerekirse iptal edip yeniden girin"' : '';
  const h0 = o ? hesapBul(o.hesapId) : DB().hesaplar.find(h => aktif(h) && h.tur === 'banka' && Yetki.sirketVar(h.sirketId));
  return `<div class="ff">${alan('Firma', `<input value="${esc(f.ad)}" readonly>`)}${alan('Ödeme tarihi', tarihGiris('tarih', o ? o.tarih : bugun(), o ? 'readonly' : ''))}
    ${alan('Ödemenin çıktığı hesap', o ? `<input value="${esc((h0 || {}).ad || '')}" readonly><input type="hidden" name="hesapId" value="${esc(o.hesapId)}">` : hesapSecici('', h0 && h0.id))}${alan('Ödeme tutarı', sayiGiris('tutar', o ? o.tutar : '', kilit))}
    ${alan('Para birimi', o ? `<input value="${PB_AD[o.pb]}" readonly><input type="hidden" name="pb" value="${o.pb}">` : pbSec(h0 ? h0.pb : 'USD'))}${o ? alan('Kur', `<input value="${o.pb === 'USD' ? '' : fmt(kurDeger(o.kur, o.pb), 4)}" readonly>`) : kurAlani(h0 ? h0.pb : 'USD')}
    ${alan('Nakit / banka', `<select name="yontem">${secenek(YONTEM_ODEME, o ? o.yontem : (h0 && h0.tur === 'banka' ? 'banka' : 'nakit'))}</select>`)}${alan('Gönderen banka', giris('gonderenBanka', o ? o.gonderenBanka : (h0 || {}).banka))}
    ${alan('Alıcı banka', giris('aliciBanka', o ? o.aliciBanka : f.banka))}${alan('Alıcı hesap sahibi', giris('aliciAd', o ? o.aliciAd : (f.hesapSahibi || f.ad)))}${alan('Alıcı IBAN / hesap no', giris('aliciIban', o ? o.aliciIban : f.iban), 'gen')}
    ${alan('Avans için grup (hizmete dağıtılmayan kısım)', `<select name="grupId">${opt('', '—', o && o.grupId)}${gorunurGruplar().map(g => opt(g.id, grupAd(g), o && o.grupId)).join('')}</select>`)}${alan('Açıklama', giris('aciklama', o ? o.aciklama : ''), 'gen')}
    ${o ? '' : alan('Dekont (isteğe bağlı)', '<input type="file" name="dekont" accept="image/*,application/pdf">', 'gen')}</div>
    <h3>Hizmetlere dağıtım</h3><div class="not">Tek ödeme birden fazla hizmete veya gruba dağıtılabilir. Tutarlar ödeme para birimindedir. Dağıtılmayan kısım avans olarak izlenir ve sonra "Mahsup et" ile hizmete aktarılır.</div>
    ${tablo([{ b: 'Grup' }, { b: 'Hizmet' }, { b: 'Kalan borç', n: 1 }, { b: 'Bu ödemeden' }], acik.map(x => [esc(x.g.kod || x.g.ad), esc(x.r.m.ad) + (x.r.m.sirketId ? `<div class="not">${esc(sirketAdi(x.r.m.sirketId))}</div>` : ''), x.hd.kalanPb === null ? etk('tutar eksik', 'hk') : para(x.hd.kalanPb + (o ? cevir(num(((o.dagitim || []).find(d => d.maliyetId === x.r.m.id) || {}).tutar), o.pb, x.r.m.pb, o.kur) : 0), x.r.m.pb), `<input name="d_${x.r.m.id}" inputmode="decimal" value="${dag(x.r.m.id)}" data-kalan="${x.hd.kalanPb ?? ''}" data-mpb="${x.r.m.pb}" style="max-width:140px">`]), { bos: 'Bu firmanın açık hizmet borcu yok; ödeme avans olarak kaydedilir.' })}
    <div class="arac"><button class="btn ik" data-act="dagitOtomatik">Kalan borçlara sırayla dağıt</button><span class="not" data-dagitim></span></div>`;
}
function odemeAc(f, o) {
  const pen = pencere(o ? 'Ödeme mahsubu / düzenleme' : 'Firma ödemesi', odemeFormu(f, o), {
    kaydetYazi: o ? 'Dağıtımı kaydet' : 'Ödemeyi kaydet', kaydet: el => {
      Yetki.iste('firma_odeme');
      const v = oku(el);
      const dagitim = Object.keys(v).filter(n => n.startsWith('d_')).map(n => ({ maliyetId: n.slice(2), tutar: sayiOku(v[n]) })).filter(x => x.tutar !== null && x.tutar !== 0);
      const x = o ? { ...o, yontem: v.yontem, gonderenBanka: v.gonderenBanka, aliciBanka: v.aliciBanka, aliciAd: v.aliciAd, aliciIban: v.aliciIban, aciklama: v.aciklama, grupId: v.grupId, dagitim }
        : { id: 'ode-' + uid(), firmaId: f.id, sirketId: (hesapBul(v.hesapId) || {}).sirketId, tarih: v.tarih, tutar: sayiOku(v.tutar), pb: v.pb, kur: Kur.goruntu(v.pb, v.kur), kurTarihi: (Kur.son() || {}).tarih || '', kurKaynak: (Kur.son() || {}).kaynak || '', yontem: v.yontem, hesapId: v.hesapId, gonderenBanka: v.gonderenBanka, aliciBanka: v.aliciBanka, aliciAd: v.aliciAd, aliciIban: String(v.aliciIban || '').replace(/\s/g, '').toUpperCase(), aciklama: v.aciklama, grupId: v.grupId, dagitim, durum: 'aktif' };
      const c = kontrolOdeme(DB(), x); if (c.hatalar.length) { pMesaj(el, c.hatalar, c.uyarilar); return false; }
      if (!uyariOnayi(el, c.uyarilar)) return false;
      const btn = $('[data-kaydet]', el); btn.disabled = true;
      if (o) { Object.assign(DB().odemeler.find(z => z.id === o.id), x); Store.kaydet('Ödeme dağıtımı / mahsup'); el.remove(); ciz(); bildir('Dağıtım kaydedildi'); return false; }
      dekontOku(v.dekont).then(dk => { if (dk) x.dekont = dk; DB().odemeler.push(x); if (!f.iban && x.aliciIban) f.iban = x.aliciIban; if (!f.banka && x.aliciBanka) f.banka = x.aliciBanka; if (!f.hesapSahibi && x.aliciAd) f.hesapSahibi = x.aliciAd; Store.kaydet('Firma ödemesi'); el.remove(); ciz(); bildir('Ödeme kaydedildi. Hizmet borçları ve hesap bakiyesi güncellendi.'); }).catch(e => { btn.disabled = false; pMesaj(el, [e.message]); });
      return false;
    }, acilinca: p => {
      kurGuncelleBagla(p);
      const ozet = () => { const v = oku(p); const t = o ? num(o.tutar) : num(v.tutar); const dg = sum(Object.keys(v).filter(n => n.startsWith('d_')), n => num(v[n])); $('[data-dagitim]', p).textContent = `Dağıtılan ${fmt(dg)} · Avans olarak kalan ${fmt(t - dg)} ${PB_AD[o ? o.pb : v.pb]}`; };
      p.addEventListener('input', ozet); p.addEventListener('change', e => { if (e.target.name === 'hesapId') { const h = hesapBul(e.target.value); if (h) { $('[name=pb]', p).value = h.pb; $('[name=pb]', p).dispatchEvent(new Event('change')); $('[name=yontem]', p).value = h.tur === 'banka' ? 'banka' : 'nakit'; if (h.banka) $('[name=gonderenBanka]', p).value = h.banka; } } ozet(); }); ozet();
      p._o = o;
    }
  });
  return pen;
}
ACT.odemeYeni = d => { Yetki.iste('firma_odeme'); odemeAc(firmaBul(d.f)); };
ACT.dagitOtomatik = (d, a) => {
  const p = a.closest('.perde'); const v = oku(p); const o = p._o;
  const pb = o ? o.pb : v.pb; const kur = o ? o.kur : Kur.goruntu(v.pb, v.kur); let kalan = o ? num(o.tutar) : num(v.tutar);
  if (!(kalan > 0)) throw new Error('Önce ödeme tutarını girin');
  $$('input[name^="d_"]', p).forEach(i => { const kb = i.dataset.kalan === '' ? null : Number(i.dataset.kalan); const mevcut = o ? num(i.value) : 0; if (kb === null) { i.value = ''; return; }
    const ihtiyac = Math.max(0, cevir(kb, i.dataset.mpb, pb, kur) + (o ? mevcut : 0)); const ver = Math.min(ihtiyac, kalan); i.value = ver > 0.004 ? String(r2(ver)).replace('.', ',') : ''; kalan -= ver > 0.004 ? r2(ver) : 0; });
  p.dispatchEvent(new Event('input'));
};
ACT.odemeGecmisi = d => {
  const f = firmaBul(d.f); const os = DB().odemeler.filter(o => o.firmaId === f.id).sort((a, b) => String(b.tarih).localeCompare(String(a.tarih)));
  const mAd = id => { const m = DB().maliyetler.find(x => x.id === id); return m ? m.ad + ' (' + ((grupBul(m.grupId) || {}).kod || '') + ')' : '?'; };
  pencere('Ödeme geçmişi – ' + f.ad, tablo([{ b: 'Tarih' }, { b: 'Tutar', n: 1 }, { b: 'USD', n: 1 }, { b: 'Çıkan hesap' }, { b: 'Gönderen / alıcı banka' }, { b: 'Alıcı / IBAN' }, { b: 'Dağıtım' }, { b: 'Avans', n: 1 }, { b: 'Açıklama' }, { b: 'Dekont' }, { b: '' }],
    os.map(o => ({ cls: o.durum === 'iptal' ? 'iptal' : '', h: [fdate(o.tarih), para(num(o.tutar), o.pb), para(odemeUSD(o)), esc((hesapBul(o.hesapId) || {}).ad || ''), esc(o.gonderenBanka || '') + ' → ' + esc(o.aliciBanka || ''), esc(o.aliciAd || '') + `<div class="not">${esc(o.aliciIban || '')}</div>`, (o.dagitim || []).map(x => esc(mAd(x.maliyetId)) + ': ' + para(num(x.tutar), o.pb)).join('<br>') || '—', para(odemeAvans(o), o.pb), esc(o.aciklama || '') + (o.durum === 'iptal' ? `<div class="not">İptal: ${esc(o.iptalNedeni || '')}</div>` : ''), dekontBag(o),
      o.durum !== 'iptal' ? `${Yetki.var('firma_odeme') ? `<button class="btn lnk" data-act="odemeMahsup" data-id="${o.id}">Mahsup et / dağıtımı değiştir</button>` : ''}${Yetki.var('iptal_islem') ? `<button class="btn lnk kr" data-act="kayitIptal" data-t="odemeler" data-id="${o.id}">İptal</button>` : ''}` : ''] })), { bos: 'Bu firmaya ödeme yapılmamış' }));
};
ACT.odemeMahsup = d => { const o = DB().odemeler.find(x => x.id === d.id); $$('.perde').forEach(x => x.remove()); odemeAc(firmaBul(o.firmaId), o); };

/* ---------------- KASA VE BANKA ---------------- */
UI.ekranlar.kasa = function () {
  if (!Yetki.var('kasa_banka') && !Yetki.var('tahsilat_giris') && !Yetki.var('firma_odeme')) return `<h2>Kasa ve Banka</h2><div class="hata">Kasa ve banka hesaplarını görme yetkiniz yok.</div>`;
  const hs = DB().hesaplar.filter(h => Yetki.sirketVar(h.sirketId) && (!ST.sirketId || h.sirketId === ST.sirketId));
  const y = Yetki.var('kasa_banka');
  let h = `<h2>Kasa ve Banka</h2><div class="arac">${y ? '<button class="btn" data-act="hesapYeni">Hesap ekle</button><button class="btn ik" data-act="transferYeni">Hesaplar arası transfer</button><button class="btn ik" data-act="digerYeni">Diğer gelir / gider</button>' : ''}</div>`;
  h += tablo([{ b: 'Hesap' }, { b: 'Şirket' }, { b: 'Tür' }, { b: 'Para birimi' }, { b: 'Banka / IBAN' }, { b: 'Açılış', n: 1 }, { b: 'Giriş', n: 1 }, { b: 'Çıkış', n: 1 }, { b: 'Güncel bakiye', n: 1 }, { b: '' }],
    hs.map(x => { const o = hesapOzet(DB(), x.id); return { cls: (x.durum === 'iptal' ? 'iptal ' : '') + 'tik', h: [esc(x.ad), esc(sirketAdi(x.sirketId)), x.tur === 'banka' ? 'Banka' : 'Kasa', PB_AD[x.pb], esc(x.banka || '') + `<div class="not">${esc(x.iban || '')}</div>`, para(o.acilis, x.pb), para(o.giris, x.pb), para(o.cikis, x.pb), `<b class="${o.bakiye < -0.005 ? 'neg' : ''}">${para(o.bakiye, x.pb)}</b>`, `<button class="btn lnk" data-act="hesapSec" data-id="${x.id}">Hareketler</button>${y ? `<button class="btn lnk" data-act="hesapDuzenle" data-id="${x.id}">Düzenle</button>` : ''}`] }; }), { bos: 'Hesap tanımlanmamış. "Hesap ekle" ile nakit kasa ve banka hesaplarınızı tanımlayın.' });
  PB.forEach(pb => { const l = hs.filter(x => x.pb === pb && aktif(x)); if (l.length > 1) h += `<div class="not">${PB_AD[pb]} hesapları toplamı: <b>${para(sum(l, x => hesapOzet(DB(), x.id).bakiye), pb)}</b></div>`; });
  if (ST.hesapId && hesapBul(ST.hesapId)) {
    const x = hesapBul(ST.hesapId); const L = hesapHareketleri(DB(), x.id);
    h += `<h3>${esc(x.ad)} – hareketler (${PB_AD[x.pb]})</h3>` + tablo([{ b: 'Tarih' }, { b: 'İşlem' }, { b: 'İlgili yolcu / firma' }, { b: 'Grup' }, { b: 'Açıklama' }, { b: 'Giriş', n: 1 }, { b: 'Çıkış', n: 1 }, { b: 'Bakiye', n: 1 }, { b: '' }],
      L.map(m => [fdate(m.tarih), esc(m.tur), esc(m.ilgili), esc((grupBul(m.grupId) || {}).kod || ''), esc(m.aciklama), m.giris ? para(m.giris, x.pb) : '', m.cikis ? para(m.cikis, x.pb) : '', para(m.bakiye, x.pb), Yetki.var('iptal_islem') && ['transfer', 'diger'].includes(m.kaynak) ? `<button class="btn lnk kr" data-act="kayitIptal" data-t="${m.kaynak === 'transfer' ? 'transferler' : 'digerHareket'}" data-id="${m.id}">İptal</button>` : '']), { bos: 'Hareket yok' });
  }
  h += kurBolumu();
  return h;
};
ACT.hesapSec = d => { ST.hesapId = d.id; ciz(); };
function hesapAc(x) {
  const kullanildi = x && hesapOzet(DB(), x.id).hareket.some(m => m.kaynak !== 'acilis');
  pencere(x ? 'Hesap düzenle' : 'Yeni kasa / banka hesabı', `<div class="ff">${alan('Hesap adı', giris('ad', x && x.ad, 'placeholder="ör. Ziraat USD hesabı"'))}${alan('Şirket', `<select name="sirketId" ${kullanildi ? 'disabled' : ''}>${DB().sirketler.filter(s => Yetki.sirketVar(s.id)).map(s => opt(s.id, s.ad, x && x.sirketId)).join('')}</select>`)}
    ${alan('Tür', `<select name="tur" ${kullanildi ? 'disabled' : ''}>${opt('kasa', 'Nakit kasa', x && x.tur)}${opt('banka', 'Banka hesabı', x && x.tur)}</select>`)}${alan('Para birimi', kullanildi ? `<input value="${PB_AD[x.pb]}" readonly>` : pbSec(x ? x.pb : 'USD'))}
    ${alan('Açılış bakiyesi', sayiGiris('acilis', x ? x.acilis : 0, kullanildi ? 'readonly' : ''))}${alan('Açılış tarihi', tarihGiris('acilisTarihi', x ? x.acilisTarihi : bugun()))}${alan('Banka adı', giris('banka', x && x.banka))}${alan('IBAN', giris('iban', x && x.iban))}</div>
    ${kullanildi ? '<div class="not">Hareket görmüş hesabın şirketi, para birimi ve açılış bakiyesi değiştirilemez.</div>' : ''}`, {
    butonlar: x && Yetki.var('iptal_islem') && x.durum !== 'iptal' ? `<button class="btn ik kr" data-act="hesapKapat" data-id="${x.id}">Hesabı kapat</button>` : '',
    kaydet: el => { Yetki.iste('kasa_banka'); const v = oku(el); if (!adDuzelt(v.ad)) { pMesaj(el, ['Hesap adı girilmemiş']); return false; }
      if (DB().hesaplar.some(h => h.id !== (x && x.id) && aktif(h) && sade(h.ad) === sade(v.ad))) { pMesaj(el, ['Bu adla başka hesap var']); return false; }
      if (x) { Object.assign(x, { ad: adDuzelt(v.ad), banka: v.banka, iban: String(v.iban || '').replace(/\s/g, '').toUpperCase(), acilisTarihi: v.acilisTarihi }); if (!kullanildi) Object.assign(x, { sirketId: v.sirketId, tur: v.tur, pb: v.pb, acilis: sayiOku(v.acilis) || 0 }); }
      else DB().hesaplar.push({ id: 'hes-' + uid(), ad: adDuzelt(v.ad), sirketId: v.sirketId, tur: v.tur, pb: v.pb, acilis: sayiOku(v.acilis) || 0, acilisTarihi: v.acilisTarihi, banka: v.banka, iban: String(v.iban || '').replace(/\s/g, '').toUpperCase(), durum: 'aktif' });
      Store.kaydet('Hesap tanımı'); }
  });
}
ACT.hesapYeni = () => hesapAc(null);
ACT.hesapDuzenle = d => hesapAc(hesapBul(d.id));
ACT.hesapKapat = d => { const o = hesapOzet(DB(), d.id); if (Math.abs(o.bakiye) > 0.005) throw new Error('Bakiyesi sıfır olmayan hesap kapatılamaz. Önce transfer yapın.'); nedenSor('Hesabı kapat', 'Kapatılan hesap silinmez; yeni işlemde seçilemez.', n => { Store.iptal('hesaplar', d.id, n); $$('.perde').forEach(x => x.remove()); }, { dugme: 'Hesabı kapat' }); };
ACT.transferYeni = () => {
  Yetki.iste('kasa_banka');
  pencere('Hesaplar arası transfer', `<div class="not" style="margin-bottom:8px">Transfer gelir veya gider oluşturmaz; yalnız iki hesabın bakiyesini değiştirir.</div><div class="ff">${alan('Kaynak hesap', hesapSecici('', '', 'kaynakId'))}${alan('Hedef hesap', hesapSecici('', '', 'hedefId'))}${alan('Tarih', tarihGiris('tarih', bugun()))}
    ${alan('Tutar (kaynak hesabın para biriminde)', sayiGiris('tutar', ''))}${alan('Hedefe geçen tutar (farklı para biriminde)', sayiGiris('hedefTutar', '', 'placeholder="aynı para biriminde boş"'))}${alan('Açıklama', giris('aciklama', ''), 'gen')}</div>`, {
    kaydet: el => { const v = oku(el); const a = hesapBul(v.kaynakId), b = hesapBul(v.hedefId);
      const t = { id: 'trf-' + uid(), sirketId: a && a.sirketId, tarih: v.tarih, kaynakId: v.kaynakId, hedefId: v.hedefId, tutar: sayiOku(v.tutar), hedefTutar: a && b && a.pb !== b.pb ? sayiOku(v.hedefTutar) : null, aciklama: v.aciklama, durum: 'aktif' };
      const c = kontrolTransfer(DB(), t); if (c.hatalar.length) { pMesaj(el, c.hatalar); return false; }
      DB().transferler.push(t); Store.kaydet('Transfer'); bildir('Transfer kaydedildi'); }
  });
};
ACT.digerYeni = () => {
  Yetki.iste('kasa_banka');
  pencere('Diğer gelir / gider', `<div class="ff">${alan('Hesap', hesapSecici('', ''))}${alan('İşlem', `<select name="yon">${opt('cikis', 'Gider (çıkış)')}${opt('giris', 'Gelir (giriş)')}</select>`)}${alan('Tarih', tarihGiris('tarih', bugun()))}${alan('Tutar (hesabın para biriminde)', sayiGiris('tutar', ''))}
    ${alan('İlgili grup', `<select name="grupId">${opt('', 'Gruba ait değil (genel gider/gelir)')}${gorunurGruplar().map(g => opt(g.id, grupAd(g))).join('')}</select>`)}${alan('Firma / kişi (gruba ait giderde)', giris('firma', '', 'list="ufFirmalar2"'))}<datalist id="ufFirmalar2">${DB().firmalar.filter(aktif).map(f => `<option value="${esc(f.ad)}">`).join('')}</datalist>
    ${alan('Açıklama', giris('aciklama', ''), 'gen')}<div class="gen not">Gruba ait bir gider seçerseniz sistem bu gideri grubun maliyet kalemi olarak ekler ve ödemesini o kaleme bağlar. Böylece aynı gider iki kez yazılmaz.</div></div>`, {
    kaydet: el => {
      const v = oku(el); const h = hesapBul(v.hesapId); const tutar = sayiOku(v.tutar); const H = [];
      if (!h) H.push('Hesap seçilmemiş'); if (!(tutar > 0)) H.push('Tutar sıfırdan büyük olmalı'); if (!v.tarih) H.push('Tarih girilmemiş'); if (!adDuzelt(v.aciklama)) H.push('Açıklama girilmeli');
      if (v.grupId && v.yon === 'giris') H.push('Gruba ait gelir yolcu tahsilatı olarak girilmeli');
      const g = grupBul(v.grupId); if (g && h && g.sirketId !== h.sirketId) H.push('Hesap, grubun şirketine ait değil');
      if (H.length) { pMesaj(el, H); return false; }
      const kur = Kur.goruntu(h.pb); if (!(kurDeger(kur, h.pb) > 0)) { pMesaj(el, ['Kur girilmemiş']); return false; }
      if (g) {
        Yetki.iste('firma_odeme');
        const f = firmaBulVeyaEkle(DB(), v.firma || 'Çeşitli giderler');
        const m = { id: 'mal-' + uid(), grupId: g.id, sirketId: g.sirketId, kalem: 'diger', ad: adDuzelt(v.aciklama), firmaId: f.id, yontem: 'toplam', paketler: [], fiyat: tutar, gercekFiyat: tutar, pb: h.pb, kur, kurTarihi: (Kur.son() || {}).tarih || '', aciklama: 'Kasa ve Banka ekranından girilen grup gideri', odalar: [], durum: 'aktif' };
        DB().maliyetler.push(m);
        DB().odemeler.push({ id: 'ode-' + uid(), firmaId: f.id, sirketId: h.sirketId, tarih: v.tarih, tutar, pb: h.pb, kur, kurTarihi: m.kurTarihi, yontem: h.tur === 'banka' ? 'banka' : 'nakit', hesapId: h.id, aciklama: v.aciklama, grupId: g.id, dagitim: [{ maliyetId: m.id, tutar }], durum: 'aktif' });
        Store.kaydet('Grup gideri (maliyet + ödeme)'); bildir('Gider grubun maliyetlerine eklendi ve ödendi olarak işlendi');
      } else { DB().digerHareket.push({ id: 'dig-' + uid(), sirketId: h.sirketId, hesapId: h.id, tarih: v.tarih, yon: v.yon, tutar, pb: h.pb, kur, aciklama: v.aciklama, grupId: '', durum: 'aktif' }); Store.kaydet('Diğer gelir/gider'); bildir('Kaydedildi'); }
    }
  });
};
function kurBolumu() {
  const son = Kur.son(); const ks = DB().kurlar.slice(-10).reverse();
  return `<h3>Döviz kurları</h3><div class="arac">${Yetki.var('kur_duzenle') ? '<button class="btn ik" data-act="kurOtomatik">Güncel kuru otomatik al</button><button class="btn ik" data-act="kurElle">Kuru elle gir</button>' : ''}<span class="not">${son ? 'Geçerli: ' + esc(Kur.yazi(son)) + ' · ' + fdate(son.tarih) + ' · ' + esc(son.kaynak || '') : 'Kayıtlı kur yok'}</span></div>
   <div class="not" style="margin-bottom:6px">Her tahsilat, ödeme ve maliyet kaydı girildiği andaki kuru saklar. Yeni kur girildiğinde geçmiş işlemler değişmez. Kur farkları Raporlar › Firma borç ve ödeme raporunda ayrı görünür.</div>` +
    tablo([{ b: 'Tarih' }, { b: 'EUR', n: 1 }, { b: 'SAR', n: 1 }, { b: 'TL', n: 1 }, { b: 'Kaynak' }, { b: 'Kaydeden' }], ks.map(k => [fdate(k.tarih), fmt(num(k.EUR), 4), fmt(num(k.SAR), 4), fmt(num(k.TRY), 4), esc(k.kaynak || ''), esc(k.olusturan || '')]), { bos: 'Kur kaydı yok' });
}
ACT.kurOtomatik = async () => { const k = await Kur.otomatik(); bildir('Kur alındı: ' + Kur.yazi(k)); ciz(); };
ACT.kurElle = () => {
  Yetki.iste('kur_duzenle'); const s = Kur.son() || {};
  pencere('Kuru elle gir (1 USD = ?)', `<div class="ff">${alan('Kur tarihi', tarihGiris('tarih', bugun()))}${alan('EUR', sayiGiris('EUR', s.EUR))}${alan('SAR', sayiGiris('SAR', s.SAR || SAR_SABIT))}${alan('TL', sayiGiris('TRY', s.TRY))}${alan('Kaynak / açıklama', giris('kaynak', 'Elle giriş'), 'gen')}</div>`, {
    kaydet: el => { const v = oku(el); const k = { id: 'kur-' + uid(), tarih: v.tarih, EUR: sayiOku(v.EUR), SAR: sayiOku(v.SAR), TRY: sayiOku(v.TRY), kaynak: v.kaynak || 'Elle giriş', durum: 'aktif' };
      if (!(k.EUR > 0 && k.SAR > 0 && k.TRY > 0) || !k.tarih) { pMesaj(el, ['Bütün kurlar sıfırdan büyük olmalı ve tarih girilmeli']); return false; }
      DB().kurlar.push(k); Store.kaydet('Elle kur'); bildir('Kur kaydedildi; yeni işlemlerde kullanılacak'); }
  });
};

/* ---------------- RAPORLAR ---------------- */
function raporFiltre() { return { grupId: ST.grupId, paketId: ST.paketId, firmaId: ST.firmaId, sirketId: ST.sirketId, hesapId: ST.hesapId, bas: ST.bas, bit: ST.bit }; }
function raporYetkili(tur) { return (RAPOR_YETKI[tur] || []).every(y => Yetki.var(y)) || (tur === 'kasa' || tur === 'doviz') && (Yetki.var('tahsilat_giris') || Yetki.var('firma_odeme')); }
function raporVerisi(tur) { const db = DB(); const gr = gorunurGruplar(); return rapor({ ...db, host: { ...db.host, gruplar: gr }, hesaplar: db.hesaplar.filter(h => Yetki.sirketVar(h.sirketId)) }, tur, raporFiltre()); }
const hucre = (v, t) => t === 'p' ? (v === null || v === undefined || isNaN(v) ? '—' : fmt(v)) : t === 'd' ? fdate(v) : t === 's' ? (v ?? '') : esc(v ?? '');
UI.ekranlar.rapor = function () {
  const ps = ST.grupId ? DB().paketler.filter(p => p.grupId === ST.grupId && aktif(p)) : [];
  let h = `<h2>Raporlar</h2><div class="arac">${alan('Rapor', `<select data-ch="rapor">${Object.entries(RAPORLAR).filter(([k]) => raporYetkili(k)).map(([k, v]) => opt(k, v, ST.rapor)).join('')}</select>`)}${alan('Grup', grupSecici())}
    ${ST.grupId ? alan('Paket', `<select data-ch="paketId">${opt('', 'Tüm paketler', ST.paketId)}${ps.map(p => opt(p.id, p.ad, ST.paketId)).join('')}</select>`) : ''}
    ${alan('Firma', `<select data-ch="firmaId">${opt('', 'Tüm firmalar', ST.firmaId)}${DB().firmalar.filter(aktif).map(f => opt(f.id, f.ad, ST.firmaId)).join('')}</select>`)}
    ${alan('Başlangıç', `<input type="date" data-ch="bas" value="${esc(ST.bas)}">`)}${alan('Bitiş', `<input type="date" data-ch="bit" value="${esc(ST.bit)}">`)}
    ${Yetki.var('excel_disa') ? `<button class="btn" data-act="raporXlsx" data-r="${ST.rapor}">Excel</button><button class="btn ik" data-act="yazdir">PDF / yazdır</button>${ST.grupId ? '<button class="btn ik" data-act="grupFinansXlsx">Grup finans dosyası (tüm tablolar)</button>' : ''}` : ''}</div>`;
  if (!raporYetkili(ST.rapor)) return h + `<div class="hata">Bu rapor için yetkiniz yok.</div>`;
  const R = raporVerisi(ST.rapor);
  h += `<h3>${esc(R.ad)}</h3>${R.not ? `<div class="not" style="margin-bottom:6px">${esc(R.not)}</div>` : ''}` + tablo(R.kolonlar.map(k => ({ b: esc(k.b), n: k.t === 'p' || k.t === 's' })), R.satirlar.map(s => s.map((v, i) => hucre(v, R.kolonlar[i].t))), { bos: 'Seçime uygun kayıt yok', toplam: R.toplam ? R.toplam.map((v, i) => hucre(v, R.kolonlar[i].t)) : null });
  if (Store.adapter.ad === 'Yerel test belleği') h += `<h3>Test ortamı yedeği</h3><div class="arac"><button class="btn ik" data-act="yedekIndir">Finans verisini JSON olarak indir</button>${ACT.ornekSifirla ? '<button class="btn ik" data-act="bosGrup">Boş grupla başla (Excel denemesi)</button><button class="btn ik kr" data-act="ornekSifirla">Örnek veriyle baştan başla</button>' : ''}</div><div class="not">Gerçek sistemde yedek veritabanı düzeyinde alınır (bkz. YEDEKLEME-VE-GERI-DONUS.md). Bu düğme yalnız test ortamındaki örnek veriyi indirir.</div>`;
  return h;
};
ACT.yazdir = () => { try { window.print(); } catch (e) { } if (window.claude) bildir('Bu önizlemede yazdırma kapalı olabilir. PDF için sayfayı tarayıcıda açın veya Excel çıktısını kullanın.'); };
function raporSayfasi(bk, R, baslik, sayfaAdi) {
  const s = bk.add((sayfaAdi || R.ad).slice(0, 31), { cols: R.kolonlar.map(k => k.t === 'p' ? 16 : k.t === 'd' ? 12 : Math.min(40, Math.max(12, k.b.length + 2))) });
  const bilgi = `${baslik || ''}Oluşturma: ${fdate(bugun())} · Tutarlar sütun başlığındaki para birimindedir.`;
  XW.header(s, R.ad, bilgi, R.kolonlar.map(k => k.b), 5, false);
  R.satirlar.forEach((row, i) => row.forEach((v, c) => { const t = R.kolonlar[c].t; XW.put(s, 6 + i, c, t === 'p' ? (v === null || v === undefined || isNaN(v) ? '' : r2(v)) : t === 'd' ? (v ? XW.serial(v) : '') : t === 's' ? (v ?? '') : String(v ?? ''), t === 'p' ? 'num' : t === 'd' ? 'dat' : 'txt'); }));
  if (R.toplam) R.toplam.forEach((v, c) => XW.put(s, 6 + R.satirlar.length, c, R.kolonlar[c].t === 'p' ? (v === null ? '' : r2(num(v))) : (v ?? ''), R.kolonlar[c].t === 'p' ? 'tN' : 'tL'));
  XW.filter(s, 5, 5 + R.satirlar.length, R.kolonlar.length);
  if (R.not) XW.put(s, 8 + R.satirlar.length, 0, R.not, 'info');
  return s;
}
function raporXlsx(R, baslik) { const bk = XW.book(); raporSayfasi(bk, R, baslik); return XW.build(bk, R.ad); }
/* Grubun bütün finans tabloları tek Excel dosyasında (V1.2'deki organizasyon finans dosyasının V1.6 karşılığı) */
function grupFinansKitabi(grupId) {
  const g = grupBul(grupId); const db = DB(); const G = grupHesapla(db, grupId); const R0 = genelDurum({ ...db, host: { ...db.host, gruplar: [g] } }, {});
  const bk = XW.book(); const bas = 'Grup: ' + grupAd(g) + ' · ';
  const oz = { ad: 'Grup finans özeti', kolonlar: [{ b: 'Kalem', t: 't' }, { b: 'Tutar / değer', t: 't' }], satirlar: [], toplam: null, not: 'Kâr = satış − maliyet. Eksik maliyet varsa kâr kesin değildir.' };
  const S = (a, b) => oz.satirlar.push([a, b]);
  S('Grup', grupAd(g)); S('Şirket', sirketAdi(g.sirketId)); S('Tarih', `${fdate(g.baslangic)} – ${fdate(g.bitis)}`);
  S('Toplam yolcu', `${G.toplamKisi} (ücretli ${G.kisi.ucretli}, ücretsiz ${G.kisi.ucretsiz}, personel ${G.kisi.personel})`); S('Toplam satış USD', fmt(G.satis));
  if (Yetki.var('alis_fiyati')) { S('Tahmini maliyet USD', fmt(G.tahmini)); S('Gerçekleşen maliyet USD', fmt(G.gercek)); S('Güncel toplam maliyet USD', fmt(G.maliyet)); S('Boş yatak maliyeti USD', fmt(G.bos)); S('Kişi başı maliyet USD', fmt(G.kisiBasiMaliyet)); }
  if (Yetki.var('kar_zarar') && Yetki.var('alis_fiyati')) { S('Kâr / zarar USD', G.kar === null ? 'kesinleşmedi (eksik ya da yalnız tahmini maliyet var)' : fmt(G.kar)); S('Kişi başı kâr / zarar USD (ücretli yolcu)', G.kisiBasiKar === null ? 'kesinleşmedi' : fmt(G.kisiBasiKar)); }
  S('Yolculardan tahsil edilen USD', fmt(R0.tahsil)); S('Yolculardan kalan alacak USD', fmt(R0.kalanAlacak));
  if (Yetki.var('alis_fiyati')) { S('Firmalara ödenen USD', fmt(R0.odenen)); S('Firmalara kalan borç USD', fmt(R0.kalanBorc)); }
  S('Net para girişi USD', fmt(R0.netGiris)); G.uyarilar.forEach(u => S('Uyarı', u));
  raporSayfasi(bk, oz, bas, '01 Özet');
  const f = { grupId };
  [['paket', '02 Paketler'], ['kisi', '03 Kişi başı'], ['yolcu', '04 Yolcu borçları'], ['hizmet', '05 Hizmet maliyetleri'], ['firma', '06 Firma borçları']].forEach(([t, ad]) => { if (raporYetkili(t)) raporSayfasi(bk, rapor({ ...db, host: { ...db.host, gruplar: [g] } }, t, f), bas, ad); });
  const ts = db.tahsilatlar.filter(t => t.grupId === grupId);
  raporSayfasi(bk, { ad: 'Tahsilat hareketleri', kolonlar: [{ b: 'Tarih', t: 'd' }, { b: 'Yolcu', t: 't' }, { b: 'İşlem', t: 't' }, { b: 'Tutar', t: 'p' }, { b: 'Para birimi', t: 't' }, { b: 'Kur (1 USD)', t: 's' }, { b: 'USD', t: 'p' }, { b: 'Hesap', t: 't' }, { b: 'Açıklama', t: 't' }, { b: 'Durum', t: 't' }],
    satirlar: ts.map(t => { const k = katilimBul(t.katilimId); return [t.tarih, k ? kisiAd(k) : '', t.tur === 'iade' ? 'İade' : 'Tahsilat', isaret(t) * num(t.tutar), PB_AD[t.pb], t.pb === 'USD' ? 1 : kurDeger(t.kur, t.pb), t.durum === 'iptal' ? 0 : tahsilatUSD(t), (hesapBul(t.hesapId) || {}).ad || '', t.aciklama || '', t.durum === 'iptal' ? 'İptal: ' + (t.iptalNedeni || '') : 'Aktif']; }),
    toplam: null, not: 'İptal edilen kayıtlar USD toplamına girmez.' }, bas, '07 Tahsilatlar');
  if (Yetki.var('alis_fiyati') || Yetki.var('firma_odeme')) {
    const ids = new Set(db.maliyetler.filter(m => m.grupId === grupId).map(m => m.id));
    const os = db.odemeler.filter(o => o.grupId === grupId || (o.dagitim || []).some(d => ids.has(d.maliyetId)));
    raporSayfasi(bk, { ad: 'Firma ödemeleri', kolonlar: [{ b: 'Tarih', t: 'd' }, { b: 'Firma', t: 't' }, { b: 'Tutar', t: 'p' }, { b: 'Para birimi', t: 't' }, { b: 'USD', t: 'p' }, { b: 'Çıkan hesap', t: 't' }, { b: 'Alıcı banka', t: 't' }, { b: 'Alıcı / IBAN', t: 't' }, { b: 'Dağıtım (bu grup)', t: 't' }, { b: 'Avans', t: 'p' }, { b: 'Durum', t: 't' }],
      satirlar: os.map(o => [o.tarih, (firmaBul(o.firmaId) || {}).ad || '', num(o.tutar), PB_AD[o.pb], odemeUSD(o), (hesapBul(o.hesapId) || {}).ad || '', o.aliciBanka || '', `${o.aliciAd || ''} ${o.aliciIban || ''}`.trim(), (o.dagitim || []).filter(d => ids.has(d.maliyetId)).map(d => (db.maliyetler.find(m => m.id === d.maliyetId) || {}).ad + ': ' + fmt(num(d.tutar))).join('; '), odemeAvans(o), o.durum === 'iptal' ? 'İptal' : 'Aktif']), toplam: null, not: '' }, bas, '08 Firma ödemeleri');
  }
  return XW.build(bk, 'Grup finans dosyası');
}
ACT.grupFinansXlsx = () => { Yetki.iste('excel_disa'); const g = grupBul(ST.grupId); if (!g) throw new Error('Önce grup seçin'); indir(grupFinansKitabi(g.id), `Grup finans dosyasi ${g.kod || ''} ${bugun()}.xlsx`); };
/* Dosya indirme: Claude yayın sayfasında "downloads" yeteneği, diğer her yerde normal tarayıcı indirmesi */
async function indir(blob, ad) {
  let d = null;
  try { if (typeof window !== 'undefined' && window.claude && window.claude.use) d = await window.claude.use('downloads'); } catch (e) { d = null; }
  if (d) { try { await d.save({ filename: ad, data: blob }); bildir('Dosya hazırlandı: ' + ad); } catch (e) { if (e && e.code !== 'declined') bildir('Dosya indirilemedi (' + (e.code || e.message) + '). Sayfayı tarayıcıda açmayı deneyin.', true); } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = ad; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
ACT.raporXlsx = d => { Yetki.iste('excel_disa'); const tur = d.r || ST.rapor; if (!raporYetkili(tur)) throw new Error('Bu rapor için yetkiniz yok'); const R = raporVerisi(tur); const g = grupBul(ST.grupId); indir(raporXlsx(R, g ? 'Grup: ' + grupAd(g) + ' · ' : ''), `${R.ad.replace(/[^\wçğıöşüÇĞİÖŞÜ ]+/g, '')}${g ? ' ' + (g.kod || '') : ''} ${bugun()}.xlsx`); };
ACT.yedekIndir = () => { const t = JSON.parse(JSON.stringify(DB())); delete t.host; indir(new Blob([JSON.stringify(t, null, 1)], { type: 'application/json' }), `umre-finans-test-yedegi-${bugun()}.json`); };
