# Umre Finans V1.4 – Yetki Matrisi

> **Önemli:** Prototipteki `Auth` katmanı yalnızca arayüzdeki **bağlantı noktalarını** gösterir ve güvenlik sağlamaz. Bir menünün veya butonun gizlenmesi güvenlik **değildir**. Gerçek yetkilendirme admin paneline entegrasyon sırasında **sunucu ve veritabanı seviyesinde** uygulanacaktır:
> - her API işleminde yetki kontrolü
> - gerekirse organizasyon bazında satır seviyesi kısıt
> - alış fiyatı ve kâr alanlarının yetkisiz kullanıcıya **hiç gönderilmemesi**

## 1. Yetkiler

| Kod | Yetki | Kapsam |
|---|---|---|
| finans_goruntule | Finans görüntüleme | Genel yönetim, organizasyon finans özeti, yolcu satış ve borç bilgileri, kasa/banka |
| maliyet_giris | Maliyet girişi | Maliyet satırı ekleme, düzeltme ve silme; otel konaklaması; adet güncelleme |
| tahsilat_giris | Tahsilat girişi | Tahsilat ekleme, düzeltme, silme ve iade; aile toplu ödemesi; tahsilat aktarımı |
| firma_odeme | Firma ödemesi | Firma kartları, firma ödemesi ve avansı, ödeme aktarımı |
| teklif | Teklif hazırlama | Hızlı teklif, arşiv, müşteri çıktısı |
| alis_fiyati | Alış fiyatı görüntüleme | Maliyet birim fiyatları, otel ve hizmet fiyat bankası, teklifte maliyet sütunları |
| kar_zarar | Kâr-zarar görüntüleme | Kâr, marj, kâr-zarar raporları, finans dosyası, teklifte kâr satırları |
| excel_disa | Excel dışa aktarma | Liste ve rapor dışa aktarma, organizasyon finans dosyası |
| org_kapat | Organizasyon kapatma | Kapatma ve yeniden açma |
| kapali_duzeltme | Kapalı organizasyonda düzeltme | Kapalı organizasyonda tahsilat, ödeme, maliyet ve satış düzeltmesi (gerekçe zorunlu) |

## 2. Önerilen roller

Rol adları ve dağılım **öneridir**. Admin panelindeki gerçek rollerle eşleştirilecektir.

| Yetki | Yönetici | Muhasebe | Satış temsilcisi | Operasyon | Rehber | Yolcu |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Finans görüntüleme | ✓ | ✓ | – | – | – | – |
| Maliyet girişi | ✓ | ✓ | – | ✓ | – | – |
| Tahsilat girişi | ✓ | ✓ | ✓ | – | – | – |
| Firma ödemesi | ✓ | ✓ | – | – | – | – |
| Teklif hazırlama | ✓ | – | ✓ | – | – | – |
| Alış fiyatı görüntüleme | ✓ | ✓ | – | ✓ | – | – |
| Kâr-zarar görüntüleme | ✓ | ✓ | – | – | – | – |
| Excel dışa aktarma | ✓ | ✓ | – | – | – | – |
| Organizasyon kapatma | ✓ | ✓ | – | – | – | – |
| Kapalı organizasyonda düzeltme | ✓ | ✓ | – | – | – | – |

**Rehber ve yolcu hesapları** şirket içi finansal bilgilere (satış, maliyet, alış fiyatı, kâr, tahsilat, firma, kasa) **hiçbir yoldan erişememelidir**. Bu kural sunucuda, rehber ve yolcu kullanıcı türleri için finans uç noktalarının tamamının reddedilmesiyle uygulanmalıdır.

## 3. Alan düzeyinde kısıtlar

Sunucu, yetkisi olmayan kullanıcıya aşağıdaki alanları **yanıtta hiç göndermemelidir**.

| Alanlar | Gerekli yetki |
|---|---|
| Maliyet satırı birim fiyatları ve toplamları; otel ve hizmet fiyat bankası fiyatları; teklif maliyetleri (`cost`, `roomPP`, `chCost`, `infCost`, `hotel`, `flight`, `other`, `total`) | alis_fiyati |
| Kâr, marj, kişi başı kâr; teklif `profit`/`margin`; kâr-zarar raporu ve finans dosyası | kar_zarar |
| Yolcu satış fiyatı, tahsilat ve kalan borç | finans_goruntule veya tahsilat_giris |
| TC kimlik ve pasaport numarası | Admin panelinin mevcut kişisel veri yetkisi (KVKK) – belirlenecek |

## 4. Prototipteki bağlantı noktaları (`04-yetki.js`)

- **Eylemler:** `ACT_PERM`, arayüz eylemlerini yetkilere bağlar. Örnekler:
  - `collNew` → tahsilat_giris
  - `finXls` → excel_disa
  - `corrStart` → kapali_duzeltme
- **Ekranlar:** `VIEW_PERM`, ekranları yetkilere bağlar. Örnekler:
  - Maliyetler → alis_fiyati
  - Raporlar → kar_zarar
- **Alan gizleme:** Hızlı teklif ekranında maliyet sütunları `alis_fiyati`, kâr satırları `kar_zarar` yetkisi yoksa gizlenir. Organizasyon detayında kâr göstergesi `kar_zarar` ister.
- **Sunucuya bağlama:** `Auth.setProvider({ can(perm, ctx) })` ile sunucunun döndürdüğü yetki listesine bağlanır.
- **Yerel test:** Ayarlar ekranındaki "Test rolü" seçimi yalnız yerel denemedir.

Bu kontrollerin hepsi **istemci tarafındadır** ve atlanabilir. Sunucu aynı kontrolleri her istekte bağımsız olarak yapmalıdır.

## 5. Sunucu tarafı kontrol listesi

- [ ] Her finans uç noktasında oturum ve yetki kontrolü
- [ ] Rehber ve yolcu kullanıcı türleri için finans uç noktalarının tamamen reddedilmesi
- [ ] Alış fiyatı ve kâr alanlarının yetkisiz yanıtlardan çıkarılması
- [ ] Kapalı organizasyonda yazma için `kapali_duzeltme` + zorunlu gerekçe
- [ ] İşlem geçmişinin yalnız sunucuda yazılması ve değiştirilememesi
- [ ] Excel dışa aktarmaların da işlem geçmişine yazılması (kim, ne zaman, hangi organizasyon)
- [ ] Yetki testlerinin arayüz atlanarak doğrudan sunucuya yapılması
