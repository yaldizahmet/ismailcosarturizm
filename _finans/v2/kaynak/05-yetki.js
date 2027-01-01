'use strict';
/* =====================================================================
   UMRE FİNANS V1.6 – KATMAN 5: YETKİ KANCALARI
   ÖNEMLİ: Buradaki kontroller yalnızca arayüz kolaylığıdır, güvenlik DEĞİLDİR.
   Gerçek yetki veritabanında uygulanır (veritabani/002_yetki_ve_guvenlik.sql: RLS + tetikleyiciler).
   ===================================================================== */
const YETKILER = { ayar: 'Finans ayarları (yaş sınırları, makbuz)',
  finans_goruntule: 'Finans ekranlarını görüntüleme',
  maliyet_giris: 'Paket ve maliyet girişi',
  satis_giris: 'Yolcu satış bedeli girişi',
  tahsilat_giris: 'Yolcu tahsilatı / iadesi',
  firma_odeme: 'Firma ödemesi',
  kasa_banka: 'Kasa-banka hesabı, transfer, diğer gelir-gider',
  alis_fiyati: 'Tedarikçi alış fiyatlarını görme',
  kar_zarar: 'Kâr-zarar görme',
  excel_disa: 'Excel / PDF dışa aktarma',
  kur_duzenle: 'Döviz kurunu elle değiştirme',
  iptal_islem: 'Finans kaydı iptal etme',
  toplu_aktarim: 'Excel ile toplu aktarım ve aktarımı geri alma (yönetici onayı)'
};
const ROLLER = {
  yonetici: { ad: 'Yönetici', yetkiler: Object.keys(YETKILER) },
  muhasebe: { ad: 'Muhasebe', yetkiler: ['finans_goruntule', 'tahsilat_giris', 'firma_odeme', 'kasa_banka', 'alis_fiyati', 'kar_zarar', 'excel_disa', 'kur_duzenle', 'satis_giris'] },
  operasyon: { ad: 'Operasyon', yetkiler: ['finans_goruntule', 'maliyet_giris', 'alis_fiyati'] },
  satis: { ad: 'Satış', yetkiler: ['finans_goruntule', 'satis_giris', 'tahsilat_giris'] },
  rehber: { ad: 'Rehber', yetkiler: [] },
  yolcu: { ad: 'Yolcu / misafir', yetkiler: [] }
};
const Yetki = {
  /* Kullanıcı ana sistemden gelir. yetkiler listesi verilmişse o kullanılır; yoksa rol tablosu. */
  liste() { const u = Store.kullanici(); return u.yetkiler || (ROLLER[u.rol] || { yetkiler: [] }).yetkiler; },
  var(y) { return this.liste().includes(y); },
  sirketler() { const u = Store.kullanici(); return u.sirketler || []; },
  sirketVar(id) { return !id || this.sirketler().includes(id) || this.sirketler().includes('*'); },
  iste(y) { if (!this.var(y)) throw new Error('Bu işlem için yetkiniz yok: ' + YETKILER[y]); }
};
