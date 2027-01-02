'use strict';
/* =====================================================================
   UMRE FİNANS V1.6 – GENEL DURUM ve GRUP MALİYETLERİ
   grupPaneli() ana yönetimdeki "Grup Düzenle" ekranının altına da yerleştirilebilir
   (UmreFinans.grupMaliyetleriniAc(el, grupId)).
   ===================================================================== */
function gorunurGruplar() {
  return (DB().host.gruplar || []).filter(g => Yetki.sirketVar(g.sirketId) && (!ST.sirketId || g.sirketId === ST.sirketId))
    .sort((a, b) => String(b.baslangic || '').localeCompare(String(a.baslangic || '')));
}
function grupSecici(ad = 'grupId', tum = 'Tüm gruplar') { return `<select data-ch="${ad}" aria-label="Grup">${opt('', tum, ST[ad])}${gorunurGruplar().map(g => opt(g.id, grupAd(g), ST[ad])).join('')}</select>`; }

/* ---------------- GENEL DURUM ----------------
   Sade görünüm: 8 rakam tek listede, eksikler tıklanır satırlar halinde, gruplar kısa liste. */
function eksikListesi(R, grupAdiYaz) {
  const l = [];
  const pAd = ids => !(ids || []).length ? 'bütün paketler' : ids.map(id => (paketBul(id) || {}).ad).filter(Boolean).join(', ') || 'paket';
  R.gruplar.forEach(x => {
    const G = x.G, on = grupAdiYaz ? (x.grup.kod || grupAd(x.grup)) + ' · ' : '', gid = esc(x.grup.id);
    Object.values(G.kalemler).filter(r => r.durum === 'eksik').forEach(r => l.push(`<button class="eks" data-act="eksikAc" data-g="${gid}" data-m="${esc(r.m.id)}">${esc(on + pAd(r.m.paketler) + ' → ' + r.m.ad)}: fiyat girilmemiş <b>›</b></button>`));
    if (!(DB().paketler || []).some(p => p.grupId === x.grup.id && aktif(p)) && ST.grupId) l.push(`<button class="eks" data-act="${Yetki.var('maliyet_giris') && hazirPaketler().length ? 'hazirdanEkle' : 'bolum'}" data-b="paket">Bu grupta paket tanımlanmamış – hazır paketlerden seçin <b>›</b></button>`);
    if (Store.anaSistem.sirketFinansta && !x.grup.sirketId) l.push(`<button class="eks" data-act="grupAc" data-id="${gid}">${esc(on)}Grubun şirketi seçilmemiş (tahsilat ve ödeme için gerekli) – grup ekranının üstünden seçin <b>›</b></button>`);
    gruptanCikanlar(DB()).filter(k => k.grupId === x.grup.id).forEach(k => l.push(`<button class="eks" data-act="kartAc" data-id="${esc(k.id)}">${esc(on)}${esc(yolcuBul(k.yolcuId).ad ? kisiAd(k) : 'Yolcu kaydı ' + k.yolcuId)}: ana yönetimde gruptan çıkarılmış ama tahsilatı var – iade/aktarım kararı verip yolcu kartından iptal edin <b>›</b></button>`));
    const paketsiz = (DB().katilim || []).filter(k => k.grupId === x.grup.id && aktif(k) && !k.paketId).length;
    if (paketsiz) l.push(`<button class="eks" data-act="grupAc" data-id="${gid}" data-b="yolcu">${esc(on)}${paketsiz} yolcunun paketi seçilmemiş <b>›</b></button>`);
    if (G.satisEksik) l.push(`<button class="eks" data-act="grupAc" data-id="${gid}" data-b="yolcu">${esc(on)}${G.satisEksik} yolcunun satış bedeli girilmemiş <b>›</b></button>`);
    if (!G.eksikKalem && G.gercekBekleyen) l.push(`<button class="eks" data-act="grupAc" data-id="${gid}" data-b="maliyet">${esc(on)}${G.gercekBekleyen} kalemin gerçekleşen fiyatı girilmemiş <b>›</b></button>`);
  });
  const sirketsiz = Store.anaSistem.sirketFinansta ? R.gruplar.map(x => x.grup).filter(g => !g.sirketId) : [];
  const oneri = grupAdiYaz && sirketsiz.length ? sirketOneriKutusu(sirketsiz) : '';
  return oneri + (l.length ? `<div class="uyari eksikler"><b>Eksikler – kâr henüz hesaplanamıyor</b>${l.join('')}</div>` : '');
}
UI.ekranlar.genel = function () {
  const gr = gorunurGruplar();
  if (ST.grupId && !gr.some(g => g.id === ST.grupId)) ST.grupId = '';
  const R = genelDurum({ ...DB(), host: { ...DB().host, gruplar: gr } }, { grupId: ST.grupId });
  const kz = Yetki.var('kar_zarar');
  const g = ST.grupId ? grupBul(ST.grupId) : null;
  let h = `<h2>Genel Durum</h2><div class="arac">${alan('Grup', grupSecici())}${alan('Yolcu ara', `<input data-ara value="${esc(ST.ara || '')}" placeholder="Ad, telefon, TC ya da pasaport">`)}</div>`;
  if (sade(ST.ara || '')) h += aramaSonucu(gr);
  if (g) h += grupKarti(g, R);
  if (kz) h += eksikListesi(R, !ST.grupId);
  const kart = (b, v, alt, cls = '') => `<div class="gd-kart ${cls}"><div class="b">${b}</div><div class="v">${v}</div>${alt ? `<div class="not">${alt}</div>` : ''}</div>`;
  h += `<div class="gd-kartlar">
    ${kart('Toplam satış', sUSD(R.satis), R.gruplar.reduce((n, x) => n + x.G.toplamKisi, 0) + ' yolcu')}
    ${kart('Tahsil edilen', sUSD(R.tahsil), `Kalan alacak <b>${sUSD(R.kalanAlacak)}</b>${R.borclu ? ` · ${R.borclu} kişinin borcu var` : ''}`, 'yesil')}
    ${kz ? kart('Giderler', mUSD(R.maliyet), `Ödenen ${sUSD(R.odenen)} · ödenecek <b>${mUSD(R.kalanBorc)}</b>`) : ''}
    ${kz ? kart('Kâr / zarar', kUSD(R.kar), R.kar === null ? 'Eksik maliyet ya da satış var; tamamlanınca hesaplanır' : 'Satış − gider', R.kar !== null && R.kar < 0 ? 'kirmizi' : '') : ''}</div>`;
  if (Yetki.var('kasa_banka') || kz) h += `<div class="gd-iki">${nakitDurumu(R, g)}${kz ? giderKalemleri(R) : ''}</div>`;
  if (g) return h + grupPaneli(g.id);
  h += `<h3>Gruplar</h3>` + tablo([{ b: 'Grup' }, { b: 'Yolcu', n: 1 }, { b: 'Kâr / zarar', n: 1 }, { b: 'Yolculardan kalan', n: 1 }, { b: '' }],
    R.gruplar.map(x => ({ cls: 'tik', attr: ` data-act="grupAc" data-id="${x.grup.id}"`, h: [esc(grupAd(x.grup)) + `<div class="not">${fdate(x.grup.baslangic)}${x.grup.bitis ? ' – ' + fdate(x.grup.bitis) : ''}</div>`, x.G.toplamKisi + (num(x.grup.kapasite) ? ' / ' + num(x.grup.kapasite) : ''), kz ? kUSD(x.kar) : '—', sUSD(x.kalanAlacak), '<b style="color:var(--lac2)">›</b>'] })),
    { kart: true, bos: 'Ana yönetimde görüntüleme yetkiniz olan grup yok.' });
  return h;
};
function grupKarti(g, R) {
  const x = R.gruplar[0] || { G: { toplamKisi: 0 }, tahsil: 0, satis: 0 }; const kap = num(g.kapasite);
  const yuzde = x.satis > 0 ? Math.round(x.tahsil / x.satis * 100) : 0;
  const gun = g.baslangic ? Math.round((new Date(g.baslangic + 'T12:00:00') - new Date(bugun() + 'T12:00:00')) / 864e5) : null;
  return `<div class="gd-grup"><div class="not" style="color:#cdd6ea">Seçili grup</div><div class="ad">${esc(grupAd(g))}</div>
    <div>${fdate(g.baslangic)}${g.bitis ? ' – ' + fdate(g.bitis) : ''} · ${x.G.toplamKisi}${kap ? ' / ' + kap : ''} kişi${kap ? ` (doluluk %${Math.round(x.G.toplamKisi / kap * 100)})` : ''}</div>
    <div class="cubuk-b"><span>Tahsilat %${yuzde}</span><span>${sUSD(x.tahsil)} / ${sUSD(x.satis)}</span></div><div class="cubuk"><i style="width:${Math.min(100, yuzde)}%"></i></div>
    ${gun !== null ? `<div class="gun">${gun > 0 ? `<b>${gun}</b> gün sonra hareket` : gun === 0 ? '<b>Bugün</b> hareket' : 'Hareket etti'}</div>` : ''}
    <div class="arac">${Yetki.var('maliyet_giris') ? '<button class="btn" data-act="yeniKayit">➕ Yeni kayıt</button>' : ''}${Yetki.var('tahsilat_giris') ? `<button class="btn ik" data-act="menu" data-m="tahsilat">💵 Tahsilat al</button>` : ''}</div></div>`;
}
function aramaSonucu(gr) {
  const a = sade(ST.ara); const ids = new Set(gr.map(g => g.id));
  const ks = DB().katilim.filter(k => ids.has(k.grupId) && aktif(k)).filter(k => { const y = yolcuBul(k.yolcuId) || {}; return sade([y.ad, y.soyad, y.telefon, y.tc, y.pasaport].join(' ')).includes(a); }).slice(0, 20);
  return `<div class="gd-ara">${ks.length ? ks.map(k => { const d = yolcuDurum(DB(), k); return `<button class="eks" data-act="kartAc" data-id="${esc(k.id)}">${esc(kisiAd(k))} · ${esc(grupAd(grupBul(k.grupId)))}${paketBul(k.paketId) ? ' · ' + esc(paketBul(k.paketId).ad) : ''}<span>${d.kalanPb !== null ? 'kalan ' + para(d.kalanPb, d.satisPb) : ''} <b>›</b></span></button>`; }).join('') : '<div class="not">Eşleşen yolcu yok.</div>'}</div>`;
}
function nakitDurumu(R, g) {
  const s = (b, v, c = '') => `<tr class="${c}"><td>${b}</td><td class="n">${v}</td></tr>`;
  const ga = g ? ((DB().grupAyarlari || []).find(a => a.id === g.id) || {}) : {};
  return `<div class="tw"><table class="ozet"><thead><tr><th colspan="2">Nakit durumu${g && Yetki.var('maliyet_giris') ? ` <button class="btn lnk" data-act="devredenAc">devreden nakit</button>` : ''}</th></tr></thead><tbody>
    ${R.devreden ? s('Önceki dönemden devreden', sUSD(R.devreden)) : ''}${s('+ Tahsilatlar', sUSD(R.tahsil))}${s('− Ödenen giderler', sUSD(R.odenen))}
    ${s('<b>Eldeki nakit</b>', '<b>' + sUSD(R.devreden + R.tahsil - R.odenen) + '</b>', 'top')}${Yetki.var('kar_zarar') ? s('Ödenecek giderler', mUSD(R.kalanBorc)) : ''}
    </tbody></table><div class="not" style="padding:6px 10px">Devreden nakit kâra katılmaz; yalnız eldeki parayı gösterir.</div></div>`;
}
function giderKalemleri(R) {
  const top = {}; let eksik = {};
  R.gruplar.forEach(x => Object.values(x.G.kalemler).forEach(r => { const ad = KALEM_AD[r.m.kalem] || r.m.kalem || 'Diğer';
    if (r.durum === 'eksik') eksik[ad] = 1; else top[ad] = (top[ad] || 0) + num(r.toplamUSD); }));
  const adlar = [...new Set([...Object.keys(top), ...Object.keys(eksik)])];
  if (!adlar.length) return '';
  return `<div class="tw"><table class="ozet"><thead><tr><th>Gider kalemleri</th><th class="n"><button class="btn lnk" data-act="yazdir">PDF</button></th></tr></thead><tbody>
    ${adlar.map(a => `<tr><td>${esc(a)}</td><td class="n">${a in top ? sUSD(top[a]) : ''}${eksik[a] ? ' <span class="etk hk">fiyat eksik</span>' : ''}</td></tr>`).join('')}
    <tr class="top"><td><b>Toplam gider</b></td><td class="n"><b>${mUSD(R.maliyet)}</b></td></tr></tbody></table></div>`;
}
ACT.devredenAc = () => {
  Yetki.iste('maliyet_giris'); const g = grupBul(ST.grupId); if (!g) return;
  const db = DB(); const ga = (db.grupAyarlari || []).find(a => a.id === g.id) || {}; const d = ((ga.devreden || []).filter(aktif))[0] || {};
  pencere('Önceki dönemden devreden nakit – ' + grupAd(g), `<div class="not" style="margin-bottom:8px">Önceki dönemden kalan paradır; kâra katılmaz, yalnız nakit durumunda görünür.</div><div class="ff">
    ${alan('Tarih', tarihGiris('tarih', d.tarih || bugun()))}${alan('Tutar (USD)', sayiGiris('tutar', d.tutar))}${alan('Açıklama', giris('aciklama', d.aciklama || 'Önceki dönemden devir'), 'gen')}</div>`, {
    kaydetYazi: 'Kaydet', kaydet: el => { Yetki.iste('maliyet_giris'); const v = oku(el); const t = sayiOku(v.tutar); if (t === null || t < 0) { pMesaj(el, ['Tutarı girin']); return false; }
      db.grupAyarlari = db.grupAyarlari || []; let a = db.grupAyarlari.find(x => x.id === g.id); if (!a) { a = { id: g.id, sirketId: g.sirketId || '', durum: 'aktif' }; db.grupAyarlari.push(a); }
      a.devreden = [{ id: 'dev-' + uid(), tarih: v.tarih, tutar: t, pb: 'USD', aciklama: adDuzelt(v.aciklama), durum: 'aktif' }];
      Store.kaydet('Devreden nakit: ' + grupAd(g)); bildir('Kaydedildi'); }
  });
};
ACT.eksikAc = d => { ST.menu = 'genel'; ST.grupId = d.g; ST.bolum = 'maliyet'; ST.secili = {}; ciz(); const m = DB().maliyetler.find(x => x.id === d.m); if (m && Yetki.var('maliyet_giris')) maliyetAc(m, grupBul(d.g)); };

/* ---------------- GRUP MALİYETLERİ PANELİ ---------------- */
/* ---- Az veri girişi: sistem önerir, kullanıcı tek tıkla onaylar ---- */
/* Varsayılan şirket: İsmail Coşar Turizm (Begül yalnız istisna; yukarıdaki seçimden değiştirilir) */
function varsayilanSirket() { const l = DB().sirketler || []; return l.find(s => sade(s.ad).includes('ismail')) || l[0] || null; }
function sirketOneriKutusu(gs) {
  const s = varsayilanSirket(); const l = gs.filter(g => g.sirketFinansta && !g.sirketId);
  if (!l.length) return '';
  if (!s || !Yetki.var('maliyet_giris')) return uyariKutusu(['Bu grubun şirketi seçilmedi (İsmail Coşar Turizm / Begül Turizm). Tahsilat girebilmek için şirketi seçin.']);
  const ne = l.length === 1 ? 'Bu grubun şirketi seçilmedi' : `${l.length} grubun şirketi seçilmedi`;
  return `<div class="uyari oneri">${esc(ne)}; tahsilat ve ödeme girilemiyor. <b>${esc(s.ad)}</b> olarak ayarlansın mı?
    <button class="btn" data-act="sirketOneriUygula" data-s="${esc(s.id)}" data-g="${esc(l.map(g => g.id).join(','))}">Evet, ${esc(s.ad)} olsun</button>
    <span class="not">${l.length === 1 ? 'Başka şirketse yukarıdaki seçimden değiştirin.' : 'Başka şirkete ait grubu kendi ekranından seçin.'}</span></div>`;
}
ACT.sirketOneriUygula = d => {
  Yetki.iste('maliyet_giris'); const ids = String(d.g || '').split(',').filter(Boolean); const hata = [];
  ids.forEach(id => { try { grupSirketAyarla(Store, id, d.s, true); } catch (e) { hata.push(grupAd(grupBul(id) || { kod: id }) + ': ' + e.message); } });
  Store.kaydet('Grubun şirketi (öneri onaylandı): ' + ((DB().sirketler.find(s => s.id === d.s) || {}).ad || d.s) + ' – ' + (ids.length - hata.length) + ' grup');
  bildir(hata.length ? 'Bazı gruplar değiştirilemedi: ' + hata.join('; ') : 'Şirket kaydedildi', !!hata.length); ciz();
};
/* Finansta elle seçilmiş oda tipi ana yönetimdeki oda yerleşiminden farklıysa düzeltmeyi önerir (kendiliğinden değiştirmez) */
function odaFarklari(g) {
  const ym = new Map((DB().host.yolcular || []).filter(y => y.grupId === g.id).map(y => [y.id, y.odaAdmin || {}]));
  return (DB().katilim || []).filter(k => k.grupId === g.id && aktif(k)).filter(k => { const a = ym.get(k.yolcuId) || {};
    return ['mekke', 'medine'].some(sh => a[sh] && k[sh] && k[sh].oda && k[sh].odaKaynak !== 'admin' && k[sh].oda !== a[sh]); });
}
function odaFarkOneriKutusu(g) {
  if (!Yetki.var('maliyet_giris') && !Yetki.var('satis_giris')) return '';
  const l = odaFarklari(g); if (!l.length) return '';
  return `<div class="uyari oneri">${l.length} yolcunun finanstaki oda tipi ana yönetimdeki oda yerleşiminden farklı. Oda yerleşimine göre düzeltilsin mi?
    <button class="btn" data-act="odaFarkUygula" data-g="${esc(g.id)}">Evet, oda yerleşimine göre düzelt</button>
    <button class="btn lnk" data-act="bolum" data-b="yolcu">Önce yolcuları göster</button>
    <span class="not">Paketten gelen satış bedeli yeni oda tipine göre yenilenir; elle yazılmış bedel değişmez.</span></div>`;
}
ACT.odaFarkUygula = d => {
  if (!Yetki.var('satis_giris')) Yetki.iste('maliyet_giris');
  const g = grupBul(d.g); if (!g) throw new Error('Grup bulunamadı'); const l = odaFarklari(g); if (!l.length) return;
  const ym = new Map((DB().host.yolcular || []).filter(y => y.grupId === g.id).map(y => [y.id, y.odaAdmin || {}]));
  l.forEach(k => { const a = ym.get(k.yolcuId) || {}; ['mekke', 'medine'].forEach(sh => { if (a[sh]) k[sh] = { ...(k[sh] || {}), oda: a[sh], kap: null, odaKaynak: 'admin' }; }); paketSatisUygula(k); });
  Store.kaydet(`Oda tipi oda yerleşimine göre düzeltildi (öneri onaylandı): ${l.length} yolcu`); bildir(`${l.length} yolcunun oda tipi düzeltildi`); ciz();
};
/* Grupta tek paket varsa paketi seçilmemiş yolculara atamayı önerir (birden çok pakette kişi kartı / toplu atama) */
function paketOneriKutusu(g) {
  const ps = (DB().paketler || []).filter(p => p.grupId === g.id && aktif(p)); if (ps.length !== 1) return '';
  const cik = new Set(gruptanCikanlar(DB()).map(k => k.id));
  const ks = (DB().katilim || []).filter(k => k.grupId === g.id && aktif(k) && !k.paketId && !cik.has(k.id)); if (!ks.length) return '';
  if (!Yetki.var('satis_giris') && !Yetki.var('maliyet_giris')) return '';
  return `<div class="uyari oneri">${ks.length} yolcunun paketi seçilmemiş. Gruptaki tek paket <b>${esc(ps[0].ad)}</b>; hepsine atansın mı?
    <button class="btn" data-act="paketOneriUygula" data-g="${esc(g.id)}" data-p="${esc(ps[0].id)}">Evet, ${ks.length} yolcuya ata</button>
    <span class="not">Satış bedeli paketten ve oda tipinden hesaplanır; elle girilmiş bedel değişmez.</span></div>`;
}
ACT.paketOneriUygula = d => {
  if (!Yetki.var('satis_giris')) Yetki.iste('maliyet_giris');
  const p = paketBul(d.p); if (!p || !aktif(p) || p.grupId !== d.g) throw new Error('Paket bulunamadı');
  const cik = new Set(gruptanCikanlar(DB()).map(k => k.id));
  const ks = (DB().katilim || []).filter(k => k.grupId === d.g && aktif(k) && !k.paketId && !cik.has(k.id)); if (!ks.length) return;
  ks.forEach(k => { k.paketId = p.id; paketSatisUygula(k); });
  Store.kaydet(`Paket atandı (öneri onaylandı): ${p.ad} – ${ks.length} yolcu`); bildir(`${ks.length} yolcuya “${p.ad}” atandı`); ciz();
};
function grupPaneli(grupId, gomulu) {
  const g = grupBul(grupId);
  if (!g) return `<div class="hata">Grup bulunamadı. Ana yönetimde grubun varlığını kontrol edin.</div>`;
  if (!Yetki.sirketVar(g.sirketId)) return `<div class="hata">Bu grubun şirketine erişim yetkiniz yok.</div>`;
  const G = grupHesapla(DB(), grupId);
  const b = ST.bolum;
  const sirketSecimi = g.sirketFinansta && Yetki.var('maliyet_giris')
    ? ` <select data-grupsirket="${esc(g.id)}" aria-label="Grubun şirketi" style="font-size:13px;width:auto">${g.sirketId ? '' : opt('', '— Şirket seçin —', '')}${DB().sirketler.map(s => opt(s.id, s.ad, g.sirketId)).join('')}</select>`
    : ` <span class="not">${esc(g.sirketId ? sirketAdi(g.sirketId) : 'Şirket seçilmedi')}</span>`;
  let h = `<div class="grupbas">${gomulu ? `<b>Grup Maliyetleri – ${esc(grupAd(g))}</b>` : ''}<span class="not">Şirket:</span>${sirketSecimi}</div>
   ${g.sirketFinansta && !g.sirketId ? sirketOneriKutusu([g]) : ''}${paketOneriKutusu(g)}${odaFarkOneriKutusu(g)}
   <div class="sekme" role="tablist">${[['ozet', 'Paket özeti'], ['paket', `Paketler (${Object.values(G.paketler).filter(p => p.id !== '_').length})`], ['yolcu', `Yolcular (${G.toplamKisi})`], ['maliyet', `Maliyetler (${Object.keys(G.kalemler).length})`], ['program', `Program (${DB().programlar.filter(x => x.grupId === g.id && aktif(x)).length})`]].map(([k, t]) => `<button role="tab" aria-selected="${b === k}" data-act="bolum" data-b="${k}" class="${b === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  if (Yetki.var('maliyet_giris')) h += `<div class="arac excel-satir"><span class="not">Yolcu Excel’i:</span><button class="btn lnk" data-act="yolcuExcelIndir" data-dolu="0">boş indir</button><button class="btn lnk" data-act="yolcuExcelIndir" data-dolu="1">dolu indir</button>${Yetki.var('toplu_aktarim') ? '<button class="btn lnk" data-act="yolcuExcelAc">yükle</button>' : ''}</div>
    <div class="arac excel-satir"><span class="not">Kapsamlı organizasyon Excel’i (isteğe bağlı):</span><button class="btn lnk" data-act="grupExcelIndir">indir</button>${Yetki.var('toplu_aktarim') ? '<button class="btn lnk" data-act="grupExcelAc">yükle</button>' : ''}${DB().aktarimlar.some(a => a.grupId === g.id) ? `<button class="btn lnk" data-act="aktarimGecmisi">Aktarım geçmişi (${DB().aktarimlar.filter(a => a.grupId === g.id).length})</button>` : ''}</div>`;
  if (b === 'paket') return h + paketBolumu(g, G);
  if (b === 'yolcu') return h + yolcuBolumu(g, G);
  if (b === 'maliyet') return h + maliyetBolumu(g, G);
  if (b === 'program') return h + programBolumu(g);
  return h + ozetBolumu(g, G);
}

function ozetBolumu(g, G) {
  let h = '';
  if (UI.gorunum === 'grup') {
    h += uyariKutusu(G.uyarilar);
    h += `<div class="tw gd"><table class="ozet"><tbody><tr><td>Toplam satış</td><td class="n">${sUSD(G.satis)}</td></tr><tr><td>Toplam maliyet</td><td class="n">${mUSD(G.maliyet)}</td></tr><tr><td>Kâr / zarar</td><td class="n">${kUSD(G.kar)}</td></tr></tbody></table></div>`;
  }
  if (G.dengeTamam === false) h += uyariKutusu(['Denetim: kişilere dağıtılan maliyet + boş yatak toplamı kalem toplamına eşit değil. Lütfen bildirin.'], 'hata');
  const ps = Object.values(G.paketler);
  h += tablo([{ b: 'Paket' }, { b: 'Kişi', n: 1 }, { b: 'Satış', n: 1 }, { b: 'Maliyet', n: 1 }, { b: 'Kâr / zarar', n: 1 }],
    ps.map(p => ({ cls: p.id && p.id !== '_' ? 'tik' : '', attr: p.id && p.id !== '_' ? ` data-act="bolum" data-b="paket"` : '', h: [esc(p.ad), p.toplamKisi, sUSD(p.satis) + (p.satisEksik ? ` <span class="etk hk">${p.satisEksik} eksik</span>` : ''), mUSD(p.eksik ? null : p.maliyet), kUSD(p.kar)] })),
    { kart: true, bos: 'Paket yok. “Paketler” sekmesinden ya da Grup Excel’i ile ekleyin.', toplam: ps.length > 1 ? ['Toplam', G.toplamKisi, sUSD(G.satis), mUSD(G.eksikKalem ? null : G.maliyet), kUSD(G.kar)] : null });
  if (Yetki.var('excel_disa')) h += '<div class="arac"><button class="btn lnk" data-act="grupFinansXlsx">Grup finans dosyası (Excel)</button><button class="btn lnk" data-act="yazdir">PDF / yazdır</button></div>';
  return h;
}

/* ---------------- GÜN GÜN PROGRAM ----------------
   Ortak satır bir kez girilir; her satırda hangi paketlere ait olduğu işaretlenir (işaret yoksa bütün paketler).
   Misafir, kişisel bağlantısıyla yalnız kendi paketinin satırlarını alır (sunucu: misafir_paketim()). */
function programBolumu(g) {
  const ps = DB().paketler.filter(p => p.grupId === g.id && aktif(p));
  const l = DB().programlar.filter(x => x.grupId === g.id).slice().sort((a, b) => (a.tarih + (a.saat || '')).localeCompare(b.tarih + (b.saat || '')));
  const y = Yetki.var('maliyet_giris');
  const pAd = x => !(x.paketler || []).length ? 'Tüm paketler' : x.paketler.map(id => (paketBul(id) || {}).ad || '?').join(', ');
  // Grubun ortak programı tek yerden girilir: Admin › Grup düzenle › Gün gün program (başka gruptan kopyalanabilir). Burada yalnız belirli paketlere özel satırlar.
  return `<div class="arac">${y && ps.length > 1 ? '<button class="btn" data-act="programYeni">Pakete özel satır ekle</button>' : ''}<span class="not">Grubun programı <b>Admin › Gruplar › Grup düzenle › Gün gün program</b> bölümünden girilir (“Başka gruptan program al” ile önceki gruptan kopyalanır) ve misafire oradan gösterilir. ${ps.length > 1 ? 'Burada yalnız belirli paketlere özel satırlar (ör. yalnız 14 günlüklerin Taif gezisi) eklenir; misafir kişisel bağlantısıyla yalnız kendi paketinin satırlarını görür.' : 'Grupta birden çok paket olunca burada pakete özel satır eklenebilir.'}</span></div>` +
    tablo([{ b: 'Tarih' }, { b: 'Saat' }, { b: 'Program' }, { b: 'Yer' }, { b: 'Paketler' }, { b: '' }],
      l.map(x => ({ cls: x.durum === 'iptal' ? 'iptal' : '', h: [fdate(x.tarih), esc(x.saat || ''), esc(x.baslik) + (x.aciklama ? `<div class="not">${esc(x.aciklama)}</div>` : '') + (x.durum === 'iptal' ? `<div class="not">İptal: ${esc(x.iptalNedeni || '')}</div>` : ''), esc(x.yer || '') + (x.konum ? ` <a class="btn lnk" href="${esc(x.konum)}" target="_blank" rel="noopener">konum</a>` : ''), `<span class="not">${esc(pAd(x))}</span>`,
        y && x.durum !== 'iptal' ? `<button class="btn lnk" data-act="programDuzenle" data-id="${x.id}">Düzenle</button><button class="btn lnk kr" data-act="kayitIptal" data-t="programlar" data-id="${x.id}">İptal</button>` : ''] })), { kart: true, bos: ps.length ? 'Program satırı yok. “Program satırı ekle” ile ya da Grup Excel’inin “Gün Gün Program” sayfasıyla girin.' : 'Önce paket tanımlayın.' });
}
function programAc(x, g) {
  const ps = DB().paketler.filter(p => p.grupId === g.id && aktif(p));
  pencere(x ? 'Program satırı düzenle' : 'Yeni program satırı', `<div class="ff">${alan('Tarih', tarihGiris('tarih', x && x.tarih))}${alan('Saat', `<input type="time" name="saat" value="${esc((x && x.saat) || '')}">`)}
    ${alan('Program', giris('baslik', x && x.baslik, 'placeholder="ör. Taif ziyareti"'), 'gen')}${alan('Yer', giris('yer', x && x.yer))}${alan('Konum bağlantısı', giris('konum', x && x.konum, 'placeholder="https://maps…"'))}
    ${alan('Açıklama', `<textarea name="aciklama" rows="2">${esc((x && x.aciklama) || '')}</textarea>`, 'gen')}
    <div class="gen"><b style="font-size:13px">Hangi paketler</b> <span class="not">(bütün paketlere ait satır Admin’deki grup programına girilir)</span><div>${ps.map(p => `<label style="margin-right:14px;white-space:nowrap"><input type="checkbox" name="paketler" data-liste="1" value="${p.id}" ${x && (x.paketler || []).includes(p.id) ? 'checked' : ''}> ${esc(p.ad)}</label>`).join('')}</div></div></div>`, {
    kaydetYazi: 'Kaydet', kaydet: el => {
      Yetki.iste('maliyet_giris');
      const v = oku(el); const H = [];
      if (!v.tarih) H.push('Tarih girilmemiş'); if (!adDuzelt(v.baslik)) H.push('Program başlığı girilmemiş');
      if (!x && (!(v.paketler || []).length || (v.paketler || []).length >= ps.length)) H.push('Bütün paketlere ait satırı Admin › Grup düzenle › Gün gün program bölümüne girin; burada yalnız belirli paketlere özel satır eklenir'); if (v.saat && saatOku(v.saat) === null) H.push('Saat SS:DD olmalı');
      if (H.length) { pMesaj(el, H); return false; }
      const pk = (v.paketler || []).length === ps.length ? [] : (v.paketler || []);
      const r = x || { id: 'prg-' + uid(), grupId: g.id, durum: 'aktif' };
      Object.assign(r, { tarih: v.tarih, saat: saatOku(v.saat) || '', baslik: adDuzelt(v.baslik), yer: adDuzelt(v.yer), konum: adDuzelt(v.konum), aciklama: adDuzelt(v.aciklama), paketler: pk });
      if (!x) DB().programlar.push(r);
      Store.kaydet(x ? 'Program satırı düzenlendi' : 'Program satırı eklendi'); bildir('Kaydedildi'); ciz();
    }
  });
}
ACT.programYeni = () => programAc(null, grupBul(ST.grupId));
ACT.programDuzenle = d => programAc(DB().programlar.find(x => x.id === d.id), grupBul(ST.grupId));

/* ---------------- PAKETLER ---------------- */
function paketBolumu(g, G) {
  const ps = DB().paketler.filter(p => p.grupId === g.id);
  const yetki = Yetki.var('maliyet_giris');
  const otelYaz = (id, gi, ci) => { const o = otelBul(id); return `${esc(o ? o.ad : '—')}<div class="not">${fdate(gi)} – ${fdate(ci)} · ${gunFarki(gi, ci) || 0} gece</div>`; };
  return `<div class="arac">${yetki ? '<button class="btn" data-act="hazirdanEkle">📦 Hazır paketten ekle</button><button class="btn ik" data-act="paketYeni">Elle paket ekle</button><button class="btn lnk" data-act="hazirAc">Hazır paketleri düzenle</button>' : ''}<span class="not">Paket sayısı ve süresi serbesttir. Konaklama geceleri giriş-çıkış tarihlerinden hesaplanır.</span></div>` +
    tablo([{ b: 'Paket' }, { b: 'Tür' }, { b: 'Gidiş – dönüş' }, { b: 'Mekke oteli' }, { b: 'Medine oteli' }, { b: 'Yemek günü (Mekke / Medine)' }, { b: 'Uçuş' }, { b: 'Dahil hizmetler' }, { b: 'Yolcu', n: 1 }, { b: '' }],
      ps.map(p => ({ cls: p.durum === 'iptal' ? 'iptal' : '', h: [esc(p.ad), esc(PAKET_TUR[p.tur] || ''), `${fdate(p.gidis)} – ${fdate(p.donus)}<div class="not">${p.sure ? p.sure + ' günlük paket' : (gunFarki(p.gidis, p.donus) || 0) + ' gün'}</div>` + (Yetki.var('satis_giris') && p.satis && girildi(p.satis.yetiskin) ? `<div class="not">Satış: ${para(num(p.satis.yetiskin), p.satisPb || 'USD')}${girildi(p.satis.cocuk) ? ' · çocuk ' + para(num(p.satis.cocuk), p.satisPb || 'USD') : ''}${girildi(p.satis.bebek) ? ' · bebek ' + para(num(p.satis.bebek), p.satisPb || 'USD') : ''}</div>` : ''), otelYaz(p.mekkeOtelId, p.mekkeGiris, p.mekkeCikis), otelYaz(p.medineOtelId, p.medineGiris, p.medineCikis),
        `${yemekGunu({}, p, 'mekke')} / ${yemekGunu({}, p, 'medine')}`, `<span class="not">${ucusYazi(p, 'Gidis') ? 'Gidiş: ' + esc(ucusYazi(p, 'Gidis')) : ''}${ucusYazi(p, 'Donus') ? '<br>Dönüş: ' + esc(ucusYazi(p, 'Donus')) : ''}</span>`, `<span class="not">${esc(paketHizmetAdlari(DB(), p.id).join(', ') || '—')}</span>`, (G.paketler[p.id] || {}).toplamKisi || 0, yetki && p.durum !== 'iptal' ? `<button class="btn lnk" data-act="paketDuzenle" data-id="${p.id}">Düzenle</button>` : ''] })), { bos: 'Bu grupta henüz paket yok. "Paket ekle" ile 10, 14, 20 günlük veya yürüme mesafeli paketler tanımlayın.' });
}
function otelSecici(ad, sehir, sec) {
  const ot = (DB().host.oteller || []).filter(o => !o.sehir || sade(o.sehir).includes(sade(SEHIR[sehir])) || o.id === sec);
  return `<select name="${ad}" data-otel="${sehir}">${opt('', '— Otel seçin —', sec)}${ot.map(o => opt(o.id, o.ad, sec)).join('')}${Store.anaSistem.otelEkle ? opt('__yeni', '+ Yeni otel ekle', '') : ''}</select>`;
}
function paketFormu(p, g) {
  p = p || { grupId: g.id, tur: 'standart', yemekGun: {} };
  const yg = p.yemekGun || {};
  const yeniOtel = s => `<div class="ff gen" data-yeniotel="${s}" style="display:none;border:1px dashed var(--cizgi);padding:8px;border-radius:6px">
    <div class="gen not">Yeni ${SEHIR[s]} oteli ana yönetimin otel kayıtlarına eklenir ve sonraki paketlerde tekrar seçilebilir.</div>
    ${alan('Otel adı', giris(s + '_otelAd', ''))}${alan('Adres', giris(s + '_otelAdres', ''))}${alan('Arapça adres', giris(s + '_otelAdresAr', '', 'dir="rtl"'))}${alan('Resepsiyon telefonu', giris(s + '_otelTel', ''))}${alan('Google Maps bağlantısı', giris(s + '_otelHarita', ''))}${alan('Konum (enlem, boylam)', giris(s + '_otelKonum', ''))}</div>`;
  return `<div class="ff">
   ${alan('Paket adı', giris('ad', p.ad, 'placeholder="ör. 14 günlük yürüme mesafeli"'))}${alan('Paket türü', `<select name="tur">${secenek(PAKET_TUR, p.tur)}</select>`)}
   ${alan('Gidiş tarihi', tarihGiris('gidis', p.gidis))}${alan('Dönüş tarihi', tarihGiris('donus', p.donus))}
   ${alan('Süre (gün)', `<input name="sure" list="ufSureler" inputmode="numeric" value="${esc(p.sure ?? '')}" placeholder="7, 10, 14, 20, 21 veya özel"><datalist id="ufSureler">${[7, 10, 14, 20, 21].map(n => `<option value="${n}">`).join('')}</datalist>`)}
   ${alan('Mekke gece', sayiGiris('mekkeGece', p.mekkeGece ?? (p.mekkeGiris && p.mekkeCikis ? gunFarki(p.mekkeGiris, p.mekkeCikis) : ''), 'placeholder="ör. 10"'))}${alan('Medine gece', sayiGiris('medineGece', p.medineGece ?? (p.medineGiris && p.medineCikis ? gunFarki(p.medineGiris, p.medineCikis) : ''), 'placeholder="ör. 3"'))}
   ${alan('Program hangi şehirden başlıyor', `<select name="ilkSehir">${opt('mekke', 'Önce Mekke, sonra Medine', p.ilkSehir || grupIlkSehir(g) || 'mekke')}${opt('medine', 'Önce Medine, sonra Mekke', p.ilkSehir || grupIlkSehir(g) || 'mekke')}</select>`)}
   <div class="gen not">Gidiş tarihi ve gece sayıları girilince otel giriş-çıkış ve dönüş tarihleri önerilir; uçuş ve konaklama farklıysa tarihleri elle düzeltebilirsiniz.</div>
   ${Yetki.var('satis_giris') ? `<div class="gen" style="border-top:1px solid var(--cizgi);padding-top:8px"><b style="font-size:13px;color:var(--lac)">Kişi başı satış bedeli</b> <span class="not">(yolcunun satış bedeli boşsa tipine göre bu bedel yazılır; ücretsiz yolcu ve personel 0)</span></div>
   ${alan('Yetişkin', sayiGiris('satisYetiskin', (p.satis || {}).yetiskin))}${SATIS_ODA.map(([n, a]) => alan(`Yetişkin – ${a} oda`, sayiGiris('satisOda' + n, paketOdaFiyatlari(p)[n], 'placeholder="boş: yetişkin bedeli"'))).join('')}${alan('Çocuk', sayiGiris('satisCocuk', (p.satis || {}).cocuk, 'placeholder="boş: yetişkin bedeli"'))}${alan('Bebek', sayiGiris('satisBebek', (p.satis || {}).bebek, 'placeholder="boş: yetişkin bedeli"'))}${alan('Para birimi', `<select name="satisPb">${['USD', 'EUR', 'SAR', 'TRY'].map(x => opt(x, PB_AD[x], p.satisPb || 'USD')).join('')}</select>`)}` : ''}
   ${alan('Mekke oteli', otelSecici('mekkeOtelId', 'mekke', p.mekkeOtelId || (p.id ? '' : (grupOteli(g, 'mekke') || {}).id)))}${alan('Mekke giriş', tarihGiris('mekkeGiris', p.mekkeGiris))}${alan('Mekke çıkış', tarihGiris('mekkeCikis', p.mekkeCikis))}
   ${alan('Mekke yemek gün sayısı', sayiGiris('yemekMekke', yg.mekke, 'placeholder="boş: gece sayısı"'))}${alan('Mekke oteli Harem’e uzaklık (metre)', sayiGiris('mekkeMesafe', p.mekkeMesafe))}${yeniOtel('mekke')}
   ${alan('Medine oteli', otelSecici('medineOtelId', 'medine', p.medineOtelId || (p.id ? '' : (grupOteli(g, 'medine') || {}).id)))}${alan('Medine giriş', tarihGiris('medineGiris', p.medineGiris))}${alan('Medine çıkış', tarihGiris('medineCikis', p.medineCikis))}
   ${alan('Medine yemek gün sayısı', sayiGiris('yemekMedine', yg.medine, 'placeholder="boş: gece sayısı"'))}${alan('Medine oteli Harem’e uzaklık (metre)', sayiGiris('medineMesafe', p.medineMesafe))}${yeniOtel('medine')}
   ${['Gidis', 'Donus'].map(y => `<div class="gen" style="border-top:1px solid var(--cizgi);padding-top:8px"><b style="font-size:13px;color:var(--lac)">${y === 'Gidis' ? 'Gidiş uçuşu' : 'Dönüş uçuşu'}</b></div>
     ${alan('Uçuş no', giris('ucus' + y + 'No', p['ucus' + y + 'No'] || (!p['ucus' + y + 'Tarih'] ? p['ucus' + y] : ''), 'placeholder="ör. TK 108"'))}${alan('Güzergâh', giris('ucus' + y + 'Guzergah', p['ucus' + y + 'Guzergah'], `placeholder="${y === 'Gidis' ? 'ör. IST–JED' : 'ör. MED–IST'}"`))}
     ${alan('Uçuş tarihi', tarihGiris('ucus' + y + 'Tarih', p['ucus' + y + 'Tarih'] || (y === 'Gidis' ? p.gidis : p.donus)))}${alan('Kalkış saati', `<input type="time" name="ucus${y}Kalkis" value="${esc(p['ucus' + y + 'Kalkis'] || '')}">`)}${alan('Varış saati', `<input type="time" name="ucus${y}Varis" value="${esc(p['ucus' + y + 'Varis'] || '')}">`)}`).join('')}
   ${(() => { const hz = DB().maliyetler.filter(m => m.grupId === g.id && aktif(m) && m.yontem !== 'otel');
     return `<div class="gen" style="border-top:1px solid var(--cizgi);padding-top:8px"><b style="font-size:13px;color:var(--lac)">Bu pakete dahil hizmetler</b> <span class="not">(işaretleyin; yolcular paketle birlikte bu hizmetleri alır)</span>
     <div style="display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:6px">${hz.length ? hz.map(m => { const al = !(m.paketler || []).length || (p.id && m.paketler.includes(p.id)); return `<label style="white-space:nowrap"><input type="checkbox" name="hz_${m.id}" ${al ? 'checked' : ''}> ${esc(m.ad)}</label>`; }).join('') : '<span class="not">Grupta henüz hizmet yok. Hizmetler Maliyetler bölümünden veya Grup Excel’inden eklenir.</span>'}</div></div>`; })()}
   ${alan('Paket notu (isteğe bağlı)', `<textarea name="hizmetler" rows="2" placeholder="ör. ziyaret programı, özel not">${esc(p.hizmetler || '')}</textarea>`, 'gen')}
   <div class="gen not" data-gece></div></div>`;
}
function paketAc(p, g) {
  const pen = pencere(p ? 'Paket düzenle' : 'Yeni paket', paketFormu(p, g), {
    kaydetYazi: 'Paketi kaydet', butonlar: (p ? '<button class="btn ik kr" data-act="paketIptal" data-id="' + p.id + '">Paketi iptal et</button>' : ''),
    kaydet: el => {
      Yetki.iste('maliyet_giris');
      const v = oku(el); const H = [];
      if (!adDuzelt(v.ad)) H.push('Paket adı girilmemiş');
      if (DB().paketler.some(x => x.grupId === g.id && aktif(x) && x.id !== (p && p.id) && sade(x.ad) === sade(v.ad))) H.push('Bu grupta aynı adlı paket var');
      ['mekke', 'medine'].forEach(s => { if (v[s + 'Giris'] && v[s + 'Cikis'] && v[s + 'Cikis'] < v[s + 'Giris']) H.push(`${SEHIR[s]} çıkış tarihi girişten önce olamaz`); });
      ['Gidis', 'Donus'].forEach(y => ['Kalkis', 'Varis'].forEach(f => { if (v['ucus' + y + f] && saatOku(v['ucus' + y + f]) === null) H.push(`${y === 'Gidis' ? 'Gidiş' : 'Dönüş'} ${f === 'Kalkis' ? 'kalkış' : 'varış'} saati SS:DD olmalı`); }));
      if (v.gidis && v.donus && v.donus < v.gidis) H.push('Dönüş tarihi gidişten önce olamaz');
      if (String(v.sure || '').trim() && !(sayiOku(v.sure) > 0)) H.push('Süre gün sayısı olmalı');
      ['mekkeGece', 'medineGece'].forEach(f => { const n = sayiOku(v[f]); if (n !== null && (n < 0 || n !== Math.round(n))) H.push((f === 'mekkeGece' ? 'Mekke' : 'Medine') + ' gece sayısı tam sayı olmalı'); });
      if (H.length) { pMesaj(el, H); return false; }
      const yeniOtelIste = ['mekke', 'medine'].filter(s => v[s + 'OtelId'] === '__yeni');
      for (const s of yeniOtelIste) if (!adDuzelt(v[s + '_otelAd'])) { pMesaj(el, [`Yeni ${SEHIR[s]} otelinin adını girin`]); return false; }
      const kaydetPaket = otelIdleri => {
        const x = p || { id: 'paket-' + uid(), grupId: g.id, sirketId: g.sirketId, durum: 'aktif' };
        Object.assign(x, { mekkeMesafe: sayiOku(v.mekkeMesafe), medineMesafe: sayiOku(v.medineMesafe), ad: adDuzelt(v.ad), tur: v.tur, gidis: v.gidis, donus: v.donus, mekkeOtelId: otelIdleri.mekke ?? v.mekkeOtelId, mekkeGiris: v.mekkeGiris, mekkeCikis: v.mekkeCikis, medineOtelId: otelIdleri.medine ?? v.medineOtelId, medineGiris: v.medineGiris, medineCikis: v.medineCikis, ...Object.fromEntries(['Gidis', 'Donus'].flatMap(y => ['No', 'Guzergah', 'Tarih', 'Kalkis', 'Varis'].map(f => ['ucus' + y + f, adDuzelt(v['ucus' + y + f]) || (f === 'Tarih' && (v['ucus' + y + 'No'] || v['ucus' + y + 'Kalkis']) ? (y === 'Gidis' ? v.gidis : v.donus) || '' : '')]))), hizmetler: v.hizmetler, yemekGun: { mekke: sayiOku(v.yemekMekke), medine: sayiOku(v.yemekMedine) }, sure: sayiOku(v.sure), mekkeGece: sayiOku(v.mekkeGece), medineGece: sayiOku(v.medineGece), ilkSehir: v.ilkSehir || 'mekke' });
        if ('satisYetiskin' in v) { const oda = {}; SATIS_ODA.forEach(([n]) => { const f = sayiOku(v['satisOda' + n]); if (f !== null) oda[n] = f; }); x.satis = { yetiskin: sayiOku(v.satisYetiskin), cocuk: sayiOku(v.satisCocuk), bebek: sayiOku(v.satisBebek), ...(Object.keys(oda).length ? { oda } : {}) }; x.satisPb = v.satisPb || 'USD'; delete x.odaSatis; }
        if (!p) DB().paketler.push(x);
        DB().katilim.filter(k => k.paketId === x.id && aktif(k)).forEach(paketSatisUygula);
        // Dahil hizmetler: işaretlere göre hizmet kalemlerinin paket listesi güncellenir (tek kaynak: maliyet kalemi)
        const tumPk = DB().paketler.filter(z => z.grupId === g.id && aktif(z)).map(z => z.id);
        DB().maliyetler.filter(m => m.grupId === g.id && aktif(m) && m.yontem !== 'otel' && ('hz_' + m.id) in v).forEach(m => {
          const ist = !!v['hz_' + m.id]; const liste = m.paketler || []; const simdi = !liste.length || liste.includes(x.id);
          if (ist === simdi) return;
          if (ist) m.paketler = [...liste, x.id];
          else m.paketler = (liste.length ? liste : tumPk).filter(id => id !== x.id);
          if (m.paketler.length && tumPk.every(id => m.paketler.includes(id))) m.paketler = [];
          if (!ist && !m.paketler.length) m.paketler = ['__hicbiri']; // hiçbir pakete uygulanmayan hizmet
        });
        Store.kaydet(p ? 'Paket düzenlendi' : 'Paket eklendi'); bildir('Paket kaydedildi'); ciz();
      };
      if (!yeniOtelIste.length) { kaydetPaket({}); return; }
      (async () => {
        const ids = {};
        for (const s of yeniOtelIste) { const o = await Store.anaSistem.otelEkle({ ad: adDuzelt(v[s + '_otelAd']), sehir: SEHIR[s], adres: v[s + '_otelAdres'], adresAr: v[s + '_otelAdresAr'], telefon: v[s + '_otelTel'], harita: v[s + '_otelHarita'], konum: v[s + '_otelKonum'] }); ids[s] = o.id; }
        await Store.anaSistemYenile(); kaydetPaket(ids);
      })().catch(e => bildir('Otel eklenemedi: ' + e.message, true));
    },
    acilinca: el => {
      const gece = () => { const v = oku(el); const mg = gunFarki(v.mekkeGiris, v.mekkeCikis) || 0, dg = gunFarki(v.medineGiris, v.medineCikis) || 0;
        $('[data-gece]', el).textContent = `Mekke ${mg} gece · Medine ${dg} gece · Konaklama toplamı ${mg + dg} gece · Gidiş–dönüş ${v.gidis && v.donus ? gunFarki(v.gidis, v.donus) + 1 : 0} gün`; };
      // Tarih önerisi: gidiş + gece sayıları + şehir sırası → otel giriş/çıkış, dönüş, süre, uçuş tarihleri.
      // Yalnız boş alanlar ve daha önce önerilmiş (elle değiştirilmemiş) alanlar güncellenir.
      const oto = {};
      const OTO = ['mekkeGiris', 'mekkeCikis', 'medineGiris', 'medineCikis', 'donus', 'sure', 'ucusGidisTarih', 'ucusDonusTarih'];
      if (!p) OTO.forEach(n => { const e = $(`[name="${n}"]`, el); if (e && e.value) oto[n] = e.value; });
      const ayarla = (n, deger) => { const e = $(`[name="${n}"]`, el); if (!e || !deger) return; if (!e.value || e.value === oto[n]) { e.value = deger; oto[n] = deger; } };
      const gunEkle = (t, n) => { const d = new Date(t + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
      const oner = () => { const v = oku(el); const mg = sayi(v.mekkeGece), dg = sayi(v.medineGece);
        if (!v.gidis || !(mg > 0 || dg > 0)) return;
        const sira = v.ilkSehir === 'medine' ? [['medine', dg], ['mekke', mg]] : [['mekke', mg], ['medine', dg]];
        let tt = v.gidis;
        sira.forEach(([s, n]) => { if (!(n > 0)) return; ayarla(s + 'Giris', tt); const c2 = gunEkle(tt, n); ayarla(s + 'Cikis', c2); tt = c2; });
        ayarla('donus', tt); ayarla('sure', String((mg > 0 ? mg : 0) + (dg > 0 ? dg : 0) + 1)); ayarla('ucusGidisTarih', v.gidis); ayarla('ucusDonusTarih', tt); };
      el.addEventListener('input', e => { if (['gidis', 'mekkeGece', 'medineGece'].includes(e.target.name)) oner(); gece(); });
      el.addEventListener('change', e => { if (['gidis', 'ilkSehir'].includes(e.target.name)) oner(); gece(); if (e.target.dataset.otel) $(`[data-yeniotel="${e.target.dataset.otel}"]`, el).style.display = e.target.value === '__yeni' ? 'grid' : 'none'; });
      // yeni pakette gidiş tarihi grubun başlangıcıyla önerilir (değiştirilebilir)
      if (!p) { const gi = $('[name="gidis"]', el); if (gi && !gi.value && g && g.baslangic) gi.value = g.baslangic; oner(); } gece();
      el._paketGrup = g;
    }
  });
  return pen;
}
ACT.paketYeni = () => paketAc(null, grupBul(ST.grupId));
ACT.paketDuzenle = d => paketAc(paketBul(d.id), grupBul(ST.grupId));
ACT.paketIptal = d => {
  const p = paketBul(d.id); const n = DB().katilim.filter(k => k.paketId === p.id && aktif(k)).length;
  if (n) throw new Error(`Bu pakette ${n} yolcu var. Önce yolcuları başka pakete taşıyın.`);
  nedenSor('Paketi iptal et – ' + p.ad, 'Paket silinmez, iptal edildi olarak işaretlenir ve işlem geçmişinde kalır.', neden => { Store.iptal('paketler', p.id, neden); $$('.perde').forEach(x => x.remove()); bildir('Paket iptal edildi'); });
};

/* ---------------- YOLCULAR ---------------- */
const odaYaz = o => !o || !o.oda ? '<span class="etk hk">girilmemiş</span>' : esc(ODA[o.oda] ? (o.oda === 'ozel' ? o.kap + ' kişilik (özel)' : ODA[o.oda].ad) : o.oda) + (o.no ? ` <span class="not">oda ${esc(o.no)}</span>` : '');
function yolcuBolumu(g, G) {
  const ks = DB().katilim.filter(k => k.grupId === g.id && (!ST.paketId || k.paketId === ST.paketId));
  const ara = sade(ST.ara);
  const liste = ks.filter(k => { if (!ara) return true; const y = yolcuBul(k.yolcuId); return sade([y.ad, y.soyad, y.telefon, y.tc, y.pasaport].join(' ')).includes(ara); });
  const ps = DB().paketler.filter(p => p.grupId === g.id && aktif(p));
  const yetkiS = Yetki.var('satis_giris'), yetkiM = Yetki.var('maliyet_giris');
  let h = `<div class="arac">${alan('Paket', `<select data-ch="paketId">${opt('', 'Tüm paketler', ST.paketId)}${ps.map(p => opt(p.id, p.ad, ST.paketId)).join('')}</select>`)}${alan('Ara (ad, telefon, TC, pasaport)', `<input data-ara value="${esc(ST.ara)}">`)}
    <button class="btn ik" data-act="sablonIndir">Excel şablonu indir</button>${yetkiS || yetkiM ? '<button class="btn ik" data-act="aktarimAc" data-tur="yolcu">Excel yükle</button>' : ''}${Store.anaSistem.yolcuEkle && (yetkiS || yetkiM) ? '<button class="btn ik" data-act="yeniKayit">➕ Yeni kayıt (pasaport okuma)</button><button class="btn ik" data-act="yakaKartlari">🪪 Yaka kartları</button>' : ''}${Yetki.var('excel_disa') ? '<button class="btn ik" data-act="yolcuListeXlsx">Listeyi Excel’e aktar</button>' : ''}</div>`;
  if (yetkiS || yetkiM) h += `<div class="arac"><span class="not">Seçili: <b data-secsay>${Object.keys(ST.secili).length}</b> yolcu</span><button class="btn" data-act="topluAc">Seçilenlere toplu atama</button></div>`;
  const gec = ks.filter(anaSistemdeYok).length; if (gec) h += uyariKutusu([`${gec} yolcu artık ana yönetimde bu grupta görünmüyor. Finans kayıtları korunuyor; gerekirse yolcu kartından iptal edin.`]);
  h += tablo([{ b: 'Ad soyad' }, { b: '<input type="checkbox" data-tumsec aria-label="Tümünü seç">', kl: 'Toplu işlem için seç' }, { b: 'Telefon' }, { b: 'Paket' }, { b: 'Tip' }, { b: 'Mekke oda' }, { b: 'Medine oda' }, { b: 'Satış', n: 1 }, { b: 'Maliyet', n: 1 }, { b: 'Kâr / zarar', n: 1 }, { b: 'Tahsil', n: 1 }, { b: 'Kalan', n: 1 }],
    liste.map(k => {
      const y = yolcuBul(k.yolcuId), d = yolcuDurum(DB(), k, G), t = telefon(y.telefon), p = paketBul(k.paketId);
      return { cls: (k.durum === 'iptal' ? 'iptal ' : '') + 'tik', h: [`<a class="btn lnk" data-act="kartAc" data-id="${k.id}">${esc(kisiAd(k))}</a>${anaSistemdeYok(k) ? ' ' + etk('ana sistemde yok', 'hk') : ''}`, `<input type="checkbox" data-sec="${k.id}" ${ST.secili[k.id] ? 'checked' : ''} aria-label="Seç">`, esc(t.goster), p ? esc(p.ad) : etk('seçilmemiş', 'hk'), esc((YOLCU_TIP[k.tip] || {}).ad || ''), odaYaz(k.mekke), odaYaz(k.medine),
        d.satis === null ? sUSD(null) : para(d.satis, d.satisPb), mUSD(d.maliyetUSD), kUSD(d.karUSD), para(d.tahsilPb, d.satisPb), d.kalanPb === null ? '' : `<span class="${d.kalanPb < -0.005 ? 'neg' : ''}">${para(d.kalanPb, d.satisPb)}</span>`] };
    }), { kart: true, bos: 'Bu grupta yolcu yok. Yolcular ana yönetimin Katılımcılar ekranından otomatik gelir; Excel ile de yüklenebilir.' });
  return h;
}

/* Yolcu kartı: kişisel bilgiler (ana sistemden, salt okunur), paket, hizmetler, maliyet, satış, tahsilat, kalan borç */
function kartAc(kId) {
  const k = katilimBul(kId); const y = yolcuBul(k.yolcuId); const G = grupHesapla(DB(), k.grupId); const Y = G.yolcular[k.id]; const d = yolcuDurum(DB(), k, G);
  const p = paketBul(k.paketId); const t = telefon(y.telefon); const tc = tcKimlik(y.tc); const pas = pasaport(y.pasaport);
  const satir = (b, v) => `<tr><td>${b}</td><td>${v}</td></tr>`;
  const ts = yolcuTahsilatlari(DB(), k.id);
  const govde = `<div class="iki"><div class="tw"><table class="ozet"><tbody>
    ${satir('Ad soyad', esc(kisiAd(k)))}${satir('Telefon', esc(t.goster) + (t.wa ? ` <a class="btn lnk" href="https://wa.me/${t.wa}" target="_blank" rel="noopener">WhatsApp</a>` : '') + (t.ok ? '' : ' ' + etk(t.hata, 'uy')))}
    ${satir('TC kimlik', esc(tc.deger) + (tc.hata ? ' ' + etk(tc.hata, 'uy') : tc.uyari ? ' ' + etk(tc.uyari, 'uy') : ''))}${satir('Pasaport', esc(pas.deger) + (y.pasaportGecerlilik ? ` <span class="not">geçerlilik ${fdate(y.pasaportGecerlilik)}</span>` : '') + (pas.hata ? ' ' + etk(pas.hata, 'uy') : ''))}
    ${satir('Doğum tarihi', fdate(y.dogum))}${satir('Uyruk', esc(y.uyruk || ''))}${satir('Birlikte görüneceği kişi', esc(y.birlikte || ''))}
    </tbody></table><div class="not" style="padding:6px">Kişisel bilgiler ana yönetimden okunur; buradan değiştirilmez.</div></div>
    <div class="tw"><table class="ozet"><tbody>
    ${satir('Grup', esc(grupAd(grupBul(k.grupId))))}${satir('Paket', p ? esc(p.ad) : etk('seçilmemiş', 'hk'))}${satir('Yolcu tipi', esc((YOLCU_TIP[k.tip] || {}).ad || '') + ' · ' + esc(SINIF[(YOLCU_TIP[k.tip] || {}).sinif] || ''))}
    ${satir('Mekke', `${esc(p && otelBul(p.mekkeOtelId) ? otelBul(p.mekkeOtelId).ad : '')} ${odaYaz(k.mekke)}<div class="not">${p ? fdate(p.mekkeGiris) + ' – ' + fdate(p.mekkeCikis) + ' · ' + paketGece(p, 'mekke') + ' gece · yemek ' + yemekGunu(k, p, 'mekke') + ' gün' : ''}</div>`)}
    ${satir('Medine', `${esc(p && otelBul(p.medineOtelId) ? otelBul(p.medineOtelId).ad : '')} ${odaYaz(k.medine)}<div class="not">${p ? fdate(p.medineGiris) + ' – ' + fdate(p.medineCikis) + ' · ' + paketGece(p, 'medine') + ' gece · yemek ' + yemekGunu(k, p, 'medine') + ' gün' : ''}</div>`)}
    ${p && (ucusYazi(p, 'Gidis') || ucusYazi(p, 'Donus')) ? satir('Uçuş', `${ucusYazi(p, 'Gidis') ? 'Gidiş: ' + esc(ucusYazi(p, 'Gidis')) : ''}${ucusYazi(p, 'Donus') ? '<br>Dönüş: ' + esc(ucusYazi(p, 'Donus')) : ''}`) : ''}
    ${satir('Satış fiyatı', d.satis === null ? sUSD(null) : para(d.satis, d.satisPb) + (d.satisPb !== 'USD' ? ` <span class="not">≈ ${para(d.satisUSD)}</span>` : '') + (d.iptal ? ' ' + etk('iptal bedeli', 'uy') : ''))}
    ${satir('Tahsil edilen', para(d.tahsilPb, d.satisPb))}${satir('Kalan borç', d.kalanPb === null ? '—' : `<b class="${d.kalanPb < -0.005 ? 'neg' : ''}">${para(d.kalanPb, d.satisPb)}</b>${d.fazla ? ' ' + etk('fazla ödeme', 'uy') : ''}`)}
    ${satir('Maliyet', mUSD(Y ? Y.guncel : null) + (Y && !Y.kesin ? ' ' + etk(Y.eksik ? 'eksik kalem var' : 'tahmini', Y.eksik ? 'hk' : 'uy') : ''))}${satir('Kâr / zarar', kUSD(Y && d.satisUSD !== null ? d.satisUSD - Y.guncel : null))}
    ${k.not ? satir('Açıklama', esc(k.not)) : ''}</tbody></table></div></div>
    <h3>Aldığı hizmetler</h3>${tablo([{ b: 'Hizmet' }, { b: 'Firma' }, { b: 'Durum' }, { b: 'Tahmini USD', n: 1 }, { b: 'Gerçekleşen USD', n: 1 }, { b: 'Maliyet USD', n: 1 }],
      (Y ? Y.kalemler : []).map(x => [esc(x.m.ad), esc((firmaBul(x.m.firmaId) || {}).ad || '—'), durumEtk(x.durum), mUSD(x.tahmini), mUSD(x.gercek), mUSD(x.guncel)]), { bos: 'Hizmet kaydı yok' })}
    <h3>Tahsilat geçmişi</h3>${tahsilatTablosu(ts, true)}`;
  pencere('Yolcu kartı – ' + kisiAd(k), govde, { butonlar: `${Yetki.var('tahsilat_giris') && k.durum !== 'iptal' ? `<button class="btn" data-act="tahsilatYeni" data-k="${k.id}">Tahsilat al</button>` : ''}${k.durum !== 'iptal' ? `<button class="btn ik" data-act="sozlesmeAc" data-k="${k.id}">Sözleşme</button><button class="btn ik" data-act="mesajAc" data-k="${k.id}">Mesaj</button>` : ''}${Yetki.var('satis_giris') || Yetki.var('maliyet_giris') ? `<button class="btn ik" data-act="katilimDuzenle" data-id="${k.id}">Paket / oda / satış düzenle</button>` : ''}<button class="btn ik" data-kapat>Kapat</button>` });
}
ACT.kartAc = d => kartAc(d.id);

/* Katılım düzenleme (finans alanları): paket, tip, oda, yemek günü, satış, kişiye özel hizmet */
function katilimFormu(k, g) {
  const ps = DB().paketler.filter(p => p.grupId === g.id && aktif(p));
  const ms = DB().maliyetler.filter(m => m.grupId === g.id && aktif(m));
  const adm = ((DB().host.yolcular || []).find(y => y.id === k.yolcuId && y.grupId === k.grupId) || {}).odaAdmin || {};
  const oda = (s, o = {}) => `${alan(SEHIR[s] + ' oda tipi' + (adm[s] ? ` (oda yerleşimi: ${(ODA[adm[s]] || {}).ad || adm[s]})` : ''), `<select name="${s}Oda">${secenek(ODA, o.oda, '— seçin —')}</select>`)}${alan(SEHIR[s] + ' özel kapasite', sayiGiris(s + 'Kap', o.kap, 'placeholder="yalnız özel"'))}${alan(SEHIR[s] + ' oda no', giris(s + 'No', o.no))}${alan(SEHIR[s] + ' yemek günü', sayiGiris(s + 'Yemek', (k.yemek || {})[s], 'placeholder="boş: paketten"'))}`;
  return `<div class="ff">${alan('Paket', `<select name="paketId">${opt('', '— seçin —', k.paketId)}${ps.map(p => opt(p.id, p.ad, k.paketId)).join('')}</select>`)}${alan('Yolcu tipi' + (() => { const dt = dogumTipi(DB(), k, (DB().host.yolcular || []).find(y => y.id === k.yolcuId && y.grupId === k.grupId)); return dt ? ` (doğum tarihine göre: ${(YOLCU_TIP[dt] || {}).ad || dt})` : ''; })(), `<select name="tip">${secenek(YOLCU_TIP, k.tip)}</select>`)}
    ${alan('Satış bedeli', sayiGiris('satis', k.satis, Yetki.var('satis_giris') ? 'placeholder="girilmemiş"' : 'readonly'))}${alan('Satış para birimi', pbSec(k.satisPb || 'USD'))}${kurAlani(k.satisPb || 'USD', k.kur)}
    ${oda('mekke', k.mekke)}${oda('medine', k.medine)}
    ${alan('Açıklama', `<textarea name="not" rows="2">${esc(k.not || '')}</textarea>`, 'gen')}</div>
    <h3>Kişiye özel hizmet</h3><div class="not">İşareti kaldırılan hizmet bu yolcuya yazılmaz. Özel fiyat yalnız kişi başı ve yemek hizmetlerinde kullanılır (hizmetin para biriminde).</div>
    ${tablo([{ b: 'Alıyor' }, { b: 'Hizmet' }, { b: 'Yöntem' }, { b: 'Özel fiyat' }], ms.filter(m => !m.paketler || !m.paketler.length || m.paketler.includes(k.paketId) || (k.hizmetDisi || {})[m.id]).map(m => [`<input type="checkbox" name="al_${m.id}" ${(k.hizmetDisi || {})[m.id] ? '' : 'checked'}>`, esc(m.ad), esc(YONTEM[m.yontem]), ['kisi', 'yemek'].includes(m.yontem) ? `<input name="oz_${m.id}" inputmode="decimal" value="${girildi((k.ozelFiyat || {})[m.id]) ? esc(String(k.ozelFiyat[m.id]).replace('.', ',')) : ''}" placeholder="${PB_AD[m.pb]}" style="max-width:130px">` : '<span class="not">—</span>']), { bos: 'Bu yolcunun paketine uygulanan hizmet yok' })}
    <h3>Uçuş</h3><div class="not">Paketin uçuşu yazılıdır. Yalnız bu yolcu farklı uçuyorsa değiştirin; misafir kendi uçuşunu görür.</div>
    <div class="ff">${YX_UCUS.map(f => { const tarih = YX_TARIH.includes(f), v = yolcuUcus(k, f); return alan(YX.find(x => x[0] === f)[1] + ((k.ucus || {})[f] ? ' (özel)' : ''), `<input name="u_${f}" value="${esc(tarih ? (v ? fdate(v) : '') : v)}" placeholder="${tarih ? 'GG.AA.YYYY' : 'SS:DD'}">`); }).join('')}</div>`;
}
ACT.katilimDuzenle = d => {
  const k = katilimBul(d.id); const g = grupBul(k.grupId);
  $$('.perde').forEach(x => x.remove());
  const pen = pencere('Yolcu paketi ve satışı – ' + kisiAd(k), katilimFormu(k, g), {
    butonlar: Yetki.var('iptal_islem') && k.durum !== 'iptal' ? `<button class="btn ik kr" data-act="katilimIptal" data-id="${k.id}">Yolcuyu iptal et</button>` : '',
    kaydet: el => {
      if (!Yetki.var('satis_giris') && !Yetki.var('maliyet_giris')) throw new Error('Yetkiniz yok');
      const v = oku(el); const H = [];
      const satis = sayiOku(v.satis);
      if (satis !== null && satis < 0) H.push('Satış bedeli negatif olamaz');
      ['mekke', 'medine'].forEach(s => { if (v[s + 'Oda'] === 'ozel' && !(num(v[s + 'Kap']) > 0)) H.push(`${SEHIR[s]}: özel kapasite girin`); });
      const kur = Kur.goruntu(v.pb, v.kur); if (v.pb !== 'USD' && !(kurDeger(kur, v.pb) > 0)) H.push('Satış para biriminin kuru girilmemiş');
      const ucusOzel = {}; const pkU = paketBul(v.paketId), pkE = paketBul(k.paketId); YX_UCUS.forEach(f => { const ham = v['u_' + f]; if (ham === undefined) return; const t = YX_TARIH.includes(f) ? tarihOku(ham) : saatOku(ham); if (t === null) { H.push(YX.find(x => x[0] === f)[1] + ' okunamadı'); return; } if (t && t !== paketUcus(pkU, f) && (t !== paketUcus(pkE, f) || (k.ucus || {})[f])) ucusOzel[f] = t; });   // paket değişince eski paketin uçuşu özel sayılmaz
      if (H.length) { pMesaj(el, H); return false; }
      // paketten gelen bedel değiştirilmediyse paketten kalır (oda/paket değişince yenilenir); elle yazılan bedel elle kalır
      const paketten = satis === null || (k.satisKaynak === 'paket' && girildi(k.satis) && satis === num(k.satis) && v.pb === k.satisPb);
      if (Yetki.var('satis_giris') && !paketten) { k.satis = satis; k.satisPb = v.pb; k.kur = kur; k.kurTarihi = (Kur.son() || {}).tarih || bugun(); delete k.satisKaynak; }
      if (Yetki.var('satis_giris') && satis === null && k.satisKaynak !== 'paket') { k.satis = null; }
      // doğum tarihinden gelen tip değiştirilmeden kaydedilirse oradan gelmeye devam eder; farklı seçilirse elle sayılır
      const dtip = dogumTipi(DB(), { ...k, paketId: v.paketId }, (DB().host.yolcular || []).find(y => y.id === k.yolcuId && y.grupId === k.grupId));
      Object.assign(k, { paketId: v.paketId, tip: v.tip, not: v.not }); if (dtip && v.tip === dtip) { if (dtip !== 'yetiskin') k.tipKaynak = 'dogum'; } else if (dtip) k.tipKaynak = 'elle'; else delete k.tipKaynak;
      // ana yönetimdeki oda tipiyle aynı bırakılırsa oradan gelmeye devam eder (oda yerleşimi değişince finans da güncellenir)
      const adm = ((DB().host.yolcular || []).find(y => y.id === k.yolcuId && y.grupId === k.grupId) || {}).odaAdmin || {};
      ['mekke', 'medine'].forEach(s => { k[s] = { oda: v[s + 'Oda'], kap: v[s + 'Oda'] === 'ozel' ? sayiOku(v[s + 'Kap']) : null, no: adDuzelt(v[s + 'No']) }; if (adm[s] && adm[s] === v[s + 'Oda']) k[s].odaKaynak = 'admin'; (k.yemek = k.yemek || {})[s] = sayiOku(v[s + 'Yemek']); });
      if (Object.keys(ucusOzel).length) k.ucus = ucusOzel; else delete k.ucus;
      if (paketten) { if (satis === null) delete k.satisKaynak; if (satis === null) k.satis = null; paketSatisUygula(k); }
      k.hizmetDisi = {}; k.ozelFiyat = {};
      Object.keys(v).forEach(n => { if (n.startsWith('al_') && !v[n]) k.hizmetDisi[n.slice(3)] = true; if (n.startsWith('oz_')) { const x = sayiOku(v[n]); if (x !== null) k.ozelFiyat[n.slice(3)] = x; } });
      Store.kaydet('Yolcu paket/satış düzenlendi'); bildir('Kaydedildi');
    }
  });
  kurGuncelleBagla(pen, k.kur);
};
ACT.katilimIptal = d => {
  Yetki.iste('iptal_islem');
  const k = katilimBul(d.id);
  nedenSor('Yolcuyu iptal et – ' + kisiAd(k), 'Yolcunun maliyeti gruptan çıkar. Tahsilatları korunur; fazla ödeme varsa sonra iade kaydı girin.', (neden, v) => {
    const b = sayiOku(v.iptalBedeli); if (b !== null && b < 0) throw new Error('İptal bedeli negatif olamaz');
    k.iptalBedeli = b; Store.iptal('katilim', k.id, neden);
    $$('.perde').forEach(x => x.remove()); bildir('Yolcu iptal edildi; tahsilatlar korunuyor.');
  }, { dugme: 'Yolcuyu iptal et', ekAlan: alan(`İptal bedeli (${PB_AD[k.satisPb || 'USD']}) – alınacak tutar yoksa boş bırakın`, sayiGiris('iptalBedeli', '')) });
};

/* Toplu atama: paket, tip, oda tipi, satış, hizmet al/alma */
ACT.topluAc = () => {
  const ids = Object.keys(ST.secili).filter(id => katilimBul(id)); if (!ids.length) throw new Error('Önce listeden yolcu seçin');
  const g = grupBul(ST.grupId); const ps = DB().paketler.filter(p => p.grupId === g.id && aktif(p)); const ms = DB().maliyetler.filter(m => m.grupId === g.id && aktif(m));
  const dok = '<option value="">değiştirme</option>';
  pencere(`Toplu atama – ${ids.length} yolcu`, `<div class="not" style="margin-bottom:8px">Yalnız "değiştirme" dışında seçilen alanlar uygulanır.</div><div class="ff">
    ${alan('Paket', `<select name="paketId">${dok}${ps.map(p => opt(p.id, p.ad)).join('')}</select>`)}${alan('Yolcu tipi', `<select name="tip">${dok}${secenek(YOLCU_TIP)}</select>`)}
    ${alan('Mekke oda tipi', `<select name="mekkeOda">${dok}${secenek(ODA)}</select>`)}${alan('Medine oda tipi', `<select name="medineOda">${dok}${secenek(ODA)}</select>`)}
    ${alan('Satış bedeli', sayiGiris('satis', '', 'placeholder="değiştirme"'))}${alan('Satış para birimi', pbSec('USD'))}${kurAlani('USD')}
    ${alan('Hizmet', `<select name="hizmet">${dok}${ms.map(m => opt(m.id, m.ad)).join('')}</select>`)}${alan('Hizmet durumu', `<select name="hizmetDurum"><option value="al">Alıyor</option><option value="alma">Almıyor</option></select>`)}</div>`, {
    kaydetYazi: 'Seçilenlere uygula', kaydet: el => {
      const v = oku(el); const satis = sayiOku(v.satis); const ozelVar = ['mekke', 'medine'].some(s => v[s + 'Oda'] === 'ozel');
      if (ozelVar) { pMesaj(el, ['Özel kapasiteli oda toplu atanamaz; yolcu kartından girin']); return false; }
      if (satis !== null && !Yetki.var('satis_giris')) throw new Error('Satış girme yetkiniz yok');
      if ((v.paketId || v.mekkeOda || v.medineOda || v.hizmet) && !Yetki.var('maliyet_giris') && !Yetki.var('satis_giris')) throw new Error('Yetkiniz yok');
      const kur = Kur.goruntu(v.pb, v.kur); if (satis !== null && v.pb !== 'USD' && !(kurDeger(kur, v.pb) > 0)) { pMesaj(el, ['Kur girilmemiş']); return false; }
      ids.forEach(id => { const k = katilimBul(id);
        if (v.paketId) k.paketId = v.paketId; if (v.tip) { k.tip = v.tip; k.tipKaynak = 'elle'; }
        ['mekke', 'medine'].forEach(s => { if (v[s + 'Oda']) { const x = { ...(k[s] || {}), oda: v[s + 'Oda'], kap: null }; delete x.odaKaynak; k[s] = x; } });
        if (satis !== null) { k.satis = satis; k.satisPb = v.pb; k.kur = kur; k.kurTarihi = (Kur.son() || {}).tarih || bugun(); k.satisKaynak = 'elle'; }
        else paketSatisUygula(k);
        if (v.hizmet) { k.hizmetDisi = k.hizmetDisi || {}; if (v.hizmetDurum === 'alma') k.hizmetDisi[v.hizmet] = true; else delete k.hizmetDisi[v.hizmet]; } });
      Store.kaydet(`Toplu atama: ${ids.length} yolcu`); ST.secili = {}; bildir(`${ids.length} yolcuya uygulandı`);
    }, acilinca: p => kurGuncelleBagla(p)
  });
};
ACT.yolcuManuel = () => {
  const g = grupBul(ST.grupId);
  pencere('Manuel yolcu ekle', `<div class="not" style="margin-bottom:8px">Yolcu ana yönetimin katılımcı kayıtlarına eklenir${Store.anaSistem.kimlikFinansta ? ' (TC ve pasaport bilgileri yalnız finans kaydında tutulur)' : ''}. Telefon, TC ve pasaport biçimleri otomatik düzenlenir.</div><div class="ff">
    ${alan('Ad', giris('ad', ''))}${alan('Soyad', giris('soyad', ''))}${alan('Telefon', giris('telefon', '', 'inputmode="tel" placeholder="0533 198 07 81 veya +966…"'))}${alan('Doğum tarihi', tarihGiris('dogum', ''))}
    ${alan('TC kimlik no', giris('tc', '', 'inputmode="numeric" maxlength="11"'))}${alan('Pasaport no', giris('pasaport', ''))}${alan('Pasaport geçerlilik', tarihGiris('pasaportGecerlilik', ''))}${alan('Uyruk', giris('uyruk', 'TC'))}
    ${alan('Birlikte görüneceği kişi', giris('birlikte', ''))}</div>`, {
    kaydetYazi: 'Yolcuyu ekle', kaydet: el => {
      const v = oku(el); const s = yolcuSatiriDogrula({ ad: v.ad, soyad: v.soyad, telefon: v.telefon, dogum: v.dogum, tc: v.tc, pasaport: v.pasaport, pasaportGecerlilik: v.pasaportGecerlilik, uyruk: v.uyruk, birlikte: v.birlikte });
      if (s.hatalar.length) { pMesaj(el, s.hatalar, s.uyarilar); return false; }
      const es = yolcuEslesmeBul(g.id, s.y); if (es) { pMesaj(el, [`Bu kişi grupta zaten kayıtlı: ${adDuzelt(es.ad + ' ' + es.soyad)} (${es.neden})`]); return false; }
      if (!uyariOnayi(el, s.uyarilar)) return false;
      (async () => { const y = await Store.anaSistem.yolcuEkle({ ...s.y, grupId: g.id }); await Store.anaSistemYenile(); anaSistemleEsitle(); kimlikYaz(y.id, g.id, s.y); ciz(); bildir('Yolcu eklendi'); })().catch(e => bildir(e.message, true));
    }
  });
};

/* ---------------- MALİYETLER ---------------- */
function maliyetOzeti(m) {
  if (m.yontem === 'otel') { const rs = (m.odalar || []).filter(aktif); if (!rs.length) return '<span class="etk hk">oda yok</span>'; const by = {}; rs.forEach(r => { (by[r.paketId || ''] = by[r.paketId || ''] || []).push(`${num(r.adet)}×${r.oda === 'ozel' ? num(r.kap) : (ODA[r.oda] || {}).kap || '?'}`); });
    const tek = Object.keys(by).length === 1; return Object.entries(by).map(([pid, l]) => (tek ? '' : esc((paketBul(pid) || {}).ad || '') + ': ') + l.join(', ')).join('<br>') + ' oda (adet×kişi)'; }
  if (m.yontem === 'arac') return `${girildi(m.adet) ? num(m.adet) : '?'} araç`;
  if (m.yontem === 'adet') return `${girildi(m.adet) ? num(m.adet) : '?'} adet`;
  if (m.yontem === 'gunluk') return `${girildi(m.gun) ? num(m.gun) : '?'} gün × ${girildi(m.adet) ? num(m.adet) : 1}`;
  if (m.yontem === 'kisi' && girildi(m.adet) && num(m.adet) !== 1) return `kişi başı × ${num(m.adet)}`;
  return '';
}
function maliyetBolumu(g, G) {
  const yetki = Yetki.var('maliyet_giris'); const gor = Yetki.var('alis_fiyati');
  let h = `<div class="arac">${yetki ? `${alan('Maliyet kalemi ekle', `<select id="ufKalemSec">${KALEM.map(k => opt(k[0], k[1])).join('')}</select>`)}<button class="btn" data-act="maliyetYeni">Ekle</button>` : ''}<span class="not">Bir maliyet tüm paketlere veya seçilen paketlere uygulanabilir. Fiyatı girilmemiş kalem sıfır sayılmaz.</span></div>`;
  if (!gor) return h + uyariKutusu(['Alış fiyatlarını görme yetkiniz yok.']);
  const satirlar = Object.values(G.kalemler).map(r => { const hd = hizmetDurum(DB(), r); const m = r.m; const o = otelBul(m.otelId);
    return [esc(m.ad) + `<div class="not">${esc(KALEM_AD[m.kalem] || '')}</div>`, esc((firmaBul(m.firmaId) || {}).ad || '—') + (o ? `<div class="not">${esc(o.ad)}</div>` : ''), m.paketler && m.paketler.length ? m.paketler.map(id => esc((paketBul(id) || {}).ad || '?')).join(', ') : 'Tüm paketler', esc(YONTEM[m.yontem] || '') + `<div class="not">${maliyetOzeti(m)} · ${r.alan} kişi</div>`,
      r.tahmini.tamam ? para(r.tahmini.toplam, m.pb) : etk('eksik', 'hk'), r.gercek.tamam ? para(r.gercek.toplam, m.pb) : '<span class="not">—</span>', mUSD(r.toplamUSD) + (r.bosUSD ? `<div class="not">boş yatak ${para(r.bosUSD)}</div>` : ''), durumEtk(r.durum) + (r.eksik.length ? `<div class="not">${r.eksik.slice(0, 3).map(esc).join('<br>')}</div>` : '') + (r.uyari.length ? `<div class="not">${r.uyari.slice(0, 3).map(esc).join('<br>')}</div>` : ''),
      para(hd.odenenPb, m.pb), hd.kalanPb === null ? '—' : para(hd.kalanPb, m.pb), yetki ? `<button class="btn lnk" data-act="maliyetDuzenle" data-id="${m.id}">Düzenle</button>` : ''];
  });
  const kullanilmayan = DB().maliyetler.filter(m => m.grupId === g.id && aktif(m) && kullanilmayanHizmet(DB(), m));
  if (kullanilmayan.length) h += `<div class="not" style="margin:4px 0 8px">Hiçbir pakete dahil olmayan, maliyete eklenmeyen hizmetler: ${kullanilmayan.map(m => `${esc(m.ad)}${yetki ? ` <button class="btn lnk" data-act="maliyetDuzenle" data-id="${m.id}">düzenle</button>` : ''}`).join(' · ')}. Bir pakete eklemek için paketi düzenleyip "dahil hizmetler"den işaretleyin.</div>`;
  h += tablo([{ b: 'Hizmet' }, { b: 'Firma / otel' }, { b: 'Paketler' }, { b: 'Hesaplama' }, { b: 'Tahmini', n: 1 }, { b: 'Gerçekleşen', n: 1 }, { b: 'Güncel USD', n: 1 }, { b: 'Durum' }, { b: 'Ödenen', n: 1 }, { b: 'Kalan borç', n: 1 }, { b: '' }], satirlar,
    { kart: true, bos: 'Bu grupta maliyet kalemi yok.', toplam: ['Toplam', '', '', '', mUSD(G.tahmini) + '<div class="not">USD</div>', mUSD(G.gercek) + '<div class="not">USD</div>', mUSD(G.maliyet), G.eksikKalem ? etk(G.eksikKalem + ' eksik', 'hk') : '', '', '', ''] });
  return h;
}
function odaSatiri(r, ps, i) {
  return `<tr data-oda="${i}"><td><select name="o_paket_${i}">${ps.length === 1 ? '' : opt('', '— paket —', r.paketId)}${ps.map(p => opt(p.id, p.ad, r.paketId)).join('')}</select></td>
    <td><select name="o_oda_${i}">${Object.entries(ODA).filter(([k, v]) => !v.yok && !v.ilave).map(([k, v]) => opt(k, v.ad, r.oda)).join('')}</select></td>
    <td><input name="o_kap_${i}" inputmode="numeric" value="${esc(r.kap ?? '')}" placeholder="özel" style="width:70px"></td><td><input name="o_adet_${i}" inputmode="numeric" value="${esc(r.adet ?? '')}" style="width:70px"></td>
    <td><input name="o_gec_${i}" inputmode="decimal" value="${girildi(r.gecelik) ? esc(String(r.gecelik).replace('.', ',')) : ''}" style="width:100px"></td><td><input name="o_ger_${i}" inputmode="decimal" value="${girildi(r.gercekGecelik) ? esc(String(r.gercekGecelik).replace('.', ',')) : ''}" style="width:100px"></td>
    <td><button class="btn lnk kr" data-act="odaSil" data-i="${i}">Kaldır</button></td></tr>`;
}
function maliyetFormu(m, g) {
  const ps = DB().paketler.filter(p => p.grupId === g.id && aktif(p));
  const sehir = m.sehir || (KALEM.find(k => k[0] === m.kalem) || [])[3] || '';
  const firmalar = DB().firmalar.filter(aktif);
  const odalar = (m.odalar || []).filter(aktif);
  return `<datalist id="ufFirmalar">${firmalar.map(f => `<option value="${esc(f.ad)}">`).join('')}</datalist><datalist id="ufHizmetler">${DB().hizmetler.map(x => `<option value="${esc(x.ad)}">`).join('')}</datalist>
   <div class="ff">${alan('Maliyet kalemi', `<select name="kalem">${KALEM.map(k => opt(k[0], k[1], m.kalem)).join('')}</select>`)}${alan('Hizmet adı', giris('ad', m.ad, 'list="ufHizmetler"'))}
    ${alan('Firma', giris('firma', (firmaBul(m.firmaId) || {}).ad || '', 'list="ufFirmalar" placeholder="kayıtlı firmayı seçin veya yeni ad yazın"'))}
    ${alan('Otel (ilgiliyse)', `<select name="otelId">${opt('', '—', m.otelId)}${(DB().host.oteller || []).map(o => opt(o.id, o.ad + (o.sehir ? ' – ' + o.sehir : ''), m.otelId)).join('')}</select>`)}
    ${alan('Şehir', `<select name="sehir">${opt('', '—', sehir)}${opt('mekke', 'Mekke', sehir)}${opt('medine', 'Medine', sehir)}</select>`)}
    ${alan('Hesaplama yöntemi', `<select name="yontem">${secenek(YONTEM, m.yontem)}</select>`)}${alan('Şirket', `<select name="sirketId">${DB().sirketler.filter(s => Yetki.sirketVar(s.id)).map(s => opt(s.id, s.ad, m.sirketId || g.sirketId)).join('')}</select>`)}
    ${alan('Para birimi', pbSec(m.pb || 'SAR'))}${kurAlani(m.pb || 'SAR', m.kur)}
    <div class="gen"><b style="font-size:13px">Uygulanacak paketler</b> <span class="not">(hiçbiri işaretli değilse tüm paketler)</span><div>${ps.map(p => `<label style="margin-right:14px;white-space:nowrap"><input type="checkbox" name="paketler" data-liste="1" value="${p.id}" ${(m.paketler || []).includes(p.id) ? 'checked' : ''}> ${esc(p.ad)}</label>`).join('') || '<span class="not">Önce paket tanımlayın</span>'}</div></div>
   </div>
   <div data-y="otel"><h3>Satın alınan odalar</h3><div class="not">Gece sayısı paketin giriş-çıkış tarihlerinden alınır. Kişi başı maliyet = gecelik oda fiyatı × gece ÷ oda kapasitesi. Boş yatak maliyeti kaybolmaz.</div>
    <div class="tw"><table><thead><tr><th>Paket</th><th>Oda tipi</th><th>Özel kap.</th><th>Oda adedi</th><th>Tahmini gecelik</th><th>Gerçekleşen gecelik</th><th></th></tr></thead><tbody data-odalar>${odalar.map((r, i) => odaSatiri(r, ps, i)).join('')}</tbody></table></div>
    <div class="arac"><button class="btn ik" data-act="odaEkle">Oda satırı ekle</button><button class="btn ik" data-act="odaOner">Yolcu dağılımından öner</button></div>
    <div class="ff">${alan('İlave yatak tahmini gecelik', sayiGiris('ilaveGecelik', m.ilaveGecelik))}${alan('İlave yatak gerçekleşen gecelik', sayiGiris('gercekIlaveGecelik', m.gercekIlaveGecelik))}</div></div>
   <div data-y="fiyat" class="ff" style="margin-top:10px">${alan('Tahmini birim fiyat', sayiGiris('fiyat', m.fiyat, 'placeholder="girilmemiş"'))}${alan('Gerçekleşen birim fiyat', sayiGiris('gercekFiyat', m.gercekFiyat, 'placeholder="henüz yok"'))}
    <span data-y2="adet">${alan('Adet / araç sayısı / kişi başı çarpan', sayiGiris('adet', m.adet))}</span><span data-y2="gun">${alan('Gün sayısı', sayiGiris('gun', m.gun))}</span>
    <span data-y2="tip">${alan('Çocuk birim fiyatı', sayiGiris('tipCocuk', (m.tipFiyat || {}).cocuk, 'placeholder="boş: yetişkinle aynı"'))}</span><span data-y2="tip">${alan('Bebek birim fiyatı', sayiGiris('tipBebek', (m.tipFiyat || {}).bebek, 'placeholder="boş: yetişkinle aynı"'))}</span></div>
   <div class="ff" style="margin-top:10px">${alan('Açıklama', `<textarea name="aciklama" rows="2">${esc(m.aciklama || '')}</textarea>`, 'gen')}</div>
   <h3>Önizleme</h3><div data-onizle class="not"></div>`;
}
function maliyetFormOku(el, m, g) {
  const v = oku(el);
  const odalar = $$('[data-oda]', el).map(tr => { const i = tr.dataset.oda; return { id: (m.odalar || [])[i] && m.odalar[i].id || 'oda-' + uid(), paketId: v['o_paket_' + i], oda: v['o_oda_' + i], kap: sayiOku(v['o_kap_' + i]), adet: sayiOku(v['o_adet_' + i]), gecelik: sayiOku(v['o_gec_' + i]), gercekGecelik: sayiOku(v['o_ger_' + i]), durum: 'aktif' }; });
  return { ...m, grupId: g.id, kalem: v.kalem, ad: adDuzelt(v.ad), firmaAd: v.firma, otelId: v.otelId, sehir: v.sehir, yontem: v.yontem, sirketId: v.sirketId, pb: v.pb, kur: Kur.goruntu(v.pb, v.kur), kurTarihi: (Kur.son() || {}).tarih || bugun(),
    paketler: v.paketler || [], odalar: v.yontem === 'otel' ? odalar : [], ilaveGecelik: sayiOku(v.ilaveGecelik), gercekIlaveGecelik: sayiOku(v.gercekIlaveGecelik), fiyat: v.yontem === 'otel' ? null : sayiOku(v.fiyat), gercekFiyat: v.yontem === 'otel' ? null : sayiOku(v.gercekFiyat), adet: sayiOku(v.adet), gun: sayiOku(v.gun), aciklama: v.aciklama,
    tipFiyat: ['yemek', 'kisi'].includes(v.yontem) && (sayiOku(v.tipCocuk) !== null || sayiOku(v.tipBebek) !== null) ? { cocuk: sayiOku(v.tipCocuk), bebek: sayiOku(v.tipBebek) } : null };
}
function maliyetAc(m, g) {
  const yeni = !m.id;
  const pen = pencere(yeni ? 'Yeni maliyet kalemi' : 'Maliyet kalemi – ' + m.ad, maliyetFormu(m, g), {
    genis: true, butonlar: !yeni && Yetki.var('iptal_islem') ? `<button class="btn ik kr" data-act="maliyetIptal" data-id="${m.id}">Kalemi iptal et</button>` : '',
    kaydet: el => {
      Yetki.iste('maliyet_giris');
      let x; try { x = maliyetFormOku(el, m, g); } catch (e) { pMesaj(el, [e.message]); return false; }
      const firma = adDuzelt(x.firmaAd); delete x.firmaAd;
      const k = kontrolMaliyet(DB(), { ...x, firmaId: firma ? ((DB().firmalar.find(f => sade(f.ad) === sade(firma))) || {}).id || 'yeni' : '' });
      if (k.hatalar.length) { pMesaj(el, k.hatalar, k.uyarilar); return false; }
      if (!uyariOnayi(el, k.uyarilar)) return false;
      x.firmaId = firma ? firmaBulVeyaEkle(DB(), firma).id : '';
      hizmetHatirla(DB(), x.ad, x.kalem);
      if (yeni) { x.id = 'mal-' + uid(); x.durum = 'aktif'; DB().maliyetler.push(x); } else Object.assign(DB().maliyetler.find(z => z.id === m.id), x);
      Store.kaydet(yeni ? 'Maliyet eklendi' : 'Maliyet düzenlendi'); bildir('Maliyet kaydedildi');
    },
    acilinca: p => {
      const gorunum = () => { const y = $('[name=yontem]', p).value; $('[data-y=otel]', p).style.display = y === 'otel' ? '' : 'none'; $('[data-y=fiyat]', p).style.display = y === 'otel' ? 'none' : ''; $('[data-y2=adet]', p).style.display = ['arac', 'adet', 'gunluk', 'kisi'].includes(y) ? '' : 'none'; $('[data-y2=gun]', p).style.display = y === 'gunluk' ? '' : 'none'; $$('[data-y2=tip]', p).forEach(e => { e.style.display = ['yemek', 'kisi'].includes(y) ? '' : 'none'; }); };
      const onizle = () => { try { const x = maliyetFormOku(p, m, g); const G = grupHesapla({ ...DB(), maliyetler: [...DB().maliyetler.filter(z => z.id !== m.id), { ...x, id: m.id || '_onizle', durum: 'aktif' }] }, g.id); const r = G.kalemler[m.id || '_onizle'];
        $('[data-onizle]', p).innerHTML = r ? `${r.tahmini.tamam ? 'Tahmini toplam: <b>' + para(r.tahmini.toplam, x.pb) + '</b> · ' : ''}${r.gercek.tamam ? 'Gerçekleşen: <b>' + para(r.gercek.toplam, x.pb) + '</b> · ' : ''}${r.toplamUSD !== null && !isNaN(r.toplamUSD) ? 'USD: <b>' + para(r.toplamUSD) + '</b> · ' : ''}${r.alan} kişi${r.bosUSD ? ' · boş yatak ' + para(r.bosUSD) : ''}${r.eksik.length ? '<br><span class="neg">' + r.eksik.map(esc).join('<br>') + '</span>' : ''}${r.uyari.length ? '<br>' + r.uyari.map(esc).join('<br>') : ''}` : ''; } catch (e) { $('[data-onizle]', p).textContent = e.message; } };
      p.addEventListener('change', e => { if (e.target.name === 'kalem') { const k = KALEM.find(z => z[0] === e.target.value); if (k) { const ad = $('[name=ad]', p); if (!ad.value || KALEM.some(z => z[1] === ad.value)) ad.value = k[1]; $('[name=yontem]', p).value = k[2]; $('[name=sehir]', p).value = k[3] || ''; } } gorunum(); onizle(); });
      p.addEventListener('input', onizle); kurGuncelleBagla(p, m.kur); gorunum(); onizle();
      p._m = m; p._g = g;
    }
  });
  return pen;
}
ACT.maliyetYeni = () => { const g = grupBul(ST.grupId); const ks = ($('#ufKalemSec') || {}).value || 'diger'; const k = KALEM.find(z => z[0] === ks); maliyetAc({ kalem: k[0], ad: k[1], yontem: k[2], sehir: k[3] || '', pb: ['otel', 'yemek'].includes(k[2]) ? 'SAR' : 'USD', sirketId: g.sirketId, paketler: [], odalar: [] }, g); };
ACT.maliyetDuzenle = d => maliyetAc(DB().maliyetler.find(m => m.id === d.id), grupBul(ST.grupId));
ACT.maliyetIptal = d => {
  Yetki.iste('iptal_islem');
  const m = DB().maliyetler.find(x => x.id === d.id); const e = maliyetIptalEdilebilir(DB(), m); if (e) throw new Error(e);
  nedenSor('Maliyet kalemini iptal et – ' + m.ad, 'Kalem silinmez; iptal edildi olarak işaretlenir ve firma borcundan çıkar.', neden => { Store.iptal('maliyetler', m.id, neden); $$('.perde').forEach(x => x.remove()); bildir('Maliyet kalemi iptal edildi'); });
};
ACT.odaEkle = (d, a) => { const p = a.closest('.perde'); const tb = $('[data-odalar]', p); const ps = DB().paketler.filter(x => x.grupId === p._g.id && aktif(x)); const i = Date.now() % 1e9; tb.insertAdjacentHTML('beforeend', odaSatiri({ oda: 'dort', paketId: ps.length === 1 ? ps[0].id : '' }, ps, i)); };
ACT.odaSil = (d, a) => { const p = a.closest('.perde'); a.closest('tr').remove(); p.dispatchEvent(new Event('input')); };
/* Yolcu dağılımından öner: paket × oda tipi başına gerekli oda sayısı (yukarı yuvarlanır); fiyatlar kullanıcıdan */
ACT.odaOner = (d, a) => {
  const p = a.closest('.perde'); const v = oku(p); const s = v.sehir || 'mekke'; const secPk = v.paketler && v.paketler.length ? v.paketler : DB().paketler.filter(x => x.grupId === p._g.id && aktif(x)).map(x => x.id);
  const say = {}; DB().katilim.filter(k => k.grupId === p._g.id && aktif(k) && secPk.includes(k.paketId)).forEach(k => { const c = odaKap(k[s]); if (!c) return; const key = k.paketId + '|' + c + '|' + (k[s].oda); say[key] = (say[key] || 0) + 1; });
  const ps = DB().paketler.filter(x => x.grupId === p._g.id && aktif(x)); const tb = $('[data-odalar]', p);
  const mevcut = new Set($$('[data-oda]', p).map(tr => v['o_paket_' + tr.dataset.oda] + '|' + (ODA[v['o_oda_' + tr.dataset.oda]] || {}).kap));
  let n = 0; Object.entries(say).forEach(([key, adet]) => { const [pid, cap, oda] = key.split('|'); if (mevcut.has(pid + '|' + cap)) return; tb.insertAdjacentHTML('beforeend', odaSatiri({ paketId: pid, oda, kap: oda === 'ozel' ? cap : '', adet: Math.ceil(adet / Number(cap)) }, ps, Date.now() % 1e9 + n++)); });
  bildir(n ? `${n} oda satırı önerildi. Oda sayılarını otelden alınan gerçek sayıya göre düzeltin ve fiyatları girin.` : 'Önerilecek yeni oda tipi yok (yolcuların oda tipi girilmemiş olabilir)');
  p.dispatchEvent(new Event('input'));
};
