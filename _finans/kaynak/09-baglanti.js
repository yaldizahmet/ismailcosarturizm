'use strict';
/* =========================================================
   KATMAN 9 – MEVCUT KAYITLARLA BAĞLANTI (İsmail Coşar Turizm)
   Admin panelindeki grup (kafileler), katılımcı (kafile_katilimcilar) ve müşteri (musteriler)
   kayıtlarından finans organizasyonu ve yolcu listesi oluşturur / eşitler.
   - Admin kayıtları yalnızca OKUNUR; finans modülü onlara hiçbir şey yazmaz.
   - Bağlantı alanları: org.kafileRef, passenger.katilimRef, passenger.musteriRef
   - Eşitlemede finans bilgileri (fiyat, tahsilat, iptal…) korunur; yalnız ad/telefon/doğum/oda güncellenir.
   ========================================================= */
const Baglanti = {
  odaTipi(t) {
    const n = parseInt(String(t || '').replace(/\D/g, ''), 10);
    return ROOM_TYPES[n - 1] || '';
  },
  oda(odalar) {
    const o = odalar && typeof odalar === 'object' ? odalar : {};
    const al = s => { const v = o[s]; return v == null ? {} : typeof v === 'object' ? v : { no: String(v) }; };
    const mk = al('Mekke'), md = al('Medine');
    return { no: mk.no || md.no || '', tip: this.odaTipi(mk.tip || md.tip) };
  },
  otel(oteller, sehir) {
    const h = (Array.isArray(oteller) ? oteller : []).find(x => x && x.sehir === sehir);
    if (!h) return { ad: '', gece: 0 };
    const g = /^\d{4}-\d\d-\d\d$/.test(h.giris || '') && /^\d{4}-\d\d-\d\d$/.test(h.cikis || '') && h.giris >= '2000' ? daysBetween(h.giris, h.cikis) : 0;
    return { ad: h.ad || '', gece: g > 0 && g < 60 ? g : 0 };
  },
  async gruplar() {
    const { data, error } = await window.__ufSB.from('kafileler').select('id,kod,ad,baslangic,bitis,tur_turu,aktif,oteller').order('baslangic', { ascending: false });
    if (error) throw error;
    return data || [];
  },
  async katilimcilar(kafileId) {
    const { data: kat, error } = await window.__ufSB.from('kafile_katilimcilar').select('id,musteri_id,odalar,veli_id').eq('kafile_id', kafileId).order('id');
    if (error) throw error;
    const ids = [...new Set((kat || []).map(k => k.musteri_id).filter(Boolean))];
    const mus = {};
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error: e2 } = await window.__ufSB.from('musteriler').select('id,ad,telefon,dogum_tarihi').in('id', ids.slice(i, i + 200));
      if (e2) throw e2;
      (data || []).forEach(m => { mus[m.id] = m; });
    }
    const adi = {}; (kat || []).forEach(k => { adi[k.id] = (mus[k.musteri_id] || {}).ad || ''; });
    return (kat || []).map(k => ({ kat: k, m: mus[k.musteri_id] || { ad: '(müşteri kaydı yok)' }, veliAd: k.veli_id ? adi[k.veli_id] || '' : '' }));
  },
  yolcuBilgisi(x, org) {
    const oda = this.oda(x.kat.odalar), birth = x.m.dogum_tarihi || '';
    const r = { name: x.m.ad || '', phone: x.m.telefon || '', birth, roomNo: oda.no, group: x.veliAd || (x.m.ad || '') };
    if (oda.tip) r.room = oda.tip;
    if (birth) r.age = ageFromBirth(birth, org.dep) || 'adult';
    return r;
  },
  // Gruptan yeni organizasyon + yolcular; ya da bağlı organizasyonu eşitle. Sonuç özetini döndürür.
  aktar(g, liste, secim) {
    let org = DB.orgs.find(o => o.kafileRef === g.id);
    const yeni = !org, ozet = { yeni, eklenen: 0, guncellenen: 0, ayrilan: [] };
    if (org && org.status === 'Kapatıldı') throw new Error('Bu organizasyon kapatılmış. Önce yeniden açın.');
    if (yeni) {
      const mk = this.otel(g.oteller, 'Mekke'), md = this.otel(g.oteller, 'Medine');
      let code = g.kod || ''; if (DB.orgs.some(o => (o.code || '').toLowerCase() === code.toLowerCase())) code += '-F';
      org = { id: uid(), created: today(), kafileRef: g.id, name: g.ad || g.kod, code, company: secim.company || DB.settings.companies[0], category: secim.category || 'Ekonomik',
        dep: g.baslangic || '', ret: g.bitis || '', mkHotel: mk.ad, mdHotel: md.ad, mkN: mk.gece, mdN: md.gece, airline: '', status: 'Planlama', notes: 'Admin panelindeki "' + (g.ad || g.kod) + '" grubundan aktarıldı.',
        paidPax: liste.length, freePax: 0, planCh: 0, planInf: 0, staff: 0 };
      org.totalPax = org.paidPax;
      DB.orgs.push(org);
      if (secim.tpl) addTemplateCosts(org.id);
    }
    const varolan = new Map(DB.passengers.filter(p => p.orgId === org.id && p.katilimRef != null).map(p => [String(p.katilimRef), p]));
    const gruptaki = new Set();
    liste.forEach(x => {
      const ref = String(x.kat.id); gruptaki.add(ref);
      const bilgi = this.yolcuBilgisi(x, org), p = varolan.get(ref);
      if (p) {
        const degisen = Object.keys(bilgi).filter(k => (bilgi[k] || '') !== (p[k] || ''));
        if (degisen.length) { degisen.forEach(k => { p[k] = bilgi[k]; }); ozet.guncellenen++; }
        if (x.kat.musteri_id && p.musteriRef !== x.kat.musteri_id) p.musteriRef = x.kat.musteri_id;
      } else {
        DB.passengers.push({ id: uid(), no: nextPaxNo(), orgId: org.id, type: 'paid', status: 'aktif', room: 'İki kişilik', age: 'adult', price: 0, cur: 'USD', rate: 1, discount: 0, extra: 0,
          ...bilgi, katilimRef: x.kat.id, musteriRef: x.kat.musteri_id || '' });
        ozet.eklenen++;
      }
    });
    varolan.forEach((p, ref) => { if (!gruptaki.has(ref) && p.status !== 'iptal') ozet.ayrilan.push(p.name); });
    ozet.org = org;
    return ozet;
  }
};

ACT.kafileAktar = async () => {
  let gruplar;
  try { gruplar = await Baglanti.gruplar(); } catch (e) { toast('Gruplar alınamadı: ' + e.message, true); return; }
  if (!gruplar.length) { toast('Admin panelinde grup yok.', true); return; }
  const bagli = {}; DB.orgs.forEach(o => { if (o.kafileRef) bagli[o.kafileRef] = o; });
  const satir = g => {
    const o = bagli[g.id];
    return `<tr><td><b>${esc(g.ad || '')}</b><div class="hint">${esc(g.kod || '')} · ${fdate(g.baslangic)} – ${fdate(g.bitis)}${g.aktif ? '' : ' · pasif'}</div></td>
      <td>${o ? `Bağlı: <b>${esc(o.code)}</b>` : '<span class="hint">Bağlı değil</span>'}</td>
      <td style="text-align:right"><button class="btn sm${o ? ' ghost' : ''}" data-act="kafileSec" data-id="${esc(g.id)}">${o ? 'Eşitle' : 'Aktar'}</button></td></tr>`;
  };
  window.__ufGruplar = gruplar;
  openModal('Gruptan aktar', `<p class="hint">Admin panelindeki gruplar. <b>Aktar</b>: gruptan yeni organizasyon ve yolcu listesi oluşturur. <b>Eşitle</b>: bağlı organizasyona yeni katılımcıları ekler, ad/telefon/doğum tarihi/oda bilgisini günceller. Satış fiyatı, tahsilat ve diğer finans bilgileri değişmez. Admin panelindeki kayıtlara hiçbir şey yazılmaz.</p>
    <div class="tw"><table class="t"><tbody>${gruplar.map(satir).join('')}</tbody></table></div>`, [], true);
};

ACT.kafileSec = async id => {
  const g = (window.__ufGruplar || []).find(x => x.id === id);
  if (!g) return;
  let liste;
  try { liste = await Baglanti.katilimcilar(id); } catch (e) { toast('Katılımcılar alınamadı: ' + e.message, true); return; }
  const org = DB.orgs.find(o => o.kafileRef === id);
  const uygula = secim => {
    let oz;
    try { oz = Baglanti.aktar(g, liste, secim); } catch (e) { toast(e.message, true); return false; }
    save(); document.querySelectorAll('#modalRoot .ovl').forEach(m => m.remove());
    ST.orgId = oz.org.id; go('org', { orgId: oz.org.id });
    const parca = [oz.yeni ? 'Organizasyon oluşturuldu' : 'Eşitlendi', oz.eklenen + ' yolcu eklendi'];
    if (oz.guncellenen) parca.push(oz.guncellenen + ' yolcu güncellendi');
    toast(parca.join(' · ') + '.');
    if (oz.ayrilan.length) openModal('Gruptan ayrılan yolcular', `<p>Bu kişiler artık grupta yok ama finans kayıtlarında duruyor (tahsilatları olabileceği için otomatik silinmedi):</p><ul>${oz.ayrilan.map(n => `<li>${esc(n)}</li>`).join('')}</ul><p class="hint">Gerekiyorsa yolcuyu "İptal edildi" yapın ya da silin.</p>`, [{ t: 'Tamam', fn: o => closeModal(o) }]);
  };
  if (org) { uygula({}); return; }
  formModal('Gruptan organizasyon oluştur – ' + esc(g.ad || g.kod), [
    { k: 'company', label: 'Şirket', type: 'select', options: () => DB.settings.companies },
    { k: 'category', label: 'Kategori', type: 'select', options: ORG_CATS },
    { k: 'tpl', label: 'Hazır maliyet kalemlerini oluştur (A–K)', type: 'checkbox', wide: 1, def: true }
  ], { company: DB.settings.companies[0], category: 'Ekonomik', tpl: true }, f => uygula(f),
  { onInput: (r) => { const p = r.querySelector('#mPrev'); if (p) p.innerHTML = `${liste.length} katılımcı aktarılacak. Satış fiyatları boş gelir; organizasyon detayından toplu girebilirsiniz.`; } });
};

// Organizasyonlar ekranına "Gruptan aktar" butonu
(function () {
  const asil = V.orgs;
  V.orgs = () => asil().replace('<button class="btn" data-act="orgNew">+ Yeni organizasyon</button>',
    '$& <button class="btn ghost" data-act="kafileAktar">⇩ Gruptan aktar</button>');
})();
