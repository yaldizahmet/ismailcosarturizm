# Umre Finans V1.4 – Hesaplama Kuralları

Bu kurallar prototipin `01-motor-cekirdek.js`, `02-teklif-motoru.js` ve `06-raporlama.js` katmanlarında uygulanmaktadır. Sunucu tarafında **birebir** aynı sonucu vermelidir. Doğrulama için `test/motor-test.js` dosyasını ve `TEST-RAPORU.md` dosyasındaki elle hesaplanmış senaryoları kullanın.

- Ana raporlama para birimi **USD**'dir.
- `kur` = 1 USD kaç birim. `USD = tutar / kur`.
- Her kaydın kuru kayıt anında sabitlenir. Güncel kur yalnız **yeni** kayıtlara varsayılan olarak gelir.

## 1. Yolcu satışı ve borcu

- **Brüt satış:** `brüt = max(0, satış fiyatı − indirim + ek hizmet)`. Yalnız ücretli yolcuda geçerlidir; ücretsiz yolcu ve personel 0'dır.
- **Net satış:**
  - İptal edilmiş ücretli yolcuda `net = iptal kesintisi`.
  - Aksi hâlde `net = brüt`.
- **Satışın USD karşılığı:** `net / satış kuru`. Satış kuru yolcu kaydında sabittir.
- **Tahsilatın yolcu dövizine çevrilmesi:**
  - Tahsilat dövizi yolcunun satış dövizi ile aynıysa tutar olduğu gibi alınır.
  - Farklıysa `tahsilatın USD karşılığı (işlem kuruyla) × yolcunun satış kuru` alınır.
- **İşaret:** İade ve ters kayıt eksi sayılır.
- **Kalan borç:** `kalan = net − Σ tahsilat (yolcu dövizinde)`. Eksi değer fazla ödemedir; iade edilecek tutar olarak gösterilir.
- **Kalanın USD karşılığı:** `kalan / satış kuru`.
- **Tahsilat satış gelirini değiştirmez.**

## 2. Yolcu sayıları

- **Hangi sayılar kullanılır:** Organizasyonda kayıtlı aktif yolcu varsa **kayıtlı sayılar**, yoksa **planlanan sayılar** kullanılır.
- **Toplam yolcu:** ücretli + ücretsiz. Personel ve iptal edilen yolcu bu sayıya katılmaz.
- **Maliyete esas kişi:** yolcu + personel. Personel **bir kez** eklenir.
- **Yaş grubu:** Doğum tarihi varsa organizasyonun gidiş tarihine göre belirlenir: bebek < 2, çocuk < 12, yetişkin ≥ 12.

## 3. Maliyet satırı

### Kategoriler

| Kod | Kategori |
|---|---|
| A | Uçak |
| B | Vize ve kart |
| C | Mekke otel |
| D | Medine otel |
| E | Transfer ve ulaşım |
| F | Ziyaret |
| G | Yemek |
| H | Personel |
| I | Yolcu malzemeleri |
| J | Satış ve pazarlama |
| K | Genel |

### Hesaplama tipleri

| Tip | Formül |
|---|---|
| Otel, yemek, harcırah | adet × gün (gece) × birim fiyat. Otel konaklamasında gece = çıkış − giriş tarihi; fiyat **oda başı ve gecelik** |
| Vize, kart, uçak, transfer, tren, personel, adet | adet × birim fiyat |
| Diğer | doğrudan tutar (birim fiyat) |
| Komisyon (%) | net satış (USD) × oran / 100 (USD) |

- **Tahmini ve gerçekleşen ayrı:** Tahmini toplam tahmini birim fiyatla, gerçekleşen toplam gerçek birim fiyatla hesaplanır. **Kâr-zarar gerçekleşen maliyetle hesaplanır.**
- **USD karşılığı:** toplam / satır kuru.
- **Ödenen:** Satıra bağlı ödemeler maliyet dövizine çevrilip toplanır. Ödeme aynı dövizdeyse tutar; farklıysa `ödemenin USD karşılığı × satır kuru`.
- **Kalan borç:** `kalan = gerçekleşen toplam − ödenen`. USD karşılığı: `kalan / satır kuru`.
- **Ödeme maliyeti değiştirmez.**
- **Kesin satırlar:** "Kesin" işaretli satır, yolcu sayısı değişince otomatik güncellenmez.
- **Varsayılan döviz:** Yeni manuel satır USD'dir. Fiyat bankasından gelen satır kendi dövizini korur.

## 4. Organizasyon kâr-zararı

| Kalem | Formül |
|---|---|
| Net satış | Σ yolcu net satışı (USD) |
| Gerçekleşen maliyet | Σ satır gerçekleşen (USD) |
| Kâr | net satış − gerçekleşen maliyet |
| Kâr marjı | kâr / net satış × 100 (net satış 0 ise 0) |
| Toplam tahsilat | Σ işaretli tahsilat USD karşılığı (işlem kuruyla) |
| Toplam ödeme | Σ ödeme USD karşılığı |
| Nakit akışı | toplam tahsilat − toplam ödeme |
| Kalan yolcu alacağı | Σ yolcu kalan borcu (USD) |
| Kalan firma borcu | Σ satır kalan borcu (USD) − Σ maliyet satırına bağlanmamış ödemeler (avans) |
| Kişi başı maliyet | gerçekleşen maliyet / toplam yolcu |
| Ücretli yolcu başı maliyet | gerçekleşen maliyet / ücretli yolcu |
| Ücretli yolcu başı kâr | kâr / ücretli yolcu |

- **Geçici sonuç:** Tahmini tutarı olup gerçekleşen maliyeti 0 olan satır varsa ya da hiç gerçekleşen maliyet yokken satış/tahmini maliyet varsa sonuç **geçicidir**. Ekranda ve Excel'de "GEÇİCİ" olarak gösterilir.
- **Kur farkı** iki parçadan oluşur:
  - Yolcunun satış dövizindeki (USD dışı) tahsilatlar: `işaret × (tutar / işlem kuru − tutar / satış kuru)`
  - Maliyet dövizindeki (USD dışı) ve satıra bağlı firma ödemeleri: `tutar / maliyet kuru − tutar / ödeme kuru`
  - Pozitif değer kazanç, negatif değer kayıptır.

## 5. Maliyet ve kârlılık analizi (bilgi amaçlı)

Bu analiz **toplam maliyete eklenmez**.

- **Kişi başı ortak gider:** (gerçekleşen maliyet − personel giderleri [H]) / (yolcu + personel)
- **Ücretsiz yolcu maliyeti:** ücretsiz yolcu × kişi başı ortak gider
- **Personel maliyeti:** personel × kişi başı ortak gider + personel giderleri
- **Boş yatak:** Şehir bazında hesaplanır.
  - satın alınan yatak-gece = Σ oda × kapasite × gece
  - ihtiyaç = (yetişkin + çocuk + personel) × şehir gecesi
  - boş = max(0, satın alınan − ihtiyaç)
  - maliyet = boş × (otel maliyeti / satın alınan yatak-gece)
  - Gerçekleşen yoksa tahmini kullanılır ve "tahmini" olarak belirtilir.
- **Kullanılmayan oda:** (oda − kullanılan oda) / oda × satır maliyeti
- **İptal:** iptal maliyeti, iptal kesintisi (gelir) ve iadeler ayrı ayrı gösterilir.
- **Oda tipi kârlılığı:**
  - Otel maliyeti ilgili kapasitedeki otel satırlarından ücretli yatak payı kadar alınır.
  - Diğer giderler kişi başı eşit dağıtılır.

## 6. Firma, kasa ve banka

- **Firma borcu:** firmaya bağlı gerçekleşen maliyet. Firma kalanı, satırların kalanından bağlantısız avanslar düşülerek bulunur.
- **Hesap bakiyesi:** açılış + girişler (tahsilat) − çıkışlar (iade, ters kayıt, ödeme) ± transferler.
- **Döviz eşleşmesi:** Hesabın dövizi işlemin dövizi ile aynı olmalıdır.
- **Transfer ve döviz alım-satımı** gelir ya da gider değildir.

## 7. Hızlı teklif

- **Otel fiyatı:** Gece gece bulunur. Geçerli tarihli kayıtlardan özel dönem fiyatı normal fiyata göre önceliklidir. Geçerli fiyatı olmayan gece varsa **hesap durur**; sıfır kullanılmaz.
- **Oda maliyeti:** Σ dönem (oda fiyatı × gece / kur). Toplam otel = Σ oda adedi × oda maliyeti + ilave yatak + çocuk/bebek konaklama ücretleri.
- **Hizmetler:**
  - Kişi başı: fiyat × adet (× gün)
  - Grup giderleri (araç, rehber): adet × fiyat (× gün). Grup giderleri yetişkin + çocuk (ya da yalnız yetişkin) sayısına eşit bölünür; bebeğe yansıtılmaz.
- **Yerleşim:** Yetişkinler, sonra yataklı çocuklar odalara sırayla yerleşir. Boş yatak politikası "yolculara yansıt" ise oda maliyeti dolu yatak sayısına, "firma üstlenir" ise kapasiteye bölünür.
- **Kâr yöntemleri:**
  - kişi başı sabit
  - grup başı sabit (kâr eklenen kişilere bölünür)
  - maliyet üzerine %
  - hedef marj (satış = maliyet / (1 − marj))
  - elle yetişkin satış fiyatı

  Çocuk ve bebeğe kâr eklenip eklenmeyeceğini kullanıcı seçer.
- **Yuvarlama:** Kişi başı satış fiyatı 10, 25, 50 veya 100 USD katına yukarı yuvarlanabilir.
- **Kaydedilen teklif** o anki fiyatların kopyasını saklar; fiyat bankası değişikliği eski teklifi değiştirmez.
- **Müşteri metni ve PDF** maliyet, kâr ve tedarikçi bilgisi içermez.

## 8. Kapalı organizasyon

- **İlk kapanış tarihi** (`closed`) bir kez yazılır. Yeniden açma ve tekrar kapatma bu tarihi ve ilk kapanış raporunu değiştirmez.
- **Düzeltmeler:** Kapanıştan sonra yapılan düzeltmeler güncel sonucu değiştirir. Ekranda ilk kapanış / güncel / fark birlikte gösterilir.
- **İlk kapanış Excel raporu**, kapanış anındaki kayıt kopyasından aynı formüllerle üretilir.

## 9. Excel finans dosyası (20 sayfa)

- **Tek hesaplama kaynağı** "06 - Tüm Maliyetler" sayfasıdır. 07–12 numaralı sayfalar bu sayfaya bağlantılıdır ve toplama girmez.
- **Formüller:** Gerçek Excel formülleri kullanılır (oda × gece × fiyat, döviz karşılıkları, kâr, marj, kalan borçlar, tahsilat − ödeme…). Formül hücrelerinde uygulamanın değeri önbellek olarak bulunur; Excel açılışta yeniden hesaplar.
- **Doğrulama:** Test organizasyonunda 1346 ve regresyonda 1378 formül hücresi LibreOffice ile yeniden hesaplatıldı; sonuçlar uygulamayla birebir tuttu.
