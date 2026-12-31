"""50 kişilik SENTETİK yolcu listesi (A–Z şablonu) + hatalı/mükerrer satırlar + tahsilat listesi üretir."""
import openpyxl, random, sys, os
random.seed(2027)
OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
AD = ['Ahmet','Mehmet','Ayşe','Fatma','Mustafa','Zeynep','Hüseyin','Elif','İbrahim','Hatice','Osman','Emine','Yusuf','Hacer','Ömer','Rukiye','Halil','Sevgi','Kemal','Şükriye']
SOYAD = ['Testoğlu','Örnekçi','Denemeli','Kurmacan','Hayalî','Sınamaz','Provacı','Taslakçı','Modelli','Deneyen']
def tc():
    d=[random.randint(1,9)]+[random.randint(0,9) for _ in range(8)]
    d.append((((d[0]+d[2]+d[4]+d[6]+d[8])*7-(d[1]+d[3]+d[5]+d[7]))%10+10)%10); d.append(sum(d)%10); return ''.join(map(str,d))
BAS = ['Ad','Soyad','Telefon','Doğum tarihi','TC kimlik numarası','Pasaport numarası','Pasaport geçerlilik tarihi','Uyruk','Paket adı','Yolcu tipi','Mekke oteli','Mekke giriş tarihi','Mekke çıkış tarihi','Mekke oda tipi','Mekke oda numarası','Medine oteli','Medine giriş tarihi','Medine çıkış tarihi','Medine oda tipi','Medine oda numarası','Mekke yemek gün sayısı','Medine yemek gün sayısı','Satış bedeli','Satış para birimi','Birlikte görüneceği kişi','Açıklama']
PAK = [('10 günlük',10,2150,['4 kişilik']*4+['3 kişilik']*3+['2 kişilik']*2+['Tek kişilik']),
       ('14 günlük',16,2450,['Dört kişilik']*7+['Üç kişilik']*3+['İki kişilik']*4+['Tek']*2),
       ('20 günlük',12,2950,['quad']*4+['triple']*3+['double']*4+['single']),
       ('14 günlük yürüme mesafeli',12,2850,['2 kişilik']*10+['3 kişilik']*2)]
wb = openpyxl.Workbook(); ws = wb.active; ws.title = 'Yolcular'; ws.append(BAS)
n = 0; satirlar = []
for pad, say, fiyat, odalar in PAK:
    for i in range(say):
        n += 1
        yab = n in (7, 23, 41)
        tel = ['05%d%d %03d %02d %02d' % (3, n % 10, random.randint(100,999), random.randint(10,99), random.randint(10,99)),
               '5%d%d%07d' % (3, n % 10, random.randint(1000000,9999999)),
               '+90 5%d%d %03d %04d' % (4, n % 10, random.randint(100,999), random.randint(1000,9999))][n % 3]
        if yab: tel = ['+966 50 %03d %04d' % (n, n * 7), '0049 151 %08d' % (n * 12345), '+44 7700 9%05d' % n][(n // 20) % 3]
        tip = 'Yetişkin'
        oda = odalar[i]
        if pad == '14 günlük' and i == 14: tip, oda = 'Çocuk', 'İlave yatak'
        if pad == '14 günlük' and i == 15: tip, oda = 'Bebek', 'Yataksız çocuk'
        if pad == '20 günlük' and i == 11: tip = 'Rehber'
        if pad == '10 günlük' and i == 9: tip = 'Ücretsiz yolcu'
        satis = 0 if tip in ('Rehber','Ücretsiz yolcu') else 1600 if tip == 'Çocuk' else 400 if tip == 'Bebek' else fiyat
        r = [AD[n % len(AD)], SOYAD[(n * 3) % len(SOYAD)], tel, '%02d.%02d.19%02d' % (1 + n % 28, 1 + n % 12, 50 + n % 45),
             '' if yab else (int(tc()) if n % 5 == 0 else tc()),
             (['C01X%02dT4%d' % (n, n % 10), 'P%07d' % (n * 31), 'GB%06d' % n][(n // 20) % 3]) if yab else ('0%08d' % random.randint(1000000, 99999999) if n % 4 == 0 else 'u%08d' % random.randint(10000000, 99999999)),
             '15.06.2031', 'Suudi Arabistan' if yab and n == 7 else 'Almanya' if yab and n == 23 else 'İngiltere' if yab else 'TC', pad, tip,
             '', '', '', oda, '%d0%d' % (1 + i // 4, i % 4), '', '', '', oda, '', '', '', satis, 'USD', '', 'Sentetik test kaydı']
        ws.append(r); satirlar.append(r)
# metin hücreleri (telefon, pasaport) Excel'de metin olsun
for row in ws.iter_rows(min_row=2):
    for idx in (2, 5): row[idx].number_format = '@'
dup = list(satirlar[3]); ws.append(dup)                                   # dosyada mükerrer satır
bad = list(satirlar[4]); bad[0] = 'Hatalı'; bad[4] = '1234567890A'; bad[5] = 'X9999'; ws.append(bad)   # harfli TC → hata
ws.append(['TOPLAM'] + [''] * 25)                                          # toplam satırı alınmamalı
wb.save(os.path.join(OUT, 'TEST-50-YOLCU.xlsx'))
# tahsilat dosyası (ad soyad + TC ile eşleşir)
wb2 = openpyxl.Workbook(); w = wb2.active; w.append(['Ad Soyad', 'TC kimlik numarası', 'Pasaport numarası', 'Tarih', 'Tutar', 'Para birimi', 'Hesap', 'Açıklama'])
for r in satirlar[10:13]: w.append([r[0] + ' ' + r[1], str(r[4]), r[5].upper(), '20.12.2026', 1000, 'USD', 'USD kasa', 'Excel tahsilat testi'])
r = satirlar[10]; w.append([r[0] + ' ' + r[1], str(r[4]), r[5].upper(), '20.12.2026', 1000, 'USD', 'USD kasa', 'Excel tahsilat testi'])  # aynı dosyada mükerrer
w.append(['Bilinmeyen Kişi', '', '', '20.12.2026', 50, 'USD', 'USD kasa', ''])
wb2.save(os.path.join(OUT, 'TEST-TAHSILAT.xlsx'))
print('ok', n)

# ---------- TEK GRUP EXCEL'İ (Paketler + Yolcular + Oteller + Hizmetler) ----------
def grup_exceli(yol, mekke10=600):
    wb = openpyxl.Workbook(); p = wb.active; p.title = 'Paketler'
    p.append(['Paket adı','Paket türü','Gidiş tarihi','Dönüş tarihi','Mekke oteli','Mekke giriş tarihi','Mekke çıkış tarihi','Medine oteli','Medine giriş tarihi','Medine çıkış tarihi','Mekke yemek gün sayısı','Medine yemek gün sayısı',
              'Gidiş uçuş no','Gidiş güzergâhı','Gidiş uçuş tarihi','Gidiş kalkış saati','Gidiş varış saati','Dönüş uçuş no','Dönüş güzergâhı','Dönüş uçuş tarihi','Dönüş kalkış saati','Dönüş varış saati','Paket notu (isteğe bağlı)'])
    U = lambda d: ['TEST 101','IST–JED','10.01.2027','08:30','12:15','TEST 1%02d' % d,'MED–IST',('%02d.01.2027' % d),'14:00','18:05']
    p.append(['10 günlük','Ekonomik','10.01.2027','20.01.2027','Mekke Test Oteli','10.01.2027','15.01.2027','Medine Test Oteli','15.01.2027','20.01.2027','',''] + U(20) + ['Vize, transfer'])
    p.append(['14 günlük','Standart','10.01.2027','24.01.2027','Mekke Test Oteli','10.01.2027','18.01.2027','Medine Test Oteli','18.01.2027','24.01.2027',7,''] + U(24) + [''])
    p.append(['20 günlük','Standart','10.01.2027','30.01.2027','Mekke Test Oteli','10.01.2027','24.01.2027','Medine Test Oteli','24.01.2027','30.01.2027','',''] + U(30) + [''])
    p.append(['14 günlük yürüme mesafeli','Yürüme mesafeli','10.01.2027','24.01.2027','Excel Yürüme Oteli','10.01.2027','18.01.2027','Medine Test Oteli','18.01.2027','24.01.2027','',''] + U(24) + [''])
    y = wb.create_sheet('Yolcular'); y.append(BAS)
    for r in satirlar: y.append(r)
    y.append(dup); y.append(bad)                                            # mükerrer ve hatalı satır
    for row in y.iter_rows(min_row=2):
        for idx in (2, 5): row[idx].number_format = '@'
    o = wb.create_sheet('Oteller'); o.append(['Paket adı','Şehir','Otel','Firma','Oda tipi','Oda adedi','Tahmini gecelik oda fiyatı','Gerçekleşen gecelik oda fiyatı','Para birimi','İlave yatak tahmini gecelik','İlave yatak gerçekleşen gecelik'])
    F = {'10 günlük': (mekke10,560,520,480), '14 günlük': (600,560,520,480), '20 günlük': (550,520,500,470), '14 günlük yürüme mesafeli': (900,850,800,750)}
    for pk, (f4,f3,f2,f1) in F.items():
        otel = 'Excel Yürüme Oteli' if 'yürüme' in pk else 'Mekke Test Oteli'
        for oda, f in [('Dört kişilik',f4),('Üç kişilik',f3),('İki kişilik',f2),('Tek kişilik',f1)]:
            adet = 3 if (pk == '14 günlük' and oda == 'Dört kişilik') else ''      # bir satırda gerçek alınan oda sayısı elle
            o.append([pk,'Mekke',otel,'Harem Test Turizm',oda,adet,f,f if pk=='10 günlük' else '','SAR', 90 if (pk=='14 günlük' and oda=='Dört kişilik') else '',''])
        for oda in ['Dört kişilik','Üç kişilik','İki kişilik','Tek kişilik']:
            o.append([pk,'Medine','Medine Test Oteli','Harem Test Turizm',oda,'',400,'','SAR', 70 if (pk=='14 günlük' and oda=='Dört kişilik') else '',''])
    h = wb.create_sheet('Hizmetler')
    PK = ['10 günlük','14 günlük','20 günlük','14 günlük yürüme mesafeli']
    h.append(['Hizmet','Hizmet adı','Firma','Hesaplama','Adet / araç sayısı','Gün sayısı','Tahmini fiyat','Gerçekleşen fiyat','Para birimi','Açıklama','Tüm paketler'] + PK)
    T = lambda *ps: ['', *[('✓' if x in ps else '') for x in PK]]
    for r, isaret in [(['Mekke yemek bedeli','Mekke yemek','Harem Test Turizm','','','',45,'','SAR',''], ['✓','','','','']),
                      (['Medine yemek bedeli','Medine yemek','Harem Test Turizm','','','',40,'','SAR',''], ['','','','','']),        # hiç işaret yok → tüm paketler
                      (['Vize','Vize','Harem Test Turizm','Kişi başı','','',140,140,'USD',''], ['✓','','','','']),
                      (['Diyanet kartı','','Harem Test Turizm','','','',1500,'','TL',''], ['✓','','','','']),
                      (['Uçak bileti','Uçak bileti','Test Havayolu Acentesi','','','',640,655,'USD',''], ['✓','','','','']),
                      (['Hızlı tren','Hızlı tren','Test Transfer Ltd','Kişi başı','','',250,'','SAR',''], T('14 günlük','20 günlük')),
                      (['Havalimanı transferi','Havalimanı transferi','Test Transfer Ltd','Araç başı',4,'',900,'','SAR',''], ['✓','','','','']),
                      (['Rehberlik','Rehberlik','Test Rehberlik','Toplam anlaşma bedeli','','',2000,'','USD',''], ['✓','','','','']),
                      (['Sigorta','Seyahat sigortası','Test Sigorta','','','','','','TL','fiyat henüz yok'], ['✓','','','','']),
                      (['Yurt içi transfer','Bursa–İstanbul havalimanı otobüsü','Test Transfer Ltd','Araç başı',2,'',9000,'','TL',''], ['✓','','','','']),
                      (['Zemzem','Zemzem','Harem Test Turizm','Kişi başı','','',25,'','SAR',''], ['✓','','','','']),
                      (['Umre seti (ihram, çanta, hediye)','Umre seti','Harem Test Turizm','Kişi başı','','',30,'','USD',''], ['✓','','','','']),
                      (['Ziyaret turu (Taif, Bedir…)','Taif turu','Test Transfer Ltd','Kişi başı','','',60,'','SAR',''], T('20 günlük'))]:
        h.append(r + isaret)
    wb.save(yol)
grup_exceli(os.path.join(OUT, 'TEST-GRUP-EXCELI.xlsx'))
grup_exceli(os.path.join(OUT, 'TEST-GRUP-EXCELI-FIYAT-DEGISTI.xlsx'), mekke10=650)
