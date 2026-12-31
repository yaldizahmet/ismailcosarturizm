# Yeni Finans ve Maliyet modülü (Umre Finans V2)

Eski finans modülü **olduğu gibi kalır**: `admin-finans.html`, `admin-finans-test.html`, `_finans/kaynak`, belge 1 ve 2, `finans_kaydet()`.

| | Sayfa | Finans belgesi |
|---|---|---|
| Canlı | `admin-finans-v2.html` (admin'den `?grup=<kafile id>` ile o grup açılır) | `finans_belge` id **3** |
| Test | `admin-finans-v2-test.html` (kırmızı TEST şeridi) | `finans_belge` id **4** |

## Dosyalar
- **`_supabase/sql/20261231210000_finans_v2_belge.sql`:**
  - belge 3 ve 4;
  - `finans_v2_kaydet()`: silme yasağı, iptal geri açılamaz, rol bazlı yazma, sürüm kontrolü, değiştirilemez sürüm kopyaları;
  - `finans_v2_test_yenile()`.
- **`_supabase/sql/20261231230000_finans_v2_misafir_dekont.sql`:**
  - program satırları için operasyon izni;
  - `misafir_paketim()`: misafire yalnız kendi paketi, fiyatsız, sunucuda filtrelenmiş;
  - `finans-dekont` deposu.
- **`_finans/v2/kaynak/`:** modül kaynağı. Derleme: `python3 _araclar/finans_v2_derle.py`.
- **`_finans/v2/ismailcosar-baglantisi.js`:** gerçek tablolarla bağlantı (kafileler, kafile_katilimcilar, musteriler, finans_belge, depo).
- **`kafile/index.html`:** "Paketiniz" kartı ve pakete göre program. Sunucu fonksiyonu yoksa sessizce atlanır.
- **`_finans/v2/GERI-DONUS.sql`:** yeni modülün yazmasını ve misafir fonksiyonunu kapatır. Veri silinmez.
- **`_finans/v2/test/`:** `bash _finans/v2/test/hepsini-calistir.sh` komutuyla çalışır. Yerel PostgreSQL gerekir; veritabanı yoksa `SQL_ATLA=1` ile çalıştırın.
  - `_test/calistir.sh` de bu testlerin veritabanı gerektirmeyen bölümünü çalıştırır.

## Ana sistemle ilişki
- **Okunan tablolar:**
  - `kafileler` (aktif gruplar ve finans kaydı olan gruplar);
  - `kafile_katilimcilar`;
  - `musteriler` (ad, telefon, doğum tarihi);
  - `kafileler.oteller`.
- **Yazılan tek şey:** gruba **yeni** eklenen kişi. Admin panelindeki toplu eklemeyle aynı kural uygulanır: `musteriler` ve `kafile_katilimcilar` tablolarına insert yapılır.
- **Hiç değişmeyenler:** mevcut müşteri, katılımcı, grup, grup kodu, kişisel erişim kodu, otel, program ve bilet kayıtları.
- **Ana sistemde karşılığı olmayan bilgiler** finans belgesinde tutulur:
  - grubun şirketi (`grupAyarlari`);
  - TC, pasaport, pasaport geçerlilik ve uyruk (`katilim[].kimlik`);
  - finans otel listesi (`ekOteller`);
  - pakete göre gün gün program (`programlar`);
  - Excel aktarım geçmişi (`aktarimlar`).

## Roller (sunucuda zorunlu)

| Rol | Değiştirebildiği |
|---|---|
| yonetici | hepsi (Excel aktarımı, aktarım geçmişi ve geri alma dahil) |
| muhasebe | tahsilat, firma ödemesi, kasa/banka, transfer, diğer gelir-gider, maliyet, firma, hizmet |
| operasyon | paket, maliyet, firma, hizmet, program, grubun şirketi, finans otel listesi |
| satis | tahsilat |
| hepsi | yolcunun paket/satış kaydı (`katilim`), kur |

Rehber ve misafir finans belgesini okuyamaz (RLS).

## Canlıya geçiş
Site GitHub Pages'ten ana daldan yayınlanır; ana dala birleştirmek yayına almak demektir.

1. Yedek alın.
2. İki SQL dosyasını sırayla uygulayın.
3. Yerelde (`python3 -m http.server`) `admin-finans-v2-test.html` sayfasını deneyin.
4. Onaydan sonra "Canlıya geçiş" commit'iyle (`admin.html`: menü bağlantısı ve Grup Düzenle düğmesi) birlikte ana dala birleştirin.

Geri dönüş: o commit'i `git revert` ile geri alın; gerekirse `GERI-DONUS.sql` çalıştırın.
