'use strict';
/* =====================================================================
   UMRE FİNANS – HAZIR PAKETLER (paket ve maliyet şablonları)
   Bir kez tanımlanır: süre, Mekke/Medine gece sayısı, varsayılan oteller, satış bedelleri, oda fiyatları ve hizmet
   maliyetleri (firma, fiyat, para birimi, hesaplama). Sabit tarihe ve sabit otele bağlı değildir.
   Yeni grupta hazır paket seçilir; tarihler ve oteller o organizasyona göre verilir, bütün maliyetler KOPYALANIR.
   Gruptaki fiyat değişikliği hazır paketi ve eski grupları değiştirmez; hazır paketteki değişiklik de eski grupları değiştirmez.
   Gruba ekleme, Organizasyon Excel’inin önizleme / onay / tek seferde aktarım / geri alma yolundan geçer:
   seçilen hazır paketlerden sanal "Paketler / Oteller ve Odalar / Hizmetler" sayfaları üretilir.
   Oda adedi girilmez: yolcu sayısından kendiliğinden hesaplanır (boş yatak maliyeti görünür kalır).
   ===================================================================== */
const HP_ODALAR = [['iki', 'İki kişilik'], ['uc', 'Üç kişilik'], ['dort', 'Dört kişilik']];
const HP_HIZMET_SATIR = 14;
const hazirPaketler = () => (DB().hazirPaketler || []).filter(aktif);
const hazirBul = ad => hazirPaketler().find(h => sade(h.ad) === sade(ad));
const tarihEkle = (iso, gun) => { if (!iso) return ''; const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + (num(gun) || 0)); return d.toISOString().slice(0, 10); };
function hazirSatisYazi(h) { const sf = h.satis || {}, o = sf.oda || {}; const pb = ' ' + PB_AD[h.satisPb || 'USD'];
  const l = SATIS_ODA.filter(([n]) => girildi(o[n])).map(([n]) => `${n}'li ${fmt(num(o[n]))}`);
  if (l.length) return l.join(' · ') + pb; return girildi(sf.yetiskin) ? fmt(num(sf.yetiskin)) + pb : '<span class="not">—</span>'; }
function hazirMaliyetOzeti(h) {
  const l = []; ['mekke', 'medine'].forEach(s => { const o = (h.oteller || {})[s] || {}; const f = HP_ODALAR.filter(([k]) => girildi((o.odalar || {})[k])).map(([k]) => num(o.odalar[k])); if (f.length) l.push(`${SEHIR[s]} oda ${f.join('/')} ${PB_AD[o.pb || 'SAR']}`); });
  const hz = (h.hizmetler || []).filter(x => x.ad); if (hz.length) l.push(`${hz.length} hizmet${hz.some(x => !girildi(x.fiyat)) ? ` (${hz.filter(x => !girildi(x.fiyat)).length} fiyatsız)` : ''}`);
  return l;
}

/* ---------- Hazır Paketler ekranı (ana yönetimde Gruplar’dan açılır) ---------- */
UI.ekranlar.hazir = function () {
  const yetki = Yetki.var('maliyet_giris');
  const hs = hazirPaketler();
  let h = `<h2>Hazır Paketler</h2><div class="not" style="margin:-4px 0 10px">Paketleri ve maliyetlerini bir kez tanımlayın. Yeni grupta hazır paketi seçince bütün maliyetler kendiliğinden gelir; yalnız değişen fiyatı düzeltirsiniz. Gruptaki değişiklik buradaki paketi ve eski grupları değiştirmez.</div>`;
  h += `<div class="arac">${yetki ? '<button class="btn" data-act="hazirYeni">Yeni hazır paket</button>' : ''}${Yetki.var('ayar') ? '<button class="btn ik" data-act="ayarAc">⚙ Yaş sınırları ve makbuz</button>' : ''}${ST.grupId ? `<button class="btn ik" data-act="grupAc" data-id="${esc(ST.grupId)}" data-b="paket">Gruba dön</button>` : ''}</div>`;
  h += tablo([{ b: 'Paket' }, { b: 'Gece (Mekke + Medine)', n: 1 }, { b: 'Satış (oda tipine göre)', n: 1 }, { b: 'Tanımlı maliyetler' }, { b: '' }],
    hs.map(x => ({ cls: yetki ? 'tik' : '', attr: yetki ? ` data-act="hazirDuzenle" data-id="${esc(x.id)}"` : '', h: [esc(x.ad) + `<div class="not">${esc(PAKET_TUR[x.tur] || '')}${x.mekkeOtel || x.medineOtel ? ' · ' + esc([x.mekkeOtel, x.medineOtel].filter(Boolean).join(' / ')) : ''}</div>`,
      `${num(x.mekkeGece)} + ${num(x.medineGece)}`, hazirSatisYazi(x),
      hazirMaliyetOzeti(x).map(esc).join('<br>') || '<span class="etk hk">maliyet yok</span>', yetki ? '<b style="color:var(--lac2)">›</b>' : ''] })),
    { kart: true, bos: 'Henüz hazır paket yok. “Yeni hazır paket” ile ekleyin.' });
  return h;
};
ACT.hazirAc = () => { ST.menu = 'hazir'; ciz(); };
ACT.hazirYeni = () => hazirPaketAc(null);
ACT.hazirDuzenle = d => hazirPaketAc((DB().hazirPaketler || []).find(x => x.id === d.id));

function hazirPaketFormu(h) {
  h = h || { tur: 'standart', satisPb: 'USD', oteller: { mekke: { pb: 'SAR', odalar: {} }, medine: { pb: 'SAR', odalar: {} } }, hizmetler: [] };
  const hiz = [...(h.hizmetler || [])]; const n = Math.min(HP_HIZMET_SATIR + 6, Math.max(hiz.length + 3, 6)); while (hiz.length < n) hiz.push({});
  const kalemSec = v => `<select name="hk_KALEM">${opt('', '—', v)}${KALEM.filter(k => k[2] !== 'otel').map(k => opt(k[0], k[1], v)).join('')}</select>`;
  const yontemSec = v => `<select name="hy_KALEM">${Object.entries(YONTEM).filter(([k]) => k !== 'otel').map(([k, a]) => opt(k, a, v)).join('')}</select>`;
  const pbSec2 = (ad, v) => `<select name="${ad}">${Object.keys(PB_AD).map(k => opt(k, PB_AD[k], v || 'USD')).join('')}</select>`;
  const otel = s => { const o = (h.oteller || {})[s] || {}; return `<h3>${SEHIR[s]} oteli</h3><div class="ff">${alan('Varsayılan otel (gruba eklerken değiştirilebilir)', `<input name="${s}Otel" value="${esc(h[s + 'Otel'] || '')}" list="hpOtel_${s}">`)}${alan('Harem’e uzaklık (metre)', sayiGiris(s + 'Mesafe', h[s + 'Mesafe']))}${alan('Otel firması', `<input name="${s}Firma" value="${esc(o.firma || '')}" list="hpFirma">`)}${alan('Para birimi', pbSec2(s + 'Pb', o.pb || 'SAR'))}
    ${HP_ODALAR.map(([k, a]) => alan(`${a} gecelik oda fiyatı`, sayiGiris(`${s}_${k}`, (o.odalar || {})[k], 'placeholder="boş = bu oda yok"'))).join('')}</div>`; };
  const otelListe = s => `<datalist id="hpOtel_${s}">${[...new Set((DB().host.oteller || []).filter(o => !o.sehir || sade(o.sehir).includes(sade(SEHIR[s]))).map(o => o.ad))].map(a => `<option value="${esc(a)}">`).join('')}</datalist>`;
  return `<div class="ff">${alan('Paket adı', `<input name="ad" value="${esc(h.ad || '')}" placeholder="ör. 14 günlük standart">`)}${alan('Paket türü', `<select name="tur">${secenek(PAKET_TUR, h.tur)}</select>`)}
    ${alan('Süre (gün)', sayiGiris('sure', h.sure))}${alan('Mekke gece', sayiGiris('mekkeGece', h.mekkeGece))}${alan('Medine gece', sayiGiris('medineGece', h.medineGece))}${alan('Program hangi şehirden başlıyor', `<select name="ilkSehir">${opt('mekke', 'Önce Mekke, sonra Medine', h.ilkSehir || 'mekke')}${opt('medine', 'Önce Medine, sonra Mekke', h.ilkSehir || 'mekke')}</select>`)}
    ${alan('Yetişkin satış', sayiGiris('satisYetiskin', (h.satis || {}).yetiskin))}${SATIS_ODA.map(([n, a]) => alan(`Yetişkin – ${a} oda`, sayiGiris('satisOda' + n, ((h.satis || {}).oda || {})[n], 'placeholder="boş: yetişkin"'))).join('')}${alan('Çocuk satış', sayiGiris('satisCocuk', (h.satis || {}).cocuk, 'placeholder="boş = yetişkin"'))}${alan('Bebek satış', sayiGiris('satisBebek', (h.satis || {}).bebek))}${alan('Satış para birimi', pbSec2('satisPb', h.satisPb))}</div>
    ${otel('mekke')}${otel('medine')}${otelListe('mekke')}${otelListe('medine')}<datalist id="hpFirma">${DB().firmalar.filter(aktif).map(f => `<option value="${esc(f.ad)}">`).join('')}</datalist>
    <h3>Hizmet maliyetleri</h3><div class="not">Her satır bir hizmet. Aynı firmadan alınan farklı hizmetler ayrı satırdır. Çocuk fiyatı boşsa yetişkin fiyatı kullanılır. Adet yalnız araç/adet hesabında (ör. 2 araç).</div>
    <div class="tw"><table class="hp-hiz"><thead><tr><th>Hizmet</th><th>Adı</th><th>Firma</th><th>Hesaplama</th><th>Fiyat</th><th>Para birimi</th><th>Çocuk fiyatı</th><th>Adet</th></tr></thead><tbody>
    ${hiz.map((x, i) => `<tr>${[kalemSec(x.kalem), `<input name="ha_KALEM" value="${esc(x.ad || '')}">`, `<input name="hf_KALEM" value="${esc(x.firma || '')}" list="hpFirma">`, yontemSec(x.yontem || (KALEM.find(k => k[0] === x.kalem) || [])[2] || 'kisi'),
      sayiGiris('hp_KALEM', x.fiyat), pbSec2('hb_KALEM', x.pb || 'USD'), sayiGiris('hc_KALEM', x.cocuk), sayiGiris('hd_KALEM', x.adet)].map((c, j) => `<td data-l="${['Hizmet', 'Adı', 'Firma', 'Hesaplama', 'Fiyat', 'Para birimi', 'Çocuk fiyatı', 'Adet'][j]}">${c.replace(/_KALEM/g, '_' + i)}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div>`;
}
function hazirPaketAc(h) {
  Yetki.iste('maliyet_giris');
  pencere(h ? 'Hazır paket – ' + h.ad : 'Yeni hazır paket', hazirPaketFormu(h), {
    kaydetYazi: 'Hazır paketi kaydet', butonlar: h ? `<button class="btn ik" data-act="hazirKopya" data-id="${esc(h.id)}">Kopyasını oluştur</button><button class="btn ik kr" data-act="hazirIptal" data-id="${esc(h.id)}">Kullanımdan kaldır</button>` : '',
    acilinca: p => $$('select[name^="hk_"]', p).forEach(s => s.addEventListener('change', () => { const i = s.name.slice(3); const k = KALEM.find(z => z[0] === s.value); const a = $(`[name="ha_${i}"]`, p), y = $(`[name="hy_${i}"]`, p); if (k && a && !a.value) a.value = k[1]; if (k && y) y.value = k[2] === 'otel' ? 'kisi' : k[2]; })),
    kaydet: el => {
      Yetki.iste('maliyet_giris');
      const v = oku(el); const H = [];
      const ad = adDuzelt(v.ad); if (!ad) H.push('Paket adı girilmemiş');
      if (hazirPaketler().some(x => x.id !== (h && h.id) && sade(x.ad) === sade(ad))) H.push('Aynı adlı hazır paket var');
      const mg = sayiOku(v.mekkeGece), dg = sayiOku(v.medineGece); if (!(mg >= 0) || !(dg >= 0) || !((mg || 0) + (dg || 0) > 0)) H.push('Mekke ve Medine gece sayısını girin');
      const hizmetler = [];
      for (let i = 0; i < HP_HIZMET_SATIR + 6; i++) { if (!(('hk_' + i) in v)) break; const kalem = v['hk_' + i], hadi = adDuzelt(v['ha_' + i]); if (!kalem && !hadi) continue;
        const k = KALEM.find(z => z[0] === kalem) || KALEM.find(z => z[0] === 'diger');
        const x = { kalem: k[0], ad: hadi || k[1], firma: adDuzelt(v['hf_' + i]), yontem: v['hy_' + i] || k[2], fiyat: sayiOku(v['hp_' + i]), pb: v['hb_' + i] || 'USD', cocuk: sayiOku(v['hc_' + i]), adet: sayiOku(v['hd_' + i]) };
        if (['arac', 'adet'].includes(x.yontem) && !(x.adet > 0)) H.push(`${x.ad}: araç/adet sayısını girin`);
        if (hizmetler.some(z => z.kalem === x.kalem && sade(z.ad) === sade(x.ad) && sade(z.firma) === sade(x.firma))) H.push(`${x.ad} iki kez yazılmış`);
        hizmetler.push(x); }
      if (H.length) { pMesaj(el, H); return false; }
      const oteller = {}; ['mekke', 'medine'].forEach(s => { oteller[s] = { firma: adDuzelt(v[s + 'Firma']), pb: v[s + 'Pb'] || 'SAR', odalar: Object.fromEntries(HP_ODALAR.map(([k]) => [k, sayiOku(v[`${s}_${k}`])]).filter(([, x]) => x !== null)) }; });
      const db = DB(); db.hazirPaketler = db.hazirPaketler || [];
      const x = h || { id: 'hp-' + uid(), durum: 'aktif' };
      Object.assign(x, { ad, tur: v.tur, sure: sayiOku(v.sure), mekkeGece: mg || 0, medineGece: dg || 0, ilkSehir: v.ilkSehir === 'medine' ? 'medine' : 'mekke', mekkeOtel: adDuzelt(v.mekkeOtel), medineOtel: adDuzelt(v.medineOtel), mekkeMesafe: sayiOku(v.mekkeMesafe), medineMesafe: sayiOku(v.medineMesafe),
        satis: { yetiskin: sayiOku(v.satisYetiskin), cocuk: sayiOku(v.satisCocuk), bebek: sayiOku(v.satisBebek), oda: Object.fromEntries(SATIS_ODA.map(([n]) => [n, sayiOku(v['satisOda' + n])]).filter(([, x]) => x !== null)) }, satisPb: v.satisPb || 'USD', oteller, hizmetler });
      if (!h) db.hazirPaketler.push(x);
      Store.kaydet(h ? 'Hazır paket düzenlendi: ' + ad : 'Hazır paket eklendi: ' + ad); bildir('Hazır paket kaydedildi');
    }
  });
}
ACT.hazirKopya = d => { const h = (DB().hazirPaketler || []).find(x => x.id === d.id); if (!h) return; $$('.perde').forEach(x => x.remove());
  const k = JSON.parse(JSON.stringify(h)); k.id = 'hp-' + uid(); let ad = h.ad + ' (kopya)'; let n = 2; while (hazirBul(ad)) ad = `${h.ad} (kopya ${n++})`; k.ad = ad;
  DB().hazirPaketler.push(k); Store.kaydet('Hazır paket kopyalandı: ' + ad); hazirPaketAc(k); };
ACT.hazirIptal = d => { const h = (DB().hazirPaketler || []).find(x => x.id === d.id);
  nedenSor('Hazır paketi kullanımdan kaldır – ' + h.ad, 'Silinmez; listeden kalkar. Bu paketle oluşturulmuş grupların maliyetleri değişmez.', neden => { Store.iptal('hazirPaketler', h.id, neden); $$('.perde').forEach(x => x.remove()); bildir('Hazır paket kaldırıldı'); }); };

/* ---------- hazır paket → sanal Organizasyon Excel’i sayfaları ----------
   secim: [{ h, ad, gidis, mekkeOtel, medineOtel, ucus? }] */
function hazirSayfalari(secim) {
  const lab = kol => kol.map(x => x[1]);
  const P = [lab(GX.paket)], O = [lab(GX.otel)];
  const HK = [...lab(GX.hizmet), ...Array.from({ length: PAKET_SUTUN }, (_, i) => 'Paket ' + (i + 1))];
  const Hs = [HK];
  const satir = (kol, o) => kol.map(([k]) => o[k] ?? '');
  secim.forEach(s => {
    // Medine'den başlayan pakette önce Medine, sonra Mekke konaklaması (dönüş ikinci şehirden)
    const h = s.h; const g0 = s.gidis; const medIlk = (s.ilkSehir || h.ilkSehir) === 'medine' && num(h.mekkeGece) && num(h.medineGece);
    const T_ = medIlk ? (() => { const a = tarihEkle(g0, h.medineGece), b = tarihEkle(a, h.mekkeGece); return { mg: a, mc: b, dg: g0, dc: a, son: b }; })()
      : (() => { const a = tarihEkle(g0, h.mekkeGece), b = tarihEkle(a, h.medineGece); return { mg: g0, mc: a, dg: a, dc: b, son: b }; })();
    const u = s.ucus || {};
    P.push(satir(GX.paket, { ad: s.ad, tur: PAKET_TUR[h.tur] || 'Standart', gidis: fdate(g0), donus: fdate(T_.son), sure: h.sure ?? '', mekkeOtel: s.mekkeOtel || '', mekkeGiris: num(h.mekkeGece) ? fdate(T_.mg) : '', mekkeCikis: num(h.mekkeGece) ? fdate(T_.mc) : '',
      medineOtel: s.medineOtel || '', medineGiris: num(h.medineGece) ? fdate(T_.dg) : '', medineCikis: num(h.medineGece) ? fdate(T_.dc) : '',
      satisYetiskin: (h.satis || {}).yetiskin ?? '', satisCocuk: (h.satis || {}).cocuk ?? '', satisBebek: (h.satis || {}).bebek ?? '', satisPb: PB_AD[h.satisPb || 'USD'],
      ucusGidisTarih: u.GidisTarih ? fdate(u.GidisTarih) : '', ucusGidisKalkis: u.GidisKalkis || '', ucusGidisVaris: u.GidisVaris || '', ucusDonusTarih: u.DonusTarih ? fdate(u.DonusTarih) : '', ucusDonusKalkis: u.DonusKalkis || '', ucusDonusVaris: u.DonusVaris || '' }));
    ['mekke', 'medine'].forEach(sh => { const o = (h.oteller || {})[sh] || {}; if (!num(h[sh + 'Gece'])) return;
      HP_ODALAR.forEach(([k, a]) => { const f = (o.odalar || {})[k]; if (!girildi(f)) return; O.push(satir(GX.otel, { paket: s.ad, sehir: SEHIR[sh], otel: s[sh + 'Otel'] || '', firma: o.firma || '', oda: a, gecelik: num(f), gercekGecelik: num(f), pb: PB_AD[o.pb || 'SAR'] })); }); });
  });
  // aynı hizmet (aynı fiyat ve koşul) birden çok pakette → tek maliyet kalemi, paket sütunları işaretli
  const ortak = {};
  secim.forEach((s, i) => (s.h.hizmetler || []).forEach(x => { const key = [x.kalem, sade(x.ad), sade(x.firma), x.yontem, x.fiyat, x.pb, x.cocuk, x.adet].join('|'); (ortak[key] = ortak[key] || { x, idx: [] }).idx.push(i); }));
  Object.values(ortak).forEach(({ x, idx }) => {
    const r = satir(GX.hizmet, { kalem: KALEM_AD[x.kalem] || 'Diğer', ad: x.ad, firma: x.firma || '', yontem: YONTEM[x.yontem] || '', adet: girildi(x.adet) ? num(x.adet) : '', fiyat: girildi(x.fiyat) ? num(x.fiyat) : '', gercekFiyat: girildi(x.fiyat) ? num(x.fiyat) : '', pb: PB_AD[x.pb || 'USD'], cocukFiyat: girildi(x.cocuk) ? num(x.cocuk) : '', tum: '' });
    Hs.push([...r, ...Array.from({ length: PAKET_SUTUN }, (_, i) => idx.includes(i) ? ISARET : '')]);
  });
  return [{ name: SAYFA_AD.paket, rows: P }, { name: SAYFA_AD.otel, rows: O }, { name: SAYFA_AD.hizmet, rows: Hs }];
}

/* Aktarımda oluşan paketlere hazır paketin oda tipine göre satış bedellerini yazar (aynı kayıt, aynı geri alma) */
const hazirPaketSonra = (g, secim) => db => secim.forEach(s => { const o = (s.h.satis || {}).oda || {};
  const p = db.paketler.find(x => x.grupId === g.id && aktif(x) && sade(x.ad) === sade(s.ad)); if (!p) return;
  if (Object.keys(o).length && !((p.satis || {}).oda)) p.satis = { ...(p.satis || {}), oda: { ...o } };
  ['mekke', 'medine'].forEach(sh => { if (!girildi(p[sh + 'Mesafe']) && girildi(s.h[sh + 'Mesafe'])) p[sh + 'Mesafe'] = s.h[sh + 'Mesafe']; });
  // paket formundaki tarih önerisi için gece sayıları ve başlangıç şehri
  if (!girildi(p.mekkeGece)) p.mekkeGece = num(s.h.mekkeGece); if (!girildi(p.medineGece)) p.medineGece = num(s.h.medineGece); if (!p.ilkSehir) p.ilkSehir = s.ilkSehir || s.h.ilkSehir || 'mekke'; });

/* ---------- Grupta: hazır paketten ekle ---------- */
ACT.hazirdanEkle = () => {
  const g = grupBul(ST.grupId); if (!g) throw new Error('Önce grup seçin'); Yetki.iste('maliyet_giris');
  const hs = hazirPaketler();
  if (!hs.length) throw new Error('Henüz hazır paket yok. Önce “Hazır paketleri düzenle” ile tanımlayın.');
  const mevcut = DB().paketler.filter(p => p.grupId === g.id && aktif(p)).map(p => sade(p.ad));
  const otelListe = s => `<datalist id="hdOtel_${s}">${[...new Set((DB().host.oteller || []).filter(o => !o.sehir || sade(o.sehir).includes(sade(SEHIR[s]))).map(o => o.ad))].map(a => `<option value="${esc(a)}">`).join('')}</datalist>`;
  const p = pencere('Hazır paketten ekle – ' + grupAd(g), `<div data-gx><div class="not" style="margin-bottom:8px">Kullanacağınız paketleri işaretleyin. Tarihler gidiş tarihinden ve paketin gece sayılarından hesaplanır; oteller bu organizasyona göre değiştirilebilir. Maliyetler gruba kopyalanır, sonra gruptan düzeltebilirsiniz.</div>
    <div class="ff">${alan('Gidiş tarihi', `<input name="gidis" type="date" value="${esc(g.baslangic || '')}">`)}${grupIlkSehir(g) ? alan('Program hangi şehirden başlıyor', `<select name="ilkSehir">${opt('', 'Hazır paketteki gibi', '')}${opt('mekke', 'Önce Mekke (iniş Cidde/Mekke)', grupIlkSehir(g))}${opt('medine', 'Önce Medine (iniş Medine)', grupIlkSehir(g))}</select>`) : ''}</div>${otelListe('mekke')}${otelListe('medine')}
    <div class="tw"><table><thead><tr><th></th><th>Hazır paket</th><th>Gece</th><th>Mekke oteli</th><th>Medine oteli</th></tr></thead><tbody>
    ${hs.map(h => { const var_ = mevcut.includes(sade(h.ad)); return `<tr><td><input type="checkbox" name="hs_${esc(h.id)}" ${var_ ? 'disabled' : ''}></td><td>${esc(h.ad)}${var_ ? ' <span class="etk">grupta var</span>' : ''}</td><td class="n">${num(h.mekkeGece)} + ${num(h.medineGece)}</td>
      <td><input name="mo_${esc(h.id)}" value="${esc((grupOteli(g, 'mekke') || {}).ad || h.mekkeOtel || '')}" list="hdOtel_mekke" ${num(h.mekkeGece) ? '' : 'disabled'}></td><td><input name="do_${esc(h.id)}" value="${esc((grupOteli(g, 'medine') || {}).ad || h.medineOtel || '')}" list="hdOtel_medine" ${num(h.medineGece) ? '' : 'disabled'}></td></tr>`; }).join('')}
    </tbody></table></div><div class="arac"><button class="btn" data-hdonizle>Önizle</button></div></div>`, { butonlar: '<button class="btn ik" data-act="hazirAc">Hazır paketleri düzenle</button>' });
  $('[data-hdonizle]', p).onclick = () => {
    const v = oku(p); const H = [];
    const gidis = v.gidis; if (!gidis) H.push('Gidiş tarihini girin');
    const secim = hs.filter(h => v['hs_' + h.id]).map(h => ({ h, ad: h.ad, gidis, ilkSehir: v.ilkSehir || h.ilkSehir || 'mekke', mekkeOtel: adDuzelt(v['mo_' + h.id]), medineOtel: adDuzelt(v['do_' + h.id]) }));
    if (!secim.length) H.push('En az bir paket işaretleyin');
    secim.forEach(s => ['mekke', 'medine'].forEach(sh => { if (num(s.h[sh + 'Gece']) && !s[sh + 'Otel']) H.push(`${s.ad}: ${SEHIR[sh]} otelini yazın`); }));
    if (H.length) { pMesaj(p, H); return; }
    const A = grupExcelAnaliz(g, hazirSayfalari(secim)); A.hazir = secim.map(s => s.ad); A.paketSonra = hazirPaketSonra(g, secim);
    p._A = A; p._dosyaAd = 'Hazır paketler: ' + A.hazir.join(', '); grupExcelCiz(p, g);
  };
};
