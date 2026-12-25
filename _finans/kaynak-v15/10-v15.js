'use strict';
/* =========================================================
   KATMAN 10 – UMRE FİNANS V1.5: ÇOKLU OTEL, KONAKLAMA VE ODA YÖNETİMİ, OTOMATİK OTEL MALİYETİ
   Veri (geriye dönük uyumlu; eski kayıtlar değişmeden çalışır):
     org.hotels   = [{id, city, name, pkg, checkIn, checkOut, vendorId, cur, rate, bought:{1..5,x}, locked}]
                    Yoksa org.mkHotel/mdHotel + gece sayılarından türetilir (id: <org>-mk / <org>-md).
     pax.kon      = [{h: otelId, no: odaNo, t: odaTipi}]   Yoksa: şehirde tek otel varsa yolcu oradadır,
                    oda no/tipi eski p.roomNo / p.room alanlarından gelir.
     pax.pkg      = paket kategorisi (yoksa Mekke otelinin paketi, o da yoksa organizasyon kategorisi)
     cost.stayKey = "<otelId>|<odaTipi>|<dönem başı>"  (oda dağılımından oluşturulan otel satırı)
   ========================================================= */
const KON_CITIES = ['Mekke', 'Medine'];
const CAP_KEYS = ['1', '2', '3', '4', '5'];
const capLabel = k => k === 'x' ? 'İlave yatak' : ROOM_TYPES[num(k) - 1];
const typeCap = t => { const i = ROOM_TYPES.indexOf(t); return i >= 0 ? String(i + 1) : ''; };

/* ---------- Oteller ---------- */
function orgHotels(o) {
  if (Array.isArray(o.hotels) && o.hotels.length) return o.hotels;
  const out = [];
  const mkIn = o.dep || '', mkOut = mkIn && num(o.mkN) ? addDays(mkIn, num(o.mkN)) : '';
  if (o.mkHotel) out.push({ id: o.id + '-mk', city: 'Mekke', name: o.mkHotel, pkg: o.category || '', checkIn: mkIn, checkOut: mkOut, legacy: true });
  if (o.mdHotel) { const a = mkOut || o.dep || ''; out.push({ id: o.id + '-md', city: 'Medine', name: o.mdHotel, pkg: o.category || '', checkIn: a, checkOut: a && num(o.mdN) ? addDays(a, num(o.mdN)) : '', legacy: true }); }
  return out;
}
// Türetilmiş otelleri kalıcı hâle getirir (ilk düzenlemede). Kimlikler aynı kalır.
function materializeHotels(o) {
  if (!Array.isArray(o.hotels) || !o.hotels.length) o.hotels = orgHotels(o).map(h => { const { legacy, ...r } = h; return r; });
  return o.hotels;
}
const hotelNights = h => h.checkIn && h.checkOut ? Math.max(0, daysBetween(h.checkIn, h.checkOut)) : 0;
const hotelById = (o, id) => orgHotels(o).find(h => h.id === id);
const overlap = (a, b) => a.checkIn && a.checkOut && b.checkIn && b.checkOut ? a.checkIn < b.checkOut && b.checkIn < a.checkOut : true;
// Organizasyon özeti (eski alanlar) otellerden güncellenir: ilk otel adı + şehirdeki toplam gece
function syncOrgSummary(o) {
  const hs = orgHotels(o);
  KON_CITIES.forEach(city => {
    const l = hs.filter(h => h.city === city).sort((a, b) => (a.checkIn || '').localeCompare(b.checkIn || ''));
    const key = city === 'Mekke' ? 'mk' : 'md';
    o[key + 'Hotel'] = l.map(h => h.name).filter((v, i, a) => a.indexOf(v) === i).join(' + ');
    const nights = l.length ? Math.max(0, daysBetween(l[0].checkIn || o.dep, l.reduce((m, h) => h.checkOut > m ? h.checkOut : m, l[0].checkOut || ''))) : 0;
    o[key + 'N'] = nights || 0;
  });
}

/* ---------- Yolcu konaklamaları ---------- */
// p.kon yoksa: her şehirde tek otel varsa yolcu oradadır (oda no / tip eski alanlardan)
function paxStays(o, p) {
  const hs = orgHotels(o);
  const explicit = Array.isArray(p.kon) ? p.kon.filter(s => hs.some(h => h.id === s.h)) : [];
  const out = explicit.map(s => ({ h: s.h, no: s.no ?? '', t: s.t || p.room || '' }));
  KON_CITIES.forEach(city => {
    const inCity = hs.filter(h => h.city === city);
    if (inCity.length === 1 && !out.some(s => (hotelById(o, s.h) || {}).city === city) && !(Array.isArray(p.kon) && p.kon.some(s => s.city === city && s.none)))
      out.push({ h: inCity[0].id, no: p.roomNo || '', t: p.room || '', implicit: true });
  });
  return out;
}
function materializeStays(o, p) {
  if (!Array.isArray(p.kon)) p.kon = paxStays(o, p).map(({ h, no, t }) => ({ h, no, t }));
  return p.kon;
}
// Yolcuyu otele atar: aynı şehirde tarihleri çakışan önceki konaklama kaldırılır
function assignStay(o, p, h, no, t) {
  const kon = materializeStays(o, p);
  p.kon = kon.filter(s => { const x = hotelById(o, s.h); return !x || x.city !== h.city || !overlap(x, h) || x.id === h.id; }).filter(s => s.h !== h.id);
  p.kon.push({ h: h.id, no: no ?? '', t: t || p.room || 'İki kişilik' });
}
const paxPkg = (o, p) => {
  if (p.pkg) return p.pkg;
  const mk = paxStays(o, p).map(s => hotelById(o, s.h)).find(h => h && h.city === 'Mekke');
  return (mk && mk.pkg) || o.category || '';
};

/* ---------- Oda dağılımı (gerçek oda atamalarından; yolcu sayısı bölünerek tahmin edilmez) ---------- */
function hotelRooms(o, h) {
  const ps = DB.passengers.filter(p => p.orgId === o.id && !isCancel(p));
  const guests = [], noRoom = [];
  ps.forEach(p => paxStays(o, p).filter(s => s.h === h.id).forEach(s => { const g = { p, no: String(s.no || '').trim(), t: s.t || p.room || '' }; guests.push(g); if (!g.no) noRoom.push(g); }));
  const rooms = {};
  guests.filter(g => g.no).forEach(g => { (rooms[g.no] = rooms[g.no] || { no: g.no, g: [] }).g.push(g); });
  const byType = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, issues = [];
  Object.values(rooms).forEach(r => {
    const types = {}; r.g.forEach(g => { types[g.t] = (types[g.t] || 0) + 1; });
    const ts = Object.keys(types).filter(Boolean);
    const main = ts.sort((a, b) => types[b] - types[a])[0] || '';
    r.t = main; r.cap = typeCap(main);
    if (ts.length > 1) issues.push({ k: 'tip', msg: `${h.name} · oda ${r.no}: farklı oda tipleri (${ts.join(', ')})` });
    if (r.cap && r.g.length > num(r.cap)) issues.push({ k: 'kapasite', msg: `${h.name} · oda ${r.no}: ${r.g.length} kişi, ${main} (kapasite ${r.cap})` });
    if (r.cap) byType[r.cap]++;
    else issues.push({ k: 'tip', msg: `${h.name} · oda ${r.no}: oda tipi belli değil` });
  });
  if (noRoom.length) issues.push({ k: 'odano', msg: `${h.name}: ${noRoom.length} yolcunun oda numarası yok (${noRoom.slice(0, 5).map(g => g.p.name).join(', ')}${noRoom.length > 5 ? '…' : ''}). Bu yolcular oda sayısına katılmadı.` });
  const cnt = { total: 0, paid: 0, free: 0, staff: 0 };
  guests.forEach(g => { cnt[g.p.type === 'paid' ? 'paid' : g.p.type === 'free' ? 'free' : 'staff']++; if (g.p.type !== 'staff') cnt.total++; });
  const used = Object.values(byType).reduce((a, b) => a + b, 0);
  const bought = h.bought ? CAP_KEYS.reduce((a, k) => a + num(h.bought[k]), 0) : 0;
  return { guests, rooms, byType, used, bought, extraBed: h.bought ? num(h.bought.x) : 0, noRoom, issues, cnt, nights: hotelNights(h) };
}
// Organizasyon geneli kontroller: atanmamış yolcu, tarih çakışması
function konIssues(o) {
  const hs = orgHotels(o), out = [];
  const ps = DB.passengers.filter(p => p.orgId === o.id && !isCancel(p));
  KON_CITIES.forEach(city => {
    const inCity = hs.filter(h => h.city === city);
    if (!inCity.length) return;
    const un = ps.filter(p => !paxStays(o, p).some(s => (hotelById(o, s.h) || {}).city === city));
    if (un.length) out.push({ k: 'atama', msg: `${city}: ${un.length} yolcu hiçbir otele atanmamış (${un.slice(0, 5).map(p => p.name).join(', ')}${un.length > 5 ? '…' : ''})` });
  });
  ps.forEach(p => {
    const st = paxStays(o, p).map(s => hotelById(o, s.h)).filter(Boolean);
    for (let i = 0; i < st.length; i++) for (let j = i + 1; j < st.length; j++)
      if (st[i].city === st[j].city && overlap(st[i], st[j])) out.push({ k: 'tarih', msg: `${p.name}: ${st[i].name} ile ${st[j].name} tarihleri çakışıyor` });
  });
  return out;
}

/* ---------- Konaklama ve Oda Yönetimi kartı ---------- */
function konCard(o) {
  const hs = orgHotels(o);
  const all = [...konIssues(o)];
  const cityHtml = city => {
    const l = hs.filter(h => h.city === city);
    const rows = l.map(h => {
      const r = hotelRooms(o, h);
      all.push(...r.issues);
      const est = hotelCostSum(o, h);
      return `<tr><td><b>${esc(h.name)}</b><div class="hint">${esc(h.pkg || '')}${h.vendorId ? ' · ' + esc(vendorName(h.vendorId)) : ''}</div></td>
        <td>${fdate(h.checkIn)} – ${fdate(h.checkOut)}</td><td class="n">${r.nights}</td>
        <td class="n">${r.cnt.total}</td><td class="n">${r.cnt.paid}</td><td class="n">${r.cnt.free}</td><td class="n">${r.cnt.staff}</td>
        ${CAP_KEYS.map(k => `<td class="n">${r.byType[k] || ''}</td>`).join('')}<td class="n">${r.extraBed || ''}</td>
        <td class="n"><b>${r.used}</b></td><td class="n">${r.bought || '—'}</td><td class="n">${r.bought ? Math.max(0, r.bought - r.used) : '—'}</td>
        <td class="n">${est.est ? usd(est.est) : '—'}</td><td class="n">${est.act ? usd(est.act) : '<span class="hint">Henüz gerçekleşmedi</span>'}</td>
        <td><button class="btn sm" data-act="konRooms" data-id="${h.id}">Yolcular ve odalar</button> <button class="btn lnk" data-act="konHotelEdit" data-id="${h.id}">Düzenle</button>${l.length > 1 || r.guests.length === 0 ? ` <button class="btn lnk d" data-act="konHotelDel" data-id="${h.id}">Sil</button>` : ''}</td></tr>`;
    }).join('');
    return `<h4 style="margin:14px 0 6px">${city}</h4>${l.length ? `<div class="tw"><table class="t"><thead><tr><th>Otel</th><th>Giriş – çıkış</th><th class="n">Gece</th><th class="n">Yolcu</th><th class="n">Ücretli</th><th class="n">Ücretsiz</th><th class="n">Personel</th><th class="n">Tek</th><th class="n">İki</th><th class="n">Üç</th><th class="n">Dört</th><th class="n">Beş</th><th class="n">İlave yatak</th><th class="n">Kullanılan oda</th><th class="n">Satın alınan</th><th class="n">Boş oda</th><th class="n">Tahmini maliyet</th><th class="n">Gerçekleşen</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="hint">${city} oteli tanımlı değil.</p>`}
      <button class="btn sm ghost" data-act="konHotelNew" data-id="${city}">+ ${city} oteli ekle</button>`;
  };
  const body = KON_CITIES.map(cityHtml).join('');
  const uniq = [...new Map(all.map(x => [x.msg, x])).values()];
  return `<div class="card" id="konCard"><div class="row sp"><h3 style="margin:0">Konaklama ve Oda Yönetimi</h3>
    <div class="row"><button class="btn sm" data-act="konAssign">Yolcuları otele ata</button><button class="btn sm red" data-act="konCosts">Oda dağılımından otel maliyeti oluştur</button></div></div>
    <p class="hint">Oda adetleri yolcuların oda numaralarından hesaplanır (aynı otelde aynı oda numarası = 1 oda). Farklı otellerdeki aynı numaralar karışmaz. Ücretsiz yolcu ve personel odaya dahildir.</p>
    ${uniq.length ? `<div class="alert w" id="konUyari"><b>Kontrol edilmesi gerekenler (${uniq.length}):</b><ul style="margin:6px 0 0 18px">${uniq.slice(0, 15).map(x => `<li>${esc(x.msg)}</li>`).join('')}${uniq.length > 15 ? `<li>… ve ${uniq.length - 15} uyarı daha</li>` : ''}</ul></div>` : '<div class="alert" style="background:#eaf6ee" id="konUyari">Oda dağılımında sorun yok.</div>'}
    ${body}</div>`;
}
function hotelCostSum(o, h) {
  const ls = DB.costs.filter(c => c.orgId === o.id && (c.stayHotel === h.id || (!c.stayHotel && c.calc === 'otel' && c.hotel && fold(c.hotel) === fold(h.name) && c.cat === (h.city === 'Mekke' ? 'C' : 'D')))).map(costCalc);
  return { est: sum(ls, k => k.estUSD), act: sum(ls, k => k.actUSD) };
}

/* ---------- Otel ekle / düzenle / sil ---------- */
const konHotelFields = () => [
  { k: 'city', label: 'Şehir', type: 'select', options: KON_CITIES }, { k: 'name', label: 'Otel adı', req: 1, hint: 'Fiyat bankasındaki adla aynı yazılırsa fiyat otomatik bulunur' },
  { k: 'pkg', label: 'Paket kategorisi', type: 'select', options: ORG_CATS }, { k: 'vendorId', label: 'Tedarikçi firma', type: 'select', options: () => vendorOpts('—') },
  { k: 'checkIn', label: 'Giriş tarihi', type: 'date', req: 1 }, { k: 'checkOut', label: 'Çıkış tarihi', type: 'date', req: 1 }, { k: 'nights', label: 'Gece (otomatik)', type: 'number', ro: 1 },
  { k: 'cur', label: 'Para birimi', type: 'select', options: CUR }, { k: 'rate', label: 'İşlem kuru (1 USD =)', type: 'number', rate: 1 },
  { k: 'b1', label: 'Satın alınan tek kişilik oda', type: 'number', step: 1 }, { k: 'b2', label: 'Satın alınan iki kişilik oda', type: 'number', step: 1 }, { k: 'b3', label: 'Satın alınan üç kişilik oda', type: 'number', step: 1 },
  { k: 'b4', label: 'Satın alınan dört kişilik oda', type: 'number', step: 1 }, { k: 'b5', label: 'Satın alınan beş kişilik oda', type: 'number', step: 1 }, { k: 'bx', label: 'Satın alınan ilave yatak', type: 'number', step: 1 },
  { k: 'locked', label: 'Satın alma kesinleşti (maliyette sözleşmedeki oda adedi kullanılır)', type: 'checkbox', wide: 1 }];
function konHotelForm(o, h) {
  const isNew = !h.id;
  const data = { ...h, nights: hotelNights(h), b1: h.bought?.[1] || '', b2: h.bought?.[2] || '', b3: h.bought?.[3] || '', b4: h.bought?.[4] || '', b5: h.bought?.[5] || '', bx: h.bought?.x || '' };
  const ovl = formModal(isNew ? 'Otel ekle' : 'Otel düzenle', konHotelFields(), data, f => {
    if (daysBetween(f.checkIn, f.checkOut) <= 0) { toast('Çıkış tarihi girişten sonra olmalıdır.', true); return false; }
    const hs = materializeHotels(o);
    const rec = { city: f.city, name: String(f.name).trim(), pkg: f.pkg, vendorId: f.vendorId, checkIn: f.checkIn, checkOut: f.checkOut, cur: f.cur, rate: num(f.rate) || rate(f.cur), locked: !!f.locked,
      bought: { 1: num(f.b1), 2: num(f.b2), 3: num(f.b3), 4: num(f.b4), 5: num(f.b5), x: num(f.bx) } };
    if (isNew) hs.push({ id: uid(), ...rec }); else Object.assign(hs.find(x => x.id === h.id), rec);
    syncOrgSummary(o);
    toast(isNew ? 'Otel eklendi.' : 'Otel güncellendi.');
  }, { wide: 1, onInput: (r, f, k) => { const n = daysBetween(f.checkIn, f.checkOut); setVal(r, 'nights', n > 0 ? n : 0); if (k === 'cur') setVal(r, 'rate', rate(f.cur)); } });
  const dl = document.createElement('datalist'); dl.id = 'konHotelNames'; dl.innerHTML = [...new Set(DB.hotels.map(x => x.name))].map(n => `<option value="${esc(n)}">`).join(''); ovl.appendChild(dl); $('[data-k="name"]', ovl).setAttribute('list', 'konHotelNames');
}
ACT.konHotelNew = city => {
  const o = byId('orgs', ST.orgId); const l = orgHotels(o).filter(h => h.city === city);
  const last = l.sort((a, b) => (b.checkOut || '').localeCompare(a.checkOut || ''))[0];
  konHotelForm(o, { city, pkg: o.category || 'Ekonomik', checkIn: last ? last.checkIn : o.dep || '', checkOut: last ? last.checkOut : '', cur: 'SAR', rate: rate('SAR') });
};
ACT.konHotelEdit = id => { const o = byId('orgs', ST.orgId); konHotelForm(o, hotelById(o, id)); };
ACT.konHotelDel = id => {
  const o = byId('orgs', ST.orgId), h = hotelById(o, id), r = hotelRooms(o, h);
  const lines = DB.costs.filter(c => c.stayHotel === id);
  if (lines.some(c => DB.payments.some(p => p.costId === c.id))) { toast('Bu otelin maliyet satırına ödeme bağlı; önce ödemeyi kaldırın.', true); return; }
  confirmBox(`${h.name} silinsin mi?${r.guests.length ? ` ${r.guests.length} yolcunun bu oteldeki konaklaması kaldırılır.` : ''}${lines.length ? ` ${lines.length} otel maliyet satırı da silinir.` : ''}`, () => {
    materializeHotels(o);
    DB.passengers.filter(p => p.orgId === o.id).forEach(p => { if (paxStays(o, p).some(s => s.h === id)) { materializeStays(o, p); p.kon = p.kon.filter(s => s.h !== id); } });
    o.hotels = o.hotels.filter(x => x.id !== id);
    DB.costs = DB.costs.filter(c => c.stayHotel !== id);
    syncOrgSummary(o); save(); render(); toast('Otel silindi.');
  }, 'Sil');
};

/* ---------- Yolcuları otele ata (toplu) ---------- */
ACT.konAssign = () => {
  const o = byId('orgs', ST.orgId), hs = orgHotels(o);
  if (!hs.length) { toast('Önce otel ekleyin.', true); return; }
  const ps = DB.passengers.filter(p => p.orgId === o.id && !isCancel(p));
  const stayTxt = p => paxStays(o, p).map(s => { const h = hotelById(o, s.h); return h ? `${h.city === 'Mekke' ? 'MK' : 'MD'}: ${esc(h.name)}${s.no ? ' / ' + esc(s.no) : ''}` : ''; }).join('<br>') || '<span class="neg">Atanmamış</span>';
  const groups = [...new Set(ps.map(p => p.group).filter(Boolean))];
  const m = openModal('Yolcuları otele ata', `<div class="fg">
      <label class="fld"><span>Otel</span><select id="kaH">${hs.map(h => `<option value="${h.id}">${h.city} · ${esc(h.name)} (${fdate(h.checkIn)}–${fdate(h.checkOut)})</option>`).join('')}</select></label>
      <label class="fld"><span>Oda tipi (boş = yolcunun mevcut tipi)</span><select id="kaT"><option value="">— değiştirme —</option>${optsHtml(ROOM_TYPES, '')}</select></label>
      <label class="fld"><span>Filtre: aile / grup</span><select id="kaG"><option value="">Tümü</option>${groups.map(g => `<option>${esc(g)}</option>`).join('')}</select></label>
      <label class="fld"><span>Filtre: oda tipi</span><select id="kaF"><option value="">Tümü</option>${optsHtml(ROOM_TYPES, '')}</select></label></div>
    <p class="hint">Aynı şehirde tarihleri çakışan önceki otel kaydı kaldırılır; oda numarası korunur (Yolcular ve odalar ekranından değiştirilebilir). <b id="kaSay">0</b> yolcu seçili.</p>
    <div class="tw" style="max-height:45vh"><table class="t"><thead><tr><th><input type="checkbox" id="kaAll"></th><th>Yolcu</th><th>Oda tipi</th><th>Aile / grup</th><th>Mevcut konaklama</th></tr></thead><tbody>
    ${ps.map(p => `<tr data-g="${esc(p.group || '')}" data-t="${esc(p.room || '')}"><td><input type="checkbox" data-ka="${p.id}"></td><td>${esc(p.name)}</td><td>${esc(p.room || '')}</td><td>${esc(p.group || '')}</td><td>${stayTxt(p)}</td></tr>`).join('')}</tbody></table></div>`,
  [{ t: 'Seçilenleri ata', fn: mm => {
    const h = hotelById(o, $('#kaH', mm).value), t = $('#kaT', mm).value;
    const sec = $$('[data-ka]', mm).filter(c => c.checked).map(c => byId('passengers', c.dataset.ka));
    if (!sec.length) { toast('Yolcu seçmediniz.', true); return; }
    materializeHotels(o);
    sec.forEach(p => { const cur = paxStays(o, p).find(s => { const x = hotelById(o, s.h); return x && x.city === h.city; }); assignStay(o, p, h, cur ? cur.no : p.roomNo, t || (cur && cur.t) || p.room); });
    save(); closeModal(mm); render(); toast(`${sec.length} yolcu ${h.name} oteline atandı.`);
  } }], true);
  const say = () => { $('#kaSay', m).textContent = $$('[data-ka]', m).filter(c => c.checked && c.closest('tr').style.display !== 'none').length; };
  const filt = () => { const g = $('#kaG', m).value, t = $('#kaF', m).value; $$('tbody tr', m).forEach(tr => { tr.style.display = (!g || tr.dataset.g === g) && (!t || tr.dataset.t === t) ? '' : 'none'; }); say(); };
  $('#kaG', m).onchange = filt; $('#kaF', m).onchange = filt;
  $('#kaAll', m).onchange = e => { $$('tbody tr', m).forEach(tr => { if (tr.style.display !== 'none') $('[data-ka]', tr).checked = e.target.checked; }); say(); };
  m.addEventListener('change', e => { if (e.target.dataset.ka) say(); });
};

/* ---------- Otelin yolcuları ve odaları (oda no / tipi düzenleme; Mekke ve Medine bağımsız) ---------- */
ACT.konRooms = id => {
  const o = byId('orgs', ST.orgId), h = hotelById(o, id), r = hotelRooms(o, h);
  const list = r.guests.slice().sort((a, b) => (a.no || 'zzz').localeCompare(b.no || 'zzz', 'tr', { numeric: true }) || a.p.name.localeCompare(b.p.name, 'tr'));
  openModal(`${esc(h.name)} – yolcular ve odalar`, `<p class="hint">${h.city} · ${fdate(h.checkIn)} – ${fdate(h.checkOut)} · ${r.used} oda (${CAP_KEYS.filter(k => r.byType[k]).map(k => r.byType[k] + ' × ' + capLabel(k)).join(', ') || '—'}). Buradaki oda numarası ve tipi yalnız bu otel için geçerlidir.</p>
    ${r.issues.length ? `<div class="alert w">${r.issues.map(x => esc(x.msg)).join('<br>')}</div>` : ''}
    <div class="tw" style="max-height:50vh"><table class="t"><thead><tr><th>Yolcu</th><th>Tür</th><th>Oda no</th><th>Oda tipi</th></tr></thead><tbody>
    ${list.map(g => `<tr><td>${esc(g.p.name)}<div class="hint">${esc(g.p.group || '')}</div></td><td>${lab(PAX_TYPES, g.p.type)}</td><td><input data-rno="${g.p.id}" value="${esc(g.no)}" style="width:90px"></td><td><select data-rt="${g.p.id}">${optsHtml(ROOM_TYPES, g.t)}</select></td></tr>`).join('')}</tbody></table></div>`,
  [{ t: 'Kaydet', fn: mm => {
    materializeHotels(o); let n = 0;
    list.forEach(g => {
      const no = $(`[data-rno="${g.p.id}"]`, mm).value.trim(), t = $(`[data-rt="${g.p.id}"]`, mm).value;
      if (no === g.no && t === g.t) return;
      materializeStays(o, g.p); const s = g.p.kon.find(x => x.h === h.id); if (s) { s.no = no; s.t = t; n++; }
    });
    save(); closeModal(mm); render(); toast(n ? `${n} yolcunun oda bilgisi güncellendi.` : 'Değişiklik yok.');
  } }], true);
};

/* ---------- Oda dağılımından otel maliyeti oluştur (ön izleme + onay; mükerrer oluşturmaz) ---------- */
function bankHotelName(city, name) { const f = fold(name); const h = DB.hotels.find(x => x.city === city && fold(x.name) === f); return h ? h.name : null; }
function konCostPlan(o) {
  const plan = [], warn = [], hs = orgHotels(o);
  hs.forEach(h => {
    const r = hotelRooms(o, h), n = r.nights, cat = h.city === 'Mekke' ? 'C' : 'D';
    if (!n) { warn.push(`${h.name}: giriş/çıkış tarihi eksik`); return; }
    if (r.noRoom.length) warn.push(`${h.name}: ${r.noRoom.length} yolcunun oda numarası yok; kesin oda sayısı için tamamlayın`);
    const bn = bankHotelName(h.city, h.name);
    const res = bn ? resolveHotel(h.city, bn, h.checkIn, n) : null;
    [...CAP_KEYS, 'x'].forEach(k => {
      const used = k === 'x' ? 0 : r.byType[k] || 0, bought = h.bought ? num(h.bought[k]) : 0;
      const qty = h.locked && bought > 0 ? bought : (used || bought);
      if (!qty) return;
      const pk = k === 'x' ? 'px' : 'p' + k, base = { h, k, cat, used, bought, qty, basis: h.locked && bought > 0 ? 'sözleşme' : 'kullanılan' };
      if (!res || res.missingNames) { plan.push({ ...base, err: `"${h.name}" ${h.city} otel fiyat bankasında yok`, segs: [{ from: h.checkIn, to: h.checkOut, nights: n }] }); return; }
      if (res.missing) { plan.push({ ...base, err: `${res.missing} gece için geçerli fiyat yok`, segs: [{ from: h.checkIn, to: h.checkOut, nights: n }] }); return; }
      res.segs.forEach(sg => {
        const price = num(sg.prices[pk]);
        plan.push({ ...base, seg: sg, err: price > 0 ? '' : `Fiyat bankasında ${capLabel(k)} fiyatı yok`, price, cur: sg.cur, rate: sg.cur === h.cur && num(h.rate) ? num(h.rate) : sg.rate, season: sg.season, key: `${h.id}|${k}|${sg.from}` });
      });
    });
  });
  plan.forEach(x => {
    if (!x.key) return;
    const c = DB.costs.find(c => c.orgId === o.id && c.stayKey === x.key);
    x.cost = c;
    if (!c) { x.act = 'yeni'; return; }
    if (c.locked) { x.act = 'kesin'; return; }
    const manualEst = num(c.bankEst) && num(c.est) !== num(c.bankEst);
    x.newEst = manualEst ? num(c.est) : x.price; x.manualEst = manualEst;
    x.act = num(c.qty) === x.qty && num(c.days) === x.seg.nights && num(c.est) === x.newEst && c.cur === x.cur ? 'ayni' : 'guncelle';
  });
  // Elle girilmiş eski otel satırları (mükerrer sayılmasın diye kullanıcıya gösterilir)
  const old = DB.costs.filter(c => c.orgId === o.id && !c.stayKey && (c.cat === 'C' || c.cat === 'D') && (isHotelLine(c) || (c.per && /^h/.test(c.per))) && (num(c.qty) > 0 || num(c.est) > 0 || num(c.unit) > 0))
    .map(c => ({ c, k: costCalc(c), paid: DB.payments.some(p => p.costId === c.id) }));
  return { plan, warn, old };
}
ACT.konCosts = () => {
  const o = byId('orgs', ST.orgId);
  if (o.status === 'Kapatıldı') { toast('Kapalı organizasyonda otomatik maliyet oluşturulmaz. Önce "Düzeltme yap" ya da yeniden açın.', true); return; }
  const { plan, warn, old } = konCostPlan(o);
  if (!plan.length) { toast('Oluşturulacak otel maliyeti yok. Otel tarihlerini ve yolcu oda numaralarını kontrol edin.', true); return; }
  const st = { yeni: '<span class="badge g">Yeni</span>', guncelle: '<span class="badge">Güncellenecek</span>', ayni: '<span class="hint">Değişiklik yok</span>', kesin: '<span class="badge">Kesin – değişmez</span>' };
  const rows = plan.map((x, i) => {
    const tot = x.err ? 0 : x.qty * x.seg.nights * (x.newEst ?? x.price);
    return `<tr${x.err ? ' style="background:#fdecea"' : ''}><td>${x.err || x.act === 'ayni' || x.act === 'kesin' ? '' : `<input type="checkbox" data-kc="${i}" checked>`}</td><td>${x.h.city} · <b>${esc(x.h.name)}</b></td><td>${capLabel(x.k)}</td>
      <td class="n">${x.used || '—'}</td><td class="n">${x.bought || '—'}</td><td class="n"><b>${x.qty}</b> <span class="hint">${x.basis}</span></td>
      <td>${x.seg ? `${fdate(x.seg.from)}–${fdate(x.seg.to)} · ${x.seg.nights} gece${x.season ? ' · ' + esc(x.season) : ''}` : `${fdate(x.segs[0].from)}–${fdate(x.segs[0].to)}`}</td>
      <td class="n">${x.err ? `<span class="neg">${esc(x.err)}</span>` : money(x.newEst ?? x.price, x.cur) + (x.manualEst ? ' <span class="hint">(elle girilmiş korunur)</span>' : '')}</td>
      <td class="n">${x.err ? '—' : money(tot, x.cur) + '<div class="hint">' + usd(toUSD(tot, x.rate)) + '</div>'}</td>
      <td>${x.err ? '<span class="neg">Oluşturulmaz</span>' : st[x.act] + (x.act === 'guncelle' ? `<div class="hint">Şu an: ${num(x.cost.qty)} oda × ${num(x.cost.days)} gece × ${money(num(x.cost.est), x.cost.cur)}</div>` : '')}</td></tr>`;
  }).join('');
  const oldRows = old.map((x, i) => `<tr><td>${x.paid || x.c.locked || num(x.c.unit) > 0 ? '' : `<input type="checkbox" data-ko="${i}">`}</td><td>${x.c.cat} · ${esc(x.c.name)}</td><td class="n">${num(x.c.qty)}</td><td class="n">${usd(x.k.estUSD)}</td><td class="n">${x.k.actUSD ? usd(x.k.actUSD) : '—'}</td><td>${x.paid ? 'Ödeme bağlı – korunur' : x.c.locked ? 'Kesin – korunur' : num(x.c.unit) > 0 ? 'Gerçek fiyat girilmiş – korunur' : 'İşaretlenirse kaldırılır'}</td></tr>`).join('');
  const errs = plan.filter(x => x.err).length;
  openModal('Oda dağılımından otel maliyeti – ön izleme', `
    <p class="hint">Hesap: <b>oda adedi × gece × gecelik oda fiyatı</b>. Oda adedi gerçek oda atamalarından gelir; satın alma kesinleşmiş otelde sözleşmedeki adet kullanılır. Fiyatlar otel fiyat bankasından kendi para birimiyle (SAR ise SAR) alınır; dönem değişiyorsa satır bölünür. Gerçek alış fiyatları değişmez.</p>
    ${warn.length || errs ? `<div class="alert w">${[...warn, ...(errs ? [`${errs} satırda fiyat bulunamadı; bu satırlar oluşturulmaz (sıfır fiyatla maliyet yazılmaz). Fiyat bankasına ekleyip tekrar deneyin.`] : [])].map(esc).join('<br>')}</div>` : ''}
    <div class="tw"><table class="t"><thead><tr><th></th><th>Otel</th><th>Oda tipi</th><th class="n">Kullanılan</th><th class="n">Satın alınan</th><th class="n">Maliyette</th><th>Dönem</th><th class="n">Gecelik oda</th><th class="n">Toplam</th><th>Durum</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${old.length ? `<h4 style="margin:14px 0 6px">Elle girilmiş mevcut otel satırları</h4><p class="hint">Otomatik satırlarla birlikte kalırlarsa otel maliyeti iki kez sayılır. Kaldırılacakları işaretleyin (ödemesi, gerçek fiyatı ya da kesin işareti olanlar korunur).</p>
      <div class="tw"><table class="t"><thead><tr><th></th><th>Kalem</th><th class="n">Adet</th><th class="n">Tahmini</th><th class="n">Gerçekleşen</th><th></th></tr></thead><tbody>${oldRows}</tbody></table></div>` : ''}`,
  [{ t: 'Onayla ve kaydet', fn: m => {
    let yeni = 0, gun = 0, kal = 0;
    $$('[data-kc]', m).forEach(cb => {
      if (!cb.checked) return; const x = plan[+cb.dataset.kc];
      const lab2 = `${x.h.name} · ${capLabel(x.k)}${x.seg.from !== x.h.checkIn || x.seg.to !== x.h.checkOut ? ` (${fdate(x.seg.from)}–${fdate(x.seg.to)})` : ''}`;
      const rec = { cat: x.cat, calc: 'otel', per: '', cap: x.k, hotel: x.h.name, name: lab2, qty: x.qty, used: x.k === 'x' ? '' : x.used, days: x.seg.nights, checkIn: x.seg.from, checkOut: x.seg.to,
        est: x.newEst ?? x.price, bankEst: x.price, cur: x.cur, rate: x.rate, stayKey: x.key, stayHotel: x.h.id, vendorId: x.h.vendorId || '', auto: true };
      if (x.cost) { if (x.cost.cur !== x.cur && num(x.cost.unit)) delete rec.cur; Object.assign(x.cost, rec); gun++; }
      else { DB.costs.push({ id: uid(), orgId: o.id, unit: 0, locked: false, note: 'Oda dağılımından oluşturuldu', hidden: false, pctMode: false, ...rec }); yeni++; }
    });
    const silinecek = new Set($$('[data-ko]', m).filter(cb => cb.checked).map(cb => old[+cb.dataset.ko].c.id));
    if (silinecek.size) { DB.costs = DB.costs.filter(c => !silinecek.has(c.id)); kal = silinecek.size; }
    save(); closeModal(m); render();
    toast(`${yeni} otel maliyet satırı oluşturuldu, ${gun} satır güncellendi${kal ? `, ${kal} eski satır kaldırıldı` : ''}.`);
  } }], true);
};

/* ---------- Ekrana bağlama ---------- */
(function () {
  const asilOrg = V.org;
  V.org = () => {
    const h = asilOrg(); const o = byId('orgs', ST.orgId); if (!o) return h;
    const i = h.indexOf('<div class="card"><h3>Maliyet kategorileri (USD)</h3>');
    return i < 0 ? h + konCard(o) : h.slice(0, i) + konCard(o) + h.slice(i);
  };
  const asilCosts = V.costs;
  if (asilCosts) V.costs = () => {
    const h = asilCosts();
    return ST.orgId ? h.replace('<button class="btn" data-act="costAdd">', '<button class="btn red" data-act="konCosts">ODA DAĞILIMINDAN OTEL MALİYETİ OLUŞTUR</button> <button class="btn" data-act="costAdd">') : h;
  };
})();
