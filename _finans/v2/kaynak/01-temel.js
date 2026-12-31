'use strict';
/* =====================================================================
   UMRE FİNANS V1.6 – KATMAN 1: TEMEL YARDIMCILAR VE BİÇİM KURALLARI
   DOM kullanmaz. Tarayıcıda ve Node.js'te (sunucu/test) aynı şekilde çalışır.
   ===================================================================== */
const SURUM = '1.6.0';
const PB = ['USD', 'EUR', 'SAR', 'TRY'];                 // desteklenen para birimleri
const PB_AD = { USD: 'USD', EUR: 'EUR', SAR: 'SAR', TRY: 'TL' };
const RAPOR_PB = 'USD';                                   // varsayılan raporlama para birimi

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sum = (a, f) => a.reduce((s, x) => s + (f ? (f(x) || 0) : (x || 0)), 0);
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const yakin = (a, b, t = 0.005) => Math.abs(a - b) <= t;

/* Sayı okuma: boş → null (girilmemiş). 0 geçerli bir değerdir (ücretsiz).
   "1.234,56" / "1234,56" / "1234.56" / "1,234.56" biçimlerini tanır. */
function sayi(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  let s = String(v).trim().replace(/\s/g, '').replace(/[₺$€]|TL|USD|EUR|SAR/gi, '');
  if (s === '') return null;
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (s.includes(',')) s = s.replace(',', '.');
  const n = Number(s);
  return isFinite(n) ? n : NaN;
}
const num = v => { const n = sayi(v); return n === null || isNaN(n) ? 0 : n; };
const girildi = v => v !== null && v !== undefined && v !== '' && !(typeof v === 'number' && isNaN(v));

/* Para ve tarih gösterimi (GG.AA.YYYY) */
const fmt = (n, d = 2) => (isFinite(n) ? n : 0).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
const para = (n, pb = 'USD') => (n === null || n === undefined || isNaN(n)) ? '—' : fmt(n) + ' ' + (PB_AD[pb] || pb);
const fdate = s => { if (!s) return ''; const p = String(s).slice(0, 10).split('-'); return p.length === 3 ? `${p[2]}.${p[1]}.${p[0]}` : String(s); };
const bugun = () => { const t = new Date(); t.setMinutes(t.getMinutes() - t.getTimezoneOffset()); return t.toISOString().slice(0, 10); };
const gunFarki = (a, b) => (!a || !b) ? 0 : Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5);

/* Tarih okuma: Excel seri numarası, GG.AA.YYYY, G.A.YYYY, YYYY-AA-GG → YYYY-AA-GG; geçersiz → null */
function tarihOku(v) {
  if (v === '' || v === null || v === undefined) return '';
  if (typeof v === 'number') { if (v > 0 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5)); return d.toISOString().slice(0, 10); } return null; }
  const s = String(v).trim(); let iso = null, m;
  if ((m = s.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/))) iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  else if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) iso = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  if (!iso) return null;
  const d = new Date(iso + 'T12:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === iso && +iso.slice(0, 4) > 1900 && +iso.slice(0, 4) < 2200 ? iso : null;
}

/* Saat okuma: Excel saat kesri (0,354…), "08:30", "8.30" → "08:30"; boş → ''; geçersiz → null */
function saatOku(v) {
  if (v === '' || v === null || v === undefined) return '';
  if (typeof v === 'number') { if (v >= 0 && v < 1) { const dk = Math.round(v * 1440); return String(Math.floor(dk / 60) % 24).padStart(2, '0') + ':' + String(dk % 60).padStart(2, '0'); } return null; }
  const m = String(v).trim().match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?$/); if (!m || +m[1] > 23 || +m[2] > 59) return null;
  return m[1].padStart(2, '0') + ':' + m[2];
}
/* Türkçe karakterleri sadeleştirerek karşılaştırma anahtarı üretir */
const sade = s => String(s ?? '').toLocaleLowerCase('tr-TR').replace(/[ıİ]/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/[^a-z0-9]+/g, ' ').trim();
const adDuzelt = s => String(s ?? '').replace(/\s+/g, ' ').trim();

/* ---------------- TELEFON ----------------
   Türkiye: 0533 198 07 81 (boşluklu/boşluksuz/+90/0090/başındaki sıfırı kaybolmuş girişleri tanır)
   Yabancı: ülke kodu korunur (+966..., 00966...), Türkiye biçimine zorlanmaz.
   wa: WhatsApp ve bağlantılar için uluslararası rakam dizisi (ör. 905331980781) */
function telefon(raw) {
  const bos = { ok: true, bos: true, goster: '', wa: '', ham: '' };
  if (raw === null || raw === undefined) return bos;
  let s = typeof raw === 'number' ? String(Math.round(raw)) : String(raw).trim();
  if (!s) return bos;
  const artili = /^\+/.test(s) || /^00/.test(s.replace(/[\s().-]/g, ''));
  let d = s.replace(/\D/g, '');
  if (/^00/.test(s.replace(/[\s().-]/g, ''))) d = d.slice(2);
  let tr = null;
  if (artili) {
    if (d.startsWith('90')) tr = d.slice(2);
    else {
      if (d.length < 7 || d.length > 15) return { ok: false, goster: s, wa: '', ham: s, hata: 'Yabancı numara 7–15 rakam olmalı' };
      return { ok: true, yabanci: true, goster: '+' + d, wa: d, ham: s };
    }
  } else if (d.length === 12 && d.startsWith('90')) tr = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) tr = d.slice(1);
  else if (d.length === 10 && /^[2-5]/.test(d)) tr = d;
  else return { ok: false, goster: s, wa: '', ham: s, hata: 'Telefon tanınamadı. Türkiye numarasını 0533 198 07 81, yabancı numarayı ülke koduyla (+966 …) girin' };
  if (!/^[2-5]\d{9}$/.test(tr)) return { ok: false, goster: s, wa: '', ham: s, hata: 'Geçersiz Türkiye numarası' };
  return { ok: true, tr: true, mobil: tr[0] === '5', goster: `0${tr.slice(0, 3)} ${tr.slice(3, 6)} ${tr.slice(6, 8)} ${tr.slice(8)}`, wa: '90' + tr, ham: s };
}

/* ---------------- TC KİMLİK ----------------
   11 rakam, boşluksuz; harf kabul edilmez; yabancılar için zorunlu değildir. */
function tcKimlik(raw) {
  if (raw === null || raw === undefined || String(raw).trim() === '') return { ok: true, bos: true, deger: '' };
  if (typeof raw === 'number') raw = Number.isSafeInteger(raw) ? String(raw) : String(raw);
  const s = String(raw).trim();
  if (/[^\d\s]/.test(s)) return { ok: false, deger: s, hata: 'TC kimlik numarasında yalnızca rakam olabilir' };
  const d = s.replace(/\s/g, '');
  if (d.length !== 11) return { ok: false, deger: d, hata: 'TC kimlik numarası 11 rakam olmalı' };
  if (d[0] === '0') return { ok: false, deger: d, hata: 'TC kimlik numarası 0 ile başlayamaz' };
  const n = d.split('').map(Number);
  const c10 = ((n[0] + n[2] + n[4] + n[6] + n[8]) * 7 - (n[1] + n[3] + n[5] + n[7])) % 10;
  const c11 = sum(n.slice(0, 10)) % 10;
  const uyari = ((c10 + 10) % 10 !== n[9] || c11 !== n[10]) ? 'Kontrol haneleri tutmuyor; numarayı kontrol edin' : '';
  return { ok: true, deger: d, uyari };
}

/* ---------------- PASAPORT ----------------
   Serbest harf+rakam; sabit uzunluk yok; baştaki sıfırlar korunur; Excel sayıya/bilimsel gösterime çevirdiyse uyarır. */
function pasaport(raw) {
  if (raw === null || raw === undefined || String(raw).trim() === '') return { ok: true, bos: true, deger: '' };
  if (typeof raw === 'number') {
    if (!Number.isSafeInteger(raw)) return { ok: false, deger: String(raw), hata: 'Excel pasaport numarasını sayıya çevirmiş (bilimsel gösterim). Hücreyi Metin yapıp numarayı yeniden yazın' };
    return { ok: true, deger: String(raw), uyari: 'Pasaport numarası sayı olarak geldi; baştaki sıfırlar kaybolmuş olabilir, kontrol edin' };
  }
  const s = String(raw).trim().toLocaleUpperCase('en-US').replace(/[\s-]/g, '');
  if (/^\d+(\.\d+)?E\+?\d+$/i.test(s)) return { ok: false, deger: s, hata: 'Excel bilimsel gösterimi (ör. 1,23E+08). Hücreyi Metin yapıp numarayı yeniden yazın' };
  if (!/^[A-Z0-9]+$/.test(s)) return { ok: false, deger: s, hata: 'Pasaport numarasında yalnızca harf ve rakam olabilir' };
  if (s.length > 20) return { ok: false, deger: s, hata: 'Pasaport numarası 20 karakterden uzun olamaz' };
  return { ok: true, deger: s };
}

/* Kur: her finans kaydı kendi kur görüntüsünü saklar ({EUR, SAR, TRY}: 1 USD = x).
   Geçmiş kayıtlar yeni kur nedeniyle değişmez. */
const kurDeger = (kur, pb) => pb === 'USD' ? 1 : num(kur && kur[pb]);
const usdOf = (tutar, pb, kur) => { const r = kurDeger(kur, pb); return r > 0 ? tutar / r : NaN; };
const cevir = (tutar, kaynakPb, hedefPb, kur) => { const u = usdOf(tutar, kaynakPb, kur); return isNaN(u) ? NaN : u * kurDeger(kur, hedefPb); };
const SAR_SABIT = 3.75; // Suudi Riyali USD'ye sabitlenmiştir (SAMA). Otomatik kur kaynağı SAR vermezse kullanılır.
