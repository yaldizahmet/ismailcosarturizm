'use strict';
/* =========================================================
   KATMAN 12 – UMRE FİNANS V1.6 FINAL: SON DÜZELTMELER
   - Rol sunucudan gelir (finans_rolum); arayüzdeki "Test rolü" seçimi kaldırıldı
   - Toplu silme / yedekten geri yükleme yalnız onaylı işlemle (sunucu ayrıca denetler)
   - Eksik maliyet ve düşük kâr marjı uyarıları (organizasyon, genel yönetim, hızlı teklif)
   - Ücretsiz yolcu ve personelin gerçek maliyeti (yararlandıkları hizmetlerden)
   - Boş yatak, kullanılmayan oda, iptal, iade ve kur farkı raporu
   ========================================================= */
const lowMargin = () => (DB.settings && DB.settings.lowMargin !== undefined && DB.settings.lowMargin !== '') ? num(DB.settings.lowMargin) : 10;

/* ---------- Yetki: sunucu rolü ---------- */
authCard = function () {
  const r = ROLES[Auth.user.role] || {};
  return `<div class="card" id="rolKart"><h3>Yetki</h3><p class="hint">Rolünüz sunucudan gelir ve bu ekrandan değiştirilemez: <b>${esc(r.ad || Auth.user.role)}</b>. Finans verisine yalnız finans yetkisi verilmiş hesaplar erişir; toplu silme, yedekten geri yükleme ve kapalı organizasyonda değişiklik yalnız yönetici rolüyle yapılabilir (veritabanı kuralı).</p>
   <p class="hint">Veri: <b>${esc(Store.adapter.name)}</b> · İşlem geçmişi kaydı: ${(DB.audit || []).length}</p></div>`;
};
Auth.setRole = function () { if (Auth.sunucuRolu) throw new Error('Rol sunucudan gelir.'); };

/* ---------- Toplu silme yalnız onaylı işlemlerle ---------- */
(function () {
  const isaretle = () => { window.__ufToplu = true; clearTimeout(window.__ufTopluT); window.__ufTopluT = setTimeout(() => { window.__ufToplu = false; }, 120000); };
  ['wipe', 'restore', 'demoClear', 'orgDel'].forEach(k => {
    const asil = ACT[k]; if (!asil) return;
    ACT[k] = (...a) => { if (!Auth.can('kapali_duzeltme') && k !== 'orgDel') { toast('Bu işlem yalnız yönetici içindir.', true); return; } isaretle(); return asil(...a); };
  });
  if (typeof IW !== 'undefined' && IW.undo) { const u = IW.undo.bind(IW); IW.undo = id => { isaretle(); return u(id); }; }
})();

/* ---------- Uyarılar ---------- */
function orgWarnings(o, pl) {
  pl = pl || orgPL(o); const out = [], th = lowMargin();
  if (pl.missing) out.push({ k: 'eksik', msg: `${pl.missing} maliyet kaleminde gerçekleşen maliyet girilmemiş; kâr kesinleşmedi.` });
  const noPrice = pl.costs.filter(x => (num(x.c.qty) > 0) && !(num(x.c.est) > 0) && !(num(x.c.unit) > 0) && !(x.c.calc === 'komisyon')).length;
  if (noPrice) out.push({ k: 'fiyat', msg: `${noPrice} maliyet kaleminde adet var ama fiyat yok (sıfır maliyet sayılmaz, tamamlayın).` });
  if (pl.net > 0 && pl.estMargin < th) out.push({ k: 'marj', msg: `Tahmini kâr marjı %${fmt(pl.estMargin, 1)} – eşik %${fmt(th, 0)}${pl.estProfit < 0 ? ' (zarar)' : ''}.` });
  if (pl.net > 0 && pl.act > 0 && !pl.provisional && pl.margin < th) out.push({ k: 'marj', msg: `Gerçekleşen kâr marjı %${fmt(pl.margin, 1)} – eşik %${fmt(th, 0)}.` });
  if (pl.cnt.has && (num(o.paidPax) + num(o.freePax)) && (pl.cnt.act.total !== num(o.paidPax) + num(o.freePax))) out.push({ k: 'sayi', msg: `Planlanan yolcu ${num(o.paidPax) + num(o.freePax)} (${num(o.paidPax)} ücretli), kayıtlı yolcu ${pl.cnt.act.total} (${pl.cnt.act.paid} ücretli, ${pl.cnt.act.free} ücretsiz). Hesaplar kayıtlı sayılarla yapılır.` });
  return out;
}
function warnBox(ws, id) {
  if (!ws.length) return '';
  return `<div class="alert w" id="${id}"><b>Uyarılar:</b><ul style="margin:6px 0 0 18px">${ws.map(w => `<li>${esc(w.msg)}</li>`).join('')}</ul></div>`;
}

/* ---------- Ücretsiz yolcu ve personelin gerçek maliyeti ---------- */
function headCosts(o) {
  const pl = orgPL(o), useAct = pl.act > 0;
  const val = k => useAct ? (k.actUSD > 0 ? k.actUSD : 0) : k.estUSD;
  const ps = DB.passengers.filter(p => p.orgId === o.id && !isCancel(p));
  const hs = orgHotels(o);
  const res = { free: 0, staff: 0, freeN: ps.filter(p => p.type === 'free').length, staffN: ps.filter(p => p.type === 'staff').length, group: 0, rows: [], basis: useAct ? 'gerçekleşen' : 'tahmini' };
  pl.costs.forEach(({ c, k }) => {
    const v = val(k); if (!v) return;
    let inc = null;
    if (c.stayHotel) {
      const h = hs.find(x => x.id === c.stayHotel); if (!h) return;
      const r = hotelRooms(o, h); const g = r.guests.filter(x => x.no && typeCap(x.t) === String(c.cap));
      inc = g.map(x => x.p);
    } else if ((c.cat === 'C' || c.cat === 'D') && (isHotelLine(c) || (c.per && /^h/.test(c.per)))) {
      const city = c.cat === 'C' ? 'Mekke' : 'Medine'; inc = hs.some(h => h.city === city) ? cityPeople(o, city).list : ps;
    } else if (c.cat === 'H' && !PER_PAX[c.per]) { res.staff += v; res.rows.push([c.name, 'Personel gideri', 0, res.staffN, v]); return; }
    else if (PER_PAX[c.per] || c.per === 'mk' || c.per === 'md') {
      const ex = new Set(c.excl || []);
      const base = c.per === 'mk' || c.per === 'md' ? cityPeople(o, c.per === 'mk' ? 'Mekke' : 'Medine').list : ps.filter(PER_PAX[c.per]);
      inc = base.filter(p => !ex.has(p.id) && (!c.pkg || paxPkg(o, p) === c.pkg));
    } else { res.group += v; return; }
    if (!inc || !inc.length) return;
    const per = v / inc.length, f = inc.filter(p => p.type === 'free').length, s = inc.filter(p => p.type === 'staff').length;
    if (f || s) { res.free += per * f; res.staff += per * s; res.rows.push([c.name, '', f, s, per]); }
  });
  return res;
}

/* ---------- Boş yatak, kullanılmayan oda, iptal, iade, kur farkı ---------- */
function lossReport(o) {
  const pl = orgPL(o), hs = orgHotels(o), out = { empty: 0, emptyBeds: 0, unused: 0, unusedRooms: 0, rows: [] };
  hs.forEach(h => {
    const r = hotelRooms(o, h), lines = DB.costs.filter(c => c.stayHotel === h.id).map(c => ({ c, k: costCalc(c) }));
    CAP_KEYS.forEach(cap => {
      const ls = lines.filter(x => String(x.c.cap) === cap); if (!ls.length) return;
      const cost = sum(ls, x => x.k.actUSD > 0 ? x.k.actUSD : x.k.estUSD), roomsPaid = Math.max(...ls.map(x => num(x.c.qty)));
      const perRoom = roomsPaid ? cost / roomsPaid : 0;
      const rooms = Object.values(r.rooms).filter(x => x.cap === cap);
      const eb = sum(rooms, x => Math.max(0, num(cap) - x.g.length));
      if (eb) { const v = perRoom / num(cap) * eb; out.empty += v; out.emptyBeds += eb; out.rows.push([h.name, capLabel(cap), 'Boş yatak', eb, v]); }
      const un = Math.max(0, roomsPaid - rooms.length);
      if (un) { const v = perRoom * un; out.unused += v; out.unusedRooms += un; out.rows.push([h.name, capLabel(cap), 'Kullanılmayan oda', un, v]); }
    });
  });
  const ps = DB.passengers.filter(p => p.orgId === o.id), can = ps.filter(isCancel);
  out.cancelN = can.length; out.cancelFee = sum(can, p => paxCalc(p).netUSD);
  out.cancelLost = sum(can, p => p.type === 'paid' ? toUSD(Math.max(0, num(p.price) - num(p.discount) + num(p.extra)), num(p.rate) || rate(p.cur)) : 0) - out.cancelFee;
  const colls = DB.collections.filter(c => c.orgId === o.id);
  out.refund = sum(colls.filter(c => c.type === 'iade'), c => num(c.usd)); out.refundN = colls.filter(c => c.type === 'iade').length;
  out.toRefund = sum(ps.map(paxCalc).filter(k => k.balUSD < -0.004), k => -k.balUSD);
  out.fx = pl.fx;
  return out;
}
function lossCard(o) {
  const L = lossReport(o), H = headCosts(o);
  return `<div class="card" id="kayipKart"><h3>Ücretsiz yolcu, personel ve kayıp kalemleri (USD)</h3>
   <div class="kpis">
    ${kpi('Ücretsiz yolcu gerçek maliyeti', usd(H.free), `${H.freeN} kişi · yararlandığı hizmetlerden (${H.basis})`)}
    ${kpi('Personel gerçek maliyeti', usd(H.staff), `${H.staffN} kişi · hizmetler + personel giderleri`)}
    ${kpi('Boş yatak maliyeti', usd(L.empty), `${L.emptyBeds} boş yatak (oda dağılımından)`)}
    ${kpi('Kullanılmayan oda maliyeti', usd(L.unused), `${L.unusedRooms} oda satın alındı, kullanılmadı`)}
    ${kpi('İptal', usd(L.cancelFee), `${L.cancelN} iptal · kesinti geliri; vazgeçilen satış ${usd(L.cancelLost)}`)}
    ${kpi('İade', usd(L.refund), `${L.refundN} iade yapıldı${L.toRefund > 0.004 ? ` · iade edilecek ${usd(L.toRefund)}` : ''}`)}
    ${kpi('Kur farkı', usd(L.fx), 'Pozitif kazanç, negatif kayıp', cls(L.fx))}
   </div>
   <p class="hint">Ücretsiz yolcu ve personel maliyeti, kullandıkları otel odası ve kişi bazlı hizmetlerin kişi başı tutarından hesaplanır; grup giderleri (${usd(H.group)}) kişiye bölünmez. Boş yatak ve kullanılmayan oda, oda dağılımından oluşturulan otel maliyet satırlarından hesaplanır. Bu kalemler toplam maliyete ayrıca eklenmez; mevcut maliyetin içindeki payı gösterir.</p>
   ${L.rows.length ? tbl([{ h: 'Otel', f: x => esc(x[0]) }, { h: 'Oda tipi', f: x => x[1] }, { h: 'Kalem', f: x => x[2] }, { h: 'Adet', n: 1, f: x => x[3] }, { h: 'Maliyet', n: 1, f: x => usd(x[4]) }], L.rows) : ''}</div>`;
}

/* ---------- Ekrana bağlama ---------- */
(function () {
  const asilOrg = V.org;
  V.org = () => { const h = asilOrg(); const o = byId('orgs', ST.orgId); if (!o) return h;
    const w = warnBox(orgWarnings(o), 'orgUyari');
    let out = h.replace('<div class="kpis">', w + '<div class="kpis">');
    const i = out.indexOf('<div class="card"><h3>Maliyet ve kârlılık analizi');
    return i < 0 ? out + lossCard(o) : out.slice(0, i) + lossCard(o) + out.slice(i); };
  const asilDash = V.dash;
  V.dash = () => { const h = asilDash(); const l = [];
    DB.orgs.filter(o => o.status !== 'İptal').forEach(o => { const pl = orgPL(o); orgWarnings(o, pl).filter(w => w.k !== 'sayi').forEach(w => l.push(`<li><a class="btn lnk" data-act="orgOpen" data-id="${o.id}">${esc(o.code)}</a> ${esc(w.msg)}</li>`)); });
    return (l.length ? `<div class="alert w" id="dashUyari"><b>Dikkat edilmesi gerekenler (${l.length}):</b><ul style="margin:6px 0 0 18px">${l.slice(0, 12).join('')}${l.length > 12 ? `<li>… ve ${l.length - 12} uyarı daha</li>` : ''}</ul></div>` : '') + h; };
  const asilSet = V.set;
  V.set = () => asilSet() + `<div class="card" id="marjKart"><h3>Uyarı eşiği</h3><div class="fg"><label class="fld"><span>Düşük kâr marjı uyarısı (%)</span><input type="number" min="0" max="99" step="any" id="lmIn" value="${lowMargin()}"></label></div><p class="hint">Organizasyon ve hızlı tekliflerde kâr marjı bu değerin altındaysa uyarı gösterilir.</p></div>`;
  const asilSetAfter = V.set_after;
  V.set_after = () => { if (asilSetAfter) asilSetAfter(); const i = $('#lmIn'); if (i) i.onchange = () => { DB.settings.lowMargin = num(i.value); save(); toast('Uyarı eşiği kaydedildi.'); }; };
  // Hızlı teklif: düşük kâr uyarısı (zarar uyarısı motorda var)
  const asilCalc = calcQuote;
  calcQuote = function (q, c) { const r = asilCalc(q, c); if (r && r.ok && r.profit >= 0 && r.sale > 0 && r.margin < lowMargin()) r.warns.push(`Kâr marjı düşük: %${fmt(r.margin, 1)} (uyarı eşiği %${fmt(lowMargin(), 0)}).`); return r; };
})();
