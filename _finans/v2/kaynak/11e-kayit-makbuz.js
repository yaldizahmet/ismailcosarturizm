'use strict';
/* =====================================================================
   UMRE FİNANS – AYARLAR, YENİ KAYIT (pasaport/kimlik okuma) VE TAHSİLAT MAKBUZU
   - Ayarlar (tek kayıt, yalnız yönetici değiştirir): yaş sınırları, makbuz başlangıç no, makbuzdaki telefonlar.
   - Yeni kayıt: pasaportun / T.C. kimlik kartının makine satırları (MRZ) okunur, alanlar dolar. Okuma TARAYICIDA yapılır;
     fotoğraf hiçbir yere gönderilmez ve saklanmaz. Okuma aracı yüklenemezse MRZ satırları yapıştırılabilir
     (iPhone’da kamerayı pasaporta tutup “Canlı Metin” ile kopyalamak yeterli) ya da alanlar elle yazılır.
     Paket, oda tipi ve muafiyet aynı formda seçilir; satış bedeli paketten, oda tipine göre gelir.
   - Makbuz: her tahsilata sıra numarası verilir (en büyük no + 1; başlangıç ayarlardan). A5 yatay yazdırılır.
   ===================================================================== */
const AYAR_VARSAYILAN = { id: 'genel', bebekYas: 2, cocukYas: 12, makbuzBaslangic: 1, makbuzTel: '', ibanTL: '', ibanUSD: '',
  sozDahil: 'Gidiş-dönüş uçak bileti\nUmre vizesi\nPakette belirtilen otellerde belirtilen gece sayısı kadar konaklama\nPakette belirtilen öğünler\nMekke–Medine arası ulaşım ve havalimanı transferleri\nProgramdaki ziyaretler ve rehberlik hizmeti',
  sozHaric: 'Pasaport ve yurt dışı çıkış harcı\nHavayolunun bagaj hakkı dışındaki fazla bagaj ücreti\nBilet kesildikten sonra yolcu isteğiyle yapılan değişikliklerin bedeli\nKişisel harcamalar ve programda yazmayan hizmetler',
  sozNotlar: 'Otellerde giriş ve çıkış saatleri otelin kurallarına tabidir.\nKayıt sırasında toplam bedelin en az %20’si kapora olarak alınır; kalan tutar en geç uçuştan 20 gün önce ödenir.\nYolcunun kendi isteğiyle vazgeçmesi hâlinde o tarihe kadar doğmuş masraflar iade edilmez.' };
const ayar = () => ({ ...AYAR_VARSAYILAN, ...((DB().ayarlar || []).find(x => x.id === 'genel') || {}) });
ACT.ayarAc = () => {
  Yetki.iste('ayar');
  const a = ayar();
  pencere('Finans ayarları', `<div class="ff">
    ${alan('Bebek: yaş <', sayiGiris('bebekYas', a.bebekYas))}${alan('Çocuk: yaş <', sayiGiris('cocukYas', a.cocukYas))}
    <div class="gen not">Yaş, paketin gidiş tarihine göre hesaplanır. Ör. bebek &lt; 2, çocuk &lt; 12 → 0–1 yaş bebek, 2–11 yaş çocuk, 12 ve üzeri yetişkin.</div>
    ${alan('İlk makbuz numarası', sayiGiris('makbuzBaslangic', a.makbuzBaslangic))}${alan('Makbuzdaki telefonlar', giris('makbuzTel', a.makbuzTel, 'placeholder="0212 … / 0533 …"'))}
    <div class="gen not">Makbuz numarası her tahsilatta bir artar; adres ve unvan şirket bilgisinden gelir.</div>
    <div class="gen" style="border-top:1px solid var(--cizgi);padding-top:8px"><b style="font-size:13px;color:var(--lac)">Umre sözleşmesi</b> <span class="not">(her satır bir madde olur; yolcu kartındaki “Sözleşme” düğmesiyle basılır)</span></div>
    ${alan('TL hesabı IBAN', giris('ibanTL', a.ibanTL))}${alan('Dolar hesabı IBAN', giris('ibanUSD', a.ibanUSD))}
    ${alan('Fiyata dahil hizmetler', `<textarea name="sozDahil" rows="5">${esc(a.sozDahil)}</textarea>`, 'gen')}${alan('Fiyata dahil olmayanlar', `<textarea name="sozHaric" rows="4">${esc(a.sozHaric)}</textarea>`, 'gen')}${alan('Notlar ve şartlar', `<textarea name="sozNotlar" rows="4">${esc(a.sozNotlar)}</textarea>`, 'gen')}</div>`, {
    kaydetYazi: 'Ayarları kaydet', kaydet: el => {
      Yetki.iste('ayar'); const v = oku(el);
      const b = sayiOku(v.bebekYas), c = sayiOku(v.cocukYas), m = sayiOku(v.makbuzBaslangic);
      const H = []; if (!(b >= 0) || !(c > 0) || b >= c) H.push('Bebek yaşı çocuk yaşından küçük olmalı'); if (!(m >= 1)) H.push('Makbuz numarası 1 veya büyük olmalı');
      if (H.length) { pMesaj(el, H); return false; }
      const db = DB(); db.ayarlar = db.ayarlar || []; let x = db.ayarlar.find(z => z.id === 'genel'); if (!x) { x = { id: 'genel', durum: 'aktif' }; db.ayarlar.push(x); }
      Object.assign(x, { bebekYas: b, cocukYas: c, makbuzBaslangic: Math.floor(m), makbuzTel: adDuzelt(v.makbuzTel), ibanTL: adDuzelt(v.ibanTL), ibanUSD: adDuzelt(v.ibanUSD), sozDahil: String(v.sozDahil || '').trim(), sozHaric: String(v.sozHaric || '').trim(), sozNotlar: String(v.sozNotlar || '').trim() });
      Store.kaydet('Finans ayarları'); bildir('Ayarlar kaydedildi');
    }
  });
};
/* Yaş sınırlarına göre yolcu tipi (yolcu Excel’i ve yeni kayıt) */
function tipDogumdan(dogum, tarih) { const a = ayar(); const y = yasHesapla(dogum, tarih); return y === null ? 'yetiskin' : y < num(a.bebekYas) ? 'bebek' : y < num(a.cocukYas) ? 'cocuk' : 'yetiskin'; }

/* ---------------- MRZ (makine okunur satırlar) ---------------- */
const MRZ_AGIRLIK = [7, 3, 1];
const mrzDeger = c => c === '<' ? 0 : /\d/.test(c) ? +c : c.charCodeAt(0) - 55;
const mrzKontrol = s => String([...s].reduce((t, c, i) => t + mrzDeger(c) * MRZ_AGIRLIK[i % 3], 0) % 10);
const mrzTarih = (s, gelecek) => { if (!/^\d{6}$/.test(s)) return ''; let y = +s.slice(0, 2); const buYil = new Date().getFullYear() % 100;
  y += gelecek ? 2000 : (y > buYil ? 1900 : 2000); return `${y}-${s.slice(2, 4)}-${s.slice(4, 6)}`; };
const mrzAd = s => s.replace(/<+$/, '').split('<<').map(x => x.replace(/</g, ' ').trim());
/* Sayı olması gereken yerde harfe benzeyen OCR hatalarını düzeltir */
const mrzSayi = s => s.replace(/O|Q|D/g, '0').replace(/I|L/g, '1').replace(/Z/g, '2').replace(/S/g, '5').replace(/B/g, '8').replace(/G/g, '6');
function mrzSatirlari(metin) {
  return String(metin || '').toUpperCase().replace(/[«‹]/g, '<').split(/\r?\n/).map(l => l.replace(/\s+/g, '').replace(/[^A-Z0-9<]/g, '')).filter(l => l.length >= 28);
}
/* Dönen: { tur, ad, soyad, pasaport, tc, dogum, gecerlilik, cinsiyet, uyruk, uyarilar[], kesin } ya da null */
function mrzCoz(metin) {
  const L = mrzSatirlari(metin);
  const u = []; let r = null;
  const i3 = L.findIndex(l => /^P[A-Z<]/.test(l) && l.length >= 40);
  if (i3 >= 0 && L[i3 + 1]) {                       // pasaport (TD3, 2 × 44)
    const a = L[i3].padEnd(44, '<').slice(0, 44), b = L[i3 + 1].padEnd(44, '<').slice(0, 44);
    const [soyad, ad] = mrzAd(a.slice(5));
    const no = b.slice(0, 9).replace(/<+$/, ''), dog = mrzSayi(b.slice(13, 19)), gec = mrzSayi(b.slice(21, 27)), kisisel = mrzSayi(b.slice(28, 42)).replace(/<+/g, '');
    r = { tur: 'pasaport', soyad, ad, pasaport: no, uyruk: b.slice(10, 13).replace(/</g, ''), dogum: mrzTarih(dog), cinsiyet: b[20], gecerlilik: mrzTarih(gec, true), tc: /^\d{11}$/.test(kisisel) ? kisisel : '' };
    if (mrzKontrol(b.slice(0, 9)) !== mrzSayi(b[9])) u.push('Pasaport no kontrol hanesi tutmadı');
    if (mrzKontrol(dog) !== mrzSayi(b[19])) u.push('Doğum tarihi kontrol hanesi tutmadı');
    if (mrzKontrol(gec) !== mrzSayi(b[27])) u.push('Geçerlilik tarihi kontrol hanesi tutmadı');
  } else {
    const i1 = L.findIndex(l => /^[IAC][A-Z<][A-Z<]{3}/.test(l) && l.length >= 28 && l.length <= 32);
    if (i1 >= 0 && L[i1 + 1] && L[i1 + 2]) {          // kimlik kartı (TD1, 3 × 30)
      const a = L[i1].padEnd(30, '<').slice(0, 30), b = L[i1 + 1].padEnd(30, '<').slice(0, 30), c = L[i1 + 2].padEnd(30, '<').slice(0, 30);
      const [soyad, ad] = mrzAd(c);
      const seri = a.slice(5, 14).replace(/<+$/, ''), opt = mrzSayi(a.slice(15, 30)).replace(/<+/g, ''), dog = mrzSayi(b.slice(0, 6)), gec = mrzSayi(b.slice(8, 14));
      const opt2 = mrzSayi(b.slice(18, 29)).replace(/<+/g, '');
      const tc = [opt, opt2].find(x => /^\d{11}$/.test(x)) || '';
      r = { tur: 'kimlik', soyad, ad, kimlikSeri: seri, tc, dogum: mrzTarih(dog), cinsiyet: b[7], gecerlilik: mrzTarih(gec, true), uyruk: b.slice(15, 18).replace(/</g, ''), pasaport: '' };
      if (mrzKontrol(dog) !== mrzSayi(b[6])) u.push('Doğum tarihi kontrol hanesi tutmadı');
      if (mrzKontrol(gec) !== mrzSayi(b[14])) u.push('Geçerlilik tarihi kontrol hanesi tutmadı');
    }
  }
  if (!r) return null;
  if (r.tc && !tcGecerli(r.tc)) { u.push('TC kimlik numarası doğrulanamadı'); }
  r.uyarilar = u; r.kesin = !u.length;
  return r;
}
function tcGecerli(t) { if (!/^[1-9]\d{10}$/.test(t)) return false; const d = [...t].map(Number);
  const d10 = ((d[0] + d[2] + d[4] + d[6] + d[8]) * 7 - (d[1] + d[3] + d[5] + d[7])) % 10; const d11 = d.slice(0, 10).reduce((a, b) => a + b, 0) % 10;
  return ((d10 + 10) % 10) === d[9] && d11 === d[10]; }

/* Tarayıcıda OCR: tesseract.js 5.1.1 (admin.html'deki ile aynı sabit sürüm; dil dosyası da sabit sürüm). İlk kullanımda yüklenir.
   Fotoğraf hiçbir yere gönderilmez, okuma tarayıcıda yapılır. Yüklenemezse null döner (MRZ yapıştırma ve elle giriş çalışır). */
const OCR_YOL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/';
const OCR_DIL = 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int';
let OCR_SOZ = null;
function ocrYukle() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (OCR_SOZ) return OCR_SOZ;
  OCR_SOZ = new Promise(res => { const s = document.createElement('script'); s.src = OCR_YOL + 'tesseract.min.js';
    s.onload = () => res(window.Tesseract || null); s.onerror = () => { OCR_SOZ = null; res(null); }; document.head.appendChild(s); setTimeout(() => res(window.Tesseract || null), 20000); });
  return OCR_SOZ;
}
/* Görselin alt kısmını (MRZ bölgesi) gri ve büyütülmüş olarak hazırlar */
function mrzGorseli(dosya) {
  return new Promise((res, rej) => { const img = new Image(); const url = URL.createObjectURL(dosya);
    img.onload = () => { try { const W = img.naturalWidth, H = img.naturalHeight; const y0 = Math.floor(H * 0.55); const h = H - y0; const k = Math.min(3, 2400 / W);
      const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(h * k); const x = c.getContext('2d');
      x.drawImage(img, 0, y0, W, h, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height); for (let i = 0; i < d.data.length; i += 4) { const g = d.data[i] * .3 + d.data[i + 1] * .59 + d.data[i + 2] * .11; const v = g > 140 ? 255 : 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; }
      x.putImageData(d, 0, 0); URL.revokeObjectURL(url); res(c); } catch (e) { rej(e); } };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Görsel açılamadı')); }; img.src = url; });
}
async function mrzOku(dosya, durum) {
  durum('Okuma aracı hazırlanıyor…');
  const T = await ocrYukle();
  if (!T) throw new Error('Okuma aracı bu bağlantıda yüklenemedi. MRZ satırlarını aşağıya yapıştırın ya da bilgileri elle yazın.');
  durum('Fotoğraf okunuyor (10–20 sn)…');
  const c = await mrzGorseli(dosya);
  const w = await T.createWorker('eng', 1, { langPath: OCR_DIL });
  try { await w.setParameters({ tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<', tessedit_pageseg_mode: '6' }); const { data } = await w.recognize(c); return data.text || ''; }
  finally { try { await w.terminate(); } catch (e) { } }
}

/* ---------------- YENİ KAYIT ---------------- */
ACT.yolcuManuel = ACT.yeniKayit = () => {
  const g = grupBul(ST.grupId); if (!g) throw new Error('Önce grubu seçin');
  if (!Store.anaSistem.yolcuEkle) throw new Error('Yolcu ekleme bu bağlantıda kapalı; ana yönetimin Katılımcılar ekranından ekleyin');
  const ps = DB().paketler.filter(p => p.grupId === g.id && aktif(p));
  const odaSec = `<select name="oda">${opt('', '— seçin —', '')}${Object.entries(ODA).filter(([k]) => k !== 'ozel').map(([k, o]) => opt(k, o.ad, '')).join('')}</select>`;
  const p = pencere('Yeni kayıt – ' + grupAd(g), `
    <div class="mrz-kutu"><b>📷 Pasaport ya da kimlik fotoğrafı</b>
      <div class="not">Pasaportun resimli sayfası ya da yeni kimlik kartının arka yüzü. Alttaki &lt;&lt;&lt; işaretli satırlar net görünmeli. Fotoğraf cihazınızdan çıkmaz ve saklanmaz.</div>
      <div class="arac"><label class="btn">Fotoğraf çek / seç<input type="file" accept="image/*" capture="environment" data-mrzfoto hidden></label><span class="not" data-mrzdurum></span></div>
      <details><summary class="not">MRZ satırlarını yapıştır (iPhone: kamerayı satırlara tutup “Canlı Metin” ile kopyalayın)</summary><textarea data-mrzmetin rows="3" style="width:100%;font-family:monospace" placeholder="P&lt;TURYILMAZ&lt;&lt;AHMET&lt;&lt;&lt;…"></textarea><button type="button" class="btn ik" data-mrzcoz>Satırları oku</button></details>
    </div>
    <div class="ff">
    ${alan('Ad', giris('ad', ''))}${alan('Soyad', giris('soyad', ''))}${alan('TC kimlik no', giris('tc', '', 'inputmode="numeric" maxlength="11"'))}${alan('Pasaport no', giris('pasaport', ''))}
    ${alan('Pasaport geçerlilik', tarihGiris('pasaportGecerlilik', ''))}${alan('Doğum tarihi', tarihGiris('dogum', ''))}${alan('Telefon', giris('telefon', '', 'inputmode="tel" placeholder="0533 198 07 81 veya +966…"'))}${alan('Uyruk', giris('uyruk', 'TC'))}${alan('Adres', giris('adres', ''), 'gen')}
    <div class="gen" style="border-top:1px solid var(--cizgi);padding-top:8px"><b style="font-size:13px;color:var(--lac)">Paket ve oda</b></div>
    ${alan('Paket', `<select name="paketId">${opt('', ps.length ? '— seçin —' : 'grupta paket yok', '')}${ps.map(x => opt(x.id, x.ad, ps.length === 1 ? x.id : '')).join('')}</select>`)}${alan('Oda tipi (Mekke ve Medine)', odaSec)}
    ${alan('Yolcu tipi', `<select name="tip">${opt('', 'doğum tarihinden', '')}${Object.entries(YOLCU_TIP).map(([k, t]) => opt(k, t.ad, '')).join('')}</select>`)}
    ${Yetki.var('satis_giris') ? alan('Satış bedeli', sayiGiris('satis', '', 'placeholder="boş: paketten"') + '<div class="not" data-fiyat></div>') : ''}
    <div class="gen" data-muaf></div>
    ${alan('Birlikte görüneceği kişi', giris('birlikte', ''))}${alan('Not', giris('not', ''))}</div>`, {
    kaydetYazi: 'Kaydı oluştur', acilinca: el => {
      const durum = t => { $('[data-mrzdurum]', el).textContent = t; };
      const doldur = r => {
        if (!r) { pMesaj(el, ['MRZ satırları bulunamadı. Fotoğrafı yakından, düz ve parlamasız çekin ya da bilgileri elle yazın.']); durum(''); return; }
        const koy = (ad, v) => { const i = $(`[name="${ad}"]`, el); if (i && v) { i.value = i.type === 'date' ? v : (/(dogum|Gecerlilik)$/.test(ad) ? fdate(v) : v); i.classList.add(r.kesin ? 'okundu' : 'supheli'); } };
        koy('ad', adDuzelt(r.ad || '')); koy('soyad', adDuzelt(r.soyad || '')); koy('tc', r.tc); koy('pasaport', r.pasaport); koy('dogum', r.dogum); koy('pasaportGecerlilik', r.tur === 'pasaport' ? r.gecerlilik : '');
        if (r.uyruk) koy('uyruk', r.uyruk === 'TUR' ? 'TC' : r.uyruk);
        durum(r.kesin ? `${r.tur === 'pasaport' ? 'Pasaport' : 'Kimlik'} okundu ✓ Türkçe harfleri (Ş, Ğ, İ…) kontrol edin.` : 'Okundu, ama şüpheli alanlar var (turuncu). Kontrol edin.');
        if (r.uyarilar.length) pMesaj(el, [], r.uyarilar); fiyat();
      };
      $('[data-mrzfoto]', el).addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return;
        try { const t = await mrzOku(f, durum); doldur(mrzCoz(t)); } catch (er) { durum(''); pMesaj(el, [er.message]); $('details', el).open = true; } e.target.value = ''; });
      $('[data-mrzcoz]', el).addEventListener('click', () => doldur(mrzCoz($('[data-mrzmetin]', el).value)));
      const muaf = () => { const v = oku(el); const box = $('[data-muaf]', el); if (!v.paketId) { box.innerHTML = ''; return; }
        const hs = paketHizmetleri(g, v.paketId); box.innerHTML = hs.length ? `<b style="font-size:13px;color:var(--lac)">Almayacağı hizmetler (muafiyet)</b><div class="not">Ör. vizesi var → Vize. Maliyetten düşer, satış değişmez.</div><div class="tikler">${hs.map(m => `<label><input type="checkbox" name="muaf_${esc(m.id)}"> ${esc(m.ad)}</label>`).join('')}</div>` : ''; };
      const fiyat = () => { const f = $('[data-fiyat]', el); if (!f) return; const v = oku(el); const pk = paketBul(v.paketId);
        const tip = v.tip || tipDogumdan(tarihOku(v.dogum) || v.dogum, (pk && pk.gidis) || g.baslangic); const k0 = { tip, mekke: { oda: v.oda }, medine: { oda: v.oda } };
        const s = paketSatisFiyati(pk, tip, k0); f.textContent = pk ? (s === null ? 'Pakette satış bedeli yok' : `Paketten: ${para(s, pk.satisPb || 'USD')} (${(YOLCU_TIP[tip] || {}).ad || ''}${v.oda ? ', ' + (ODA[v.oda] || {}).ad : ''})`) : ''; };
      el.addEventListener('change', e => { if (e.target.name === 'paketId') muaf(); fiyat(); }); muaf(); fiyat();
    }, kaydet: el => {
      const v = oku(el); const s = yolcuSatiriDogrula({ ad: v.ad, soyad: v.soyad, telefon: v.telefon, dogum: v.dogum, tc: v.tc, pasaport: v.pasaport, pasaportGecerlilik: v.pasaportGecerlilik, uyruk: v.uyruk, birlikte: v.birlikte });
      const H = [...s.hatalar]; if (ps.length && !v.paketId) H.push('Paket seçin'); if (v.paketId && !v.oda) H.push('Oda tipini seçin');
      const satis = sayiOku(v.satis); if (satis !== null && satis < 0) H.push('Satış bedeli negatif olamaz');
      if (H.length) { pMesaj(el, H, s.uyarilar); return false; }
      const es = yolcuEslesmeBul(g.id, s.y); if (es) { pMesaj(el, [`Bu kişi grupta zaten kayıtlı: ${adDuzelt(es.ad + ' ' + es.soyad)} (${es.neden})`]); return false; }
      if (!uyariOnayi(el, s.uyarilar)) return false;
      if (v.adres) s.y.adres = adDuzelt(v.adres);
      const muafIds = Object.keys(v).filter(x => x.startsWith('muaf_') && v[x]).map(x => x.slice(5));
      const btn = $('[data-kaydet]', el); if (btn) btn.disabled = true;
      (async () => {
        const y = await Store.anaSistem.yolcuEkle({ ...s.y, grupId: g.id }); await Store.anaSistemYenile(); anaSistemleEsitle(true); kimlikYaz(y.id, g.id, s.y, true);
        const k = DB().katilim.find(x => String(x.yolcuId) === String(y.id) && x.grupId === g.id && aktif(x));
        if (k && v.paketId) {
          const pk = paketBul(v.paketId);
          k.paketId = v.paketId; k.tip = v.tip || tipDogumdan(s.y.dogum, (pk && pk.gidis) || g.baslangic);
          k.mekke = { oda: v.oda, kap: null }; k.medine = { oda: v.oda, kap: null }; if (v.not) k.not = v.not;
          if (muafIds.length) { k.hizmetDisi = {}; muafIds.forEach(id => { k.hizmetDisi[id] = true; }); }
          if (satis !== null && Yetki.var('satis_giris')) { k.satis = satis; k.satisPb = (pk && pk.satisPb) || 'USD'; k.kur = Kur.goruntu(); k.kurTarihi = (Kur.son() || {}).tarih || bugun(); delete k.satisKaynak; }
          else paketSatisUygula(k);
        }
        Store.kaydet('Yeni kayıt: ' + adDuzelt(s.y.ad + ' ' + s.y.soyad)); el.remove(); ST.bolum = 'yolcu'; ciz(); bildir('Kayıt oluşturuldu');
      })().catch(e => { if (btn) btn.disabled = false; bildir(e.message, true); });
      return false;
    }
  });
};

/* ---------------- TAHSİLAT MAKBUZU ---------------- */
function sonrakiMakbuzNo() { const enb = Math.max(0, ...DB().tahsilatlar.map(t => num(t.makbuzNo)).filter(n => n > 0)); return Math.max(enb + 1, num(ayar().makbuzBaslangic) || 1); }
function sayiYazi(n) { return fmt(n); }
ACT.makbuzAc = d => {
  const t = DB().tahsilatlar.find(x => x.id === d.id); if (!t) return;
  const k = katilimBul(t.katilimId); const g = grupBul(t.grupId) || {}; const sr = (DB().sirketler || []).find(x => x.id === t.sirketId) || {};
  const dd = k ? yolcuDurum(DB(), k) : {}; const a = ayar(); const h = hesapBul(t.hesapId) || {};
  const html = `<div class="makbuz"><div class="mk-bas"><div><b>${esc(sr.unvan || sr.ad || '')}</b><div>${esc(sr.adres || '')}</div><div>${esc(a.makbuzTel || sr.telefon || '')}</div></div>
    <div class="mk-no"><b>TAHSİLAT MAKBUZU</b><div>No: <b>${esc(t.makbuzNo || '—')}</b></div><div>Tarih: ${fdate(t.tarih)}</div></div></div>
    <table class="mk-t"><tr><td>Sayın</td><td><b>${esc(k ? kisiAd(k) : '')}</b></td></tr><tr><td>Organizasyon</td><td>${esc(grupAd(g))}${k && paketBul(k.paketId) ? ' · ' + esc(paketBul(k.paketId).ad) : ''}</td></tr>
    <tr><td>Alınan tutar</td><td><b>${para(num(t.tutar), t.pb)}</b>${t.pb !== (dd.satisPb || t.pb) ? ` <span class="not">(≈ ${para(cevir(num(t.tutar), t.pb, dd.satisPb, t.kur), dd.satisPb)})</span>` : ''}</td></tr>
    <tr><td>Ödeme şekli</td><td>${esc((YONTEM_ODEME[t.yontem] || t.yontem || ''))}${h.ad ? ' · ' + esc(h.ad) : ''}</td></tr>
    ${dd.satis !== null && dd.satis !== undefined ? `<tr><td>Paket bedeli</td><td>${para(dd.satis, dd.satisPb)}</td></tr><tr><td>Kalan</td><td><b>${para(dd.kalanPb, dd.satisPb)}</b></td></tr>` : ''}
    ${t.aciklama ? `<tr><td>Açıklama</td><td>${esc(t.aciklama)}</td></tr>` : ''}</table>
    <div class="mk-imza"><div>Teslim eden</div><div>Teslim alan<br>${esc(sr.ad || '')}</div></div></div>`;
  let kutu = document.getElementById('ufMakbuz'); if (!kutu) { kutu = document.createElement('div'); kutu.id = 'ufMakbuz'; document.body.appendChild(kutu); }
  kutu.innerHTML = html;
  pencere('Makbuz no ' + (t.makbuzNo || ''), `<div class="makbuz-on">${html}</div>`, { butonlar: `<button class="btn" data-act="makbuzYazdir">Yazdır / PDF</button>${k ? `<button class="btn ik" data-act="mesajAc" data-k="${esc(k.id)}" data-t="${esc(t.id)}">Mesaj gönder</button>` : ''}<button class="btn ik" data-kapat>Kapat</button>` });
};
/* ---------------- UMRE SÖZLEŞMESİ (yolcu kartından) ---------------- */
ACT.sozlesmeAc = d => {
  const k = katilimBul(d.k); if (!k) return; const y = yolcuBul(k.yolcuId) || {}; const g = grupBul(k.grupId) || {}; const p = paketBul(k.paketId) || {};
  const sr = (DB().sirketler || []).find(x => x.id === g.sirketId) || {}; const a = ayar(); const dd = yolcuDurum(DB(), k);
  const otel = id => ((DB().host.oteller || []).find(o => o.id === id) || (DB().ekOteller || []).find(o => o.id === id) || {}).ad || '';
  const mad = t => String(t || '').split(/\n+/).map(x => x.trim()).filter(Boolean);
  const harf = i => String.fromCharCode(65 + i);
  const muaf = paketHizmetleri(g, k.paketId).filter(m => (k.hizmetDisi || {})[m.id]).map(m => m.ad);
  const html = `<div class="makbuz sozlesme"><div class="mk-bas"><div><b>${esc(sr.unvan || sr.ad || '')}</b><div>${esc(sr.adres || '')}</div><div>${esc(a.makbuzTel || sr.telefon || '')}</div></div><div class="mk-no"><b>UMRE SÖZLEŞMESİ</b><div>Tarih: ${fdate(bugun())}</div></div></div>
    <table class="mk-t"><tr><td>Yolcu</td><td><b>${esc(kisiAd(k))}</b></td></tr><tr><td>TC / Pasaport</td><td>${esc(y.tc || '—')} / ${esc(y.pasaport || '—')}</td></tr><tr><td>Telefon</td><td>${esc(telefon(y.telefon).goster || '')}</td></tr>
    <tr><td>Organizasyon</td><td>${esc(grupAd(g))}</td></tr><tr><td>Paket</td><td>${esc(p.ad || '—')}${p.gidis ? ` · ${fdate(p.gidis)} – ${fdate(p.donus)}` : ''}</td></tr>
    <tr><td>Oteller</td><td>${esc([otel(p.mekkeOtelId) && 'Mekke: ' + otel(p.mekkeOtelId), otel(p.medineOtelId) && 'Medine: ' + otel(p.medineOtelId)].filter(Boolean).join(' · ') || '—')}</td></tr>
    <tr><td>Oda</td><td>${esc((ODA[(k.mekke || {}).oda] || {}).ad || '—')}</td></tr><tr><td>Paket bedeli</td><td><b>${dd.satis === null ? '—' : para(dd.satis, dd.satisPb)}</b>${dd.tahsilPb ? ` · ödenen ${para(dd.tahsilPb, dd.satisPb)} · kalan ${para(dd.kalanPb, dd.satisPb)}` : ''}</td></tr>
    ${muaf.length ? `<tr><td>Almayacağı hizmet</td><td>${esc(muaf.join(', '))}</td></tr>` : ''}</table>
    <b>Fiyata dahil hizmetler</b><ol type="A">${mad(a.sozDahil).map(x => `<li>${esc(x)}</li>`).join('')}</ol>
    <b>Fiyata dahil olmayanlar</b><ol type="A">${mad(a.sozHaric).map(x => `<li>${esc(x)}</li>`).join('')}</ol>
    <b>Notlar ve şartlar</b><ol type="A">${mad(a.sozNotlar).map(x => `<li>${esc(x)}</li>`).join('')}</ol>
    ${a.ibanTL || a.ibanUSD ? `<div>Ödeme hesapları: ${a.ibanTL ? 'TL ' + esc(a.ibanTL) : ''}${a.ibanTL && a.ibanUSD ? ' · ' : ''}${a.ibanUSD ? 'USD ' + esc(a.ibanUSD) : ''}</div>` : ''}
    <div class="mk-imza"><div>Yolcu<br>${esc(kisiAd(k))}</div><div>${esc(sr.ad || 'Firma')}</div></div></div>`;
  let kutu = document.getElementById('ufMakbuz'); if (!kutu) { kutu = document.createElement('div'); kutu.id = 'ufMakbuz'; document.body.appendChild(kutu); }
  kutu.innerHTML = html;
  pencere('Sözleşme – ' + kisiAd(k), `<div class="makbuz-on">${html}</div>`, { butonlar: '<button class="btn" data-act="makbuzYazdir" data-a4="1">Yazdır / PDF</button><button class="btn ik" data-kapat>Kapat</button>' });
};
ACT.makbuzYazdir = d => { document.body.classList.add('mk-yazdir'); if (d && d.a4) { let st = document.getElementById('ufA4'); if (!st) { st = document.createElement('style'); st.id = 'ufA4'; document.head.appendChild(st); } st.textContent = '@media print{@page{size:A4 portrait;margin:12mm}}'; setTimeout(() => { st.textContent = ''; }, 800); } try { window.print(); } catch (e) { } setTimeout(() => document.body.classList.remove('mk-yazdir'), 500); };
