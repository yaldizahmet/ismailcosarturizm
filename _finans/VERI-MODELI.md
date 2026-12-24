# Umre Finans V1.4 – Veri Modeli

Bu belge prototipin **mantıksal** veri modelini ve admin paneliyle eşleştirme **planını** anlatır.

- **"Admin panelindeki karşılığı" sütunu:** Bu sütundaki değerlerin hepsi *belirlenecek* durumdadır. Gerçek şema öğrenilmeden tablo veya alan adı varsayılmamıştır.
- **Tip önerileri:** Önerilen tipler (`DECIMAL` vb.) yalnızca kılavuzdur.
- **Şema sürümü:** 4 (`DB.meta.schema`). Önceki sürümlerin verisi açılışta `migrate()` ile kendiliğinden yükseltilir; mevcut alanlar silinmez.

## 1. Genel kurallar

- **Para tutarları:** Bütün para tutarları kendi döviz cinsiyle saklanır (`amount`, `price`, `unit`…). Yanında `cur` (USD, SAR, EUR, TRY) ve `rate` bulunur.
- **Kur gösterimi:** `rate` = "1 USD kaç birim". USD karşılığı = tutar / kur.
- **Kurun sabitlenmesi:** Kur, kayıt anında sabitlenir; güncel kur (`settings.rates`) geçmiş kayıtları değiştirmez.
- **Tip önerisi:**
  - tutar: `DECIMAL(18,4)`
  - kur: `DECIMAL(18,6)`
  - tarih: `DATE` (GG.AA.YYYY gösterim)
  - zaman damgası: saat dilimli
- **Kimlikler:** Kimlikler prototipte metin (`uid()`). Entegrasyonda admin panelinin kimlik yapısı kullanılır.

## 2. Varlıklar (prototipteki koleksiyonlar)

### 2.1 Organizasyon (`orgs`)

| Alan | Açıklama | Admin panelindeki karşılığı |
|---|---|---|
| id, code, name | Kimlik, kod, ad | Mevcut organizasyon kaydı – **belirlenecek** |
| company | Şirket | belirlenecek |
| category | Ekonomik / Yürüme mesafeli / 5 yıldızlı / Deluxe-VIP | belirlenecek |
| dep, ret | Gidiş, dönüş | Mevcut organizasyon kaydı (ana kaynak hangisi – belirlenecek) |
| mkHotel, mdHotel, mkN, mdN, airline | Otel adları, gece sayıları, havayolu | belirlenecek |
| paidPax, freePax, planCh, planInf, staff | Planlanan sayılar | Finans tarafı alanı (yeni) |
| status | Planlama, Satışta, Devam ediyor, Tamamlandı, Kapatıldı, İptal | Mevcut durum alanıyla ilişki – belirlenecek |
| closed | **İlk kapanış tarihi – bir kez yazılır, değişmez** | Finans tarafı (yeni) |
| lastClosed, reopened | Son kapanış ve yeniden açılış tarihi | Finans tarafı (yeni) |
| closeSnap | İlk kapanış raporu (bkz. 2.12) | Finans tarafı (yeni, ayrı tablo önerilir) |
| quoteId | Dönüştürüldüğü teklif | Finans tarafı |

### 2.2 Yolcu / organizasyon katılımı (`passengers`)

Prototipte kişi bilgisi ile organizasyon katılımı **tek kayıttadır**. Entegrasyonda ikiye ayrılmalıdır:

| Alan | Entegrasyondaki yeri | Açıklama |
|---|---|---|
| name, phone, tc, passport, birth, gender | **Kişi** (mevcut müşteri/yolcu kaydı) – belirlenecek | Finans modülü kişi oluşturmaz, bağlanır |
| id, no | Katılım | `no`: Y00001 biçiminde benzersiz yolcu numarası (tahsilat eşleştirmesi için) |
| orgId | Katılım → organizasyon | |
| age | Katılım | adult / child / infant (organizasyon tarihine göre) |
| type | Katılım | paid / free / staff |
| status | Katılım | aktif / iptal |
| room, roomNo, group | Katılım (rooming list ile ilişki – belirlenecek) | Oda tipi, oda no, aile/grup |
| price, cur, rate, discount, extra | Katılım satış bilgisi | Satış kuru kayıtta sabittir |
| cancelFee, cancelCost | Katılım | İptal kesintisi (gelir) ve iptal maliyeti (analiz) |
| paidNote | Katılım | Excel'den "yalnız not" olarak alınan ödenen tutar |
| notes | Katılım | |

Önerilen bağlantı alanları (prototipte yok, entegrasyonda eklenecek):
- `kisi_ref`: mevcut kişi kaydının kimliği
- `katilim_ref`: mevcut katılım kaydı varsa onun kimliği
- `grup_ref`: mevcut grup kaydının kimliği

### 2.3 Tahsilat (`collections`)

| Alan | Açıklama |
|---|---|
| id, date, orgId, paxId | Tarih, organizasyon, **katılım** |
| type | tahsilat, avans, iade (çıkış), ters (aktarım geri alma ters kaydı) |
| amount, cur, rate, usd | Tutar, döviz, işlem kuru, işlem anındaki USD karşılığı (sabit) |
| method, accountId, receipt, note | Ödeme şekli, kasa/banka, dekont no, açıklama |
| source | `paxList` = Excel yolcu listesindeki "ödenen tutar"dan oluştu (mükerrer kontrolü için) |
| groupPay | Aile/grup toplu ödemesinin ortak kimliği |
| reversalOf, reversed | Ters kayıt ilişkisi |

### 2.4 Maliyet satırı (`costs`)

| Alan | Açıklama |
|---|---|
| id, orgId, cat, name | Kategori A–K (bkz. HESAPLAMA-KURALLARI §3), gider adı |
| calc, pctMode | Hesaplama tipi; komisyonda % net satış |
| qty, days | Adet / oda / kişi; gün / gece |
| est, unit | **Tahmini** ve **gerçekleşen** birim fiyat – ayrı tutulur |
| cur, rate | Döviz ve kur. Yeni manuel kayıtta varsayılan USD; fiyat bankasından gelende bankanın dövizi |
| vendorId | Firma (borç bu bağlantıdan oluşur) |
| per | Kişi sayısına bağlı otomatik adet kuralı |
| cap, hotel, checkIn, checkOut, used | Otel konaklaması: oda kapasitesi, otel, tarihler (gece = tarih farkı), kullanılan oda |
| locked | Satın alma kesinleşti (otomatik güncellenmez) |
| hidden, note | Gizli satır, açıklama |

### 2.5 Firma (`vendors`)

Alanlar: id, name, country, service, contact, notes.

Admin panelinde tedarikçi kaydı varsa onunla eşleştirilir (belirlenecek).

### 2.6 Firma ödemesi (`payments`)

Alanlar: id, date, vendorId, orgId, costId (boşsa avans), amount, cur, rate, usd, accountId, note, reversalOf, reversed.

Ters kayıtta tutar negatiftir.

### 2.7 Kasa / banka (`accounts`) ve transfer (`transfers`)

- **accounts:** id, name, type (kasa/banka), cur, bank, iban, opening, openingDate
- **transfers:** id, date, fromId, toId, amountFrom, amountTo, note. Gelir ya da gider sayılmaz.

### 2.8 Otel fiyat bankası (`hotels`)

Alanlar:
- id, name, city (Mekke/Medine), category, stars, distance, shuttle, meal
- **p1–p5, px:** gecelik **oda** fiyatı (1–5 kişilik, ilave yatak)
- cur, season, start, end, supplier, notes

Aynı otelin her dönem fiyatı ayrı kayıttır.

### 2.9 Hizmet fiyat bankası (`services`)

Alanlar: id, type, name, basis (kisi, kisigun, grup, grupgun), a/c/i (yetişkin, çocuk, bebek ya da grup fiyatı), cur, def, notes.

### 2.10 Teklif (`quotes`)

- **Ana alanlar:** id, no, date, status, customer, phone, travel, validDays, validUntil, cat, catName, cost, sale, profit, margin, orgId.
- **input:** O anki **otel fiyat dönemleri ve hizmet fiyatlarının kopyası**. Fiyat bankası sonradan değişse de teklif değişmez.
- **results:** Kaydedilen sonuçlar.

Müşteri, mevcut müşteri kaydına bağlanmalıdır (bugün yalnız ad ve telefon tutuluyor – belirlenecek).

### 2.11 Aktarım geçmişi (`imports`)

Alanlar:
- id, type, title, file, date, time, orgId
- `created` (koleksiyon → oluşturulan kimlikler)
- `updated` (önceki hâller)
- counts, undone, undoneAt

Toplu aktarımı geri almak için kullanılır.

### 2.12 İlk kapanış raporu (`orgs[].closeSnap`)

| Alan | Açıklama |
|---|---|
| date, ts, version | İlk kapanış tarihi, kayıt zamanı, uygulama sürümü |
| pl | Kapanış anındaki kâr-zarar özeti (satış, maliyet, tahmini maliyet, kâr, marj, tahsilat, ödeme, alacak, firma borcu, nakit akışı, kur farkı, kişi başı değerler, geçici mi) |
| cnt | Yolcu sayıları |
| data | Organizasyonun o anki yolcu, tahsilat, maliyet, ödeme ve firma kayıtlarının kopyası (ilk kapanış Excel raporu bundan üretilir) |
| note | Önceki sürümden geçişte oluşturulduysa açıklama |

Entegrasyonda ayrı bir, **değiştirilemez** tabloda tutulması önerilir.

### 2.13 İşlem geçmişi (`audit`)

| Alan | Açıklama |
|---|---|
| id, ts | Kimlik, zaman damgası |
| userId, user | İşlemi yapan kullanıcı (entegrasyonda admin kullanıcısı) |
| col, recId, orgId | Kayıt türü, kayıt kimliği, organizasyon |
| action | ekle / değiştir / sil / düzeltme başlatıldı |
| before, after | Değişen alanların **eski ve yeni** değerleri (eklemede tam kayıt, silmede silinen kayıt) |
| closed | İşlem kapalı organizasyonda mı yapıldı |
| reason | Kapalı organizasyon düzeltme gerekçesi |

Entegrasyonda yalnız eklenebilir (append-only), silinemez bir tablo olmalı ve sunucu tarafında yazılmalıdır.

### 2.14 Ayarlar ve sayaçlar

- **settings:** companies, rates (1 USD = …), quoteValidity, rounding
- **seq:** quote, pax (numara sayaçları; entegrasyonda veritabanı dizisi)

## 3. İlişki özeti

```
Kişi (admin) 1─n Organizasyon katılımı (passengers) n─1 Organizasyon (admin)
Organizasyon katılımı 1─n Tahsilat ─n─1 Kasa/Banka
Organizasyon 1─n Maliyet satırı n─1 Firma
Maliyet satırı 1─n Firma ödemesi (costId boş = avans) n─1 Kasa/Banka
Organizasyon 1─1 İlk kapanış raporu ; Organizasyon 1─n İşlem geçmişi
Teklif ─(kabul)→ Organizasyon
```

## 4. Eşleştirme için açık sorular

`ENTEGRASYON-REHBERI.md` §5.6'daki sorular yanıtlanmadan bu eşleştirme kesinleştirilemez.
