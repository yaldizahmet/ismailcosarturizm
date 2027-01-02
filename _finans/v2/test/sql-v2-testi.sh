#!/bin/bash
# Finans V2 (belge 3/4) geçiş testi – yalnız yerel/test PostgreSQL. CANLIDA ÇALIŞTIRMAYIN.
# Kullanım: PGHOST=/tmp PGPORT=55432 PGUSER=postgres bash sql-v2-testi.sh <repo kökü>
set -u
K="$1"; S="$K/_supabase/sql"
DB=fv2_$$
G=0; F=0; R=""
ok(){ G=$((G+1)); R="$R\nGEÇTİ | $1"; }
no(){ F=$((F+1)); R="$R\nKALDI | $1 :: $2"; }
q(){ psql -X -q -At -v ON_ERROR_STOP=1 -d $DB -c "$1" 2>&1; }
qu(){ psql -X -q -At -v ON_ERROR_STOP=1 -d $DB -c "SET ROLE authenticated; SET request.jwt.claims = '{\"sub\":\"$1\"}';" -c "$2" 2>&1; }
basari(){ local a="$1"; shift; local o; o=$("$@"); [ $? -eq 0 ] && ok "$a" || no "$a" "$o"; }
hata(){ local a="$1" b="$2"; shift 2; local o; o=$("$@" 2>&1); local rc=$?; if [ $rc -ne 0 ] && echo "$o" | grep -qE "$b"; then ok "$a"; else no "$a" "rc=$rc beklenen='$b' çıktı=$o"; fi; }
esit(){ [ "$2" == "$3" ] && ok "$1" || no "$1" "beklenen=$3 bulunan=$2"; }

createdb $DB || exit 1
YON=11111111-1111-1111-1111-111111111111; MUH=22222222-2222-2222-2222-222222222222
OPS=33333333-3333-3333-3333-333333333333; SAT=44444444-4444-4444-4444-444444444444
YAB=55555555-5555-5555-5555-555555555555; ADM=66666666-6666-6666-6666-666666666666
# Supabase benzetimi: roller, auth şeması, varsayılan yetkiler
q "DO \$\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF; END \$\$;
CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid primary key, email text);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$ SELECT nullif(current_setting('request.jwt.claims', true)::json->>'sub','')::uuid \$\$;
GRANT USAGE ON SCHEMA auth TO authenticated, anon; GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated, anon;
GRANT USAGE ON SCHEMA public TO authenticated, anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO authenticated, anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO authenticated, anon;
CREATE TABLE public.kullanici_rolleri(user_id uuid, rol text);
CREATE TABLE public.kafileler(id uuid primary key, kod text, ad text, aktif boolean default true, oteller jsonb default '[]', program jsonb default '[]');
CREATE TABLE public.kafile_katilimcilar(id bigserial primary key, kafile_id uuid references public.kafileler(id), musteri_id uuid, erisim text, odalar jsonb default '{}');
ALTER TABLE public.kafileler ENABLE ROW LEVEL SECURITY; ALTER TABLE public.kafile_katilimcilar ENABLE ROW LEVEL SECURITY;
CREATE SCHEMA storage; GRANT USAGE ON SCHEMA storage TO authenticated, anon;
CREATE TABLE storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
CREATE TABLE storage.objects(id bigserial primary key, bucket_id text, name text, owner uuid default auth.uid());
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY; GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated, anon; GRANT USAGE ON SEQUENCE storage.objects_id_seq TO authenticated, anon;
INSERT INTO auth.users VALUES ('$YON','ismailcosarturizm@gmail.com'),('$MUH','muhasebe@ornek.test'),('$OPS','ops@ornek.test'),('$SAT','satis@ornek.test'),('$YAB','rehber@ornek.test'),('$ADM','admin2@ornek.test');
INSERT INTO public.kullanici_rolleri VALUES ('$YON','admin'),('$YAB','rehber'),('$ADM','admin');" >/dev/null

# Mevcut (canlıdaki) üç finans geçişi
for f in 20261224164009_finans_modulu 20261225124120_finans_test_ortami 20261225142624_finans_v16_rol_ve_toplu_silme; do
  o=$(psql -X -q -v ON_ERROR_STOP=1 -d $DB -f "$S/$f.sql" 2>&1) && ok "mevcut geçiş: $f" || no "mevcut geçiş: $f" "$o"; done
q "INSERT INTO public.finans_yetkililer(user_id, rol) VALUES ('$MUH','muhasebe'),('$OPS','operasyon'),('$SAT','satis') ON CONFLICT DO NOTHING;" >/dev/null
# Eski modülün (belge 1) verisi
ESKI='{"orgs":[{"id":"o1"},{"id":"o2"},{"id":"o3"}],"passengers":[{"id":"p1"}]}'
basari "eski modül belge 1'e kaydeder (geçiş öncesi)" qu $YON "select public.finans_kaydet('$ESKI'::jsonb, 0, '[]'::jsonb, 1::smallint)"
qu $YON "select public.finans_test_kopyala()" >/dev/null
M1=$(q "select md5(veri::text)||surum from public.finans_belge where id=1"); M2=$(q "select md5(veri::text)||surum from public.finans_belge where id=2")
FK=$(q "select md5(pg_get_functiondef('public.finans_kaydet(jsonb,integer,jsonb,smallint)'::regprocedure)||pg_get_functiondef('public.finans_test_kopyala()'::regprocedure)||pg_get_functiondef('public.finans_rolum()'::regprocedure)||pg_get_functiondef('public.finans_yetkili_mi()'::regprocedure))")
GS=$(q "select count(*) from public.finans_islem_gecmisi where belge in (1,2)"); SS=$(q "select count(*) from public.finans_surumler where belge in (1,2)")

# Yeni geçiş (iki kez: tekrar çalıştırılabilir)
o=$(psql -X -q -v ON_ERROR_STOP=1 -d $DB -f "$S/20261231210000_finans_v2_belge.sql" 2>&1) && ok "yeni geçiş uygulandı" || no "yeni geçiş uygulandı" "$o"
o=$(psql -X -q -v ON_ERROR_STOP=1 -d $DB -f "$S/20261231210000_finans_v2_belge.sql" 2>&1) && ok "yeni geçiş ikinci kez (tekrar çalıştırılabilir)" || no "ikinci kez" "$o"
grep -v '^ *--' "$S/20261231210000_finans_v2_belge.sql" | grep -qiE '\b(drop table|truncate|delete from|drop function|drop schema)\b' && no "geçişte DROP/TRUNCATE/DELETE yok" "bulundu" || ok "geçişte DROP TABLE/TRUNCATE/DELETE yok"

esit "belge 1 değişmedi" "$(q "select md5(veri::text)||surum from public.finans_belge where id=1")" "$M1"
esit "belge 2 değişmedi" "$(q "select md5(veri::text)||surum from public.finans_belge where id=2")" "$M2"
esit "eski fonksiyonlar değişmedi" "$(q "select md5(pg_get_functiondef('public.finans_kaydet(jsonb,integer,jsonb,smallint)'::regprocedure)||pg_get_functiondef('public.finans_test_kopyala()'::regprocedure)||pg_get_functiondef('public.finans_rolum()'::regprocedure)||pg_get_functiondef('public.finans_yetkili_mi()'::regprocedure))")" "$FK"
esit "eski işlem geçmişi değişmedi" "$(q "select count(*) from public.finans_islem_gecmisi where belge in (1,2)")" "$GS"
esit "eski sürümler değişmedi" "$(q "select count(*) from public.finans_surumler where belge in (1,2)")" "$SS"
basari "eski modül geçişten sonra da kaydeder" qu $YON "select public.finans_kaydet('$ESKI'::jsonb, 1, '[]'::jsonb, 1::smallint)"
hata "eski fonksiyon belge 3'e yazamaz" "Geçersiz belge" qu $YON "select public.finans_kaydet('{}'::jsonb, 1, '[]'::jsonb, 3::smallint)"
esit "belge 3 ve 4 iki şirketle oluştu" "$(q "select string_agg(id||':'||jsonb_array_length(veri->'sirketler')||':'||surum, ',' order by id) from public.finans_belge where id in (3,4)")" "3:2:1,4:2:1"
hata "belge 5 oluşturulamaz" "check|violates" q "insert into public.finans_belge(id, veri) values (5, '{}')"

SIR='"sirketler":[{"id":"ICT","ad":"İsmail Coşar Turizm"},{"id":"BEGUL","ad":"Begül Turizm"}]'
# Kaydet: belge 3'ün güncel hâlini (veri, surum) alıp ifadeyle değiştirerek gönderir. $1 kullanıcı, $2 jsonb ifadesi (v = mevcut veri)
kay(){ qu $1 "select public.finans_v2_kaydet($2, b.surum, '[{\"tablo\":\"test\",\"islem\":\"x\"}]'::jsonb, 3::smallint) from public.finans_belge b, lateral (select b.veri v) x where b.id = 3"; }
basari "yönetici belge 3'e yazar (hesap ekler)" kay $YON "v || '{\"hesaplar\":[{\"id\":\"h1\",\"sirketId\":\"ICT\",\"durum\":\"aktif\"}],\"meta\":{\"sema\":6}}'"
esit "işlem geçmişi belge 3, e-postayla" "$(q "select belge||':'||kullanici_eposta||':'||(kayit->>'tablo') from public.finans_islem_gecmisi where belge=3 order by id desc limit 1")" "3:ismailcosarturizm@gmail.com:test"
hata "sürüm çakışması reddedilir" "başka bir yerde" qu $YON "select public.finans_v2_kaydet(veri, surum - 1, '[]', 3::smallint) from public.finans_belge where id = 3"
TAH="'{\"tahsilatlar\":[{\"id\":\"t1\",\"tutar\":100,\"durum\":\"aktif\"}]}'"
hata "operasyon tahsilat giremez" "Rolünüz \(operasyon\)" kay $OPS "v || $TAH"
basari "satış tahsilat girer" kay $SAT "v || $TAH"
hata "satış paket giremez" "Rolünüz \(satis\)" kay $SAT "v || '{\"paketler\":[{\"id\":\"pk1\",\"ad\":\"Ekonomik\"}]}'"
basari "operasyon paket girer" kay $OPS "v || '{\"paketler\":[{\"id\":\"pk1\",\"ad\":\"Ekonomik\"}]}'"
hata "operasyon kasa/banka hesabı değiştiremez" "Rolünüz \(operasyon\)" kay $OPS "jsonb_set(v, '{hesaplar,0,sirketId}', '\"BEGUL\"')"
hata "muhasebe şirketleri değiştiremez" "Rolünüz \(muhasebe\)" kay $MUH "jsonb_set(v, '{sirketler,1,ad}', '\"Begül\"')"
hata "tahsilat silinemez (yönetici bile)" "silinemez \(tahsilatlar: t1\)" kay $YON "v || '{\"tahsilatlar\":[]}'"
hata "tahsilat listesi bozulamaz" "silinemez|bozuk" kay $YON "v || '{\"tahsilatlar\":{\"x\":1}}'"
hata "paket silinemez" "silinemez \(paketler: pk1\)" kay $OPS "v - 'paketler'"
basari "muhasebe tahsilatı iptal eder" kay $MUH "jsonb_set(v, '{tahsilatlar,0}', (v->'tahsilatlar'->0) || '{\"durum\":\"iptal\",\"iptalNedeni\":\"Yanlış giriş\"}')"
hata "iptal kaydı yeniden etkinleşemez" "yeniden etkinleştirilemez" kay $YON "jsonb_set(v, '{tahsilatlar,0,durum}', '\"aktif\"')"
basari "boş/eksik bölümler değişiklik sayılmaz (satış)" kay $SAT "v - 'meta' || '{\"kurlar\":[],\"digerHareket\":[],\"tahsilatlar\":[{\"id\":\"t1\",\"tutar\":100,\"durum\":\"iptal\",\"iptalNedeni\":\"Yanlış giriş\"},{\"id\":\"t2\",\"tutar\":50,\"durum\":\"aktif\"}]}' || jsonb_build_object('meta', v->'meta')"
basari "katılım (satış bedeli) her finans rolüne açık" kay $SAT "v || '{\"katilim\":[{\"id\":\"k1\",\"satis\":1500}]}'"
hata "operasyon firma ödemesi giremez" "Rolünüz \(operasyon\)" kay $OPS "v || '{\"odemeler\":[{\"id\":\"o1\"}]}'"
basari "muhasebe firma ödemesi girer" kay $MUH "v || '{\"odemeler\":[{\"id\":\"o1\"}]}'"
hata "satış grup şirketini değiştiremez" "Rolünüz \(satis\)" kay $SAT "v || '{\"grupAyarlari\":[{\"id\":\"g1\",\"sirketId\":\"ICT\"}]}'"
basari "operasyon grup şirketini seçer" kay $OPS "v || '{\"grupAyarlari\":[{\"id\":\"g1\",\"sirketId\":\"ICT\"}]}'"
hata "rehber (finans yetkisi yok) yazamaz" "yetkiniz yok" qu $YAB "select public.finans_v2_kaydet('{}'::jsonb, 1, '[]'::jsonb, 3::smallint)"
hata "finans yetkisi olmayan admin yazamaz" "yetkiniz yok" qu $ADM "select public.finans_v2_kaydet('{}'::jsonb, 1, '[]'::jsonb, 3::smallint)"
esit "rehber belge 3/4'ü okuyamaz (RLS)" "$(qu $YAB "select count(*) from public.finans_belge where id in (3,4)")" "0"
esit "muhasebe belge 3'ü okur" "$(qu $MUH "select count(*) from public.finans_belge where id = 3")" "1"
hata "anon okuyamaz" "permission denied" psql -X -q -At -v ON_ERROR_STOP=1 -d $DB -c "SET ROLE anon;" -c "select count(*) from public.finans_belge"
hata "anon yeni kaydet fonksiyonunu çalıştıramaz" "permission denied" psql -X -q -At -v ON_ERROR_STOP=1 -d $DB -c "SET ROLE anon;" -c "select public.finans_v2_kaydet('{}'::jsonb, 1, '[]'::jsonb, 3::smallint)"
hata "doğrudan UPDATE yasak" "permission denied" qu $YON "update public.finans_belge set veri='{}' where id=3"
hata "doğrudan DELETE yasak" "permission denied" qu $YON "delete from public.finans_belge where id=3"
hata "yeni fonksiyon belge 1'e yazamaz" "Geçersiz belge" qu $YON "select public.finans_v2_kaydet('{}'::jsonb, 2, '[]'::jsonb, 1::smallint)"
hata "yeni fonksiyon belge 2'ye yazamaz" "Geçersiz belge" qu $YON "select public.finans_v2_kaydet('{}'::jsonb, 2, '[]'::jsonb, 2::smallint)"
hata "işlem geçmişi değiştirilemez" "değiştirilemez|permission denied" qu $YON "update public.finans_islem_gecmisi set kayit='{}' where belge=3"
esit "sunucuya giden host/denetim saklanmaz" "$(kay $YON "v || '{\"host\":{\"yolcular\":[1]},\"denetim\":[1]}'" >/dev/null; q "select (veri ? 'host')::text || (veri ? 'denetim')::text from public.finans_belge where id=3")" "falsefalse"

# ---------- İkinci geçiş: misafir paket bilgisi + dekont deposu ----------
M2="$S/20261231230000_finans_v2_misafir_dekont.sql"
o=$(psql -X -q -v ON_ERROR_STOP=1 -d $DB -f "$M2" 2>&1) && ok "misafir/dekont geçişi uygulandı" || no "misafir/dekont geçişi" "$o"
o=$(psql -X -q -v ON_ERROR_STOP=1 -d $DB -f "$M2" 2>&1) && ok "misafir/dekont geçişi ikinci kez" || no "misafir/dekont ikinci kez" "$o"
grep -v '^ *--' "$M2" | grep -qiE '\b(drop table|truncate|delete from|drop function|drop schema)\b' && no "ikinci geçişte DROP/TRUNCATE/DELETE yok" "bulundu" || ok "ikinci geçişte DROP TABLE/TRUNCATE/DELETE yok"
basari "operasyon artık program satırı girebilir" kay $OPS "v || '{\"programlar\":[{\"id\":\"prg-t\",\"grupId\":\"x\",\"durum\":\"aktif\"}]}'"
hata "satış program giremez" "Rolünüz \(satis\)" kay $SAT "v || '{\"programlar\":[{\"id\":\"prg-t\",\"grupId\":\"x\",\"durum\":\"aktif\"},{\"id\":\"prg-u\"}]}'"
hata "operasyon aktarım geçmişine yazamaz (yalnız yönetici)" "Rolünüz \(operasyon\)" kay $OPS "v || '{\"aktarimlar\":[{\"id\":\"akt-1\"}]}'"
# V2.1: hazır paket ve program şablonları
hata "V2.1 öncesi: operasyon şablon yazamaz" "Rolünüz \(operasyon\)" kay $OPS "v || '{\"paketSablonlari\":[{\"id\":\"ps1\",\"ad\":\"13 gece 14 gün\"}]}'"
M3="$S/20270101010000_finans_v21_sablonlar.sql"
o=$(psql -X -q -v ON_ERROR_STOP=1 -d $DB -f "$M3" 2>&1) && ok "şablon geçişi (V2.1) uygulandı" || no "şablon geçişi" "$o"
o=$(psql -X -q -v ON_ERROR_STOP=1 -d $DB -f "$M3" 2>&1) && ok "şablon geçişi ikinci kez" || no "şablon geçişi ikinci kez" "$o"
basari "operasyon hazır paket şablonu girer" kay $OPS "v || '{\"paketSablonlari\":[{\"id\":\"ps1\",\"ad\":\"13 gece 14 gün\"}]}'"
basari "operasyon hazır program şablonu girer" kay $OPS "v || '{\"programSablonlari\":[{\"id\":\"prs1\",\"ad\":\"Standart\",\"satirlar\":[]}]}'"
hata "satış şablon giremez" "Rolünüz \(satis\)" kay $SAT "jsonb_set(v, '{paketSablonlari,0,ad}', '\"Değişti\"')"
hata "şablon silinemez (yalnız iptal)" "silinemez \(paketSablonlari: ps1\)" kay $OPS "v - 'paketSablonlari'"
esit "operasyon yine tahsilat giremez" "$(kay $OPS "v || '{\"tahsilatlar\":[{\"id\":\"t-x\"}]}'" 2>&1 | grep -c 'Rolünüz (operasyon)')" "1"
# V2.3: hazır paketler + yolcuya özel uçuş
hata "V2.3 öncesi: operasyon hazır paket giremez" "Rolünüz \(operasyon\)" kay $OPS "v || '{\"hazirPaketler\":[{\"id\":\"hp1\",\"ad\":\"13 gece 14 gün\"}]}'"
M4="$S/20270101030000_finans_v23.sql"
o=$(psql -X -q -v ON_ERROR_STOP=1 -d $DB -f "$M4" 2>&1) && ok "V2.3 geçişi uygulandı" || no "V2.3 geçişi" "$o"
o=$(psql -X -q -v ON_ERROR_STOP=1 -d $DB -f "$M4" 2>&1) && ok "V2.3 geçişi ikinci kez" || no "V2.3 geçişi ikinci kez" "$o"
grep -v '^ *--' "$M4" | grep -qiE '\b(drop table|truncate|delete from|drop function|drop schema|alter table)\b' && no "V2.3 geçişinde tablo değişikliği yok" "bulundu" || ok "V2.3 geçişinde tablo değişikliği/DROP/DELETE yok"
basari "operasyon hazır paket girer" kay $OPS "v || '{\"hazirPaketler\":[{\"id\":\"hp1\",\"ad\":\"13 gece 14 gün\"}]}'"
basari "operasyon hazır program şablonu yine girer" kay $OPS "jsonb_set(v, '{programSablonlari,0,ad}', '\"Standart 2\"')"
hata "operasyon ayarları değiştiremez (yalnız yönetici)" "Rolünüz \(operasyon\)" kay $OPS "v || '{\"ayarlar\":[{\"id\":\"genel\"}]}'"
hata "satış hazır paket giremez" "Rolünüz \(satis\)" kay $SAT "jsonb_set(v, '{hazirPaketler,0,ad}', '\"Değişti\"')"
# Dekont deposu
esit "dekont deposu özel (public=false), 10 MB" "$(q "select public::text||':'||file_size_limit from storage.buckets where id='finans-dekont'")" "false:10485760"
basari "finans yetkilisi dekont yükler" qu $MUH "insert into storage.objects(bucket_id, name) values ('finans-dekont', 'belge3/2026-12/a.pdf')"
hata "rehber dekont yükleyemez" "row-level security|violates" qu $YAB "insert into storage.objects(bucket_id, name) values ('finans-dekont', 'belge3/x.pdf')"
esit "rehber dekontları göremez" "$(qu $YAB "select count(*) from storage.objects where bucket_id='finans-dekont'")" "0"
esit "finans yetkilisi dekontu görür" "$(qu $MUH "select count(*) from storage.objects where bucket_id='finans-dekont'")" "1"
qu $YON "delete from storage.objects where bucket_id='finans-dekont'" >/dev/null 2>&1
esit "dekont silinemez (silme politikası yok)" "$(q "select count(*) from storage.objects where bucket_id='finans-dekont'")" "1"
# Misafir paket bilgisi: sentetik grup, iki paket, üç kişi
K1=aaaaaaaa-0000-0000-0000-000000000001; K2=aaaaaaaa-0000-0000-0000-000000000002
q "INSERT INTO public.kafileler(id,kod,ad,oteller) VALUES ('$K1','OCAK27','Ocak','[{\"sehir\":\"Mekke\",\"ad\":\"Mekke Test Oteli\",\"adres\":\"Test Cad. 1\",\"adres_ar\":\"عنوان\",\"tel\":\"+966 1\",\"konum\":\"https://maps/1\"}]'),('$K2','SUBAT27','Şubat','[]');
INSERT INTO public.kafile_katilimcilar(id,kafile_id,erisim) VALUES (101,'$K1','aaa111'),(102,'$K1','bbb222'),(103,'$K1','ccc333'),(201,'$K2','ddd444');" >/dev/null
VERI="{$SIR,\"paketler\":[{\"id\":\"p10\",\"grupId\":\"$K1\",\"ad\":\"10 günlük\",\"sure\":10,\"mekkeOtelId\":\"otel:mekke:mekke test oteli\",\"medineOtelId\":\"fotel-1\",\"mekkeGiris\":\"2027-01-10\",\"ucusDonusNo\":\"TK 1\",\"ucusDonusKalkis\":\"14:00\",\"satis\":{\"yetiskin\":2150},\"durum\":\"aktif\"},{\"id\":\"p20\",\"grupId\":\"$K1\",\"ad\":\"20 günlük\",\"durum\":\"aktif\"}],
\"katilim\":[{\"id\":\"k1\",\"yolcuId\":\"101\",\"grupId\":\"$K1\",\"paketId\":\"p10\",\"satis\":2150,\"kimlik\":{\"tc\":\"10000000146\",\"pasaport\":\"U1\"},\"mekke\":{\"no\":\"512\"},\"hizmetDisi\":{\"m2\":true},\"durum\":\"aktif\"},{\"id\":\"k2\",\"yolcuId\":\"102\",\"grupId\":\"$K1\",\"paketId\":\"p20\",\"ucus\":{\"DonusKalkis\":\"03:15\",\"DonusInisTarih\":\"2027-01-24\"},\"durum\":\"aktif\"},{\"id\":\"k3\",\"yolcuId\":\"103\",\"grupId\":\"$K1\",\"paketId\":\"p20\",\"durum\":\"iptal\"}],
\"ekOteller\":[{\"id\":\"fotel-1\",\"ad\":\"Medine Finans Oteli\",\"sehir\":\"Medine\",\"adres\":\"Medine adres\",\"harita\":\"https://maps/2\",\"durum\":\"aktif\"}],
\"maliyetler\":[{\"id\":\"m1\",\"grupId\":\"$K1\",\"ad\":\"Vize\",\"yontem\":\"kisi\",\"fiyat\":140,\"firmaId\":\"f1\",\"paketler\":[],\"durum\":\"aktif\"},{\"id\":\"m2\",\"grupId\":\"$K1\",\"ad\":\"Hızlı tren\",\"yontem\":\"kisi\",\"fiyat\":250,\"paketler\":[\"p10\",\"p20\"],\"durum\":\"aktif\"},{\"id\":\"m3\",\"grupId\":\"$K1\",\"ad\":\"Taif turu\",\"yontem\":\"kisi\",\"paketler\":[\"p20\"],\"durum\":\"aktif\"},{\"id\":\"m4\",\"grupId\":\"$K1\",\"ad\":\"Mekke oteli\",\"yontem\":\"otel\",\"paketler\":[],\"durum\":\"aktif\"}],
\"programlar\":[{\"id\":\"r1\",\"grupId\":\"$K1\",\"tarih\":\"2027-01-12\",\"saat\":\"09:00\",\"baslik\":\"Umre ibadeti\",\"paketler\":[],\"durum\":\"aktif\"},{\"id\":\"r2\",\"grupId\":\"$K1\",\"tarih\":\"2027-01-22\",\"baslik\":\"Taif ziyareti\",\"paketler\":[\"p20\"],\"durum\":\"aktif\"},{\"id\":\"r3\",\"grupId\":\"$K1\",\"tarih\":\"2027-01-13\",\"baslik\":\"İptal satır\",\"paketler\":[],\"durum\":\"iptal\"},{\"id\":\"r4\",\"grupId\":\"$K2\",\"tarih\":\"2027-02-01\",\"baslik\":\"Başka grup\",\"paketler\":[],\"durum\":\"aktif\"}]}"
basari "misafir testi için yönetici belge 4'e örnek veri yazar" qu $YON "select public.finans_v2_test_yenile('veri', '$VERI'::jsonb)"
mis(){ psql -X -q -At -v ON_ERROR_STOP=1 -d $DB -c "SET ROLE anon;" -c "select public.misafir_paketim($1)" 2>&1; }
A=$(mis "'OCAK27', array['aaa111'], 4::smallint")
esit "misafir A: 10 günlük paket" "$(echo "$A" | jq -r '.[0].paket.ad')" "10 günlük"
esit "misafir A: yalnız ortak program satırı" "$(echo "$A" | jq -c '[.[0].program[].baslik]')" '["Umre ibadeti"]'
esit "misafir A: Mekke oteli kafileler.oteller'den (adres, Arapça adres)" "$(echo "$A" | jq -r '.[0].paket.mekke.otel | .ad+"|"+.adres+"|"+.adresAr')" "Mekke Test Oteli|Test Cad. 1|عنوان"
esit "misafir A: Medine oteli finans otel listesinden" "$(echo "$A" | jq -r '.[0].paket.medine.otel | .ad+"|"+.konum')" "Medine Finans Oteli|https://maps/2"
esit "misafir A: dönüş uçuşu ve oda no" "$(echo "$A" | jq -r '.[0].paket | .donusUcusu.no+"|"+.donusUcusu.kalkis+"|"+.mekke.odaNo')" "TK 1|14:00|512"
esit "misafir A: dahil hizmetler (otel yok, kişiye özel hariç tutulan yok)" "$(echo "$A" | jq -c '.[0].paket.hizmetler')" '["Vize"]'
echo "$A" | grep -qiE 'fiyat|satis|2150|140|250|kimlik|10000000146|firma|maliyet|"f1"' && no "misafir çıktısında fiyat/satış/TC/firma yok" "$A" || ok "misafir çıktısında fiyat/satış/TC/firma yok"
B=$(mis "'OCAK27', array['bbb222'], 4::smallint")
esit "misafir B (20 günlük): ortak + Taif" "$(echo "$B" | jq -c '[.[0].program[].baslik]')" '["Umre ibadeti","Taif ziyareti"]'
esit "misafir B: yolcuya özel dönüş uçuşu (kalkış, iniş tarihi) paketteki yerine" "$(echo "$B" | jq -r '.[0].paket.donusUcusu | .kalkis+"|"+.inisTarih')" "03:15|2027-01-24"
esit "misafir B: Taif turu hizmeti görünür" "$(echo "$B" | jq -c '.[0].paket.hizmetler | sort')" '["Hızlı tren","Taif turu","Vize"]'
esit "aynı telefonda iki kişi: iki ayrı paket bilgisi" "$(mis "'OCAK27', array['aaa111','BBB222'], 4::smallint" | jq -c '[.[].paket.ad]')" '["10 günlük","20 günlük"]'
esit "yanlış erişim kodu: bilgi yok" "$(mis "'OCAK27', array['zzz999'], 4::smallint")" "[]"
esit "yalnız grup kodu (kişisel bağlantı yok): bilgi yok" "$(mis "'OCAK27', array[]::text[], 4::smallint")" "[]"
esit "başka grubun erişim kodu bu grup koduyla çalışmaz" "$(mis "'OCAK27', array['ddd444'], 4::smallint")" "[]"
esit "grup kodu küçük harfle de çalışır (eski bağlantılar)" "$(mis "'ocak27', array['aaa111'], 4::smallint" | jq -r '.[0].paket.ad')" "10 günlük"
esit "finans kaydı iptal edilen kişi: paket yok, yalnız ortak program" "$(mis "'OCAK27', array['ccc333'], 4::smallint" | jq -c '[.[0].paket, [.[0].program[].baslik]]')" '[null,["Umre ibadeti"]]'
q "UPDATE public.kafileler SET aktif=false WHERE id='$K1'" >/dev/null
esit "pasif (kapatılmış) grupta paket bilgisi dönmez" "$(mis "'OCAK27', array['aaa111'], 4::smallint")" "[]"
q "UPDATE public.kafileler SET aktif=true WHERE id='$K1'" >/dev/null
esit "10'dan fazla erişim kodu reddedilir" "$(mis "'OCAK27', array['1','2','3','4','5','6','7','8','9','10','11'], 4::smallint")" "[]"
esit "eski modülün belgesi (1) misafire açılmaz" "$(mis "'OCAK27', array['aaa111'], 1::smallint")" "[]"
esit "canlı belge 3 varsayılan" "$(mis "'OCAK27', array['aaa111']" | jq -c '.[0].paket')" "null"
hata "anon iç yardımcı fonksiyonu doğrudan çağıramaz" "permission denied" psql -X -q -At -v ON_ERROR_STOP=1 -d $DB -c "SET ROLE anon;" -c "select public.finans_misafir_otel('fotel-1', null, '{}')"
hata "anon finans belgesini okuyamaz" "permission denied" psql -X -q -At -v ON_ERROR_STOP=1 -d $DB -c "SET ROLE anon;" -c "select veri from public.finans_belge where id=4"

# Test belgesi
hata "muhasebe test verisini yenileyemez" "yalnız yönetici" qu $MUH "select public.finans_v2_test_yenile('canli')"
basari "yönetici testi canlıdan kopyalar" qu $YON "select public.finans_v2_test_yenile('canli')"
esit "test = canlı kopyası" "$(q "select (select md5(veri::text) from public.finans_belge where id=4) = (select md5(veri::text) from public.finans_belge where id=3)")" "t"
basari "yönetici testi boş veriyle sıfırlar" qu $YON "select public.finans_v2_test_yenile('veri', '{$SIR}'::jsonb)"
esit "sıfırlamadan önceki test hâli sürümlerde" "$(q "select count(*) from public.finans_surumler where belge=4")" "3"
esit "canlı belge 3 sıfırlamadan etkilenmedi" "$(q "select jsonb_array_length(veri->'tahsilatlar') from public.finans_belge where id=3")" "2"
hata "test yenileme geçersiz istek" "Geçersiz" qu $YON "select public.finans_v2_test_yenile('baska')"
basari "test belgesinde de normal kayıt" qu $SAT "select public.finans_v2_kaydet('{$SIR,\"tahsilatlar\":[{\"id\":\"tt\",\"durum\":\"aktif\"}]}'::jsonb, (select surum from public.finans_belge where id=4), '[]'::jsonb, 4::smallint)"
esit "belge 1 sonunda da korunuyor (3 organizasyon)" "$(q "select jsonb_array_length(veri->'orgs') from public.finans_belge where id=1")" "3"

# Silme engeli: finansta parası olan kişi/grup ana yönetimden silinemez
M5="$S/20270102010000_finans_silme_engeli.sql"
o=$(psql -X -q -v ON_ERROR_STOP=1 -d $DB -f "$M5" 2>&1) && ok "silme engeli geçişi uygulandı" || no "silme engeli geçişi" "$o"
o=$(psql -X -q -v ON_ERROR_STOP=1 -d $DB -f "$M5" 2>&1) && ok "silme engeli geçişi ikinci kez" || no "silme engeli ikinci kez" "$o"
GA=5117e000-0000-4000-8000-000000000001; GB=5117e000-0000-4000-8000-000000000002; GC=5117e000-0000-4000-8000-000000000003
q "create table public._yedek_silme as select veri from public.finans_belge where id=3" >/dev/null
q "insert into public.kafileler(id,kod,ad) values ('$GA','SIL-A','A'),('$GB','SIL-B','B'),('$GC','SIL-C','C');
   insert into public.kafile_katilimcilar(id,kafile_id) values (9001,'$GA'),(9002,'$GA'),(9003,'$GB'),(9004,'$GC');" >/dev/null || no "silme engeli test verisi" "eklenemedi"
q "update public.finans_belge set veri = veri || jsonb_build_object(
  'katilim', coalesce(veri->'katilim','[]') || '[{\"id\":\"kt1\",\"yolcuId\":\"9001\",\"grupId\":\"$GA\",\"durum\":\"aktif\"},{\"id\":\"kt2\",\"yolcuId\":\"9002\",\"grupId\":\"$GA\",\"durum\":\"aktif\"},{\"id\":\"kt3\",\"yolcuId\":\"9003\",\"grupId\":\"$GB\",\"durum\":\"aktif\"}]'::jsonb,
  'tahsilatlar', coalesce(veri->'tahsilatlar','[]') || '[{\"id\":\"th1\",\"katilimId\":\"kt1\",\"tutar\":100,\"durum\":\"aktif\"},{\"id\":\"th3\",\"katilimId\":\"kt3\",\"tutar\":50,\"durum\":\"iptal\"}]'::jsonb,
  'maliyetler', coalesce(veri->'maliyetler','[]') || '[{\"id\":\"mC\",\"grupId\":\"$GC\",\"durum\":\"aktif\"}]'::jsonb,
  'odemeler', coalesce(veri->'odemeler','[]') || '[{\"id\":\"odC\",\"dagitim\":[{\"maliyetId\":\"mC\",\"tutar\":10}],\"durum\":\"aktif\"}]'::jsonb) where id=3" >/dev/null
hata "tahsilatı olan kişi gruptan silinemez" "finansta 1 tahsilatı var" q "delete from public.kafile_katilimcilar where id=9001"
basari "tahsilatı olmayan kişi gruptan silinir" q "delete from public.kafile_katilimcilar where id=9002"
basari "tahsilatı iptal edilmiş kişi silinir" q "delete from public.kafile_katilimcilar where id=9003"
hata "tahsilatlı yolcusu olan grup silinemez" "grubun finansta 1 tahsilat/ödeme" q "delete from public.kafileler where id='$GA'"
hata "firma ödemesi olan grup silinemez" "grubun finansta 1 tahsilat/ödeme" q "delete from public.kafileler where id='$GC'"
esit "engellenen silmede kişi yerinde" "$(q "select count(*) from public.kafile_katilimcilar where id in (9001,9004)")" "2"
basari "parası olmayan grup silinir" q "delete from public.kafileler where id='$GB'"
q "delete from public.kafile_katilimcilar where id in (9001,9004); " >/dev/null 2>&1
q "update public.finans_belge set veri=(select veri from public._yedek_silme) where id=3; drop table public._yedek_silme" >/dev/null
# Geri dönüş (dondurma): yazma kapanır, veri kalır
O3=$(q "select md5(veri::text) from public.finans_belge where id=3")
o=$(psql -X -q -v ON_ERROR_STOP=1 -d $DB -f "$K/_finans/v2/GERI-DONUS.sql" 2>&1) && ok "geri dönüş betiği çalıştı" || no "geri dönüş betiği" "$o"
hata "geri dönüşten sonra yeni modül yazamaz" "permission denied" qu $YON "select public.finans_v2_kaydet(veri, surum, '[]', 3::smallint) from public.finans_belge where id = 3"
esit "geri dönüşte belge 3 verisi korundu" "$(q "select md5(veri::text) from public.finans_belge where id=3")" "$O3"
basari "geri dönüşten sonra eski modül çalışıyor" qu $YON "select public.finans_kaydet(veri, surum, '[]'::jsonb, 1::smallint) from public.finans_belge where id = 1"
dropdb $DB
echo -e "$R"; echo "TOPLAM: $G geçti, $F kaldı"; [ $F -eq 0 ]
