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

## V2.1 – Hazır paketler ve basit Excel (01.01.2027)
Amaç veri girişini azaltmak; yeni menü yok, her şey mevcut ekranlarda.

**Yeni organizasyon akışı:** Admin › Gruplar'da grubu aç → Grup Düzenle › "Paketler, program ve maliyetler" →
1. **Paketler › Hazır paket seç** (7 gece 8 gün, 9 gece 10 gün, 13 gece 14 gün, 19 gece 20 gün, 20 gece 21 gün, Özel süreli). Gruba kopya paket açılır.
2. Gidiş tarihi + gece sayıları + şehir sırası (önce Mekke / önce Medine) → otel giriş-çıkış, dönüş, süre ve uçuş tarihleri önerilir; elle düzeltilebilir. Otelleri seç (kayıtlı oteller listesinden ya da "+ Yeni otel ekle").
3. Uçuş bilgileri aynı formda.
4. Grupta hiç hizmet yoksa ilk hazır pakette 13 standart hizmet fiyatsız listelenir. Kullanılmayanın işaretini paket formundaki "dahil hizmetler"den kaldır (hiçbir pakete dahil olmayan hizmet maliyete ve "eksik"e girmez). Fiyat, firma, para birimi ve hesaplama Maliyetler bölümünde.
5. Satış: yetişkin/çocuk/bebek + **oda tipine göre** (tek … altı ve üzeri, ilave yatak, yataksız çocuk, özel). Yolcuya paket ve oda tipi atanınca satış kendiliğinden gelir; paket fiyatı değişince paketten gelen satışlar güncellenir, elle girilen (kişiye özel) satış değişmez.
6. **Program › Hazır program seç** (gün sırasına göre şablon; 1. gün tarihi seçilir). Bir grubun programı "Programı şablon olarak kaydet" ile şablona dönüşür.
7. **Basit Excel** (tek sayfa, 18 sütun; paket/yolcu tipi/oda tipi açılır liste; mevcut yolcular dolu gelir) → Yolcular › "Excel yükle". Otel, tarih, yemek, uçuş, program ve hizmet maliyeti paketten gelir.
8. Önizle ve onayla (mevcut aktarım sihirbazı: mükerrer engeli, aktarım geçmişi, geri alma).

**Şablonlar:** finans belgesinde `paketSablonlari`, `programSablonlari`. Otel ve fiyat şablona yazılmaz. Şablon değişikliği açılmış paketleri/programları etkilemez. Silinmez, iptal edilir.
**Veritabanı:** `_supabase/sql/20270101010000_finans_v21_sablonlar.sql` — yalnız `finans_v2_izinli()`: operasyon rolüne iki şablon bölümü açılır.
**Geri dönüş:** kod tarafı `git revert`; veritabanı tarafında önceki `finans_v2_izinli()` tanımı `20261231230000_finans_v2_misafir_dekont.sql` içindedir (yeniden çalıştırmak yeterli). Veri silinmez.
**Testler:** `_finans/v2/test/hazir-paket-testi.py` (37 kontrol), `sql-v2-testi.sh` (şablon izinleri dahil).
**Bilinçli olarak eklenmeyenler:** kâr marjı/yüzde, hızlı teklif, teklif arşivi, organizasyon kapatma, 20 sayfalık Excel, ayrı otel bankası menüsü, otel görselleri (sistemde otel görseli tutulmuyor).

## V2.3 birleşimi – Ümit Bey'in V2.3'ü + bizdeki ekler (dal: v23-birlesim, YAYINDA DEĞİL)
Finans tarafında Ümit Bey'in V2.3'ü esastır. V2.1'deki hazır paket şablonları (`paketSablonlari`) ve 18 sütunlu basit Excel kaldırıldı; yerlerine:
- **Hazır Paketler** ekranı (Gruplar › 📦 Hazır Paketler ya da Paketler › "Hazır paketleri düzenle"): süre, gece, varsayılan oteller, oda fiyatları, satış (oda tipine göre), hizmet maliyetleri. Paketler › "📦 Hazır paketten ekle" → Organizasyon Excel'i önizleme/onay/geri alma yolundan geçer.
- **Yolcu Excel'i** (21 sütun, boş/dolu indir, yükle; yolcuya özel uçuş), **Yeni kayıt** (pasaport MRZ okuma; tesseract.js 5.1.1 sabit sürüm, fotoğraf tarayıcıdan çıkmaz), **makbuz**, **sözleşme/yaka kartı/mesaj şablonları**, **Ayarlar** (yalnız yönetici).
Bizden V2.3'ün üzerine taşınanlar:
- **Medine'den başlama**: hazır pakette ve paket formunda "Program hangi şehirden başlıyor". Hazır paketten eklenen pakette tarihler buna göre hesaplanır.
- **Paket formunda tarih önerisi**: yeni pakette gidiş = grup başlangıcı; gece sayılarından otel giriş-çıkış, dönüş, süre, uçuş tarihleri önerilir; elle değiştirilen alan korunur.
- **Kullanılmayan hizmet** kuralı (hiçbir pakete dahil olmayan hizmet maliyete/eksiklere girmez) ve Maliyetler'deki not.
- **Hazır program** (`programSablonlari`): pakete özel satır artık paket ADIYLA saklanır (`paketAdlari`); başka grupta aynı adlı pakete, yoksa bütün paketlere uygulanır. Kaynak: `kaynak/09b-hazir-program.js`.
- **Ortak otel listesi** (admin.html, tek sürüm); V2.3'teki ayrı otel hafızası alınmadı.
Canlı veri uyumu: eski `p.odaSatis` {tek,iki,uc,dort…} okunur (`paketOdaFiyatlari`), paket formunda yeni alanlarda görünür, kaydedilince `p.satis.oda` {1..6} biçimine taşınır. `sablonId` ve `satisKaynak` korunur.
**Veritabanı:** `_supabase/sql/20270101030000_finans_v23.sql` (UYGULANMADI) — `finans_v2_izinli()`: operasyona `hazirPaketler` (+`programSablonlari`, `paketSablonlari` korunur); `ayarlar` yalnız yönetici. `misafir_paketim`: yolcuya özel uçuş (tarih/kalkış/varış) paketinkinin yerine; pasif grupta yine boş. Tablo değişmez.
**Testler:** `hazir-paket-testi.py` (26 kontrol, V2.3 ile yeniden yazıldı), `sql-v2-testi.sh` (V2.3 izinleri ve yolcuya özel uçuş dahil).
Ümit Bey'in modül testlerinde 6 kontrol eski V2 beklentisiyle çakışır (maliyetler "gerçekleşen" olmadan kâr yazılmaz kuralı, V2.3'ün bilinçli değişikliği); birleşimden kaynaklanmaz, aynı sonuç onun değiştirilmemiş sürümünde de var.
