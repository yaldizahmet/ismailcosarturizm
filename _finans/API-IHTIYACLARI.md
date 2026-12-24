# Umre Finans V1.4 – API İhtiyaçları

Bu belge, finans modülünün admin paneli sunucusundan ihtiyaç duyduğu **işlemleri** tanımlar.

- **Yol adları öneridir:** URL yolları, istek/yanıt biçimi ve kimlik doğrulama yöntemi admin panelinin mevcut yapısına göre belirlenmelidir.
- **Varsayım yok:** Mevcut uç noktalar hakkında varsayım yapılmamıştır.
- **Yetki:** Köşeli parantez içindeki yetki adları `YETKI-MATRISI.md` ile aynıdır ve **her uç noktada sunucuda** kontrol edilmelidir.

## 1. Genel gereksinimler

- **Kimlik:** Bütün istekler admin oturumuyla kimliği doğrulanmış kullanıcıyla yapılır. Kullanıcı kimliği işlem geçmişine yazılır.
- **Transaction:** Yazma işlemleri veritabanı transaction'ı içinde yapılır. Özellikle şunlar kısmen kaydedilmemelidir: toplu aktarım, geri alma, kapanış, aile toplu ödemesi, otel konaklamasının fiyat dönemlerine bölünmesi.
- **Eşzamanlı düzenleme:** Kayıtlarda sürüm alanı (iyimser kilit) önerilir; çakışmada 409 benzeri bir yanıt verilir.
- **Mükerrer gönderim:** Tahsilat, ödeme ve aktarım isteklerinde tekrar gönderim anahtarı (idempotency key) önerilir.
- **Hesap tekrarı sunucuda:** Sunucu, istemciden gelen hesaplanmış toplamlara güvenmez. Satış, maliyet, kâr ve USD karşılıklarını `HESAPLAMA-KURALLARI.md` dosyasına göre kendisi hesaplar.
- **Kur sabitlenir:** Kayıt anında gelen kur saklanır. Güncel kur değişikliği geçmiş kayıtlara uygulanmaz.
- **Varsayılan döviz ve onay:** Yeni manuel maliyetin varsayılan dövizi USD'dir. Döviz alanı boş bir kayıt, kullanıcı onayı olmadan kesinleşmez.
- **Kapalı organizasyon:** Kapalı organizasyonu etkileyen her yazma isteği `kapali_duzeltme` yetkisi ve boş olmayan bir `gerekce` alanı gerektirir. Sunucu bu gerekçeyi ve eski/yeni değerleri işlem geçmişine yazar.
- **Hata mesajları:** Türkçe ve alan bazlı olmalıdır.

## 2. Bağlantılı mevcut kayıtlar (okuma)

Bu bölümdeki işlemler mevcut admin verisinden okur. Kayıtlar finans modülünde **yeniden oluşturulmaz**.

| İşlem | Amaç | Yetki |
|---|---|---|
| Müşteri / kişi ara (ad, TC, pasaport, telefon) | Excel aktarımı ve yolcu eklemede mükerrer kişi oluşmasını önlemek | finans_goruntule |
| Organizasyon listesi ve detayı | Finans tarafının bağlanacağı organizasyon | finans_goruntule |
| Organizasyon katılımcıları | Katılım listesi (finans bilgileri buna bağlanır) | finans_goruntule |
| Gruplar | Aile/grup toplu ödemesi | finans_goruntule |
| Kullanıcılar ve rehberler | Personel, işlem geçmişindeki kullanıcı adı | finans_goruntule |
| Oturumdaki kullanıcının yetkileri | Arayüzün `Auth.provider` bağlantısı (yalnız görünüm içindir; sunucu her istekte tekrar kontrol eder) | – |

## 3. Finans kayıtları

### Organizasyon finansı

| İşlem | Yetki |
|---|---|
| Finans özetini getir (kâr-zarar, sayılar, analiz, geçici sonuç bilgisi) | finans_goruntule; kâr alanları için kar_zarar |
| Planlanan sayıları güncelle | maliyet_giris |
| Organizasyonu kapat (kontrol uyarıları + ilk kapanış raporunu yaz) | org_kapat |
| Yeniden aç (ilk kapanış tarihi ve raporu korunur) | org_kapat |
| İlk kapanış raporunu getir / Excel'ini üret | kar_zarar, excel_disa |
| Düzeltme başlat (`gerekce` zorunlu) | kapali_duzeltme |

### Katılım satış bilgisi

| İşlem | Yetki |
|---|---|
| Satış fiyatı, indirim, ek hizmet, döviz/kur, tür, yaş grubu, oda, iptal ve kesinti bilgisini güncelle | maliyet_giris veya ayrı bir satış yetkisi (karar verilecek) |
| Toplu düzenleme (seçili katılımlar) | aynı |

### Tahsilat

| İşlem | Yetki |
|---|---|
| Listele | finans_goruntule |
| Ekle | tahsilat_giris |
| Düzelt / sil (açık organizasyonda); kapalıda gerekçeyle | tahsilat_giris (+ kapali_duzeltme) |
| Aile/grup toplu ödemesi (tek transaction, dağıtım satırları) | tahsilat_giris |

### Maliyet satırı

| İşlem | Yetki |
|---|---|
| Listele (alış fiyatlarıyla) | alis_fiyati |
| Ekle / düzelt / sil / kesin işaretle | maliyet_giris (+ kapali_duzeltme) |
| Otel konaklaması ekle (fiyat bankasından dönem bölme ile) | maliyet_giris |
| Yolcu sayısına göre adet güncelleme önerisi + onaylı güncelleme | maliyet_giris |

### Firma ve firma ödemesi

| İşlem | Yetki |
|---|---|
| Firma listesi / ekle / düzelt | firma_odeme |
| Firma ödemesi ekle / düzelt / sil; avans (maliyet bağlantısız) | firma_odeme (+ kapali_duzeltme) |
| Firma hesap özeti | firma_odeme |

### Kasa, banka ve transfer

| İşlem | Yetki |
|---|---|
| Hesaplar ve bakiyeler | finans_goruntule |
| Hesap hareketleri | finans_goruntule |
| Transfer / döviz alım-satım | finans_goruntule (öneri: ayrı yetki) |

### Fiyat bankaları ve teklif

| İşlem | Yetki |
|---|---|
| Otel ve hizmet fiyatları listele / ekle / düzelt | alis_fiyati |
| Teklif hesapla (sunucu tarafı hesap önerilir) | teklif; maliyet alanları alis_fiyati, kâr alanları kar_zarar |
| Teklif kaydet (fiyat kopyasıyla) / arşiv / durum | teklif |
| Kabul edilen teklifi organizasyona bağla | teklif + maliyet_giris |
| Müşteri teklif çıktısı (maliyet içermez) | teklif |

## 4. Excel

| İşlem | Yetki |
|---|---|
| Liste dışa aktarma (filtreli / tüm) | excel_disa + ilgili görüntüleme yetkisi |
| Organizasyon finans dosyası (20 sayfa). Sunucuda üretilebilir veya istemcide üretilip yetki sunucuda doğrulanır. | excel_disa + kar_zarar + alis_fiyati |
| Toplu aktarma – ön izleme: dosyayı işle, eşleştir, mükerrer ve eksik bilgiyi (kur, hesap, **para birimi**) raporla. Kayıt yapmaz. | ilgili giriş yetkisi |
| Toplu aktarma – kesinleştir: tek transaction; eksik bilgi onayı olmadan reddedilir; kapalı organizasyonda gerekçe ister | ilgili giriş yetkisi |
| Aktarımı geri al: bağlantısız kayıtları sil; bağlantılı finansal kayıtlarda ters kayıt | ilgili giriş yetkisi |

## 5. İşlem geçmişi

- **Okuma:** Organizasyon bazında okunur. `finans_goruntule` yetkisi gerekir.
- **Yazma:** Yalnız sunucu yazar. İstemciden doğrudan yazma uç noktası **olmamalıdır**.
- **İçerik:** zaman, kullanıcı, kayıt türü ve kimliği, işlem, değişen alanların eski/yeni değerleri, kapalı organizasyon bilgisi, gerekçe.

## 6. Prototipteki karşılıkları

| İhtiyaç | Prototipteki yer |
|---|---|
| Veri okuma/yazma | `Store.adapter.read/write` (03) – entegrasyonda yukarıdaki işlemlere bölünecek |
| Yetki sorgusu | `Auth.can(perm)` ve `Auth.setProvider({can})` (04) |
| İşlem geçmişi | `Audit.capture()` ve `Audit.forOrg()` (03) – sunucuya taşınacak |
| Kapalı organizasyon gerekçesi | `Corr` (03) ve `closedGuard()` (07) |
| Hesaplama | `orgPL`, `paxCalc`, `costCalc`, `vendorCalc`, `accMoves`, `orgAnalysis`, `calcQuote`, `makeCloseSnap` (01–02) |
| Finans dosyası | `orgWorkbook(org)` ve `XW.build(...)` (05–06) |
