'use strict';
/* =========================================================
   KATMAN 11 – UMRE FİNANS V1.5: KİŞİ BAZLI MALİYET, PAKET / SATIŞ FİYATI, PAKET KÂRLILIĞI,
   EXCEL SÜTUNLARI, OTEL RAPORLARI, TABLET KOLAYLIKLARI
   Veri (geriye dönük uyumlu):
     cost.excl     = [yolcuId]   bu hizmeti kullanmayan yolcular (ör. hızlı trene binmeyen, vizesi olan)
     cost.qtyFixed = true        adet elle sabitlendi; "Adetleri güncelle" dokunmaz
     org.salePrices= {"<paket>": {cur, 1..5}}   oda tipine göre önerilen satış fiyatları ("" = tüm paketler)
     org.alloc     = {m: 'pax'|'paid'|'equal'|'manual', pct:{paket:%}, ok:'tarih'}  ortak gider dağıtımı
   ========================================================= */

/* ---------- 7. Kişi bazlı maliyet: kapsam ve güvenli adet güncelleme ---------- */
const PER_PAX = { all: p => true, pax: p => p.type !== 'staff', adst: p => p.type === 'staff' || (p.age || 'adult') === 'adult', ch: p => p.type !== 'staff' && p.age === 'child', inf: p => p.type !== 'staff' && p.age === 'infant', staffdays: p => p.type === 'staff' };
function cityPeople(o, city) {
  const hs = orgHotels(o).filter(h => h.city === city);
  const ps = DB.passengers.filter(p => p.orgId === o.id && !isCancel(p));
  if (!hs.length) return { list: ps, nights: num(city === 'Mekke' ? o.mkN : o.mdN), pn: null };
  const list = [], nightsOf = {};
  ps.forEach(p => { const n = paxStays(o, p).map(s => hotelById(o, s.h)).filter(h => h && h.city === city).reduce((a, h) => a + hotelNights(h), 0); if (n > 0) { list.push(p); nightsOf[p.id] = n; } });
  const vals = [...new Set(Object.values(nightsOf))];
  return { list, nights: vals.length === 1 ? vals[0] : 0, pn: vals.length > 1 ? nightsOf : null };
}
costSyncList = function (o) {
  const c = orgCounts(o), u = c.use, reg = c.has;
  const tripDays = Math.max(1, daysBetween(o.dep, o.ret));
  const T = { all: u.total + u.staff, pax: u.total, adst: u.ad + u.staff, ch: u.ch, inf: u.inf, mk: u.total + u.staff, md: u.total + u.staff, staffdays: u.staff };
  const ps = DB.passengers.filter(p => p.orgId === o.id && !isCancel(p));
  return DB.costs.filter(x => x.orgId === o.id && T[x.per] !== undefined && !x.stayKey).map(x => {
    const used = num(x.qty) > 0 || num(x.est) > 0 || num(x.unit) > 0; if (!used) return null;
    const excl = new Set(x.excl || []);
    const inPkg = p => !x.pkg || paxPkg(o, p) === x.pkg;
    let to = T[x.per], dTo = num(x.days), note = '';
    if (reg && (x.per === 'mk' || x.per === 'md')) {
      const cp = cityPeople(o, x.per === 'mk' ? 'Mekke' : 'Medine'), list = cp.list.filter(p => !excl.has(p.id) && inPkg(p));
      if (cp.pn && (CALC[x.calc] || {}).f === 3) { to = sum(list, p => cp.pn[p.id]); dTo = 1; note = 'Konaklama süreleri farklı: adet = kişi-gece'; }
      else { to = list.length; if ((CALC[x.calc] || {}).f === 3 && cp.nights) dTo = cp.nights; }
    } else if (reg && PER_PAX[x.per]) to = ps.filter(p => PER_PAX[x.per](p) && !excl.has(p.id) && inPkg(p)).length;
    if (!dTo && (CALC[x.calc] || {}).f === 3) dTo = x.per === 'mk' ? num(o.mkN) : x.per === 'md' ? num(o.mdN) : x.per === 'staffdays' ? tripDays : 0;
    const protect = x.locked ? 'Kesin' : x.qtyFixed ? 'Adet elle sabitlendi' : num(x.unit) > 0 ? 'Gerçek maliyet girilmiş' : '';
    if (!protect && num(x.qty) === to && num(x.days) === dTo) return null;
    if (protect && num(x.qty) === to) return null;
    return { c: x, from: num(x.qty), to, dFrom: num(x.days), dTo, protect, note: [note, x.pkg ? 'Yalnız ' + x.pkg + ' paketi' : ''].filter(Boolean).join(' · '), excl: excl.size };
  }).filter(Boolean);
};
ACT.costSync = id => {
  const o = byId('orgs', id || ST.orgId); const L = costSyncList(o); const c = orgCounts(o);
  if (!L.length) { toast('Güncellenecek tahmini maliyet satırı yok.'); return; }
  openModal('Tahmini maliyet adetlerini güncelle', `<p class="hint">Kaynak: <b>${c.src}</b> (${c.use.ad} yetişkin, ${c.use.ch} çocuk, ${c.use.inf} bebek, ${c.use.staff} personel). Kesin satırlar, gerçek maliyeti girilmiş satırlar ve adedi sabitlenmiş satırlar değiştirilmez; yalnız bilgi için gösterilir. <b>Kapsam</b> ile hizmeti kullanmayan yolcuları çıkarabilirsiniz.</p>
  <div class="tw"><table class="t"><thead><tr><th></th><th>Kalem</th><th class="n">Mevcut adet</th><th class="n">Önerilen</th><th class="n">Gün</th><th class="n">Tahmini toplam (önce → sonra)</th><th></th><th>Sabitle</th></tr></thead><tbody>${L.map((x, i) => { const k = costCalc(x.c); const after = costCalc({ ...x.c, qty: x.to, days: x.dTo });
    return `<tr${x.protect ? ' style="opacity:.75"' : ''}><td>${x.protect ? '' : `<input type="checkbox" data-sync="${i}" checked>`}</td><td>${x.c.cat} · ${esc(x.c.name)}${x.note ? `<div class="hint">${x.note}</div>` : ''}${x.excl ? `<div class="hint">${x.excl} yolcu kapsam dışı</div>` : ''}${x.protect ? `<div class="hint"><b>${x.protect}</b> – değişmez</div>` : ''}</td><td class="n">${x.from}</td><td class="n"><b>${x.to}</b></td><td class="n">${x.dFrom}→${x.dTo}</td><td class="n">${usd(k.estUSD)} → <b>${usd(after.estUSD)}</b></td>
    <td><button class="btn lnk" data-act="costScope" data-id="${x.c.id}">Kapsam</button></td><td style="text-align:center"><input type="checkbox" data-fix="${x.c.id}" ${x.c.qtyFixed ? 'checked' : ''}></td></tr>`; }).join('')}</tbody></table></div>`,
  [{ t: 'Seçilenleri güncelle', fn: m => { let n = 0;
    $$('[data-fix]', m).forEach(cb => { const cc = byId('costs', cb.dataset.fix); if (cc) cc.qtyFixed = cb.checked || undefined; });
    $$('[data-sync]', m).forEach(cb => { const x = L[+cb.dataset.sync]; if (cb.checked && !x.c.qtyFixed) { x.c.qty = x.to; x.c.days = x.dTo; n++; } });
    save(); closeModal(m); render(); toast(`${n} satır güncellendi.`); } }], true);
};
ACT.costScope = id => {
  const c = byId('costs', id), o = byId('orgs', c.orgId);
  const ps = DB.passengers.filter(p => p.orgId === o.id && !isCancel(p) && (!PER_PAX[c.per] || PER_PAX[c.per](p)));
  const ex = new Set(c.excl || []);
  const pkgs = [...new Set([...orgHotels(o).map(h => h.pkg), ...ps.map(p => paxPkg(o, p))].filter(Boolean))];
  const m = openModal(`Kapsam – ${esc(c.name)}`, `<div class="fg"><label class="fld"><span>Bu hizmet hangi paket için?</span><select id="scPkg"><option value="">Tüm paketler (ortak)</option>${pkgs.map(k => `<option ${c.pkg === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select></label></div>
    <p class="hint">Paket seçilirse kalem o paketin doğrudan maliyeti olur ve adet yalnız o paketin yolcularından hesaplanır. İşareti kaldırılan yolcular hizmetin adedine sayılmaz (ör. hızlı tren kullanmayan, vizesi önceden olan). <b id="scSay"></b> yolcu dahil.</p>
    <div class="row" style="margin-bottom:6px"><label class="fld chk"><input type="checkbox" id="scAll"> Tümü</label></div>
    <div class="tw" style="max-height:50vh"><table class="t"><tbody>${ps.map(p => `<tr data-pk="${esc(paxPkg(o, p))}"><td><input type="checkbox" data-sc="${p.id}" ${ex.has(p.id) ? '' : 'checked'}></td><td>${esc(p.name)}</td><td>${esc(paxPkg(o, p))}</td><td>${lab(PAX_TYPES, p.type)}</td><td>${lab(AGE, p.age || 'adult')}</td><td>${esc(p.group || '')}</td></tr>`).join('')}</tbody></table></div>`,
  [{ t: 'Kaydet', fn: mm => { const out = $$('[data-sc]', mm).filter(x => !x.checked).map(x => x.dataset.sc); c.excl = out.length ? out : undefined; c.pkg = $('#scPkg', mm).value || undefined; save(); closeModal(mm); toast(`${out.length} yolcu kapsam dışı. Adetleri güncellemek için "Adetleri yolcu sayısına göre güncelle"yi tekrar açın.`); const ov = [...document.querySelectorAll('#modalRoot .ovl')]; if (ov.length) ov.forEach(x => x.remove()); render(); } }], true);
  const say = () => { $('#scSay', m).textContent = $$('[data-sc]', m).filter(x => x.checked).length; };
  const pf = () => { const v = $('#scPkg', m).value; $$('tr[data-pk]', m).forEach(tr => { tr.style.display = !v || tr.dataset.pk === v ? '' : 'none'; }); };
  m.addEventListener('change', e => { if (e.target.id === 'scAll') $$('[data-sc]', m).forEach(x => { x.checked = e.target.checked; }); if (e.target.id === 'scPkg') pf(); say(); }); pf(); say();
};

/* ---------- 8. Toplu düzenleme filtreleri, paket ve oda tipine göre satış fiyatı ---------- */
(function () {
  const asil = ACT.paxBulk;
  ACT.paxBulk = () => {
    asil();
    const m = [...document.querySelectorAll('#modalRoot .ovl')].pop(); if (!m || !$('[data-bp]', m)) return;
    const o = ST.orgId && byId('orgs', ST.orgId);
    const info = {};
    $$('[data-bp]', m).forEach(cb => { const p = byId('passengers', cb.dataset.bp); const org = o || byId('orgs', p.orgId); const st = org ? paxStays(org, p) : [];
      const hn = city => { const s = st.find(s => (hotelById(org, s.h) || {}).city === city); return s ? hotelById(org, s.h).name : ''; };
      info[p.id] = { mk: hn('Mekke'), md: hn('Medine'), pkg: org ? paxPkg(org, p) : '', room: p.room || '', type: p.type, paid: p.type === 'paid' ? 'paid' : 'free', group: p.group || '' }; });
    const uniq = k => [...new Set(Object.values(info).map(x => x[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
    const sel = (id, label, opts) => `<label class="fld"><span>${label}</span><select id="${id}"><option value="">Tümü</option>${opts.map(v => Array.isArray(v) ? `<option value="${esc(v[0])}">${esc(v[1])}</option>` : `<option>${esc(v)}</option>`).join('')}</select></label>`;
    const bar = document.createElement('div'); bar.className = 'fg'; bar.id = 'bFiltre'; bar.style.marginTop = '8px';
    bar.innerHTML = sel('bfMk', 'Mekke oteli', uniq('mk')) + sel('bfMd', 'Medine oteli', uniq('md')) + sel('bfPkg', 'Paket kategorisi', uniq('pkg')) + sel('bfRoom', 'Oda tipi', uniq('room'))
      + sel('bfType', 'Yolcu türü', PAX_TYPES) + sel('bfPaid', 'Ücretli / ücretsiz', [['paid', 'Ücretli'], ['free', 'Ücretsiz / personel']]) + sel('bfGroup', 'Aile veya grup', uniq('group'))
      + `<label class="fld"><span>Paket kategorisi ata</span><select id="bPkg"><option value="">— değiştirme —</option>${optsHtml(ORG_CATS, '')}</select></label>`;
    const tw = $('.tw', m); tw.parentNode.insertBefore(bar, tw.previousElementSibling || tw);
    const say = document.createElement('span'); say.className = 'hint'; say.id = 'bSay'; $('#bAll', m).parentNode.after(say);
    const keys = { bfMk: 'mk', bfMd: 'md', bfPkg: 'pkg', bfRoom: 'room', bfType: 'type', bfPaid: 'paid', bfGroup: 'group' };
    const upd = () => { say.textContent = ' · ' + $$('[data-bp]', m).filter(c => c.checked).length + ' yolcu seçili'; };
    const filt = () => { $$('[data-bp]', m).forEach(cb => { const x = info[cb.dataset.bp]; const ok = Object.entries(keys).every(([id, k]) => !$('#' + id, m).value || x[k] === $('#' + id, m).value); cb.closest('tr').style.display = ok ? '' : 'none'; if (!ok) cb.checked = false; else if ($('#bAll', m).checked) cb.checked = true; }); upd(); };
    Object.keys(keys).forEach(id => { $('#' + id, m).onchange = filt; });
    m.addEventListener('change', e => { if (e.target.id === 'bAll') setTimeout(() => { $$('[data-bp]', m).forEach(cb => { if (cb.closest('tr').style.display === 'none') cb.checked = false; }); upd(); }); else if (e.target.dataset.bp) upd(); });
    upd();
    const btn = [...$$('.mf button', m)].find(b => b.textContent === 'Seçilenlere uygula');
    if (btn) btn.addEventListener('click', () => { const v = $('#bPkg', m).value; if (!v) return; $$('[data-bp]', m).filter(c => c.checked).forEach(c => { byId('passengers', c.dataset.bp).pkg = v; }); }, true);
  };
})();
function priceCard(o) {
  const sp = o.salePrices || {}, keys = Object.keys(sp);
  return `<div class="card" id="priceCard"><div class="row sp"><h3 style="margin:0">Oda tipine göre satış fiyatları</h3><div class="row"><button class="btn sm ghost" data-act="spEdit">Fiyatları tanımla</button><button class="btn sm" data-act="spApply">Yolculara öner</button></div></div>
   ${keys.length ? tbl([{ h: 'Paket', f: k => k ? esc(k) : 'Tüm paketler' }, ...CAP_KEYS.map(n => ({ h: capLabel(n), n: 1, f: k => num(sp[k][n]) ? money(num(sp[k][n]), sp[k].cur || 'USD') : '—' }))], keys) : '<p class="hint">Tanımlanmadı. Tanımlanan fiyatlar yolculara yalnız öneri olarak gelir; onay vermeden mevcut fiyatlar değişmez.</p>'}</div>`;
}
ACT.spEdit = () => {
  const o = byId('orgs', ST.orgId); const sp = o.salePrices || {};
  const pk = ['', ...new Set([...orgHotels(o).map(h => h.pkg), ...DB.passengers.filter(p => p.orgId === o.id).map(p => paxPkg(o, p))].filter(Boolean))];
  openModal('Oda tipine göre satış fiyatları', `<p class="hint">"Tüm paketler" satırı, kendi fiyatı tanımlanmamış paketler için kullanılır.</p><div class="tw"><table class="t"><thead><tr><th>Paket</th><th>Döviz</th>${CAP_KEYS.map(n => `<th class="n">${capLabel(n)}</th>`).join('')}</tr></thead><tbody>
   ${pk.map(k => `<tr data-pk="${esc(k)}"><td>${k ? esc(k) : 'Tüm paketler'}</td><td><select data-spc>${optsHtml(CUR, (sp[k] || {}).cur || 'USD')}</select></td>${CAP_KEYS.map(n => `<td><input type="number" min="0" step="any" data-sp="${n}" value="${(sp[k] || {})[n] || ''}" style="width:90px"></td>`).join('')}</tr>`).join('')}</tbody></table></div>`,
  [{ t: 'Kaydet', fn: m => { const out = {}; $$('tr[data-pk]', m).forEach(tr => { const r = { cur: $('[data-spc]', tr).value }; let any = false; $$('[data-sp]', tr).forEach(i => { if (num(i.value) > 0) { r[i.dataset.sp] = num(i.value); any = true; } }); if (any) out[tr.dataset.pk] = r; }); o.salePrices = out; save(); closeModal(m); render(); toast('Satış fiyatları kaydedildi. Yolculara uygulamak için "Yolculara öner".'); } }], true);
};
ACT.spApply = () => {
  const o = byId('orgs', ST.orgId), sp = o.salePrices || {};
  if (!Object.keys(sp).length) { toast('Önce fiyatları tanımlayın.', true); return; }
  const rows = DB.passengers.filter(p => p.orgId === o.id && !isCancel(p) && p.type === 'paid').map(p => {
    const pkg = paxPkg(o, p), mk = paxStays(o, p).find(s => (hotelById(o, s.h) || {}).city === 'Mekke'), t = (mk && mk.t) || p.room;
    const s = sp[pkg] || sp[''] || {}, price = num(s[typeCap(t)]);
    return price ? { p, pkg, t, price, cur: s.cur || 'USD' } : null; }).filter(x => x && (num(x.p.price) !== x.price || x.p.cur !== x.cur));
  if (!rows.length) { toast('Tüm ücretli yolcuların fiyatı tanımla uyumlu; değişiklik yok.'); return; }
  openModal('Satış fiyatı önerisi', `<p class="hint">Yalnız işaretli yolcuların <b>satış fiyatı</b> değişir. İndirim, ek hizmet ve tahsilatlar korunur. Kişiye özel fiyatı olanların işaretini kaldırın.</p><div class="tw" style="max-height:50vh"><table class="t"><thead><tr><th></th><th>Yolcu</th><th>Paket</th><th>Oda tipi</th><th class="n">Mevcut</th><th class="n">Önerilen</th></tr></thead><tbody>
   ${rows.map((x, i) => `<tr><td><input type="checkbox" data-spa="${i}" ${num(x.p.price) ? '' : 'checked'}></td><td>${esc(x.p.name)}${num(x.p.discount) || num(x.p.extra) ? '<div class="hint">indirim / ek hizmet var</div>' : ''}</td><td>${esc(x.pkg)}</td><td>${esc(x.t)}</td><td class="n">${num(x.p.price) ? money(num(x.p.price), x.p.cur) : '—'}</td><td class="n"><b>${money(x.price, x.cur)}</b></td></tr>`).join('')}</tbody></table></div><p class="hint">Fiyatı boş olanlar işaretli gelir; mevcut fiyatı olanları kendiniz işaretleyin.</p>`,
  [{ t: 'İşaretlilere uygula', fn: m => { let n = 0; $$('[data-spa]', m).forEach(cb => { if (!cb.checked) return; const x = rows[+cb.dataset.spa]; if (x.p.cur !== x.cur) { x.p.cur = x.cur; x.p.rate = rate(x.cur); } x.p.price = x.price; n++; }); save(); closeModal(m); render(); toast(`${n} yolcunun satış fiyatı güncellendi.`); } }], true);
};

/* ---------- 11. Otel ve paket bazlı kârlılık, ortak gider dağıtımı ---------- */
function pkgProfit(o) {
  const pl = orgPL(o), hs = orgHotels(o);
  const ps = pl.pax.filter(p => !isCancel(p) || num(p.cancelFee));
  const pk = {}; const P = k => pk[k] || (pk[k] = { pkg: k, pax: 0, paid: 0, net: 0, dEst: 0, dAct: 0, cEst: 0, cAct: 0 });
  ps.forEach(p => { const x = P(paxPkg(o, p) || '—'); if (!isCancel(p) && p.type !== 'staff') x.pax++; if (!isCancel(p) && p.type === 'paid') x.paid++; x.net += paxCalc(p).netUSD; });
  let comEst = 0, comAct = 0;
  pl.costs.forEach(({ c, k }) => { const h = c.stayHotel && hs.find(x => x.id === c.stayHotel); const key = c.pkg || (h && h.pkg);
    if (key) { const x = P(key); x.dEst += k.estUSD; x.dAct += k.actUSD; } else { comEst += k.estUSD; comAct += k.actUSD; } });
  const list = Object.values(pk), al = o.alloc || { m: 'pax' };
  const w = x => al.m === 'equal' ? 1 : al.m === 'paid' ? x.paid : al.m === 'manual' ? num((al.pct || {})[x.pkg]) : x.pax;
  const W = sum(list, w);
  list.forEach(x => { const s = W ? w(x) / W : 0; x.share = s; x.cEst = comEst * s; x.cAct = comAct * s; x.est = x.dEst + x.cEst; x.act = x.dAct + x.cAct; x.estProfit = x.net - x.est; x.profit = x.net - x.act; });
  return { list, comEst, comAct, al, W, pl };
}
function pkgCard(o) {
  const r = pkgProfit(o); if (r.list.length < 2 && !r.list.some(x => x.dEst || x.dAct)) return '';
  const mL = { pax: 'yolcu sayısına göre', paid: 'ücretli yolcu sayısına göre', equal: 'eşit', manual: 'elle girilen oranlarla' }[r.al.m];
  const hasAct = r.pl.act > 0;
  return `<div class="card" id="pkgCard"><div class="row sp"><h3 style="margin:0">Paket bazlı kârlılık</h3><button class="btn sm ghost" data-act="allocEdit">Ortak gider dağıtımı</button></div>
   <p class="hint">Otel maliyetleri otelin paketine doğrudan bağlanır. Ortak giderler (${usd(r.comEst)} tahmini${hasAct ? `, ${usd(r.comAct)} gerçekleşen` : ''}) <b>${mL}</b> dağıtıldı${r.al.ok ? ` (onay: ${fdate(r.al.ok)})` : ' – yöntem henüz onaylanmadı'}. Paketlerin toplamı organizasyon toplamına eşittir; ortak gider iki kez sayılmaz.</p>
   ${tbl([{ h: 'Paket', f: x => `<b>${esc(x.pkg)}</b>` }, { h: 'Yolcu', n: 1, f: x => x.pax }, { h: 'Ücretli', n: 1, f: x => x.paid }, { h: 'Net satış', n: 1, f: x => usd(x.net) },
     { h: 'Doğrudan maliyet', n: 1, f: x => usd(hasAct ? x.dAct : x.dEst) }, { h: 'Ortak gider payı', n: 1, f: x => `${usd(hasAct ? x.cAct : x.cEst)} <span class="hint">%${fmt(x.share * 100, 1)}</span>` },
     { h: 'Tahmini kâr', n: 1, f: x => `<span class="${cls(x.estProfit)}">${usd(x.estProfit)}</span>` }, { h: 'Gerçekleşen kâr', n: 1, f: x => hasAct ? `<span class="${cls(x.profit)}">${usd(x.profit)}</span>${r.pl.provisional ? ' <span class="hint">kesin değil</span>' : ''}` : '<span class="hint">Henüz gerçekleşmedi</span>' },
     { h: 'Ücretli başı kâr', n: 1, f: x => usd(div(hasAct ? x.profit : x.estProfit, x.paid)) }], r.list,
     ['Toplam', sum(r.list, x => x.pax), sum(r.list, x => x.paid), usd(sum(r.list, x => x.net)), usd(sum(r.list, x => hasAct ? x.dAct : x.dEst)), usd(sum(r.list, x => hasAct ? x.cAct : x.cEst)), usd(sum(r.list, x => x.estProfit)), hasAct ? usd(sum(r.list, x => x.profit)) : '—', ''])}</div>`;
}
ACT.allocEdit = () => {
  const o = byId('orgs', ST.orgId), r = pkgProfit(o), al = o.alloc || { m: 'pax', pct: {} };
  openModal('Ortak gider dağıtımı', `<div class="fg"><label class="fld"><span>Yöntem</span><select id="alM">${optsHtml([['pax', 'Yolcu sayısına göre'], ['paid', 'Ücretli yolcu sayısına göre'], ['equal', 'Eşit'], ['manual', 'Elle oran (%)']], al.m)}</select></label></div>
    <table class="t"><thead><tr><th>Paket</th><th class="n">Yolcu</th><th class="n">Elle oran %</th></tr></thead><tbody>${r.list.map(x => `<tr><td>${esc(x.pkg)}</td><td class="n">${x.pax}</td><td><input type="number" min="0" step="any" data-al="${esc(x.pkg)}" value="${(al.pct || {})[x.pkg] ?? ''}" style="width:80px"></td></tr>`).join('')}</tbody></table>
    <p class="hint">Elle oranların toplamı 100 olmalıdır.</p>`,
  [{ t: 'Onayla', fn: m => { const mm = $('#alM', m).value, pct = {}; $$('[data-al]', m).forEach(i => { if (i.value !== '') pct[i.dataset.al] = num(i.value); });
    if (mm === 'manual' && Math.abs(Object.values(pct).reduce((a, b) => a + b, 0) - 100) > 0.01) { toast('Elle oranların toplamı 100 olmalı.', true); return; }
    o.alloc = { m: mm, pct, ok: today() }; save(); closeModal(m); render(); toast('Dağıtım yöntemi onaylandı.'); } }]);
};

/* ---------- 12. Excel yolcu aktarımı: otel/oda/paket sütunları, oda tipi normalizasyonu ---------- */
const ROOM_ALIAS = { 1: 'Tek kişilik', single: 'Tek kişilik', sgl: 'Tek kişilik', sng: 'Tek kişilik', tek: 'Tek kişilik', tekkisilik: 'Tek kişilik', '1kisilik': 'Tek kişilik',
  2: 'İki kişilik', double: 'İki kişilik', dbl: 'İki kişilik', twin: 'İki kişilik', iki: 'İki kişilik', ikikisilik: 'İki kişilik', '2kisilik': 'İki kişilik',
  3: 'Üç kişilik', triple: 'Üç kişilik', trp: 'Üç kişilik', tpl: 'Üç kişilik', uc: 'Üç kişilik', uckisilik: 'Üç kişilik', '3kisilik': 'Üç kişilik',
  4: 'Dört kişilik', quad: 'Dört kişilik', qua: 'Dört kişilik', quadruple: 'Dört kişilik', dort: 'Dört kişilik', dortkisilik: 'Dört kişilik', '4kisilik': 'Dört kişilik',
  5: 'Beş kişilik', quint: 'Beş kişilik', quintuple: 'Beş kişilik', bes: 'Beş kişilik', beskisilik: 'Beş kişilik', '5kisilik': 'Beş kişilik' };
const normRoom = v => { const f = fold(v).replace(/oda$/, ''); return f ? ROOM_ALIAS[f] || ROOM_TYPES.find(x => fold(x) === f) || null : ''; };
const PKG_ALIAS = v => { const f = fold(v); if (!f) return ''; return ORG_CATS.find(c => fold(c) === f) || ({ ekonomi: 'Ekonomik', ekonomik: 'Ekonomik', yurume: 'Yürüme mesafeli', yurumemesafeli: 'Yürüme mesafeli', '5yildiz': '5 yıldızlı', '5yildizli': '5 yıldızlı', besyildiz: '5 yıldızlı', besyildizli: '5 yıldızlı', deluxe: 'Deluxe / VIP', vip: 'Deluxe / VIP', deluxevip: 'Deluxe / VIP', lux: 'Deluxe / VIP', luks: 'Deluxe / VIP' })[f] || null; };
(function () {
  const KON_COLS = ['Mekke Oteli', 'Mekke Oda No', 'Mekke Oda Tipi', 'Mekke Giriş Tarihi', 'Mekke Çıkış Tarihi', 'Medine Oteli', 'Medine Oda No', 'Medine Oda Tipi', 'Medine Giriş Tarihi', 'Medine Çıkış Tarihi', 'Paket Kategorisi'];
  Object.assign(SYN, {
    'Mekke Oteli': ['mekkeoteli', 'mekkeotel', 'mekke', 'mkotel', 'mekkehotel'], 'Mekke Oda No': ['mekkeodano', 'mekkeoda', 'mkodano', 'mekkeodanumarasi'], 'Mekke Oda Tipi': ['mekkeodatipi', 'mkodatipi'],
    'Mekke Giriş Tarihi': ['mekkegiris', 'mekkegiristarihi', 'mkgiris'], 'Mekke Çıkış Tarihi': ['mekkecikis', 'mekkecikistarihi', 'mkcikis'],
    'Medine Oteli': ['medineoteli', 'medineotel', 'medine', 'mdotel', 'medinehotel'], 'Medine Oda No': ['medineodano', 'medineoda', 'mdodano', 'medineodanumarasi'], 'Medine Oda Tipi': ['medineodatipi', 'mdodatipi'],
    'Medine Giriş Tarihi': ['medinegiris', 'medinegiristarihi', 'mdgiris'], 'Medine Çıkış Tarihi': ['medinecikis', 'medinecikistarihi', 'mdcikis'],
    'Paket Kategorisi': ['paketkategorisi', 'paket', 'pakettipi', 'kategori', 'paketturu'] });
  const d = XL.defs.pax, asilParse = d.parse, asilRows = d.rows;
  d.headers = [...d.headers, ...KON_COLS];
  d.example = [...d.example, 'KUDİ TOWER', '101', 'DBL', '', '', 'SAJA TAIBA', '711', 'DBL', '', '', 'Ekonomik'];
  if (d.example2) d.example2 = [...d.example2, 'KUDİ TOWER', '101', 'DBL', '', '', 'SAJA TAIBA', '711', 'DBL', '', '', 'Ekonomik'];
  d.help = [...d.help, ['Oda tipi yazımı', 'Single / SGL / 1 / tek kişilik, Double / DBL / Twin, Triple / TRP, Quad, Quint kabul edilir'], ['Mekke / Medine sütunları', 'Otel adı, oda no, oda tipi, giriş-çıkış tarihi. Tarih boşsa organizasyon tarihleri kullanılır. Eski dosyalar bu sütunlar olmadan da aktarılır.'], ['Paket Kategorisi', ORG_CATS.join(', ')]];
  d.rows = () => asilRows().map((r, i) => { const p = DB.passengers.filter(p => !ST.orgId || p.orgId === ST.orgId)[i]; const o = p && byId('orgs', p.orgId); if (!o) return [...r, ...KON_COLS.map(() => '')];
    const st = city => { const s = paxStays(o, p).find(s => (hotelById(o, s.h) || {}).city === city); const h = s && hotelById(o, s.h); return h ? [h.name, s.no || '', s.t || '', fdate(h.checkIn), fdate(h.checkOut)] : ['', '', '', '', '']; };
    return [...r, ...st('Mekke'), ...st('Medine'), paxPkg(o, p)]; });
  d.parse = function (g, ctx) {
    const e2 = [], w2 = [];
    const ham = g('Oda Tipi'), nr = ham === '' ? '' : normRoom(ham);
    const g2 = k => k === 'Oda Tipi' && nr ? nr : g(k);
    const r = asilParse.call(this, g2, ctx);
    const org = r.rec && r.rec.orgId && byId('orgs', r.rec.orgId);
    const stays = [];
    KON_CITIES.forEach(city => {
      const name = cellStr(g(city + ' Oteli')), no = cellStr(g(city + ' Oda No')), tRaw = g(city + ' Oda Tipi');
      const t = tRaw === '' ? '' : normRoom(tRaw); if (t === null) e2.push(`Belirsiz ${city} oda tipi: "${tRaw}" (düzeltin)`);
      const inRaw = g(city + ' Giriş Tarihi'), outRaw = g(city + ' Çıkış Tarihi');
      const ci = inRaw === '' ? '' : parseDate(inRaw, true), co = outRaw === '' ? '' : parseDate(outRaw, true);
      if (ci === null) e2.push(`Hatalı ${city} giriş tarihi: "${inRaw}"`); if (co === null) e2.push(`Hatalı ${city} çıkış tarihi: "${outRaw}"`);
      if (ci && co && co <= ci) e2.push(`${city} çıkış tarihi girişten önce`);
      if (name || no || t) stays.push({ city, name, no, t: t || r.rec?.room || '', ci, co });
    });
    const pkRaw = g('Paket Kategorisi'), pkg = PKG_ALIAS(pkRaw); if (pkg === null) e2.push(`Belirsiz paket kategorisi: "${pkRaw}" (${ORG_CATS.join(', ')})`);
    if (r.rec && nr && fold(ham) !== fold(nr)) w2.push(`Oda tipi "${ham}" → ${nr}`);
    r.e = [...(r.e || []), ...e2]; if (w2.length) r.warn = [r.warn, ...w2].filter(Boolean).join('; ');
    if (r.rec && pkg) r.rec.pkg = pkg;
    if (stays.length && org) {
      const kon = p => { materializeHotels(org);
        stays.forEach(s => {
          const hs = orgHotels(org).filter(h => h.city === s.city);
          let h = s.name ? hs.find(h => fold(h.name) === fold(s.name) && (!s.ci || h.checkIn === s.ci)) || (s.ci ? null : hs.find(h => fold(h.name) === fold(s.name))) : (hs.length === 1 ? hs[0] : null);
          if (!h && s.name) { const ref = hs[0] || {}; h = { id: uid(), city: s.city, name: s.name, pkg: pkg || org.category || '', checkIn: s.ci || ref.checkIn || org.dep || '', checkOut: s.co || ref.checkOut || '', cur: 'SAR', rate: rate('SAR') }; org.hotels.push(h); }
          if (h) assignStay(org, p, h, s.no || (paxStays(org, p).find(x => x.h === h.id) || {}).no || '', s.t);
        });
        syncOrgSummary(org); };
      const a = r.apply, u = r.update;
      r.apply = () => { const n = DB.passengers.length; a(); const p = DB.passengers[DB.passengers.length - 1]; if (DB.passengers.length > n && p) kon(p); };
      if (u) r.update = () => { u(); if (r.match) kon(r.match); };
      r.label += ` · ${stays.map(s => (s.city === 'Mekke' ? 'MK ' : 'MD ') + (s.name || '') + (s.no ? ' / ' + s.no : '')).join(' · ')}`;
    }
    return r;
  };
})();

/* ---------- 13. Otel ve paket raporları (Excel) ---------- */
function konReports(o) {
  const hs = orgHotels(o), ps = DB.passengers.filter(p => p.orgId === o.id && !isCancel(p));
  const cityList = city => ({ h: ['Otel', 'Giriş', 'Çıkış', 'Oda no', 'Oda tipi', 'Yolcu no', 'Ad soyad', 'Tür', 'Yaş', 'Aile / grup', 'Paket', 'Telefon'],
    r: hs.filter(h => h.city === city).flatMap(h => hotelRooms(o, h).guests.sort((a, b) => (a.no || 'zz').localeCompare(b.no || 'zz', 'tr', { numeric: true })).map(g => [h.name, fdate(h.checkIn), fdate(h.checkOut), g.no, g.t, g.p.no || '', g.p.name, lab(PAX_TYPES, g.p.type), lab(AGE, g.p.age || 'adult'), g.p.group || '', paxPkg(o, g.p), g.p.phone || ''])) });
  const pk = pkgProfit(o), costs = DB.costs.filter(c => c.orgId === o.id);
  return {
    mk: { t: 'Mekke otel bazlı yolcu listesi', ...cityList('Mekke') }, md: { t: 'Medine otel bazlı yolcu listesi', ...cityList('Medine') },
    room: { t: 'Otel bazlı rooming list', h: ['Şehir', 'Otel', 'Oda no', 'Oda tipi', 'Kişi', 'Misafirler'], r: hs.flatMap(h => Object.values(hotelRooms(o, h).rooms).sort((a, b) => a.no.localeCompare(b.no, 'tr', { numeric: true })).map(r => [h.city, h.name, r.no, r.t, r.g.length, r.g.map(g => g.p.name).join(', ')])) },
    dist: { t: 'Oda dağılım raporu', h: ['Şehir', 'Otel', 'Paket', 'Gece', 'Yolcu', 'Ücretli', 'Ücretsiz', 'Personel', 'Tek', 'İki', 'Üç', 'Dört', 'Beş', 'Toplam oda', 'Oda no eksik yolcu'], r: hs.map(h => { const r = hotelRooms(o, h); return [h.city, h.name, h.pkg || '', r.nights, r.cnt.total, r.cnt.paid, r.cnt.free, r.cnt.staff, ...CAP_KEYS.map(k => r.byType[k]), r.used, r.noRoom.length]; }) },
    buy: { t: 'Satın alınan ve kullanılan oda raporu', h: ['Şehir', 'Otel', 'Oda tipi', 'Satın alınan', 'Kullanılan', 'Boş', 'Satın alma kesin'], r: hs.flatMap(h => { const r = hotelRooms(o, h); return [...CAP_KEYS, 'x'].map(k => [h.city, h.name, capLabel(k), h.bought ? num(h.bought[k]) : 0, k === 'x' ? 0 : r.byType[k] || 0, Math.max(0, (h.bought ? num(h.bought[k]) : 0) - (k === 'x' ? 0 : r.byType[k] || 0)), h.locked ? 'Evet' : 'Hayır']).filter(x => x[3] || x[4]); }) },
    hcost: { t: 'Otel maliyet raporu', h: ['Şehir', 'Otel', 'Kalem', 'Giriş', 'Çıkış', 'Gece', 'Oda', 'Tahmini gecelik', 'Gerçek gecelik', 'Döviz', 'Kur', 'Tahmini toplam', 'Gerçek toplam', 'Tahmini USD', 'Gerçek USD', 'Kesin'], r: costs.filter(c => c.cat === 'C' || c.cat === 'D').map(c => { const k = costCalc(c); return [c.cat === 'C' ? 'Mekke' : 'Medine', c.hotel || '', c.name, fdate(c.checkIn), fdate(c.checkOut), k.days || num(c.days), num(c.qty), num(c.est), num(c.unit), k.cur, k.r, k.est, k.act, k.estUSD, k.actUSD, c.locked ? 'Evet' : '']; }) },
    hdebt: { t: 'Otel firma borç raporu', h: ['Şehir', 'Otel', 'Kalem', 'Firma', 'Gerçek toplam', 'Ödenen', 'Kalan borç', 'Döviz', 'Kalan USD'], r: costs.filter(c => c.cat === 'C' || c.cat === 'D').map(c => { const k = costCalc(c); return [c.cat === 'C' ? 'Mekke' : 'Medine', c.hotel || '', c.name, c.vendorId ? vendorName(c.vendorId) : '', k.act, k.paidCur, k.rem, k.cur, k.remUSD]; }) },
    psales: { t: 'Paket bazlı satış raporu', h: ['Paket', 'Yolcu', 'Ücretli', 'Net satış (USD)', 'Tahsilat (USD)', 'Kalan alacak (USD)'], r: pk.list.map(x => { const pp = ps.filter(p => (paxPkg(o, p) || '—') === x.pkg).map(paxCalc); return [x.pkg, x.pax, x.paid, x.net, sum(pp, k => k.collUSD), sum(pp, k => k.balUSD)]; }) },
    pprofit: { t: 'Paket bazlı kârlılık raporu', h: ['Paket', 'Yolcu', 'Ücretli', 'Net satış', 'Doğrudan tahmini', 'Ortak tahmini payı', 'Tahmini kâr', 'Doğrudan gerçekleşen', 'Ortak gerçekleşen payı', 'Gerçekleşen kâr'], r: pk.list.map(x => [x.pkg, x.pax, x.paid, x.net, x.dEst, x.cEst, x.estProfit, x.dAct, x.cAct, x.profit]) },
    alloc: { t: 'Ortak gider dağıtım raporu', h: ['Paket', 'Dağıtım yöntemi', 'Ağırlık', 'Pay %', 'Ortak tahmini', 'Ortak gerçekleşen'], r: pk.list.map(x => [x.pkg, ({ pax: 'Yolcu sayısı', paid: 'Ücretli yolcu', equal: 'Eşit', manual: 'Elle oran' })[pk.al.m], pk.al.m === 'equal' ? 1 : pk.al.m === 'paid' ? x.paid : pk.al.m === 'manual' ? num((pk.al.pct || {})[x.pkg]) : x.pax, x.share * 100, x.cEst, x.cAct]) },
    miss: { t: 'Eksik konaklama bilgileri raporu', h: ['Yolcu no', 'Ad soyad', 'Sorun'], r: [...ps.flatMap(p => { const st = paxStays(o, p); const out = [];
      KON_CITIES.forEach(city => { if (!hs.some(h => h.city === city)) return; const s = st.find(s => (hotelById(o, s.h) || {}).city === city); if (!s) out.push([p.no || '', p.name, city + ' oteli atanmamış']); else if (!String(s.no || '').trim()) out.push([p.no || '', p.name, city + ' oda numarası yok']); });
      return out; }), ...hs.flatMap(h => hotelRooms(o, h).issues.filter(x => x.k !== 'odano').map(x => ['', '', x.msg]))] }
  };
}
ACT.konRep = () => {
  const o = byId('orgs', ST.orgId), R = konReports(o);
  openModal('Konaklama ve paket raporları', `<p class="hint">Her rapor Excel dosyası olarak iner.</p><div class="row" style="flex-wrap:wrap;gap:8px">${Object.entries(R).map(([k, v]) => `<button class="btn ghost" data-act="konRepDl" data-id="${k}">${esc(v.t)} (${v.r.length})</button>`).join('')}</div>`, []);
};
ACT.konRepDl = k => { const o = byId('orgs', ST.orgId), v = konReports(o)[k]; exportExcel(`${o.code}-${fold(v.t).slice(0, 30)}`, v.h, v.r); };

/* ---------- 14. Tablet: maliyet tablosunda gider adı sabit, otel / oda tipi filtresi ---------- */
(function () {
  const st = document.createElement('style');
  st.textContent = `#costT thead th:first-child,#costT tr[data-row] td:first-child{position:sticky;left:0;z-index:2;background:var(--card,#fff);box-shadow:1px 0 0 var(--line,#e2e7f0)}
  #costT tr[data-row] td:first-child{min-width:180px;max-width:260px}
  @media (max-width:1100px){#costT input,#costT select{min-height:38px;font-size:15px}.mdl .t input[type=checkbox]{width:20px;height:20px}}`;
  document.head.appendChild(st);
  const asilOrg = V.org;
  V.org = () => { const h = asilOrg(); const o = byId('orgs', ST.orgId); if (!o) return h;
    const i = h.indexOf('<div class="card"><h3>Maliyet kategorileri (USD)</h3>');
    const ek = priceCard(o) + pkgCard(o);
    return (i < 0 ? h + ek : h.slice(0, i) + ek + h.slice(i)).replace('<button class="btn sm red" data-act="konCosts">', '<button class="btn sm ghost" data-act="konRep">Raporlar (Excel)</button><button class="btn sm red" data-act="konCosts">'); };
  const asilCosts = V.costs;
  V.costs = () => { const h = asilCosts(); if (!ST.orgId) return h; const o = byId('orgs', ST.orgId);
    const hn = [...new Set(DB.costs.filter(c => c.orgId === o.id && c.hotel).map(c => c.hotel))];
    const f = `<label class="fld"><span>Otel</span><select id="cfH"><option value="">Tümü</option>${hn.map(n => `<option>${esc(n)}</option>`).join('')}</select></label><label class="fld"><span>Oda tipi</span><select id="cfT"><option value="">Tümü</option>${[...ROOM_TYPES, 'İlave yatak'].map(n => `<option>${esc(n)}</option>`).join('')}</select></label>`;
    return h.replace('<div class="kpis" id="costSum"></div>', `<div class="toolbar" id="costFiltre">${f}<span class="hint" id="cfSay"></span></div><div class="kpis" id="costSum"></div>`); };
  const asilAfter = V.costs_after;
  V.costs_after = () => { if (asilAfter) asilAfter();
    const fH = $('#cfH'), fT = $('#cfT'); if (!fH) return;
    const run = () => { const h = fH.value, t = fT.value; let n = 0;
      $$('#costT tr[data-row]').forEach(tr => { const c = byId('costs', tr.dataset.row); const ok = (!h || (c && c.hotel === h)) && (!t || (c && c.cap && capLabel(c.cap) === t)); tr.style.display = ok ? '' : 'none'; if (ok) n++; });
      $$('#costT tr.cat').forEach(tr => { let x = tr.nextElementSibling, any = false; while (x && !x.classList.contains('cat')) { if (x.style.display !== 'none') any = true; x = x.nextElementSibling; } tr.style.display = any || (!h && !t) ? '' : 'none'; });
      $('#cfSay').textContent = h || t ? `${n} satır gösteriliyor` : ''; ST.cfH = h; ST.cfT = t; };
    fH.value = ST.cfH || ''; fT.value = ST.cfT || ''; fH.onchange = run; fT.onchange = run; run(); };
})();
