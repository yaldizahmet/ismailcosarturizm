'use strict';
/* =====================================================================
   UMRE FİNANS – BELGELER: UMRE SÖZLEŞMESİ (Ek-1), KÜLTÜR TURU SÖZLEŞMESİ, YAKA KARTI, MESAJ ŞABLONLARI
   - Umre sözleşmesi firmanın kullandığı “Mevsimi Umre Hizmet Sözleşmesi (Ek-1)” düzenindedir; yolcu, paket, otel,
     Harem’e uzaklık, oda, Medine gecesi, tarih ve bedel kayıtlardan dolar. Maddeler ayarlardan değiştirilebilir.
   - Kültür turu (Balkan vb.) sözleşmesi aynı düzende; dahil / dahil olmayan / şartlar ayarlardan.
   - Yaka kartı: 9,5 × 5,5 cm, A4’e 8 kart; ad-soyad, oteller ve oda no, firma ve acil durum telefonu.
   - Mesajlar otomatik gitmez (sitedeki düzen gibi): WhatsApp ya da SMS uygulaması hazır metinle açılır, siz gönderirsiniz.
   ===================================================================== */
Object.assign(AYAR_VARSAYILAN, {
  acentaAd: 'İsmail Coşar Turizm', acentaAdres: 'Reyhan Mah. Melek Sultan İş Merkezi Sitesi, Melek Sultan İş Merkezi No:12 İç Kapı No:206 Osmangazi/Bursa', yetkiliAd: 'Ümit Kemal', yetkiliSoyad: 'COŞAR', yetkiliTC: '', ihtilafYer: 'Ankara', umreYemek: '2 öğün',
  umreMaddeler: [
    'Suudi Arabistan’da vefat eden umrecinin cenazesinin yakınları tarafından Türkiye’ye getirilmek istenmesi halinde, masraflar cenaze sahipleri tarafından karşılanmak şartıyla cenaze işlemleri acenta tarafından takip edilecektir.',
    'Umre vizesi dışındaki vize türleriyle umre turu düzenlenmişse bu kapsamda oluşabilecek mağduriyetler acenta tarafından karşılanacaktır.',
    'Taraflar, Diyanet İşleri Başkanlığı ile Acentamız arasında imzalanmış olan “{sezon} Mevsimi Umre Sözleşmesini” karşılıklı olarak okuyup kabul etmiş sayılacaktır.',
    'Yurt dışına çıkış harçları umreye gidecek kişi tarafından ödenecektir.',
    'Umreye gitmek üzere kayıt yaptıranlardan, gidiş tarihine 15 gün kala, herhangi bir sebeple gidemeyen veya vefat edenlerin olması halinde; vizesi alınmamış ise ücretin tamamını, vize alınmış ise; yapılan masraflar (vize, zorunlu vergi ve harçlar, uçak bileti, konaklama, transfer ücreti vb.) belgelendirilmek kaydıyla düşüldükten sonra kalan tutarı yazılı talep tarihinden itibaren en geç 15 gün içerisinde hak sahiplerine ödemek.',
    'İşbu sözleşmede yer almayan hususlara ilişkin Başkanlık ve Acentalar arasında imzalanan “{sezon} Mevsimi Acenta Umre Sözleşme” hükümleri esas alınacaktır.'
  ].join('\n'),
  turDahil: 'Programda belirtilen ulaşım (uçak ve/veya otobüs)\nProgramda belirtilen otellerde belirtilen gece sayısı kadar konaklama\nProgramda belirtilen öğünler\nProgramda belirtilen geziler ve şehir turları\nProfesyonel rehberlik hizmeti',
  turHaric: 'Programda belirtilmeyen öğünler, içecekler ve kişisel harcamalar\nProgramda belirtilmeyen müze ve ören yeri giriş ücretleri\nYurt dışı çıkış harcı, pasaport ve (gerekiyorsa) vize ücretleri\nSeyahat sağlık sigortası (ayrıca belirtilmedikçe)',
  turSartlar: 'Kayıt sırasında toplam tur bedelinin en az %20’si kapora olarak alınır; kalan tutar en geç tur tarihinden 20 gün önce ödenir.\nKatılımcı tur tarihinden 15 gün öncesine kadar vazgeçerse, adına yapılmış ve belgelenen masraflar düşülerek kalan tutar iade edilir; daha sonraki vazgeçmelerde iade yapılmaz.\nPasaport, vize ve giriş şartlarının sağlanması katılımcının sorumluluğundadır; bu nedenle tura katılamayan katılımcıya iade yapılmaz.\nHava, yol, güvenlik ve benzeri zorunlu sebeplerle program sırası ve otel, eşdeğer hizmet verilmek şartıyla değiştirilebilir.\nOtellerde giriş ve çıkış saatleri otelin kurallarına tabidir.',
  acilKisi: '', acilTel: '', kartTasarim: 'lacivert', kartBaslik: 'UMRE KARTI', kartAlt: 'Kaybolursanız lütfen bu kartı gösterin.',
  msjKayit: 'Sayın {ad_soyad}, {donem} kaydınız alınmıştır. Paket: {paket}. Paket bedeli: {satis_fiyati}. {firma_ad} {firma_telefon}',
  msjTahsilat: 'Sayın {ad_soyad}, {tarih} tarihli {tutar} ödemeniz alınmıştır. Kalan: {kalan}. Makbuz no: {makbuz_no}. {firma_ad}'
});
const sezonYaz = iso => { if (!iso) return ''; const y = +iso.slice(0, 4), m = +iso.slice(5, 7); return m >= 7 ? `${y}-${y + 1}` : `${y - 1}-${y}`; };
const maddeler = t => String(t || '').split(/\n+/).map(x => x.trim()).filter(Boolean);
const bosluk = (v, n = 40) => v ? esc(v) : '.'.repeat(n);
const otelAdi = id => ((DB().host.oteller || []).find(o => o.id === id) || (DB().ekOteller || []).find(o => o.id === id) || {}).ad || '';
function belgeKutusu(html) { let k = document.getElementById('ufMakbuz'); if (!k) { k = document.createElement('div'); k.id = 'ufMakbuz'; document.body.appendChild(k); } k.innerHTML = html; }
function logoYolu() { return location.pathname.includes('/kafile/') ? 'logo.png' : 'kafile/logo.png'; }

/* ---------------- AYARLAR (tek pencere, bölümler) ---------------- */
ACT.ayarAc = () => {
  Yetki.iste('ayar'); const a = ayar();
  const ta = (ad, r = 4) => `<textarea name="${ad}" rows="${r}" style="width:100%">${esc(a[ad] || '')}</textarea>`;
  const bas = t => `<div class="gen" style="border-top:1px solid var(--cizgi);padding-top:8px;margin-top:4px"><b style="font-size:14px;color:var(--lac)">${t}</b></div>`;
  pencere('Ayarlar – belgeler ve hesaplama', `<div class="ff">
    ${bas('Hesaplama')}${alan('Bebek: yaş <', sayiGiris('bebekYas', a.bebekYas))}${alan('Çocuk: yaş <', sayiGiris('cocukYas', a.cocukYas))}
    <div class="gen not">Yaş paketin gidiş tarihine göre hesaplanır (bebek &lt; 2, çocuk &lt; 12 → 0–1 bebek, 2–11 çocuk).</div>
    ${bas('Firma ve imza')}${alan('Acentanın adı', giris('acentaAd', a.acentaAd))}${alan('Adresi', giris('acentaAdres', a.acentaAdres), 'gen')}
    ${alan('Yetkili adı', giris('yetkiliAd', a.yetkiliAd))}${alan('Yetkili soyadı', giris('yetkiliSoyad', a.yetkiliSoyad))}${alan('Yetkili TC', giris('yetkiliTC', a.yetkiliTC, 'inputmode="numeric" maxlength="11"'))}${alan('İhtilafta yetkili yer', giris('ihtilafYer', a.ihtilafYer))}
    ${bas('Tahsilat makbuzu')}${alan('İlk makbuz numarası', sayiGiris('makbuzBaslangic', a.makbuzBaslangic))}${alan('Makbuzdaki telefonlar', giris('makbuzTel', a.makbuzTel))}${alan('TL hesabı IBAN', giris('ibanTL', a.ibanTL))}${alan('Dolar hesabı IBAN', giris('ibanUSD', a.ibanUSD))}
    ${bas('Umre sözleşmesi (Ek-1)')}${alan('Yemek', giris('umreYemek', a.umreYemek))}${alan('Maddeler 1–6 (her satır bir madde; {sezon} yazılan yere sezon gelir, 7. ve 8. madde kayıttan dolar)', ta('umreMaddeler', 8), 'gen')}
    ${bas('Kültür turu sözleşmesi (Balkan vb.)')}${alan('Fiyata dahil olanlar', ta('turDahil'), 'gen')}${alan('Fiyata dahil olmayanlar', ta('turHaric'), 'gen')}${alan('Şartlar ve notlar', ta('turSartlar', 5), 'gen')}
    ${bas('Yaka kartı')}${alan('Kart başlığı', giris('kartBaslik', a.kartBaslik))}${alan('Tasarım', `<select name="kartTasarim">${Object.entries(KART_TASARIM).map(([k, t]) => opt(k, t.ad, a.kartTasarim)).join('')}</select>`)}
    ${alan('Acil durum kişisi', giris('acilKisi', a.acilKisi))}${alan('Acil durum telefonu', giris('acilTel', a.acilTel, 'inputmode="tel"'))}${alan('Alt yazı', giris('kartAlt', a.kartAlt), 'gen')}
    ${bas('Mesaj şablonları (WhatsApp / SMS)')}${alan('Kayıt bildirimi', ta('msjKayit', 3), 'gen')}${alan('Tahsilat bildirimi', ta('msjTahsilat', 3), 'gen')}
    <div class="gen not">Kullanılabilir alanlar: {ad_soyad} {ad} {soyad} {donem} {paket} {satis_fiyati} {kalan} {gidis_tarihi} {firma_ad} {firma_telefon}; tahsilatta ayrıca {tarih} {tutar} {makbuz_no}. Mesajlar otomatik gitmez; WhatsApp veya SMS uygulaması hazır metinle açılır.</div></div>`, {
    kaydetYazi: 'Ayarları kaydet', kaydet: el => {
      Yetki.iste('ayar'); const v = oku(el);
      const b = sayiOku(v.bebekYas), c = sayiOku(v.cocukYas), m = sayiOku(v.makbuzBaslangic);
      const H = []; if (!(b >= 0) || !(c > 0) || b >= c) H.push('Bebek yaşı çocuk yaşından küçük olmalı'); if (!(m >= 1)) H.push('Makbuz numarası 1 veya büyük olmalı');
      if (v.yetkiliTC && !tcGecerli(String(v.yetkiliTC).replace(/\D/g, ''))) H.push('Yetkili TC kimlik numarası geçersiz');
      if (H.length) { pMesaj(el, H); return false; }
      const db = DB(); db.ayarlar = db.ayarlar || []; let x = db.ayarlar.find(z => z.id === 'genel'); if (!x) { x = { id: 'genel', durum: 'aktif' }; db.ayarlar.push(x); }
      const metin = k => String(v[k] || '').trim();
      Object.assign(x, { bebekYas: b, cocukYas: c, makbuzBaslangic: Math.floor(m), makbuzTel: adDuzelt(v.makbuzTel), ibanTL: adDuzelt(v.ibanTL), ibanUSD: adDuzelt(v.ibanUSD),
        acentaAd: adDuzelt(v.acentaAd), acentaAdres: adDuzelt(v.acentaAdres), yetkiliAd: adDuzelt(v.yetkiliAd), yetkiliSoyad: adDuzelt(v.yetkiliSoyad), yetkiliTC: String(v.yetkiliTC || '').replace(/\D/g, ''), ihtilafYer: adDuzelt(v.ihtilafYer),
        umreYemek: adDuzelt(v.umreYemek), umreMaddeler: metin('umreMaddeler'), turDahil: metin('turDahil'), turHaric: metin('turHaric'), turSartlar: metin('turSartlar'),
        kartBaslik: adDuzelt(v.kartBaslik), kartTasarim: v.kartTasarim, acilKisi: adDuzelt(v.acilKisi), acilTel: adDuzelt(v.acilTel), kartAlt: adDuzelt(v.kartAlt), msjKayit: metin('msjKayit'), msjTahsilat: metin('msjTahsilat') });
      Store.kaydet('Ayarlar'); bildir('Ayarlar kaydedildi');
    }
  });
};

/* ---------------- SÖZLEŞMELER ---------------- */
function sozlesmeVeri(k) {
  const y = yolcuBul(k.yolcuId) || {}; const g = grupBul(k.grupId) || {}; const p = paketBul(k.paketId) || {}; const a = ayar();
  const sr = (DB().sirketler || []).find(x => x.id === g.sirketId) || {}; const dd = yolcuDurum(DB(), k);
  const sig = (DB().maliyetler || []).find(m => m.grupId === g.id && aktif(m) && m.kalem === 'sigorta' && (!(m.paketler || []).length || m.paketler.includes(p.id)));
  const birlikte = DB().katilim.filter(x => x.grupId === g.id && aktif(x) && x.id !== k.id && ((y.birlikte && sade((yolcuBul(x.yolcuId) || {}).ad + ' ' + (yolcuBul(x.yolcuId) || {}).soyad) === sade(y.birlikte)) || (sade((yolcuBul(x.yolcuId) || {}).birlikte || '') === sade((y.ad || '') + ' ' + (y.soyad || '')) && y.ad))).map(kisiAd);
  if (y.birlikte && !birlikte.length) birlikte.push(y.birlikte);
  return { y, g, p, a, sr, dd, sigorta: sig ? ((DB().firmalar.find(f => f.id === sig.firmaId) || {}).ad || sig.ad) : '', birlikte, gidis: p.gidis || g.baslangic, donus: p.donus || g.bitis };
}
function umreSozlesmeHTML(k) {
  const V = sozlesmeVeri(k); const { y, p, a, sr, dd } = V; const sezon = sezonYaz(V.gidis);
  const tur = p.tur === 'yurume' ? 'B' : p.tur === 'yakin' ? 'C' : 'A';
  const kap = odaKap(k.mekke || {}) || ''; const medGece = p.medineGiris && p.medineCikis ? gunFarki(p.medineGiris, p.medineCikis) : '';
  const blok = (h, ad, yemek) => { const sec = h === tur;
    return `<div class="sz-blok"><b>${h}- ${ad}</b> <span class="kutu">${sec ? '☑' : '☐'}</span>${sec && yemek ? ` <span>Yemek: ${esc(a.umreYemek)}</span>` : ''}
      <div class="sz-s"><span>Mekke’de İkamet Edilecek Otelin ismi ve Hareme uzaklığı:</span><span class="d">${sec ? esc(otelAdi(p.mekkeOtelId)) + ' / ' + esc(p.mekkeMesafe || '……') : '…………………………/……………'}</span><span>metre</span></div>
      <div class="sz-s"><span>Medine’de İkamet Edilecek Otelin ismi ve Hareme uzaklığı:</span><span class="d">${sec ? esc(otelAdi(p.medineOtelId)) + ' / ' + esc(p.medineMesafe || '……') : '…………………………/……………'}</span><span>metre</span></div>
      <div class="sz-s"><span>Bir Odada Kaç Kişi Kalınacağı</span><span class="d">${sec ? esc(kap) : '……………………………'}</span><span>kişi</span></div>
      ${h === 'C' ? '<div>İki öğün açık büfe yemek hizmeti verilecektir.</div>' : ''}
      <div class="sz-s"><span>Medine’deki konaklama süresi</span><span class="d">${sec ? esc(medGece) : '……………………………'}</span><span>gün</span></div></div>`; };
  const turAd = { A: 'Servisli normal', B: 'Yürüme mesafeli normal', C: 'Yakın mesafe' }[tur];
  const m = maddeler(a.umreMaddeler).map(x => x.replace(/\{sezon\}/g, sezon));
  const yet = [a.yetkiliAd, a.yetkiliSoyad];
  return `<div class="sozlesme-a4"><div class="sz-bas"><img src="${logoYolu()}" alt="" onerror="this.style.display='none'"><div class="ek">Ek-1</div></div>
    <h3>${esc(sezon)} MEVSİMİ UMRE HİZMET SÖZLEŞMESİ</h3>
    <table class="sz-k"><tr><td>Acentanın Adı</td><td>: ${esc(a.acentaAd || sr.ad || '')}</td></tr><tr><td>Adresi</td><td class="kucuk">: ${esc(a.acentaAdres || sr.adres || '')}</td></tr>
    <tr><td colspan="2"><b>Umre Yolcusunun</b></td></tr><tr><td>Adı ve Soyadı</td><td>: ${esc(kisiAd(k))}</td></tr><tr><td>T.C. Kimlik No</td><td>: ${bosluk(y.tc, 20)}</td></tr>
    <tr><td>Adresi ve Telefon No</td><td>: ${bosluk([y.adres, telefon(y.telefon).goster].filter(Boolean).join(' · '), 80)}</td></tr>
    <tr><td>Beraberindekilerin Adı ve Soyadı</td><td>: ${bosluk(V.birlikte.join(', '), 80)}</td></tr>
    <tr><td colspan="2">Seyahat Sigortası Yapan Acenta/Firmanın Bilgileri ; ${bosluk(V.sigorta, 60)}</td></tr></table>
    <b>Tercih Edilen Konaklama Türü :</b>
    ${blok('A', 'Normal Konaklama (Servisli)', true)}${blok('B', 'Normal Konaklama (Yürüme Mesafeli)', true)}${blok('C', 'Yakın Mesafe Konaklama', false)}
    <ol class="sz-m">${m.map(x => `<li>${esc(x)}</li>`).join('')}
    <li>${fdate(V.gidis)} - ${fdate(V.donus)} tarihleri arasında <b>${turAd}</b> konaklama türü umre için; <b>${dd.satis === null ? '…………' : fmt(dd.satis)} ${esc(dd.satisPb || 'USD')}</b> karşılığında anlaşılmış ve bu sözleşme tarafımızca imzalanmıştır.</li>
    <li>İhtilaf halinde, bu sözleşmenin düzenlendiği <b>${esc(a.ihtilafYer || '…………')}</b> T.C. Mahkemeleri ile İcra Daireleri yetkilidir.</li></ol>
    <div class="sz-imza"><div><b>UMREYE GİDECEK KİŞİNİN/VEKİLİNİN</b><table><tr><td>Adı</td><td>: ${esc(y.ad || '')}</td></tr><tr><td>Soyadı</td><td>: ${esc(y.soyad || '')}</td></tr><tr><td>T.C. Kimlik No</td><td>: ${esc(y.tc || '')}</td></tr><tr><td>Tarih</td><td>: ${fdate(bugun())}</td></tr><tr><td>İmza</td><td>: ……………………</td></tr></table></div>
    <div><b>ACENTA YETKİLİSİNİN</b><table><tr><td>Adı</td><td>: ${esc(yet[0] || '')}</td></tr><tr><td>Soyadı</td><td>: ${esc(yet[1] || '')}</td></tr><tr><td>T.C. Kimlik No</td><td>: ${esc(a.yetkiliTC || '')}</td></tr><tr><td>Tarih</td><td>: ${fdate(bugun())}</td></tr><tr><td>İmza ve kaşe</td><td>: ……………………</td></tr></table></div></div></div>`;
}
function turSozlesmeHTML(k) {
  const V = sozlesmeVeri(k); const { y, g, p, a, sr, dd } = V;
  const oteller = [otelAdi(p.mekkeOtelId), otelAdi(p.medineOtelId)].filter(Boolean).concat(p.mekkeOtelId || p.medineOtelId ? [] : (DB().host.oteller || []).filter(o => o.grupId === g.id).map(o => o.ad)).filter(Boolean);
  const yet = [a.yetkiliAd, a.yetkiliSoyad]; const L = (b, t) => `<b>${b}</b><ol class="sz-m">${maddeler(t).map(x => `<li>${esc(x)}</li>`).join('')}</ol>`;
  return `<div class="sozlesme-a4"><div class="sz-bas"><img src="${logoYolu()}" alt="" onerror="this.style.display='none'"><div class="ek">Paket Tur</div></div>
    <h3>KÜLTÜR TURU HİZMET SÖZLEŞMESİ<br><span style="font-weight:400">${esc(grupAd(g))}</span></h3>
    <table class="sz-k"><tr><td>Acentanın Adı</td><td>: ${esc(a.acentaAd || sr.ad || '')}</td></tr><tr><td>Adresi</td><td class="kucuk">: ${esc(a.acentaAdres || sr.adres || '')}</td></tr>
    <tr><td colspan="2"><b>Katılımcının</b></td></tr><tr><td>Adı ve Soyadı</td><td>: ${esc(kisiAd(k))}</td></tr><tr><td>T.C. Kimlik / Pasaport No</td><td>: ${bosluk([y.tc, y.pasaport].filter(Boolean).join(' / '), 30)}</td></tr>
    <tr><td>Adresi ve Telefon No</td><td>: ${bosluk([y.adres, telefon(y.telefon).goster].filter(Boolean).join(' · '), 80)}</td></tr>
    <tr><td>Beraberindekilerin Adı ve Soyadı</td><td>: ${bosluk(V.birlikte.join(', '), 80)}</td></tr>
    <tr><td>Tur / Paket</td><td>: ${esc(p.ad || grupAd(g))}</td></tr><tr><td>Tarihler</td><td>: ${fdate(V.gidis)} – ${fdate(V.donus)}</td></tr>
    <tr><td>Konaklama</td><td>: ${bosluk(oteller.join(', '), 60)}${odaKap(k.mekke || {}) ? ` · ${odaKap(k.mekke)} kişilik oda` : ''}</td></tr>
    <tr><td>Seyahat sigortası</td><td>: ${bosluk(V.sigorta, 40)}</td></tr>
    <tr><td>Tur bedeli</td><td>: <b>${dd.satis === null ? '…………' : fmt(dd.satis) + ' ' + esc(dd.satisPb || 'USD')}</b> (kişi başı)${a.ibanTL || a.ibanUSD ? ` · IBAN: ${esc([a.ibanTL && 'TL ' + a.ibanTL, a.ibanUSD && 'USD ' + a.ibanUSD].filter(Boolean).join(' · '))}` : ''}</td></tr></table>
    ${L('Fiyata dahil olanlar', a.turDahil)}${L('Fiyata dahil olmayanlar', a.turHaric)}${L('Şartlar', a.turSartlar)}
    <ol class="sz-m" start="${maddeler(a.turSartlar).length + 1}"><li>İhtilaf halinde, bu sözleşmenin düzenlendiği <b>${esc(a.ihtilafYer || '…………')}</b> T.C. Mahkemeleri ile İcra Daireleri yetkilidir.</li></ol>
    <div class="sz-imza"><div><b>KATILIMCININ / VEKİLİNİN</b><table><tr><td>Adı Soyadı</td><td>: ${esc(kisiAd(k))}</td></tr><tr><td>Tarih</td><td>: ${fdate(bugun())}</td></tr><tr><td>İmza</td><td>: ……………………</td></tr></table></div>
    <div><b>ACENTA YETKİLİSİNİN</b><table><tr><td>Adı Soyadı</td><td>: ${esc(yet.filter(Boolean).join(' '))}</td></tr><tr><td>Tarih</td><td>: ${fdate(bugun())}</td></tr><tr><td>İmza ve kaşe</td><td>: ……………………</td></tr></table></div></div></div>`;
}
ACT.sozlesmeAc = d => {
  const k = katilimBul(d.k); if (!k) return; const g = grupBul(k.grupId) || {};
  const tur = d.tur || (g.turTuru && g.turTuru !== 'umre' ? 'kultur' : 'umre');
  const html = tur === 'kultur' ? turSozlesmeHTML(k) : umreSozlesmeHTML(k); belgeKutusu(html);
  $$('.perde').forEach(x => { if ($('.sozlesme-a4', x)) x.remove(); });
  pencere('Sözleşme – ' + kisiAd(k), `<div class="arac"><button class="btn ${tur === 'umre' ? '' : 'ik'}" data-act="sozlesmeAc" data-k="${esc(k.id)}" data-tur="umre">Umre sözleşmesi</button><button class="btn ${tur === 'kultur' ? '' : 'ik'}" data-act="sozlesmeAc" data-k="${esc(k.id)}" data-tur="kultur">Kültür turu sözleşmesi</button></div><div class="makbuz-on">${html}</div>`,
    { butonlar: '<button class="btn" data-act="makbuzYazdir" data-a4="1">Yazdır / PDF</button><button class="btn ik" data-kapat>Kapat</button>' });
};

/* ---------------- YAKA KARTI ---------------- */
const KART_TASARIM = { lacivert: { ad: 'Lacivert', renk: '#1B2F5E', zemin: '#E8EEF9' }, altin: { ad: 'Altın', renk: '#B8862E', zemin: '#FBF3E2' }, zumrut: { ad: 'Zümrüt', renk: '#1F6B4F', zemin: '#E5F3EC' }, sade: { ad: 'Sade (az mürekkep)', renk: '#333', zemin: '#fff' } };
function yakaKartiHTML(k, a, t) {
  const y = yolcuBul(k.yolcuId) || {}; const p = paketBul(k.paketId) || {}; const g = grupBul(k.grupId) || {}; const sr = (DB().sirketler || []).find(x => x.id === g.sirketId) || {};
  const sat = (b, v) => v ? `<div><b>${b}:</b> ${esc(v)}</div>` : '';
  const mk = otelAdi(p.mekkeOtelId), md = otelAdi(p.medineOtelId);
  return `<div class="yaka" style="--r:${t.renk};--z:${t.zemin}"><div class="yk-ust"><b>${esc(a.kartBaslik || 'UMRE KARTI')}</b><span>${esc(a.acentaAd || sr.ad || '')}</span></div>
    <div class="yk-govde"><div class="yk-foto">FOTOĞRAF</div><div class="yk-bilgi"><div class="yk-ad">${esc(kisiAd(k))}</div>${sat('Grup', grupAd(g))}${sat('Mekke', mk && (mk + ((k.mekke || {}).no ? ' · oda ' + k.mekke.no : '')))}${sat('Medine', md && (md + ((k.medine || {}).no ? ' · oda ' + k.medine.no : '')))}${sat('Firma', a.makbuzTel || sr.telefon)}</div>
    <div class="yk-acil"><span>ACİL DURUM</span><b>${esc(a.acilKisi || '')}</b><b>${esc(a.acilTel || '')}</b></div></div><div class="yk-alt">${esc(a.kartAlt || '')}</div></div>`;
}
ACT.yakaKartlari = () => {
  const g = grupBul(ST.grupId); if (!g) throw new Error('Önce grubu seçin');
  const a = ayar(); const t = KART_TASARIM[a.kartTasarim] || KART_TASARIM.lacivert;
  const sec = Object.keys(ST.secili || {}); const ks = DB().katilim.filter(k => k.grupId === g.id && aktif(k) && (!sec.length || sec.includes(k.id)));
  if (!ks.length) throw new Error('Grupta yolcu yok');
  const sayfa = ks.map(k => yakaKartiHTML(k, a, t)).join('');
  belgeKutusu(`<div class="yaka-sayfa">${sayfa}</div>`);
  pencere(`Yaka kartları – ${grupAd(g)} (${ks.length} kart)`, `<div class="not" style="margin-bottom:8px">${sec.length ? 'Seçili yolcular' : 'Gruptaki bütün yolcular'} · 9,5 × 5,5 cm, A4’e 8 kart. Tasarım, acil durum kişisi ve başlık Ayarlar’dan değişir. Fotoğraf alanı boş basılır (fotoğraf saklanmaz).</div><div class="yaka-on">${sayfa}</div>`,
    { butonlar: '<button class="btn" data-act="makbuzYazdir" data-a4="1">Yazdır / PDF</button><button class="btn ik" data-kapat>Kapat</button>' });
};

/* ---------------- MESAJLAR (WhatsApp / SMS, hazır metin) ---------------- */
function mesajDoldur(sablon, k, t) {
  const y = yolcuBul(k.yolcuId) || {}; const g = grupBul(k.grupId) || {}; const p = paketBul(k.paketId) || {}; const a = ayar(); const sr = (DB().sirketler || []).find(x => x.id === g.sirketId) || {}; const dd = yolcuDurum(DB(), k);
  const d = { ad_soyad: kisiAd(k), ad: y.ad || '', soyad: y.soyad || '', donem: grupAd(g), paket: p.ad || '', satis_fiyati: dd.satis === null ? '' : para(dd.satis, dd.satisPb), kalan: dd.kalanPb === null ? '' : para(dd.kalanPb, dd.satisPb),
    gidis_tarihi: fdate(p.gidis || g.baslangic), firma_ad: a.acentaAd || sr.ad || '', firma_telefon: a.makbuzTel || sr.telefon || '', tarih: t ? fdate(t.tarih) : '', tutar: t ? para(num(t.tutar), t.pb) : '', makbuz_no: t ? (t.makbuzNo || '') : '' };
  return String(sablon || '').replace(/\{(\w+)\}/g, (m, x) => x in d ? d[x] : m);
}
ACT.mesajAc = d => {
  const k = katilimBul(d.k); if (!k) return; const t = d.t ? DB().tahsilatlar.find(x => x.id === d.t) : null; const y = yolcuBul(k.yolcuId) || {};
  const metin = mesajDoldur(t ? ayar().msjTahsilat : ayar().msjKayit, k, t); const tel = telefon(y.telefon);
  pencere((t ? 'Tahsilat mesajı – ' : 'Kayıt mesajı – ') + kisiAd(k), `<div class="not" style="margin-bottom:6px">Mesaj otomatik gitmez. Düğmeye basınca WhatsApp ya da SMS uygulaması bu metinle açılır; siz “Gönder”e basarsınız.</div>
    <textarea data-msj rows="5" style="width:100%">${esc(metin)}</textarea><div class="not">${tel.goster ? 'Telefon: ' + esc(tel.goster) : 'Bu yolcunun telefonu kayıtlı değil.'}</div>`, {
    butonlar: tel.wa ? `<a class="btn" data-msjwa target="_blank" rel="noopener" href="https://wa.me/${tel.wa}?text=${encodeURIComponent(metin)}">WhatsApp</a><a class="btn ik" data-msjsms href="sms:+${tel.wa}?&body=${encodeURIComponent(metin)}">SMS</a><button class="btn ik" data-kapat>Kapat</button>` : '<button class="btn ik" data-kapat>Kapat</button>',
    acilinca: p => { const ta = $('[data-msj]', p); ta.addEventListener('input', () => { const w = $('[data-msjwa]', p), s = $('[data-msjsms]', p); if (w) w.href = `https://wa.me/${tel.wa}?text=${encodeURIComponent(ta.value)}`; if (s) s.href = `sms:+${tel.wa}?&body=${encodeURIComponent(ta.value)}`; }); }
  });
};
