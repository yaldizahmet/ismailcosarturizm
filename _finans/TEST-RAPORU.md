# Umre Finans V1.4 – Test Raporu

Tarih: 09.12.2026 · Test edilen dosya: `UMRE-FINANS-V1.4.html` · Ortam: Chrome (otomasyon), Node.js 22, LibreOffice

**Bu sürüm entegrasyona hazırlık sürümüdür.** Admin paneli entegrasyonu **yapılmamıştır**. Sunucu tarafı yetkilendirme, gerçek veritabanı ve canlı ortam testleri bu nedenle gerçekleştirilememiştir (bkz. bölüm 5).

## 1. Özet

| Test grubu | Kontrol | Başarılı | Başarısız |
|---|---:|---:|---:|
| V1.1 kontrolleri (15 senaryo) | 95 | 95 | 0 |
| V1.2 Excel aktarım kontrolleri | 105 | 105 | 0 |
| V1.3 baştan sona kullanım testi | 81 | 81 | 0 |
| V1.3 hızlı teklif testi | 115 | 115 | 0 |
| **V1.3'ün 396 kontrolü (yeniden)** | **396** | **396** | **0** |
| Yeni: döviz girişleri | 16 | 16 | 0 |
| Yeni: kapalı organizasyon işlemleri | 23 | 23 | 0 |
| Yeni: yetki bağlantı noktaları (yalnız arayüz) | 6 | 6 | 0 |
| Yeni: hesaplama motoru – tarayıcısız (Node.js) | 23 | 23 | 0 |
| Excel formül karşılaştırması (LibreOffice yeniden hesaplama) | 1346 + 1378 formül hücresi | hepsi | 0 |

## 2. Önceki testlerde yapılan uyarlamalar

- **Tek uyarlama – V1.3 baştan sona testi:** Testin sonunda test organizasyonu kapatıldıktan sonra o organizasyonun bir yolcusuna tahsilat formu açılıyor. V1.4'te bu işlem bilerek **onay ve gerekçe** istiyor. Teste "gerekçe gir ve onayla" adımı eklendi. Uyarlamadan önceki çalıştırmada bu adım onay penceresi yüzünden zaman aşımına uğradı (69 kontrol geçmişti); uyarlamadan sonra 81/81 geçti.
- **Diğer 315 kontrol** test kodu değiştirilmeden çalıştırıldı.

## 3. Geliştirme sırasında bulunan ve düzeltilen hata

- **Excel tahsilat aktarımında boş para birimi:** Para birimi boş satırlarda yolcunun satış dövizine düşmesi gereken kod hiç çalışmıyordu; satır her zaman USD sayılıyordu. Bu hata V1.2'den beri vardı. V1.4'te para birimi boş satır kullanıcı onayına bağlandı. Onay ekranına "Yolcunun satış dövizi" seçeneği eklendi ve hata düzeltildi.

## 4. Yeni testler

### 4.1 Döviz girişleri

| Sonuç | Kontrol |
|---|---|
| ✅ | V1.3 kayıtlarının döviz cinsi, kuru ve USD karşılığı V1.4'te değişmedi |
| ✅ | yeni organizasyonun hazır maliyet kalemlerinin hepsi USD |
| ✅ | eski organizasyonların SAR satırları korunuyor |
| ✅ | "Yeni maliyet kalemi" formunda varsayılan USD |
| ✅ | elle otel konaklaması varsayılanı USD |
| ✅ | fiyat bankasından gelen konaklama kendi dövizini (SAR) korudu |
| ✅ | tutar alanının yanında para birimi etiketi (USD → SAR) |
| ✅ | girilen tutarın USD karşılığı anında (375 SAR ≈ 100 $) |
| ✅ | USD, SAR, EUR, TL tek tıkla seçilebiliyor (seçim listesi) |
| ✅ | tahsilat formu: tutar + para birimi yan yana ve USD karşılığı (920 EUR = 1000 $) |
| ✅ | Excel: fiyatlı ama dövizsiz 4 satır "eksik bilgi", fiyatsız satır yeni |
| ✅ | onay verilmeden dövizsiz satırlar kaydedilmedi (yalnız fiyatsız 1 satır) |
| ✅ | kullanıcı SAR onaylayınca 4 satır SAR ve güncel kurla kaydedildi |
| ✅ | maliyet: yalnız dövizi boş satır onay bekliyor |
| ✅ | tahsilat: "yolcunun satış dövizi" seçeneği sunuldu |
| ✅ | onaylanan yolcu dövizi (SAR) ile tahsilat; borç kapandı |

### 4.2 Kapalı organizasyon işlemleri

| Sonuç | Kontrol |
|---|---|
| ✅ | V1.3'te kapatılmış organizasyona geçişte rapor eklendi ve "geçiş anı" diye işaretlendi |
| ✅ | kapatınca ilk kapanış raporu saklandı ve ekranda "KAPALI ORGANİZASYON" gösterildi |
| ✅ | coll ekranında kapalı uyarısı |
| ✅ | costs ekranında kapalı uyarısı |
| ✅ | vend ekranında kapalı uyarısı |
| ✅ | işlem öncesi onay penceresi (kapalı uyarısı + gerekçe alanı) |
| ✅ | gerekçesiz devam edilemez |
| ✅ | tahsilat kaydedildi; işlem geçmişinde gerekçe ve kullanıcıyla |
| ✅ | maliyet tablosu gerekçe girilmeden kilitli |
| ✅ | maliyet düzeltmesinin eski ve yeni değeri saklandı (0 → 690) |
| ✅ | firma ödemesi düzeltmesi eski/yeni değerle (2000 → 2500) |
| ✅ | ilk kapanış tarihi değişmedi |
| ✅ | ilk kapanış raporu korunuyor |
| ✅ | güncel sonuç ayrı (maliyet +7×690, tahsilat +1000) |
| ✅ | ekranda ilk kapanış / güncel / fark tablosu |
| ✅ | yeniden açılıp kapatılınca ilk kapanış tarihi ve raporu değişmedi |
| ✅ | ilk kapanış Excel'i ilk değerleri, güncel Excel yeni değerleri gösteriyor |
| ✅ | Excel çıktısı canlı veriyi değiştirmedi |
| ✅ | kapalı organizasyona Excel aktarımı gerekçe sorulmadan kaydedilmedi |
| ✅ | gerekçeden sonra aktarım tamamlandı ve gerekçeyle kaydedildi |
| ✅ | kapanış sonrası gerekçesiz değişiklik yok |
| ✅ | "Düzeltmeyi bitir" düzeltme modunu kapattı |
| ✅ | başka ekrana geçince düzeltme modu kapandı |

### 4.3 Yetki bağlantı noktaları (yalnız arayüz – güvenlik testi değildir)

| Sonuç | Kontrol |
|---|---|
| ✅ | satış rolü: kapalı organizasyonda düzeltme reddedildi |
| ✅ | satış rolü: alış fiyatı ekranı (maliyetler) kapalı |
| ✅ | satış rolü: teklifte maliyet ve kâr gizli, satış görünür |
| ✅ | rehber rolü: finansal ekranların hiçbiri açılmıyor |
| ✅ | yolcu rolü: rapor ekranı kapalı |
| ✅ | yolcu rolü: Excel dışa aktarma eylemi reddedildi |

### 4.4 Hesaplama motoru – arayüzden bağımsız (Node.js, DOM yok)

Komut: `node test/motor-test.js kaynak`

| Sonuç | Kontrol |
|---|---|
| ✅ | DOM yok (document tanımsız) |
| ✅ | net satış (ücretsiz/personel hariç) |
| ✅ | gerçekleşen maliyet |
| ✅ | kâr |
| ✅ | marj |
| ✅ | ücretli yolcu başı maliyet |
| ✅ | ücretsiz yolcu maliyeti |
| ✅ | personel maliyeti |
| ✅ | geçici değil |
| ✅ | TL tahsilat USD satış borcunu kapattı |
| ✅ | tahsilat net satışı değiştirmedi |
| ✅ | güncel kur değişince geçmiş tahsilat değişmedi |
| ✅ | eksik maliyet → geçici sonuç |
| ✅ | kapanış raporu korunur (ilk maliyet) |
| ✅ | güncel maliyet ayrı |
| ✅ | anlık görüntü bağlamında hesap |
| ✅ | bağlam sonrası canlı veri değişmedi |
| ✅ | teklif maliyeti (otel + uçak) |
| ✅ | teklif satış (+150×4) |
| ✅ | geçerli fiyat yok → hesap durur |
| ✅ | müşteri metninde maliyet yok |
| ✅ | finans dosyası 20 sayfa (DOM olmadan) |
| ✅ | XLSX zip imzası |

## 5. Gerçekleştirilemeyen testler (başarılı sayılmadı)

| Test | Neden |
|---|---|
| Admin paneline entegrasyon, mevcut müşteri/yolcu/organizasyon kayıtlarıyla eşleştirme | Entegrasyon bu sürümün kapsamında değil; admin panelinin kaynak kodu ve şeması alınmadı |
| Sunucu ve veritabanı seviyesinde yetkilendirme, yetkisiz doğrudan API isteği testi | Sunucu tarafı yok. Arayüzdeki yetki kontrolleri güvenlik sağlamaz. |
| Rehber ve yolcu hesaplarının finans verisine erişememesi (gerçek hesaplarla) | Yalnız arayüz bağlantı noktası test edildi; gerçek hesap ve sunucu yok |
| Sunucu tarafı işlem geçmişinin değiştirilemezliği | İşlem geçmişi bugün tarayıcı verisinde; değiştirilemezlik sunucuda sağlanacak |
| Çok kullanıcılı eşzamanlı düzenleme | Prototip tek kullanıcılı, yerel veridir |
| Microsoft Excel'de açma | Ortamda Microsoft Excel yok. LibreOffice ve bağımsız XLSX okuyucusuyla doğrulandı. |
| Fiziksel telefon/tablet, Safari ve Firefox | Testler Chrome ile yapıldı; mobil görünüm yalnız ekran boyutu benzetimiyle |
| Canlı site (ismailcosarturizm.com.tr) | Bilerek dokunulmadı |

## 6. Sonuç

- **396 kontrol:** V1.3'teki 396 kontrol V1.4'te tekrar geçti (biri gerekçe adımıyla uyarlandı).
- **Yeni kontroller:** Döviz, kapalı organizasyon, yetki bağlantı noktası ve motor testlerinden oluşan 68 kontrolün hepsi geçti.
- **Excel:** Çıktıları uygulamanın rakamlarıyla birebir tuttu.
- **Gerçek entegrasyon testleri** admin paneli bilgileri alındıktan sonra staging ortamında yapılmalıdır.
