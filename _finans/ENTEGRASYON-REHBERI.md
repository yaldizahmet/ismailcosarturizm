# Umre Finans V1.4 – Entegrasyon Rehberi

**Durum:** Bu sürüm entegrasyona *hazırlık* sürümüdür. Admin paneliyle hiçbir bağlantı kurulmamıştır. Canlı siteye, sunucuya veya veritabanına dokunulmamıştır. Yeni Supabase projesi veya ayrı üyelik sistemi açılmamıştır. Admin panelinin gerçek veritabanı şeması bilinmediği için bu belgede tablo ve alan adları hakkında **kesin varsayım yapılmamıştır**. Admin panelindeki karşılıkların hepsi "belirlenecek" olarak işaretlenmiştir.

**Nihai hedef:** `ismailcosarturizm.com.tr/admin` paneline bir **Finans ve Maliyet Yönetimi modülü** eklemek. Uygulama bağımsız olarak yayınlanmayacak.

---

## 1. Teslim paketinin içeriği

| Dosya | İçerik |
|---|---|
| `UMRE-FINANS-V1.4.html` | Çalışan prototip (tek dosya, tarayıcıda açılır) |
| `UMRE-FINANS-V1.3-YEDEK.html` | Önceki sürümün yedeği |
| `VERI-MODELI.md` | Mantıksal veri modeli ve admin paneliyle eşleştirme planı |
| `HESAPLAMA-KURALLARI.md` | Bütün finansal formüller (sunucuda birebir uygulanmalı) |
| `API-IHTIYACLARI.md` | Modülün ihtiyaç duyduğu sunucu işlemleri |
| `YETKI-MATRISI.md` | 10 yetki, önerilen roller, alan düzeyinde kısıtlar |
| `TEST-RAPORU.md` | V1.4 test sonuçları |
| `kaynak/` | Prototipin katmanlara ayrılmış kaynak dosyaları (HTML bunlardan derlenir) |
| `test/motor-test.js` | Hesaplama motorunun tarayıcısız (Node.js) testi |

## 2. Prototipin katman yapısı

HTML dosyası, her biri ayrı `<script id="uf-...">` bloğu olan 7 mantıksal katmandan oluşur. Aynı dosyalar `kaynak/` klasöründe ayrı ayrı da var.

| Katman | Blok / dosya | Sorumluluk | Arayüze bağımlı mı? |
|---|---|---|---|
| Finansal hesaplama motoru | `01-motor-cekirdek.js` | Yardımcılar, sabitler, veri modeli ve geçiş, satış / tahsilat / maliyet / kâr-zarar / analiz hesapları, kapanış anlık görüntüsü | Hayır (DOM yok) |
| Hızlı teklif motoru | `02-teklif-motoru.js` | Otel fiyatını gece gece bulma, teklif hesabı, müşteri metni | Hayır |
| Veri erişim katmanı ve işlem geçmişi | `03-veri-erisim.js` | `Store` bağdaştırıcısı (bugün localStorage), `Audit` (eski/yeni değer kaydı), `Corr` (kapalı organizasyon gerekçesi) | Yalnız `localStorage` |
| Yetkilendirme bağlantı noktaları | `04-yetki.js` | `PERMS`, `ROLES`, `Auth.can/require`, eylem→yetki ve ekran→yetki listeleri | Hayır |
| Excel içe/dışa aktarma çekirdeği | `05-excel.js` | Zip, XLSX yazma (stil, formül, grafik), XLSX okuma | Okumada `DOMParser` |
| Raporlama | `06-raporlama.js` | 20 sayfalık formüllü organizasyon finans dosyası | Hayır |
| Kullanıcı arayüzü | `07-arayuz.js` | Ekranlar, formlar, içe aktarma sihirbazı, liste raporları, olay yönetimi | Evet |

**Bağımsız test:** `node test/motor-test.js kaynak` komutu motor, teklif, Excel yazma ve raporlama katmanlarını tarayıcı olmadan çalıştırır. Bu test 23/23 başarılıdır ve 20 sayfalık XLSX dosyasını DOM olmadan üretir.

**Veri erişim noktası:** Uygulama verisi bellekte tek bir `DB` nesnesidir.
- Okuma ve yazma `Store.adapter.read()` ve `Store.adapter.write(db)` üzerinden yapılır.
- Entegrasyonda yeni bir bağdaştırıcı yazılıp `Store.setAdapter(...)` ile takılır.
- `RemoteAdapterTemplate` bilerek çalışmayan bir yer tutucudur.

**Önemli:** Bugünkü bağdaştırıcı bütün veriyi tek seferde okuyup yazar. Admin panelinde bu yaklaşım **kullanılmamalıdır**. Her işlem (tahsilat ekle, maliyet düzelt…) ayrı bir sunucu işlemi olmalıdır (bkz. `API-IHTIYACLARI.md`).

## 3. Önerilen entegrasyon yolu

Aşağıdaki sıra önerilir. Kesin teknoloji seçimi, admin panelinin mevcut altyapısı öğrenildikten sonra yapılmalıdır.

1. **Keşif:** 5. bölümdeki bilgi ve kaynakları admin paneli yazılımcısından alın. Mevcut müşteri, grup, organizasyon, yolcu, kullanıcı ve rehber kayıtlarını `VERI-MODELI.md` dosyasındaki mantıksal varlıklarla eşleştirin.
2. **Veri modeli:** Finans tablolarını admin panelinin veritabanında oluşturun:
   - katılım finansı, tahsilat, maliyet satırı, firma, firma ödemesi, kasa/banka, transfer
   - fiyat bankası ve teklif
   - kapanış raporu, işlem geçmişi, aktarım geçmişi

   Para tutarları için ondalık tip kullanın (kayan nokta değil).
3. **Hesaplama kuralları:** `HESAPLAMA-KURALLARI.md` dosyasındaki kuralları sunucu tarafında uygulayın. Prototipteki `01`, `02` ve `06` katmanları JavaScript olduğu için:
   - backend Node.js ise doğrudan modül olarak kullanılabilir;
   - değilse referans uygulama olarak kullanılır.

   Her iki durumda da sunucu sonuçları `test/motor-test.js` ve `TEST-RAPORU.md` dosyalarındaki beklenen değerlerle karşılaştırılmalıdır.
4. **Yetkilendirme:** `YETKI-MATRISI.md` dosyasındaki 10 yetkiyi admin panelinin rol/yetki sistemine ekleyin ve **her uç noktada sunucu tarafında** kontrol edin.
5. **API:** `API-IHTIYACLARI.md` dosyasındaki işlemleri yazın. Kapanış, düzeltme, toplu aktarım ve geri alma işlemleri veritabanı transaction'ı içinde olmalıdır.
6. **Arayüz:** Modülü admin panelinin menüsüne tek bir "Finans ve Maliyet" girişi olarak ekleyin. Prototipin ekranları referanstır; mevcut panelin tasarım sistemine uyarlanmalıdır. Prototipin `Auth` ve `Store` bağlantı noktaları sunucuya bağlanır.
7. **Veri aktarımı (gerekirse):** Prototipte girilmiş veri varsa JSON yedeğinden sunucuya bir kerelik aktarım yapılır. Aktarım sırasında kişiler mevcut müşteri/yolcu kayıtlarıyla eşleştirilmelidir (6. bölüm).
8. **Test:**
   - Prototipteki senaryoları (28 kişilik grup, teklif senaryoları, kapalı organizasyon düzeltmesi) staging ortamında tekrarlayın.
   - Yetki testlerini sunucuya doğrudan istek göndererek yapın (arayüz atlanarak).

## 4. Kesin kurallar (entegrasyonda korunmalı)

- **Tahsilat ve satış ayrı:** Tahsilat satış gelirini değiştirmez. Satış, katılımın satış bedelidir.
- **Ödeme ve maliyet ayrı:** Firma ödemesi maliyeti değiştirmez; yalnız firma borcunu düşürür.
- **Kur sabitlenir:** Her tahsilat, ödeme, maliyet satırı ve satış kendi döviz cinsini ve **işlem anındaki kurunu** saklar. Güncel kur değişikliği geçmiş kayıtları değiştirmez.
- **Varsayılan döviz:** Yeni manuel maliyet kaydının varsayılanı USD'dir. Fiyat bankasından gelen kayıt kendi dövizini korur.
- **Excel'de döviz eksikse:** Para birimi boş bir satır kullanıcı onayı olmadan kesinleşmez.
- **Geçici sonuç:** Eksik gerçekleşen maliyet varsa kâr "geçici" olarak işaretlenir.
- **Kapalı organizasyon:**
  - İlk kapanış tarihi ve ilk kapanış raporu değişmez.
  - Sonraki her değişiklik onay, gerekçe ve eski/yeni değerle işlem geçmişine yazılır.
  - Bu işlem `kapali_duzeltme` yetkisi gerektirir ve sunucuda kontrol edilir.
- **Yolcu ve rehber hesapları:** Finansal veriye hiçbir yoldan erişemez. Bu, menüyü gizleyerek değil, sunucu ve veritabanı seviyesinde sağlanmalıdır.

## 5. Admin paneli yazılımcısından istenecek bilgi ve kaynaklar

### 5.1 Kaynak kod ve altyapı
- Admin panelinin kaynak kodu (depo erişimi veya arşiv). İzin verilen değişiklik alanları.
- Backend dili ve çatısı, sürümleri (örn. PHP/Laravel, Node.js, .NET…). Frontend yapısı (sunucu tarafı şablon mu, SPA mı, hangi kütüphane).
- Veritabanı motoru ve sürümü. Karakter seti ve harmanlama (Türkçe karakterler). Saat dilimi ayarı.
- Barındırma ortamı. Staging/test ortamı olup olmadığı. Dağıtım (deploy) süreci. Yedekleme politikası.
- Kodlama standartları, klasör yapısı, isimlendirme kuralları, mevcut test altyapısı.
- Dosya yükleme sınırları (Excel aktarımı için en az birkaç MB gerekir) ve sunucuda Excel kütüphanesi kullanılabilirliği.

### 5.2 Veritabanı şeması
- Tam şema (DDL / migration dosyaları) ve ilişki diyagramı.
- Özellikle **müşteriler, gruplar, organizasyonlar, yolcular/katılımcılar, kullanıcılar, rehberler** tabloları: alanlar, birincil/yabancı anahtarlar, benzersizlik kuralları, silme davranışı (soft delete var mı).
- Bir kişinin birden fazla organizasyona katılımının bugün nasıl tutulduğu (ayrı katılım tablosu var mı, yoksa yolcu kaydı her organizasyonda kopyalanıyor mu).
- Gruplar ile organizasyonlar arasındaki ilişki (aile/grup, otobüs grubu, rehber grubu…).
- Mevcut fiyat, ödeme, fatura veya muhasebe tabloları (çakışmayı önlemek için).
- TC kimlik ve pasaport alanlarının saklanma biçimi, şifreleme veya maskeleme uygulaması.

### 5.3 Kimlik doğrulama ve yetkilendirme
- Oturum yönetimi (session, JWT vb.), CSRF koruması.
- Rol/yetki tabloları ve yetki kontrolünün kodda nerede yapıldığı. Yeni yetki ekleme yöntemi.
- Rehber ve yolcu hesaplarının admin paneline giriş yapıp yapmadığı, hangi uç noktalara eriştiği.
- Kullanıcı kimliğinin işlem geçmişine nasıl yazılabileceği.

### 5.4 Mevcut API ve entegrasyonlar
- Mevcut uç noktaların listesi veya dokümantasyonu (müşteri arama, yolcu listesi, organizasyon detayı).
- Varsa muhasebe, ödeme, banka veya döviz kuru entegrasyonları.
- Mevcut Excel içe/dışa aktarma özellikleri (aynı işlevi ikinci kez yapmamak için).

### 5.5 Yasal ve operasyonel
- KVKK kapsamında kişisel veri (TC, pasaport, doğum tarihi, telefon) işleme ve saklama süreleri.
- Finansal kayıtların saklama ve silinmezlik kuralları.
- Kur kaynağı tercihi (elle giriş mi, banka/TCMB mi).

### 5.6 Yanıtlanması gereken sorular
1. Müşteri ile yolcu aynı varlık mı? Bir müşteri başkaları adına ödeme yapabiliyor mu?
2. Kişinin benzersiz anahtarı nedir: TC, pasaport, telefon, yoksa iç kimlik?
3. Organizasyon kaydında tarih, otel ve gece bilgileri zaten var mı? Hangisi ana kaynak olacak?
4. Oda dağılımı (rooming list) admin panelinde tutuluyor mu?
5. Rehberler kullanıcı tablosunda mı, ayrı tabloda mı?
6. Finans modülü kayıtları silinebilir mi, yoksa yalnız ters kayıtla mı düzeltilmeli?

## 6. Mükerrer müşteri ve yolcu kaydını önleme planı

- **Kişi kaydı tek yerde:** Finans modülü **kişi (müşteri/yolcu) kaydı oluşturmaz**. Mevcut admin kaydına bağlanır. Prototipteki "yolcu" kaydı entegrasyonda iki parçaya ayrılır:
  1. **Kişi:** mevcut admin kaydı
  2. **Organizasyon katılımı:** kişi + organizasyon ve buna bağlı finans bilgileri
- **Bağlantılar katılım üzerinden:** Satış bedeli, indirim, oda tipi/numarası, iptal, tahsilat ve kişi bazlı maliyet bağlantıları **katılım** kaydına bağlanır. Böylece aynı müşteri birden fazla organizasyona katılabilir ve finansı karışmaz.
- **Excel içe aktarma eşleştirmesi:**
  - Önce kişi mevcut admin kayıtlarında aranır (TC → pasaport → telefon + ad → ad + doğum tarihi).
  - Bulunursa yalnız katılım oluşturulur.
  - Bulunamazsa kişi oluşturma, admin panelinin kendi kişi oluşturma kuralına (ve yetkisine) bırakılır.
  - Yalnız adı aynı olan kişiler otomatik birleştirilmez. Bu kural prototipte uygulanmaktadır.
- **Organizasyon kaydı da tek yerde:** Organizasyon, grup, kullanıcı ve rehber kayıtları finans modülünde yeniden oluşturulmaz. Finans tarafı yalnız kendi alanlarını (planlanan sayılar, kapanış bilgisi, maliyetler) bu kayıtlara bağlar.

## 7. Bilerek yapılmayanlar

- Admin paneline, canlı siteye veya veritabanına bağlanılmadı.
- Sunucu tarafı yetkilendirme yazılmadı. Prototipteki `Auth` yalnız arayüzdeki bağlantı noktalarını gösterir ve **güvenlik sağlamaz**.
- Yeni ana menü, ayrı üyelik sistemi veya yeni Supabase projesi oluşturulmadı.
- Yeni işlevsel özellik eklenmedi. Yalnız istenen döviz ve kapalı organizasyon düzenlemeleri yapıldı.
