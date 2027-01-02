'use strict';
/* =====================================================================
   UMRE FİNANS V1.6 – KATMAN 8: ARAYÜZ ÇEKİRDEĞİ
   Beş ana menü: Genel Durum, Yolcu Tahsilatları, Firma Ödemeleri, Kasa ve Banka, Raporlar.
   İç içe menü yok. Tanımlamalar (paket, otel, firma, hizmet, kur, hesap) ilgili işlem ekranlarının içindedir.
   ===================================================================== */
const MENULER = [['genel', 'Genel Durum'], ['hazir', 'Hazır Paketler'], ['tahsilat', 'Yolcu Tahsilatları'], ['odeme', 'Firma Ödemeleri'], ['kasa', 'Kasa ve Banka'], ['rapor', 'Raporlar']];
const UI = { kok: null, gorunum: 'finans', ekranlar: {}, ACT: {}, ST: { menu: 'genel', grupId: '', sirketId: '', bolum: 'ozet', ara: '', paketId: '', durum: '', firmaId: '', kalem: '', hesapId: '', rapor: 'grup', bas: '', bit: '', secili: {} } };
const DB = () => Store.db;
const ST = UI.ST, ACT = UI.ACT;

/* ---------- küçük yardımcılar ---------- */
/* Ana yönetimdeki grup bilgisinden öneriler (tek giriş): iniş şehri Medine ise program Medine'den başlar; grubun otelleri */
const grupIlkSehir = g => !g || !g.inisSehri ? '' : (sade(g.inisSehri).includes('medine') ? 'medine' : 'mekke');
const grupOteli = (g, sh) => { const ids = (g && g.otelIdleri) || []; return (DB().host.oteller || []).find(o => ids.includes(o.id) && sade(o.sehir).includes(sade(SEHIR[sh]))) || null; };
const $ = (s, el) => (el || UI.kok).querySelector(s);
const $$ = (s, el) => [...(el || UI.kok).querySelectorAll(s)];
const grupBul = id => (DB().host.gruplar || []).find(g => g.id === id);
const yolcuBul = id => (DB().host.yolcular || []).find(y => y.id === id) || {};
const paketBul = id => (DB().paketler || []).find(p => p.id === id);
const otelBul = id => (DB().host.oteller || []).find(o => o.id === id);
const firmaBul = id => (DB().firmalar || []).find(f => f.id === id);
const hesapBul = id => (DB().hesaplar || []).find(h => h.id === id);
const katilimBul = id => (DB().katilim || []).find(k => k.id === id);
const kisiAd = k => { const y = yolcuBul(k.yolcuId); return adDuzelt((y.ad || '') + ' ' + (y.soyad || '')) || '(adı yok)'; };
const grupAd = g => g ? (g.kod ? g.kod + ' – ' : '') + (g.ad || '') : '—';
const sirketAdi = id => ((DB().sirketler || []).find(s => s.id === id) || {}).ad || '—';
const opt = (v, t, sec) => `<option value="${esc(v)}"${String(sec ?? '') === String(v) ? ' selected' : ''}>${esc(t)}</option>`;
const secenek = (obj, sec, bos) => (bos !== undefined ? opt('', bos, sec) : '') + Object.entries(obj).map(([k, v]) => opt(k, typeof v === 'string' ? v : v.ad, sec)).join('');
const pbSec = (sec, ad = 'pb') => `<select name="${ad}">${PB.map(p => opt(p, PB_AD[p], sec || 'USD')).join('')}</select>`;
const alan = (etiket, ic, cls = '') => `<label class="f ${cls}">${esc(etiket)}${ic}</label>`;
const giris = (ad, deger, ek = '') => `<input name="${ad}" value="${esc(deger ?? '')}" ${ek}>`;
const sayiGiris = (ad, deger, ek = '') => `<input name="${ad}" inputmode="decimal" value="${girildi(deger) ? esc(String(deger).replace('.', ',')) : ''}" ${ek}>`;
const tarihGiris = (ad, deger, ek = '') => `<input type="date" name="${ad}" value="${esc(deger || '')}" ${ek}>`;
const etk = (t, c = '') => `<span class="etk ${c}">${esc(t)}</span>`;
const durumEtk = d => d === 'gercek' ? etk('Gerçekleşen', 'ok') : d === 'tahmini' ? etk('Tahmini', 'uy') : etk('Eksik', 'hk');
const gizliDeger = '<span class="gizli" title="Yetkiniz yok">•••</span>';
const mUSD = v => !Yetki.var('alis_fiyati') ? gizliDeger : (v === null || v === undefined || isNaN(v)) ? '<span class="etk hk">eksik</span>' : para(v, 'USD');
const kUSD = v => !Yetki.var('kar_zarar') ? gizliDeger : (v === null || v === undefined || isNaN(v)) ? '<span class="etk uy" title="Bütün maliyetlerin gerçekleşen fiyatı ve satış bedelleri girilince hesaplanır">kesinleşmedi</span>' : `<span class="${v < -0.004 ? 'neg' : ''}">${para(v, 'USD')}</span>`;
const sUSD = v => (v === null || v === undefined || isNaN(v)) ? '<span class="etk hk">girilmemiş</span>' : para(v, 'USD');

function tablo(kolonlar, satirlar, ops = {}) {
  if (!satirlar.length) return `<div class="tw"><div class="yok">${esc(ops.bos || 'Kayıt yok')}</div></div>`;
  /* ops.kart: telefonda her satır kart olarak görünür (sütun başlığı hücrenin yanında) */
  const etiket = k => String(k.b).replace(/<[^>]*>/g, '').trim();
  const td = (k, v, ek = '') => `<td class="${k && k.n ? 'n' : ''}${ops.kart && (v === '' || v === null || v === undefined) ? ' bos-hucre' : ''}"${ops.kart && k ? ` data-l="${esc(k.kl ?? etiket(k))}"` : ''}${ek}>${v ?? ''}</td>`;
  return `<div class="tw"><table class="${ops.kart ? 'kl' : ''}"${ops.id ? ` id="${ops.id}"` : ''}><thead><tr>${kolonlar.map(k => `<th class="${k.n ? 'n' : ''}">${k.b}</th>`).join('')}</tr></thead><tbody>${satirlar.map(s => {
    const sat = Array.isArray(s) ? { h: s } : s;
    return `<tr class="${sat.cls || ''}"${sat.attr || ''}>${sat.h.map((v, i) => td(kolonlar[i], v, sat.colspan && i === 0 ? ` colspan="${sat.colspan}"` : '')).join('')}</tr>`;
  }).join('')}${ops.toplam ? `<tr class="top">${ops.toplam.map((v, i) => td(kolonlar[i], v)).join('')}</tr>` : ''}</tbody></table></div>`;
}
function uyariKutusu(liste, tur = 'uyari') { const l = [...new Set(liste.filter(Boolean))]; return l.length ? `<div class="${tur}">${l.length === 1 ? esc(l[0]) : `<ul>${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`}</div>` : ''; }

function bildir(m, hata) {
  const el = document.createElement('output'); el.className = 'bildirim' + (hata ? ' kr' : ''); el.textContent = m; el.setAttribute('role', 'status');
  UI.kok.appendChild(el); setTimeout(() => el.remove(), hata ? 6000 : 3000);
}
/* Pencere (modal). kaydet(el) false dönerse veya hata atarsa pencere açık kalır. */
function pencere(baslik, govde, ops = {}) {
  const p = document.createElement('div'); p.className = 'perde';
  p.innerHTML = `<div class="pen" role="dialog" aria-label="${esc(baslik)}"><header><b>${esc(baslik)}</b><button class="btn lnk x" data-kapat>Kapat</button></header><div class="ic"><div class="pmesaj"></div>${govde}</div>${ops.kaydet || ops.butonlar ? `<footer>${ops.butonlar || ''}${ops.kaydet ? `<button class="btn ik" data-kapat>Vazgeç</button><button class="btn${ops.kirmizi ? ' kr' : ''}" data-kaydet>${esc(ops.kaydetYazi || 'Kaydet')}</button>` : ''}</footer>` : ''}</div>`;
  UI.kok.appendChild(p);
  const kapat = () => { p.remove(); if (ops.kapaninca) ops.kapaninca(); };
  p.addEventListener('click', e => {
    if (e.target.closest('[data-kapat]')) { kapat(); return; }
    if (e.target.closest('[data-kaydet]')) {
      try { const r = ops.kaydet(p); if (r !== false) { kapat(); ciz(); } }
      catch (er) { $('.pmesaj', p).innerHTML = uyariKutusu([er.message], 'hata'); $('.ic', p).scrollTop = 0; }
    }
  });
  if (ops.acilinca) ops.acilinca(p);
  return p;
}
/* Tarayıcının onay kutusu yerine sayfa içi onay penceresi (Claude önizlemesinde confirm() çalışmaz) */
function onayla(baslik, metin, tamam, ops = {}) {
  return pencere(baslik, `<div class="${ops.kirmizi ? 'hata' : 'uyari'}">${esc(metin)}</div>`, { kaydetYazi: ops.dugme || 'Onayla', kirmizi: !!ops.kirmizi, kaydet: () => { tamam(); } });
}
/* İptal/kapama gibi geri alınamaz işlemler için gerekçe penceresi (tarayıcının basit soru kutusu yerine) */
function nedenSor(baslik, aciklama, tamam, ops = {}) {
  return pencere(baslik, `<div class="uyari">${esc(aciklama)}</div><div class="ff">${alan('Neden (en az 5 karakter)', `<textarea name="neden" rows="3" data-neden placeholder="ör. Yanlış tutar girildi"></textarea>`, 'gen')}${ops.ekAlan || ''}</div>`, {
    kaydetYazi: ops.dugme || 'İptal et', kirmizi: true,
    kaydet: el => { const v = oku(el); const n = String(v.neden || '').trim(); if (n.length < 5) { pMesaj(el, ['Neden en az 5 karakter olmalı']); return false; } tamam(n, v); },
    acilinca: p => { const t = $('[data-neden]', p); t && t.focus(); }
  });
}
function pMesaj(p, hatalar, uyarilar) { $('.pmesaj', p).innerHTML = uyariKutusu(hatalar, 'hata') + uyariKutusu(uyarilar || []); $('.ic', p).scrollTop = 0; }
/* Uyarı varsa kullanıcı onayı ister: ikinci basışta kaydeder */
function uyariOnayi(p, uyarilar) {
  const imza = JSON.stringify(uyarilar);
  if (uyarilar.length && p.dataset.onay !== imza) { p.dataset.onay = imza; pMesaj(p, [], [...uyarilar, 'Yine de kaydetmek için Kaydet düğmesine tekrar basın.']); return false; }
  return true;
}
function oku(el) {
  const o = {};
  $$('[name]', el).forEach(i => {
    if (i.type === 'checkbox') { if (i.dataset.liste) { (o[i.name] = o[i.name] || []); if (i.checked) o[i.name].push(i.value); } else o[i.name] = i.checked; }
    else if (i.type === 'file') o[i.name] = i.files && i.files[0];
    else o[i.name] = i.value;
  });
  return o;
}
const sayiOku = v => { const n = sayi(v); if (n !== null && isNaN(n)) throw new Error(`"${v}" geçerli bir sayı değil`); return n; };

/* ---------- KUR ---------- */
const Kur = {
  son() { const l = (DB().kurlar || []).filter(aktif); return l.length ? l[l.length - 1] : null; },
  goruntu(pb, elle) {
    const s = this.son() || {};
    const k = { EUR: num(s.EUR) || null, SAR: num(s.SAR) || SAR_SABIT, TRY: num(s.TRY) || null };
    if (pb && pb !== 'USD' && girildi(elle)) k[pb] = sayiOku(elle);
    return k;
  },
  yazi(k) { return PB.filter(p => p !== 'USD').map(p => `1 USD = ${k && k[p] ? fmt(k[p], 4) : '?'} ${PB_AD[p]}`).join(' · '); },
  async otomatik() {
    Yetki.iste('kur_duzenle');
    const r = await fetch('https://api.frankfurter.app/latest?from=USD&to=EUR,TRY');
    if (!r.ok) throw new Error('Kur kaynağına ulaşılamadı');
    const j = await r.json();
    if (!j.rates || !(j.rates.EUR > 0) || !(j.rates.TRY > 0)) throw new Error('Kur kaynağından geçersiz yanıt');
    const k = { id: 'kur-' + uid(), tarih: j.date || bugun(), EUR: j.rates.EUR, TRY: j.rates.TRY, SAR: SAR_SABIT, kaynak: 'Avrupa Merkez Bankası (frankfurter.app); SAR sabit 3,75', durum: 'aktif' };
    DB().kurlar.push(k); Store.kaydet('Otomatik kur'); return k;
  }
};
/* Formlarda kur alanı: seçilen para biriminin kuru; elle değiştirme kur_duzenle yetkisi ister */
function kurAlani(pb, kurObj, ad = 'kur') {
  const k = kurObj || Kur.goruntu();
  const deger = pb && pb !== 'USD' ? k[pb] : '';
  return alan(`Döviz kuru (1 USD = ? ${PB_AD[pb] || ''})`, `<input name="${ad}" inputmode="decimal" value="${deger ? String(deger).replace('.', ',') : ''}" ${pb === 'USD' ? 'disabled placeholder="USD için kur gerekmez"' : ''} ${Yetki.var('kur_duzenle') ? '' : 'readonly title="Kuru değiştirme yetkiniz yok"'} data-kur>`) + `<div class="kur gen" data-kuryazi>${esc(Kur.yazi(k))}${Kur.son() ? ' · kur tarihi ' + fdate(Kur.son().tarih) : ' · kayıtlı kur yok'}</div>`;
}
function kurGuncelleBagla(p, kurObj) {
  const pbEl = $('[name=pb]', p), kurEl = $('[data-kur]', p); if (!pbEl || !kurEl) return;
  pbEl.addEventListener('change', () => { const k = kurObj || Kur.goruntu(); const v = pbEl.value; kurEl.disabled = v === 'USD'; kurEl.value = v === 'USD' ? '' : (k[v] ? String(k[v]).replace('.', ',') : ''); kurEl.closest('label').firstChild.textContent = `Döviz kuru (1 USD = ? ${PB_AD[v]})`; });
}

/* ---------- EKRAN ÇİZİMİ ---------- */
function ciz() {
  if (!UI.kok || !DB()) return;
  const odak = document.activeElement && document.activeElement.name && UI.kok.contains(document.activeElement) ? document.activeElement.name : null;
  const u = Store.kullanici();
  const ornek = Store.anaSistem && Store.anaSistem.ornek;
  let govde;
  if (!Yetki.var('finans_goruntule')) govde = `<div class="hata">Finans ve maliyet bilgilerini görüntüleme yetkiniz yok.</div>`;
  else if (UI.gorunum === 'grup') govde = grupPaneli(ST.grupId, true);
  else govde = (UI.ekranlar[ST.menu] || UI.ekranlar.genel)();
  const sirketSec = `<select data-ch="sirketId" aria-label="Şirket">${opt('', 'Tüm şirketler', ST.sirketId)}${(DB().sirketler || []).filter(s => Yetki.sirketVar(s.id)).map(s => opt(s.id, s.ad, ST.sirketId)).join('')}</select>`;
  UI.kok.querySelectorAll(':scope > .ust, :scope > nav, :scope > main, :scope > p').forEach(e => e.remove());
  const html = (UI.gorunum === 'grup' ? '' : `<div class="ust"><div class="logo">İSMAİL COŞAR TURİZM<small>Finans ve Maliyet · V${SURUM}</small></div>
    <div class="sag">${ornek ? '<span class="ornek">TEST ORTAMI – SENTETİK ÖRNEK VERİ</span>' : ''}${ornek && ACT.denemeGorevleri ? '<button class="btn ik" data-act="denemeGorevleri">Deneme görevleri</button>' : ''}${sirketSec}
    ${ornek ? `<select data-act-ch="rol" aria-label="Test rolü">${Object.entries(ROLLER).map(([k, r]) => opt(k, 'Rol: ' + r.ad, u.rol)).join('')}</select>` : `<span class="not">${esc(u.ad || '')}</span>`}</div></div>
    <nav class="menu">${MENULER.map(([k, t]) => `<button data-act="menu" data-m="${k}" class="${ST.menu === k ? 'on' : ''}">${t}</button>`).join('')}</nav>`) + `<main>${govde}</main>`;
  UI.kok.insertAdjacentHTML('afterbegin', html);
  if (odak) { const el = UI.kok.querySelector(`main [name="${odak}"]`); if (el) { el.focus(); if (el.setSelectionRange && el.type === 'text') { const n = el.value.length; el.setSelectionRange(n, n); } } }
}
function olaylariBagla() {
  UI.kok.addEventListener('click', e => {
    const a = e.target.closest('[data-act]'); if (!a || !UI.kok.contains(a)) return;
    const f = ACT[a.dataset.act]; if (!f) return;
    e.preventDefault();
    try { const r = f(a.dataset, a, e); if (r && r.catch) r.catch(er => bildir(er.message, true)); } catch (er) { bildir(er.message, true); }
  });
  UI.kok.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.ch) { ST[t.dataset.ch] = t.value; if (t.dataset.ch === 'grupId') { ST.paketId = ''; ST.secili = {}; } ciz(); }
    else if (t.dataset.grupsirket) {
      const g = grupBul(t.dataset.grupsirket); if (!g || !t.value || t.value === g.sirketId) return;
      const yeni = t.value; const eski = g.sirketId;
      const uygula = () => { try { Yetki.iste('maliyet_giris'); grupSirketAyarla(Store, g.id, yeni); bildir('Grubun şirketi kaydedildi'); } catch (er) { bildir(er.message, true); } ciz(); };
      if (!eski) uygula();
      else { t.value = eski; onayla('Grubun şirketini değiştir', `${grupAd(g)} grubu ${sirketAdi(eski)} yerine ${sirketAdi(yeni)} şirketine bağlanacak. Paket, yolcu ve maliyet kayıtları yeni şirkete geçer. Onaylıyor musunuz?`, uygula, { dugme: 'Değiştir' }); }
    }
    else if (t.dataset.actCh === 'rol' && Store.anaSistem.kullaniciAyarla) { Store.anaSistem.kullaniciAyarla({ rol: t.value, yetkiler: undefined }); ciz(); }
    else if (t.dataset.sec) { if (t.checked) ST.secili[t.dataset.sec] = 1; else delete ST.secili[t.dataset.sec]; const n = $('[data-secsay]'); if (n) n.textContent = Object.keys(ST.secili).length; }
    else if (t.dataset.tumsec !== undefined) { $$('[data-sec]').forEach(c => { c.checked = t.checked; if (t.checked) ST.secili[c.dataset.sec] = 1; else delete ST.secili[c.dataset.sec]; }); const n = $('[data-secsay]'); if (n) n.textContent = Object.keys(ST.secili).length; }
  });
  let zaman; UI.kok.addEventListener('input', e => { const t = e.target; if (t.dataset.ara !== undefined) { clearTimeout(zaman); zaman = setTimeout(() => { ST.ara = t.value; ciz(); }, 250); } });
}
ACT.menu = d => { ST.menu = d.m; ST.secili = {}; ciz(); window.scrollTo && window.scrollTo(0, 0); };
ACT.bolum = d => { ST.bolum = d.b; ciz(); };
ACT.grupAc = d => { ST.menu = 'genel'; ST.grupId = d.id; ST.bolum = d.b || 'ozet'; ST.secili = {}; ciz(); };
ACT.grupKapat = () => { ST.grupId = ''; ciz(); };

/* Ana sistemdeki her yolcu için finans katılım kaydını kendiliğinden oluşturur (ikinci kez veri girişi yok).
   Benzersizlik: yolcuId + grupId. Var olan kayıt değiştirilmez. */
/* Ana yönetimde gruptan çıkarılmış yolcunun finans kaydı (grup finansa yüklenmiş, yolcu artık o grupta yok) */
function gruptanCikanlar(db) {
  const gs = new Set((db.host.gruplar || []).map(g => g.id)); const ys = new Set((db.host.yolcular || []).map(y => y.id + '|' + y.grupId));
  return (db.katilim || []).filter(k => aktif(k) && gs.has(k.grupId) && !ys.has(k.yolcuId + '|' + k.grupId));
}
const tahsilatiVar = (db, k) => (db.tahsilatlar || []).some(t => t.katilimId === k.id && aktif(t));
function anaSistemleEsitle(kaydetme) {
  const db = DB(); let n = 0;
  // gruptan çıkarılan yolcu: tahsilatı yoksa finans kaydı kendiliğinden iptal (tahsilatı varsa Eksikler'de karar beklenir)
  let iptal = 0; const u = (Store.kullanici && Store.kullanici()) || {};
  gruptanCikanlar(db).filter(k => !tahsilatiVar(db, k)).forEach(k => { Object.assign(k, { durum: 'iptal', iptalNedeni: 'Ana yönetimde gruptan çıkarıldı (otomatik)', iptalTarihi: new Date().toISOString(), iptalEden: u.id || '', iptalKaynak: 'admin' }); iptal++; });
  // otomatik iptal edilen yolcu gruba yeniden eklenirse yeni kayıt açılır (iptal geri alınamaz)
  const var_ = new Set(db.katilim.filter(k => !(k.durum === 'iptal' && k.iptalKaynak === 'admin')).map(k => k.yolcuId + '|' + k.grupId));
  (db.host.yolcular || []).forEach(y => { if (!y.grupId || var_.has(y.id + '|' + y.grupId)) return; const g = (db.host.gruplar || []).find(x => x.id === y.grupId) || {}; db.katilim.push({ id: 'kat-' + uid(), sirketId: g.sirketId || '', yolcuId: y.id, grupId: y.grupId, paketId: '', tip: 'yetiskin', satis: null, satisPb: 'USD', kur: Kur.goruntu(), mekke: {}, medine: {}, yemek: {}, hizmetDisi: {}, ozelFiyat: {}, durum: 'aktif', not: '' }); var_.add(y.id + '|' + y.grupId); n++; });
  if (n) { adminOdaEsitle(db); biletUcusEsitle(db); }  // yeni yolcunun oda tipi ve uçuşu da ana yönetimden
  if ((n || iptal) && !kaydetme) Store.kaydet('Ana sistemden otomatik eşitleme: ' + [n ? n + ' yeni yolcu' : '', iptal ? iptal + ' yolcu gruptan çıkarıldığı için iptal' : ''].filter(Boolean).join(', '));
  n += iptal;
  return n;
}
/* Satış bedeli boşsa paketin yolcu tipine göre satış bedeli yazılır (dolu satış bedeli değişmez) */
/* Paketten gelen satış bedeli (satisKaynak 'paket') oda tipi ya da paket fiyatı değişince yenilenir; elle girilen bedel değişmez */
function paketSatisUygula(k) {
  if (!k || !Yetki.var('satis_giris')) return false;
  if (girildi(k.satis) && k.satisKaynak !== 'paket') return false;
  const p = (DB().paketler || []).find(x => x.id === k.paketId); const v = paketSatisFiyati(p, k.tip, k);
  if (v === null) return false;
  if (girildi(k.satis) && yakin(num(k.satis), v) && (k.satisPb || 'USD') === (p.satisPb || 'USD')) return false;
  k.satis = v; k.satisPb = p.satisPb || 'USD'; k.kur = Kur.goruntu(); k.kurTarihi = (Kur.son() || {}).tarih || bugun(); k.satisKaynak = 'paket';
  return true;
}
/* Dekont (depoya yüklenmiş dosya): kısa süreli güvenli bağlantıyla açılır */
ACT.dekontAc = async d => {
  if (!Store.adapter.dekontAc) return;
  const w = window.open('', '_blank');
  try { const u = await Store.adapter.dekontAc(d.yol); if (w) w.location = u; else location.href = u; } catch (e) { if (w) w.close(); bildir('Dekont açılamadı: ' + e.message, true); }
};
/* Ana sistemde TC/pasaport alanı yoksa bu bilgiler yolcunun finans kaydında tutulur */
function kimlikYaz(yolcuId, grupId, y, kaydetme) {
  if (!Store.anaSistem.kimlikFinansta) return false;
  const k = DB().katilim.find(x => x.yolcuId === yolcuId && x.grupId === grupId); if (!k) return false;
  const yeni = { ...(k.kimlik || {}) }; KIMLIK_ALAN.forEach(f => { if (y && y[f]) yeni[f] = y[f]; });
  if (JSON.stringify(yeni) === JSON.stringify(k.kimlik || {})) return false;
  k.kimlik = yeni; if (!kaydetme) Store.kaydet('Yolcu kimlik bilgileri'); return true;
}
const anaSistemdeYok = k => !(DB().host.yolcular || []).some(y => y.id === k.yolcuId && y.grupId === k.grupId);
