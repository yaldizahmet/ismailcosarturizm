#!/bin/bash
# Yeni finans modülü (V2) testleri. CANLI VERİTABANINDA ÇALIŞTIRMAYIN.
# Gerekenler: PostgreSQL istemci araçları + yerel/test sunucu (PGHOST/PGPORT/PGUSER), jq, Python 3 + playwright + openpyxl, Chrome.
# Kullanım (repo kökünden): bash _finans/v2/test/hepsini-calistir.sh      (veritabanı yoksa: SQL_ATLA=1 ...)
cd "$(dirname "$0")/../../.."
K="$PWD"; D="_finans/v2/test"; T=$(mktemp -d); SONUC=0
python3 _araclar/finans_v2_derle.py || exit 1
python3 -m http.server 8765 >/dev/null 2>&1 & SUNUCU=$!; trap 'kill $SUNUCU 2>/dev/null' EXIT; sleep 1
if [ -z "${SQL_ATLA:-}" ]; then echo "== 1) Veritabanı: belge 3/4, roller, silme yasağı, misafir paket filtresi, dekont deposu, geri dönüş"; bash "$D/sql-v2-testi.sh" "$K" > $T/sql.txt 2>&1; SONUC=$((SONUC+$?)); tail -1 $T/sql.txt; fi
python3 "$D/excel_uret.py" $T >/dev/null
echo "== 2) Finans sayfası + gerçek tablo adlarıyla sahte Supabase (sentetik veri)"; python3 "$D/gercek-baglanti-testi.py" "$K" $T $T/cikti > $T/tarayici.txt 2>&1; SONUC=$((SONUC+$?)); tail -1 $T/tarayici.txt
if [ -z "${SQL_ATLA:-}" ]; then echo "== 3) Çapraz: tarayıcının ürettiği belge → misafir_paketim()"; python3 "$D/capraz-misafir-testi.py" "$K" $T/cikti/sahte-veritabani.json > $T/capraz.txt 2>&1; SONUC=$((SONUC+$?)); tail -1 $T/capraz.txt; fi
echo "== 5) V2.3: hazır paket, Medine önce, tarih önerisi, oda satışı, pakete özel program"; python3 "$D/hazir-paket-testi.py" "$K" $T/cikti21 > $T/hazir.txt 2>&1; SONUC=$((SONUC+$?)); tail -1 $T/hazir.txt
echo "== 6) Az veri girişi: oda tipi ana yönetimden, paket/şirket önerisi, iniş şehri, grup otelleri"; python3 "$D/otomatik-entegrasyon-testi.py" "$K" $T/cikti-oe > $T/otomatik.txt 2>&1; SONUC=$((SONUC+$?)); tail -1 $T/otomatik.txt
echo "== 4) Misafir uygulaması: Paketiniz ve pakete göre program"; python3 "$D/misafir-paket-testi.py" > $T/misafir.txt 2>&1; SONUC=$((SONUC+$?)); tail -1 $T/misafir.txt
grep -h -E "KALDI|^✗" $T/*.txt; echo "Ayrıntı: $T"; exit $SONUC
