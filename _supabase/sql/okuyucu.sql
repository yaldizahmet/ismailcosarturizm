-- Salt okuma kullanıcısı: "okuyucu"
-- Yalnızca okuma şemasındaki görünümleri okuyabilir; hiçbir tabloya yazamaz.
-- Kişisel veriler (ad, telefon, doğum tarihi, giriş kodu/şifre, bilet QR/resim,
-- konum, finans) görünümlere alınmadı.
-- Şifreyi sahibi Supabase SQL Editor'da kendisi verir:
--   alter role okuyucu with password '...';

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'okuyucu') then
    create role okuyucu login noinherit nocreatedb nocreaterole nobypassrls;
  end if;
end $$;
alter role okuyucu set default_transaction_read_only = on;
alter role okuyucu set statement_timeout = '30s';
alter role okuyucu connection limit 3;

create schema if not exists okuma;
revoke all on schema okuma from public, anon, authenticated;

-- İş verileri (tam)
create or replace view okuma.turlar as select * from public.turlar;
create or replace view okuma.fiyat_tablolari as select * from public.fiyat_tablolari;
create or replace view okuma.sezon_programlari as select * from public.sezon_programlari;
create or replace view okuma.duyurular as select * from public.duyurular;
create or replace view okuma.dualar as select * from public.dualar;
create or replace view okuma.bilgi_sorulari as select * from public.bilgi_sorulari;
create or replace view okuma.sehir_rehberi as select * from public.sehir_rehberi;
create or replace view okuma.sehir_merkezleri as select * from public.sehir_merkezleri;
create or replace view okuma.kafile_duyurular as select * from public.kafile_duyurular;
create or replace view okuma.toplanma_cagrilari as select * from public.toplanma_cagrilari;
create or replace view okuma.kafile_anketler as select * from public.kafile_anketler;
create or replace view okuma.kafile_rehberleri as select * from public.kafile_rehberleri;

-- Kişisel/gizli sütunlar çıkarılmış
create or replace view okuma.kafileler as
  select id, ad, baslangic, bitis, rehber_ad, oteller, program, aktif, olusturma,
         tur_turu, acil_tel, inis_sehri, donus_sehri, yorum_link, yarisma_konusu
  from public.kafileler;                                   -- giriş kodu ve rehber telefonu yok
create or replace view okuma.kafile_katilimcilar as
  select id, kafile_id, musteri_id, odalar, veli_id, ekleyebilir, olusturma, son_giris
  from public.kafile_katilimcilar;                         -- kullanıcı adı/şifre yok
create or replace view okuma.musteriler as
  select id, ileti_izni, olusturma from public.musteriler; -- ad, telefon, doğum tarihi yok
create or replace view okuma.kafile_biletler as
  select id, katilimci_id, tur, baslik, tarih, saat, etkinlik, olusturma
  from public.kafile_biletler;                             -- QR ve belge resmi yok
create or replace view okuma.basvurular as
  select id, created_at, form, program, hizmet, kisi_sayisi, sayfa, durum, kaynak
  from public.basvurular;                                  -- ad, telefon, e-posta, mesaj yok
create or replace view okuma.yorumlar as
  select id, ad_gorunen, tur, kategori, metin, tarih, kaynak, yayinda, sira, tur_id, olusturma
  from public.yorumlar where yayinda;                      -- yalnızca yayındakiler
create or replace view okuma.yardim_istekleri as
  select id, kafile_id, zaman, cozuldu from public.yardim_istekleri; -- ad ve konum yok
create or replace view okuma.kullanici_rolleri as
  select user_id, rol from public.kullanici_rolleri;
create or replace view okuma.ziyaretler as
  select id, zaman, sayfa, kaynak, cihaz, ulke from public.ziyaretler;

revoke all on all tables in schema okuma from public, anon, authenticated;
grant usage on schema okuma to okuyucu;
grant select on all tables in schema okuma to okuyucu;
