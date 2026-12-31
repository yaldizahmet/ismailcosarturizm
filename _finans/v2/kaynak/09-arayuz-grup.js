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

/* ---------------- GENEL DURUM ---------------- */
UI.ekranlar.genel = function () {
  const gr = gorunurGruplar();
  if (ST.grupId && !gr.some(g => g.id === ST.grupId)) ST.grupId = '';
  const R = genelDurum({ ...DB(), host: { ...DB().host, gruplar: gr } }, { grupId: ST.grupId });
  const s = (b, v, f = sUSD) => `<tr><td>${b}</td><td class="n">${f(v)}</td></tr>`;
  let h = `<h2>Genel Durum</h2><div class="arac">${alan('Grup', grupSecici())}</div>`;
  if (!R.kesin && Yetki.var('kar_zarar')) h += uyariKutusu([R.eksikKalem ? `${R.eksikKalem} maliyet kaleminde eksik bilgi var. Kâr kesin değildir.` : '', R.satisEksik ? `${R.satisEksik} ücretli yolcunun satış bedeli girilmemiş.` : '', !R.eksikKalem && !R.satisEksik ? 'Bazı maliyetler henüz tahmini; gerçekleşen tutarlar girildiğinde kâr kesinleşir.' : '']);
  h += `<div class="iki"><div class="tw"><table class="ozet"><tbody>
    ${s('Toplam satış', R.satis)}${s('Toplam maliyet', R.maliyet, mUSD)}${s('Toplam kâr / zarar' + (R.kesin ? '' : ' <span class="etk uy">kesin değil</span>'), R.kar, kUSD)}
    </tbody></table></div><div class="tw"><table class="ozet"><tbody>
    ${s('Yolculardan tahsil edilen', R.tahsil)}${s('Yolculardan kalan alacak', R.kalanAlacak)}${s('Firmalara ödenen', R.odenen)}${s('Firmalara kalan borç', R.kalanBorc, mUSD)}${s('Net para girişi', R.netGiris)}
    </tbody></table><div class="not" style="padding:6px 8px">Net para girişi = net tahsilat − net firma ödemeleri. Kasa ve banka bakiyesi değildir; bakiyeler Kasa ve Banka menüsündedir.</div></div></div>`;
  if (ST.grupId) return h + grupPaneli(ST.grupId);
  h += `<h3>Gruplar</h3>` + tablo([{ b: 'Grup' }, { b: 'Şirket' }, { b: 'Tarih' }, { b: 'Yolcu', n: 1 }, { b: 'Satış', n: 1 }, { b: 'Maliyet', n: 1 }, { b: 'Kâr / zarar', n: 1 }, { b: 'Tahsil edilen', n: 1 }, { b: 'Kalan alacak', n: 1 }, { b: 'Kalan firma borcu', n: 1 }, { b: 'Durum' }, { b: '' }],
    R.gruplar.map(x => ({ cls: 'tik', attr: ` data-act="grupAc" data-id="${x.grup.id}"`, h: [esc(grupAd(x.grup)), esc(sirketAdi(x.grup.sirketId)), `${fdate(x.grup.baslangic)}${x.grup.bitis ? ' – ' + fdate(x.grup.bitis) : ''}`, x.G.toplamKisi, sUSD(x.satis), mUSD(x.maliyet), kUSD(x.kar), sUSD(x.tahsil), sUSD(x.kalanAlacak), mUSD(x.kalanBorc), x.kesin ? etk('Kesin', 'ok') : x.eksikKalem || x.satisEksik ? etk('Eksik bilgi', 'hk') : etk('Tahmini', 'uy'), '<span class="btn lnk">Grup maliyetleri</span>'] })),
    { bos: 'Ana yönetimde görüntüleme yetkiniz olan grup yok.' });
  return h;
};

/* ---------------- GRUP MALİYETLERİ PANELİ ---------------- */
function grupPaneli(grupId, gomulu) {
  const g = grupBul(grupId);
  if (!g) return `<div class="hata">Grup bulunamadı. Ana yönetimde grubun varlığını kontrol edin.</div>`;
  if (!Yetki.sirketVar(g.sirketId)) return `<div class="hata">Bu grubun şirketine erişim yetkiniz yok.</div>`;
  const G = grupHesapla(DB(), grupId);
  const b = ST.bolum;
  const sirketSecimi = g.sirketFinansta && Yetki.var('maliyet_giris')
    ? ` <select data-grupsirket="${esc(g.id)}" aria-label="Grubun şirketi" style="font-size:13px;width:auto">${g.sirketId ? '' : opt('', '— Şirket seçin —', '')}${DB().sirketler.map(s => opt(s.id, s.ad, g.sirketId)).join('')}</select>`
    : ` <span class="not">${esc(g.sirketId ? sirketAdi(g.sirketId) : 'Şirket seçilmedi')}</span>`;
  let h = `<h3 style="margin-top:6px">${gomulu ? 'Grup Maliyetleri – ' : ''}${esc(grupAd(g))}${sirketSecimi}${gomulu ? '' : ' <button class="btn lnk" data-act="grupKapat">Bütün gruplara dön</button>'}</h3>
   ${g.sirketFinansta && !g.sirketId ? uyariKutusu(['Bu grubun şirketi seçilmedi (İsmail Coşar Turizm / Begül Turizm). Tahsilat girebilmek için yukarıdan şirketi seçin.']) : ''}
   <div class="sekme" role="tablist">${[['ozet', 'Özet'], ['paket', `Paketler (${Object.values(G.paketler).filter(p => p.id !== '_').length})`], ['yolcu', `Yolcular (${G.toplamKisi})`], ['maliyet', `Maliyetler (${Object.keys(G.kalemler).length})`], ['program', `Program (${DB().programlar.filter(x => x.grupId === g.id && aktif(x)).length})`]].map(([k, t]) => `<button role="tab" aria-selected="${b === k}" data-act="bolum" data-b="${k}" class="${b === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  if (Yetki.var('maliyet_giris')) h += `<div class="arac" style="border:1px solid var(--cizgi);border-radius:7px;padding:10px;background:var(--zemin)"><div style="flex:1 1 260px"><b style="color:var(--lac)">Excel ile grup</b><div class="not"><b>Basit Excel:</b> tek sayfa, yalnız yolcular; otel, tarih, uçuş, program ve hizmetler paketten gelir. <b>Kapsamlı Excel:</b> 7 sayfa, kayıtlı paket, otel, hizmet ve programla dolu gelir.</div></div><button class="btn ik" data-act="basitExcelIndir">Basit yolcu Excel’i</button>${Yetki.var('toplu_aktarim') ? '<button class="btn ik" data-act="aktarimAc" data-tur="yolcu">Basit Excel’i yükle</button>' : ''}<button class="btn ik" data-act="grupExcelIndir">Kapsamlı Excel’i indir</button>${Yetki.var('toplu_aktarim') ? '<button class="btn" data-act="grupExcelAc">Kapsamlı Excel’i yükle</button>' : ''}${DB().aktarimlar.some(a => a.grupId === g.id) ? `<button class="btn lnk" data-act="aktarimGecmisi">Aktarım geçmişi (${DB().aktarimlar.filter(a => a.grupId === g.id).length})</button>` : ''}</div>`;
  if (b === 'paket') return h + paketBolumu(g, G);
  if (b === 'yolcu') return h + yolcuBolumu(g, G);
  if (b === 'maliyet') return h + maliyetBolumu(g, G);
  if (b === 'program') return h + programBolumu(g);
  return h + ozetBolumu(g, G);
}

function ozetBolumu(g, G) {
  let h = Yetki.var('excel_disa') ? '<div class="arac"><button class="btn ik" data-act="grupFinansXlsx">Grup finans dosyası (Excel, tüm tablolar)</button><button class="btn ik" data-act="yazdir">PDF / yazdır</button></div>' : '';
  h += uyariKutusu(G.uyarilar);
  if (G.dengeTamam === false) h += uyariKutusu(['Denetim: kişilere dağıtılan maliyet + boş yatak toplamı kalem toplamına eşit değil. Lütfen bildirin.'], 'hata');
  const k = Kur.goruntu();
  const satir = (b, v) => `<tr><td>${b}</td><td class="n">${v}</td></tr>`;
  h += `<div class="iki"><div class="tw"><table class="ozet"><tbody>
   ${satir('Toplam yolcu', `${G.toplamKisi} <span class="not">(ücretli ${G.kisi.ucretli}, ücretsiz ${G.kisi.ucretsiz}, personel ${G.kisi.personel}${G.iptalKisi ? ', iptal ' + G.iptalKisi : ''})</span>`)}
   ${satir('Toplam satış', sUSD(G.satis) + (G.iptalGelir ? `<div class="not">iptal bedelleri dahil: ${para(G.iptalGelir)}</div>` : ''))}
   ${satir('Tahmini maliyet', mUSD(G.tahmini))}${satir('Gerçekleşen maliyet', mUSD(G.gercek) + `<div class="not">${G.gercekKalem}/${Object.keys(G.kalemler).length} kalem gerçekleşti</div>`)}
   ${satir('Toplam maliyet (güncel)', mUSD(G.maliyet) + (Yetki.var('alis_fiyati') && k.SAR && k.TRY ? `<div class="not">≈ ${para(G.maliyet * k.SAR, 'SAR')} · ${para(G.maliyet * k.TRY, 'TRY')} (bugünkü kurla)</div>` : ''))}
   ${satir('Toplam kâr / zarar' + (G.kesin ? '' : ' <span class="etk uy">kesin değil</span>'), kUSD(G.kar))}
   ${satir('Kişi başı maliyet', mUSD(G.kisiBasiMaliyet) + `<div class="not">${G.toplamKisi} kişiye bölündü</div>`)}
   ${satir('Kişi başı kâr / zarar', kUSD(G.kisiBasiKar) + `<div class="not">${G.kisi.ucretli} ücretli yolcuya bölündü</div>`)}
   ${satir('Boş yatak maliyeti', mUSD(G.bos))}${G.ortakMaliyet ? satir('Pakete dağıtılamayan ortak maliyet', mUSD(G.ortakMaliyet)) : ''}
   </tbody></table></div><div>`;
  h += `<b>Paket bazında</b>` + tablo([{ b: 'Paket' }, { b: 'Kişi', n: 1 }, { b: 'Satış', n: 1 }, { b: 'Maliyet', n: 1 }, { b: 'Boş yatak', n: 1 }, { b: 'Kâr / zarar', n: 1 }, { b: 'Durum' }],
    Object.values(G.paketler).map(p => [esc(p.ad), p.toplamKisi, sUSD(p.satis) + (p.satisEksik ? ` <span class="etk hk">${p.satisEksik} satış eksik</span>` : ''), mUSD(p.maliyet), mUSD(p.bos), kUSD(p.kar), p.eksik || p.satisEksik ? etk('Eksik bilgi', 'hk') : p.kesin ? etk('Kesin', 'ok') : etk('Tahmini', 'uy')]), { bos: 'Paket yok' });
  const F = firmaBorclari(G);
  h += `<b>Firma bazında borç</b>` + tablo([{ b: 'Firma' }, { b: 'Hizmet', n: 1 }, { b: 'Borç USD', n: 1 }, { b: 'Ödenen USD', n: 1 }, { b: 'Kalan USD', n: 1 }],
    Object.entries(F).map(([id, f]) => { const hd = f.kalemler.map(r => hizmetDurum(DB(), r)); return [esc(id === '_' ? 'Firma seçilmemiş' : (firmaBul(id) || {}).ad || '?'), f.kalemler.length, mUSD(f.eksik ? null : f.toplamUSD), sUSD(sum(hd, x => x.odenenUSD)), mUSD(f.eksik ? null : sum(hd, x => x.kalanUSD || 0))]; }), { bos: 'Maliyet kalemi yok' });
  return h + `</div></div>`;
}

/* ---------------- GÜN GÜN PROGRAM ----------------
   Ortak satır bir kez girilir; her satırda hangi paketlere ait olduğu işaretlenir (işaret yoksa bütün paketler).
   Misafir, kişisel bağlantısıyla yalnız kendi paketinin satırlarını alır (sunucu: misafir_paketim()). */
function programBolumu(g) {
  const ps = DB().paketler.filter(p => p.grupId === g.id && aktif(p));
  const l = DB().programlar.filter(x => x.grupId === g.id).slice().sort((a, b) => (a.tarih + (a.saat || '')).localeCompare(b.tarih + (b.saat || '')));
  const y = Yetki.var('maliyet_giris');
  const pAd = x => !(x.paketler || []).length ? 'Tüm paketler' : x.paketler.map(id => (paketBul(id) || {}).ad || '?').join(', ');
  return `<div class="arac">${y ? '<button class="btn" data-act="programYeni">Program satırı ekle</button><button class="btn ik" data-act="hazirProgramSec">Hazır program seç</button>' + (l.some(aktif) ? '<button class="btn ik" data-act="programSablonKaydet">Programı şablon olarak kaydet</button>' : '') : ''}<span class="not">Ortak satırı bir kez girin, hangi paketlere ait olduğunu işaretleyin. Misafir kişisel bağlantısıyla yalnız kendi paketinin programını görür. Admin panelindeki mevcut grup programı değişmez ve herkese görünmeye devam eder.</span></div>` +
    tablo([{ b: 'Tarih' }, { b: 'Saat' }, { b: 'Program' }, { b: 'Yer' }, { b: 'Paketler' }, { b: '' }],
      l.map(x => ({ cls: x.durum === 'iptal' ? 'iptal' : '', h: [fdate(x.tarih), esc(x.saat || ''), esc(x.baslik) + (x.aciklama ? `<div class="not">${esc(x.aciklama)}</div>` : '') + (x.durum === 'iptal' ? `<div class="not">İptal: ${esc(x.iptalNedeni || '')}</div>` : ''), esc(x.yer || '') + (x.konum ? ` <a class="btn lnk" href="${esc(x.konum)}" target="_blank" rel="noopener">konum</a>` : ''), `<span class="not">${esc(pAd(x))}</span>`,
        y && x.durum !== 'iptal' ? `<button class="btn lnk" data-act="programDuzenle" data-id="${x.id}">Düzenle</button><button class="btn lnk kr" data-act="kayitIptal" data-t="programlar" data-id="${x.id}">İptal</button>` : ''] })), { kart: true, bos: ps.length ? 'Program satırı yok. “Program satırı ekle” ile ya da Grup Excel’inin “Gün Gün Program” sayfasıyla girin.' : 'Önce paket tanımlayın.' });
}
function programAc(x, g) {
  const ps = DB().paketler.filter(p => p.grupId === g.id && aktif(p));
  pencere(x ? 'Program satırı düzenle' : 'Yeni program satırı', `<div class="ff">${alan('Tarih', tarihGiris('tarih', x && x.tarih))}${alan('Saat', `<input type="time" name="saat" value="${esc((x && x.saat) || '')}">`)}
    ${alan('Program', giris('baslik', x && x.baslik, 'placeholder="ör. Taif ziyareti"'), 'gen')}${alan('Yer', giris('yer', x && x.yer))}${alan('Konum bağlantısı', giris('konum', x && x.konum, 'placeholder="https://maps…"'))}
    ${alan('Açıklama', `<textarea name="aciklama" rows="2">${esc((x && x.aciklama) || '')}</textarea>`, 'gen')}
    <div class="gen"><b style="font-size:13px">Hangi paketler</b> <span class="not">(hiçbiri işaretli değilse tüm paketler)</span><div>${ps.map(p => `<label style="margin-right:14px;white-space:nowrap"><input type="checkbox" name="paketler" data-liste="1" value="${p.id}" ${x && (x.paketler || []).includes(p.id) ? 'checked' : ''}> ${esc(p.ad)}</label>`).join('')}</div></div></div>`, {
    kaydetYazi: 'Kaydet', kaydet: el => {
      Yetki.iste('maliyet_giris');
      const v = oku(el); const H = [];
      if (!v.tarih) H.push('Tarih girilmemiş'); if (!adDuzelt(v.baslik)) H.push('Program başlığı girilmemiş'); if (v.saat && saatOku(v.saat) === null) H.push('Saat SS:DD olmalı');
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
  return `<div class="arac">${yetki ? '<button class="btn" data-act="hazirPaketSec">Hazır paket seç</button><button class="btn ik" data-act="paketYeni">Boş paket ekle</button>' : ''}<span class="not">Hazır paketten (7 gece 8 gün, 13 gece 14 gün…) bir kopya oluşturulur; otelleri ve tarihleri bu gruba göre seçersiniz. Aynı hazır paketten farklı otellerle birden fazla paket açılabilir.</span></div>` +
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
   ${alan('Program hangi şehirden başlıyor', `<select name="ilkSehir">${opt('mekke', 'Önce Mekke, sonra Medine', p.ilkSehir || 'mekke')}${opt('medine', 'Önce Medine, sonra Mekke', p.ilkSehir || 'mekke')}</select>`)}
   <div class="gen not">Gidiş tarihi ve gece sayıları girilince otel giriş-çıkış ve dönüş tarihleri önerilir; uçuş ve konaklama farklıysa tarihleri elle düzeltebilirsiniz.</div>
   ${Yetki.var('satis_giris') ? `<div class="gen" style="border-top:1px solid var(--cizgi);padding-top:8px"><b style="font-size:13px;color:var(--lac)">Kişi başı satış bedeli</b> <span class="not">(yolcunun satış bedeli boşsa tipine göre bu bedel yazılır; ücretsiz yolcu ve personel 0)</span></div>
   ${alan('Yetişkin', sayiGiris('satisYetiskin', (p.satis || {}).yetiskin))}${alan('Çocuk', sayiGiris('satisCocuk', (p.satis || {}).cocuk, 'placeholder="boş: yetişkin bedeli"'))}${alan('Bebek', sayiGiris('satisBebek', (p.satis || {}).bebek, 'placeholder="boş: yetişkin bedeli"'))}${alan('Para birimi', `<select name="satisPb">${['USD', 'EUR', 'SAR', 'TRY'].map(x => opt(x, PB_AD[x], p.satisPb || 'USD')).join('')}</select>`)}
   <div class="gen" style="padding-top:4px"><b style="font-size:13px;color:var(--lac)">Oda tipine göre satış bedeli</b> <span class="not">(isteğe bağlı; yolcunun Mekke oda tipine göre yazılır, boşsa yetişkin bedeli)</span></div>
   ${ODA_SATIS.map(([k, b]) => alan(b, sayiGiris('os_' + k, (p.odaSatis || {})[k], 'placeholder="boş: yetişkin"'))).join('')}` : ''}
   ${alan('Mekke oteli', otelSecici('mekkeOtelId', 'mekke', p.mekkeOtelId))}${alan('Mekke giriş', tarihGiris('mekkeGiris', p.mekkeGiris))}${alan('Mekke çıkış', tarihGiris('mekkeCikis', p.mekkeCikis))}
   ${alan('Mekke yemek gün sayısı', sayiGiris('yemekMekke', yg.mekke, 'placeholder="boş: gece sayısı"'))}${yeniOtel('mekke')}
   ${alan('Medine oteli', otelSecici('medineOtelId', 'medine', p.medineOtelId))}${alan('Medine giriş', tarihGiris('medineGiris', p.medineGiris))}${alan('Medine çıkış', tarihGiris('medineCikis', p.medineCikis))}
   ${alan('Medine yemek gün sayısı', sayiGiris('yemekMedine', yg.medine, 'placeholder="boş: gece sayısı"'))}${yeniOtel('medine')}
   ${['Gidis', 'Donus'].map(y => `<div class="gen" style="border-top:1px solid var(--cizgi);padding-top:8px"><b style="font-size:13px;color:var(--lac)">${y === 'Gidis' ? 'Gidiş uçuşu' : 'Dönüş uçuşu'}</b></div>
     ${alan('Uçuş no', giris('ucus' + y + 'No', p['ucus' + y + 'No'] || (!p['ucus' + y + 'Tarih'] ? p['ucus' + y] : ''), 'placeholder="ör. TK 108"'))}${alan('Güzergâh', giris('ucus' + y + 'Guzergah', p['ucus' + y + 'Guzergah'], `placeholder="${y === 'Gidis' ? 'ör. IST–JED' : 'ör. MED–IST'}"`))}
     ${alan('Uçuş tarihi', tarihGiris('ucus' + y + 'Tarih', p['ucus' + y + 'Tarih'] || (y === 'Gidis' ? p.gidis : p.donus)))}${alan('Kalkış saati', `<input type="time" name="ucus${y}Kalkis" value="${esc(p['ucus' + y + 'Kalkis'] || '')}">`)}${alan('Varış saati', `<input type="time" name="ucus${y}Varis" value="${esc(p['ucus' + y + 'Varis'] || '')}">`)}`).join('')}
   ${(() => { const hz = DB().maliyetler.filter(m => m.grupId === g.id && aktif(m) && m.yontem !== 'otel');
     return `<div class="gen" style="border-top:1px solid var(--cizgi);padding-top:8px"><b style="font-size:13px;color:var(--lac)">Bu pakete dahil hizmetler</b> <span class="not">(işaretleyin; yolcular paketle birlikte bu hizmetleri alır)</span>
     <div style="display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:6px">${hz.length ? hz.map(m => { const al = !(m.paketler || []).length || (p.id && m.paketler.includes(p.id)); return `<label style="white-space:nowrap"><input type="checkbox" name="hz_${m.id}" ${al ? 'checked' : ''}> ${esc(m.ad)}</label>`; }).join('') : '<span class="not">Grupta henüz hizmet yok. Hizmetler Maliyetler bölümünden veya Grup Excel’inden eklenir.</span>'}</div></div>`; })()}
   ${alan('Paket notu (isteğe bağlı)', `<textarea name="hizmetler" rows="2" placeholder="ör. ziyaret programı, özel not">${esc(p.hizmetler || '')}</textarea>`, 'gen')}
   <div class="gen not" data-gece></div></div>`;
}
/* taslak: hazır paket şablonundan gelen yeni paket (kopya; şablon ve diğer gruplar etkilenmez) */
function paketAc(p, g, taslak) {
  const pen = pencere(p ? 'Paket düzenle' : taslak ? 'Yeni paket – ' + (taslak.sablonAd || 'hazır paket') : 'Yeni paket', paketFormu(p || taslak, g), {
    kaydetYazi: 'Paketi kaydet', butonlar: (p ? '<button class="btn ik kr" data-act="paketIptal" data-id="' + p.id + '">Paketi iptal et</button>' : '') + (Yetki.var('maliyet_giris') ? '<button class="btn ik" data-act="paketSablonKaydet">Şablon olarak kaydet</button>' : ''),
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
      if (v.os_tek !== undefined) ODA_SATIS.forEach(([k, b]) => { const n = sayiOku(v['os_' + k]); if (n !== null && n < 0) H.push(b + ' satış bedeli negatif olamaz'); });
      if (H.length) { pMesaj(el, H); return false; }
      const yeniOtelIste = ['mekke', 'medine'].filter(s => v[s + 'OtelId'] === '__yeni');
      for (const s of yeniOtelIste) if (!adDuzelt(v[s + '_otelAd'])) { pMesaj(el, [`Yeni ${SEHIR[s]} otelinin adını girin`]); return false; }
      const kaydetPaket = otelIdleri => {
        const x = p || { id: 'paket-' + uid(), grupId: g.id, sirketId: g.sirketId, durum: 'aktif', ...(taslak && taslak.sablonId ? { sablonId: taslak.sablonId } : {}) };
        Object.assign(x, { ad: adDuzelt(v.ad), tur: v.tur, gidis: v.gidis, donus: v.donus, mekkeOtelId: otelIdleri.mekke ?? v.mekkeOtelId, mekkeGiris: v.mekkeGiris, mekkeCikis: v.mekkeCikis, medineOtelId: otelIdleri.medine ?? v.medineOtelId, medineGiris: v.medineGiris, medineCikis: v.medineCikis, ...Object.fromEntries(['Gidis', 'Donus'].flatMap(y => ['No', 'Guzergah', 'Tarih', 'Kalkis', 'Varis'].map(f => ['ucus' + y + f, adDuzelt(v['ucus' + y + f]) || (f === 'Tarih' && (v['ucus' + y + 'No'] || v['ucus' + y + 'Kalkis']) ? (y === 'Gidis' ? v.gidis : v.donus) || '' : '')]))), hizmetler: v.hizmetler, yemekGun: { mekke: sayiOku(v.yemekMekke), medine: sayiOku(v.yemekMedine) }, sure: sayiOku(v.sure), mekkeGece: sayiOku(v.mekkeGece), medineGece: sayiOku(v.medineGece), ilkSehir: v.ilkSehir || 'mekke', ...(p && p.sablonId ? { sablonId: p.sablonId } : {}) });
        if ('satisYetiskin' in v) { x.satis = { yetiskin: sayiOku(v.satisYetiskin), cocuk: sayiOku(v.satisCocuk), bebek: sayiOku(v.satisBebek) }; x.satisPb = v.satisPb || 'USD'; }
        if ('os_tek' in v) { const os = {}; ODA_SATIS.forEach(([k]) => { const n = sayiOku(v['os_' + k]); if (n !== null) os[k] = n; }); x.odaSatis = os; }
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
      if (!p) oner(); gece();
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
    <button class="btn ik" data-act="basitExcelIndir">Basit Excel indir</button><button class="btn lnk" data-act="sablonIndir" title="Otel, tarih ve yemek günü sütunlarıyla eski yolcu şablonu">Ayrıntılı şablon</button>${yetkiS || yetkiM ? '<button class="btn ik" data-act="aktarimAc" data-tur="yolcu">Excel yükle</button>' : ''}${Store.anaSistem.yolcuEkle && (yetkiS || yetkiM) ? '<button class="btn ik" data-act="yolcuManuel">Manuel yolcu ekle</button>' : ''}${Yetki.var('excel_disa') ? '<button class="btn ik" data-act="yolcuListeXlsx">Listeyi Excel’e aktar</button>' : ''}</div>`;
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
  pencere('Yolcu kartı – ' + kisiAd(k), govde, { butonlar: `${Yetki.var('tahsilat_giris') && k.durum !== 'iptal' ? `<button class="btn" data-act="tahsilatYeni" data-k="${k.id}">Tahsilat al</button>` : ''}${Yetki.var('satis_giris') || Yetki.var('maliyet_giris') ? `<button class="btn ik" data-act="katilimDuzenle" data-id="${k.id}">Paket / oda / satış düzenle</button>` : ''}<button class="btn ik" data-kapat>Kapat</button>` });
}
ACT.kartAc = d => kartAc(d.id);

/* Katılım düzenleme (finans alanları): paket, tip, oda, yemek günü, satış, kişiye özel hizmet */
function katilimFormu(k, g) {
  const ps = DB().paketler.filter(p => p.grupId === g.id && aktif(p));
  const ms = DB().maliyetler.filter(m => m.grupId === g.id && aktif(m));
  const oda = (s, o = {}) => `${alan(SEHIR[s] + ' oda tipi', `<select name="${s}Oda">${secenek(ODA, o.oda, '— seçin —')}</select>`)}${alan(SEHIR[s] + ' özel kapasite', sayiGiris(s + 'Kap', o.kap, 'placeholder="yalnız özel"'))}${alan(SEHIR[s] + ' oda no', giris(s + 'No', o.no))}${alan(SEHIR[s] + ' yemek günü', sayiGiris(s + 'Yemek', (k.yemek || {})[s], 'placeholder="boş: paketten"'))}`;
  return `<div class="ff">${alan('Paket', `<select name="paketId">${opt('', '— seçin —', k.paketId)}${ps.map(p => opt(p.id, p.ad, k.paketId)).join('')}</select>`)}${alan('Yolcu tipi', `<select name="tip">${secenek(YOLCU_TIP, k.tip)}</select>`)}
    ${alan('Satış bedeli', sayiGiris('satis', k.satis, Yetki.var('satis_giris') ? 'placeholder="girilmemiş"' : 'readonly'))}${alan('Satış para birimi', pbSec(k.satisPb || 'USD'))}${kurAlani(k.satisPb || 'USD', k.kur)}
    ${oda('mekke', k.mekke)}${oda('medine', k.medine)}
    ${alan('Açıklama', `<textarea name="not" rows="2">${esc(k.not || '')}</textarea>`, 'gen')}</div>
    <h3>Kişiye özel hizmet</h3><div class="not">İşareti kaldırılan hizmet bu yolcuya yazılmaz. Özel fiyat yalnız kişi başı ve yemek hizmetlerinde kullanılır (hizmetin para biriminde).</div>
    ${tablo([{ b: 'Alıyor' }, { b: 'Hizmet' }, { b: 'Yöntem' }, { b: 'Özel fiyat' }], ms.filter(m => !m.paketler || !m.paketler.length || m.paketler.includes(k.paketId) || (k.hizmetDisi || {})[m.id]).map(m => [`<input type="checkbox" name="al_${m.id}" ${(k.hizmetDisi || {})[m.id] ? '' : 'checked'}>`, esc(m.ad), esc(YONTEM[m.yontem]), ['kisi', 'yemek'].includes(m.yontem) ? `<input name="oz_${m.id}" inputmode="decimal" value="${girildi((k.ozelFiyat || {})[m.id]) ? esc(String(k.ozelFiyat[m.id]).replace('.', ',')) : ''}" placeholder="${PB_AD[m.pb]}" style="max-width:130px">` : '<span class="not">—</span>']), { bos: 'Bu yolcunun paketine uygulanan hizmet yok' })}`;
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
      if (H.length) { pMesaj(el, H); return false; }
      // Paketten gelen bedel değiştirilmediyse paket/oda/tip değişince yeniden paketten hesaplanır; elle değiştirilirse kişiye özel olur
      const paketten = k.satisKaynak === 'paket' && girildi(k.satis) && satis !== null && yakin(num(k.satis), satis) && (k.satisPb || 'USD') === v.pb;
      if (Yetki.var('satis_giris') && !paketten) { k.satis = satis; k.satisPb = v.pb; k.kur = kur; k.kurTarihi = (Kur.son() || {}).tarih || bugun(); k.satisKaynak = satis === null ? '' : 'elle'; }
      Object.assign(k, { paketId: v.paketId, tip: v.tip, not: v.not });
      ['mekke', 'medine'].forEach(s => { k[s] = { oda: v[s + 'Oda'], kap: v[s + 'Oda'] === 'ozel' ? sayiOku(v[s + 'Kap']) : null, no: adDuzelt(v[s + 'No']) }; (k.yemek = k.yemek || {})[s] = sayiOku(v[s + 'Yemek']); });
      if (paketten || satis === null) paketSatisUygula(k);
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
        if (v.paketId) k.paketId = v.paketId; if (v.tip) k.tip = v.tip;
        ['mekke', 'medine'].forEach(s => { if (v[s + 'Oda']) k[s] = { ...(k[s] || {}), oda: v[s + 'Oda'], kap: null }; });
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
