-- Supabase migration 20261231230000 (finans_v2_misafir_dekont) – HENÜZ CANLIYA UYGULANMADI.
-- 20261231210000_finans_v2_belge.sql'den SONRA uygulanır. DROP TABLE, TRUNCATE, DELETE yok; tekrar çalıştırılabilir.
-- Mevcut tablolara, kafile_getir() ve misafir/bilet fonksiyonlarına DOKUNMAZ.
--
-- 1) Rol izinleri: gün gün program (programlar) operasyon rolüne de açılır. Aktarım geçmişi (aktarimlar) yalnız yönetici.
-- 2) misafir_paketim(): misafir, grup kodu + KENDİ kişisel erişim kodu (kafile_katilimcilar.erisim) ile yalnız
--    kendi paketinin otel, konaklama tarihi, uçuş, dahil hizmet adları ve gün gün programını alır.
--    Maliyet, fiyat, satış bedeli, firma, TC/pasaport ve başka paketin programı ASLA dönmez (sunucu düzeyinde filtre).
--    Yalnız grup kodu bilen (kişisel bağlantısı olmayan) kişi hiçbir paket bilgisi alamaz.
-- 3) finans-dekont deposu: dekont dosyaları özel depoda; yalnız finans yetkilileri yükler ve okur; silme/değiştirme yok.

-- 1) Rol izinleri (finans_v2_kaydet bu fonksiyonu kullanır)
create or replace function public.finans_v2_izinli(p_rol text, p_bolum text) returns boolean
language sql immutable set search_path = '' as $$
  select p_rol = 'yonetici'
      or p_bolum in ('meta', 'kurlar', 'katilim')
      or (p_rol = 'muhasebe'  and p_bolum in ('firmalar', 'hizmetler', 'maliyetler', 'hesaplar', 'tahsilatlar', 'odemeler', 'transferler', 'digerHareket'))
      or (p_rol = 'operasyon' and p_bolum in ('paketler', 'firmalar', 'hizmetler', 'maliyetler', 'grupAyarlari', 'ekOteller', 'programlar', 'hazirPaketler'))
      or (p_rol = 'satis'     and p_bolum in ('tahsilatlar'))
$$;
revoke all on function public.finans_v2_izinli(text, text) from public, anon;

-- 2) Misafir paket bilgisi
-- Otel kimliği uygulamada şöyle üretilir: 'otel:' + sade(şehir) + ':' + sade(otel adı)  (kafileler.oteller'den)
-- ya da finans otel listesi için 'fotel-…'. sade(): Türkçe harfler sadeleşir, küçük harf, harf/rakam dışı → boşluk.
create or replace function public.finans_sade(p text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(lower(translate(coalesce(p, ''), 'İIıŞşĞğÜüÖöÇç', 'iiissgguuoocc')), '[^a-z0-9]+', ' ', 'g'))
$$;
revoke all on function public.finans_sade(text) from public, anon;

create or replace function public.finans_misafir_otel(p_id text, p_kafile uuid, p_veri jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case
    when coalesce(p_id, '') = '' then null
    when p_id like 'fotel-%' then (
      select jsonb_build_object('ad', o->>'ad', 'adres', coalesce(o->>'adres', ''), 'adresAr', coalesce(o->>'adresAr', ''), 'telefon', coalesce(o->>'telefon', ''), 'konum', coalesce(nullif(o->>'harita', ''), o->>'konum', ''))
      from jsonb_array_elements(coalesce(p_veri->'ekOteller', '[]'::jsonb)) o where o->>'id' = p_id and coalesce(o->>'durum', '') <> 'iptal' limit 1)
    else (
      select jsonb_build_object('ad', h->>'ad', 'adres', coalesce(h->>'adres', ''), 'adresAr', coalesce(h->>'adres_ar', ''), 'telefon', coalesce(h->>'tel', ''), 'konum', coalesce(h->>'konum', ''))
      from public.kafileler k, jsonb_array_elements(case when jsonb_typeof(k.oteller) = 'array' then k.oteller else '[]'::jsonb end) h
      where 'otel:' || public.finans_sade(h->>'sehir') || ':' || public.finans_sade(h->>'ad') = p_id
      order by (k.id = p_kafile) desc limit 1)
  end
$$;
revoke all on function public.finans_misafir_otel(text, uuid, jsonb) from public, anon;

create or replace function public.misafir_paketim(p_kod text, p_erisim text[], p_belge smallint default 3)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_kafile uuid; v_veri jsonb; v_out jsonb := '[]'::jsonb; r record; v_kat jsonb; v_pk jsonb; v_pid text; v_g text;
begin
  if p_belge not in (3, 4) or coalesce(btrim(p_kod), '') = '' or p_erisim is null or cardinality(p_erisim) = 0 or cardinality(p_erisim) > 10 then
    return '[]'::jsonb;
  end if;
  select id into v_kafile from public.kafileler where upper(kod) = upper(btrim(p_kod)) limit 1;
  if v_kafile is null then return '[]'::jsonb; end if;
  v_g := v_kafile::text;
  select veri into v_veri from public.finans_belge where id = p_belge;
  v_veri := coalesce(v_veri, '{}'::jsonb);
  for r in
    select k.id, k.erisim from public.kafile_katilimcilar k
    where k.kafile_id = v_kafile and coalesce(k.erisim, '') <> '' and lower(k.erisim) in (select lower(btrim(x)) from unnest(p_erisim) x)
    order by k.id
  loop
    v_kat := (select e from jsonb_array_elements(coalesce(v_veri->'katilim', '[]'::jsonb)) e
              where e->>'yolcuId' = r.id::text and e->>'grupId' = v_g and coalesce(e->>'durum', '') <> 'iptal' limit 1);
    v_pid := nullif(v_kat->>'paketId', '');
    v_pk := case when v_pid is null then null else
      (select e from jsonb_array_elements(coalesce(v_veri->'paketler', '[]'::jsonb)) e
       where e->>'id' = v_pid and e->>'grupId' = v_g and coalesce(e->>'durum', '') <> 'iptal' limit 1) end;
    if v_pk is null then v_pid := null; end if;
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'erisim', r.erisim,
      'paket', case when v_pk is null then null else jsonb_build_object(
        'ad', v_pk->>'ad', 'sure', v_pk->'sure', 'gidis', coalesce(v_pk->>'gidis', ''), 'donus', coalesce(v_pk->>'donus', ''),
        'mekke', jsonb_build_object('otel', public.finans_misafir_otel(v_pk->>'mekkeOtelId', v_kafile, v_veri), 'giris', coalesce(v_pk->>'mekkeGiris', ''), 'cikis', coalesce(v_pk->>'mekkeCikis', ''), 'odaNo', coalesce(v_kat->'mekke'->>'no', '')),
        'medine', jsonb_build_object('otel', public.finans_misafir_otel(v_pk->>'medineOtelId', v_kafile, v_veri), 'giris', coalesce(v_pk->>'medineGiris', ''), 'cikis', coalesce(v_pk->>'medineCikis', ''), 'odaNo', coalesce(v_kat->'medine'->>'no', '')),
        'gidisUcusu', jsonb_build_object('no', coalesce(v_pk->>'ucusGidisNo', ''), 'guzergah', coalesce(v_pk->>'ucusGidisGuzergah', ''), 'tarih', coalesce(nullif(v_kat->'ucus'->>'GidisTarih', ''), v_pk->>'ucusGidisTarih', ''), 'kalkis', coalesce(nullif(v_kat->'ucus'->>'GidisKalkis', ''), v_pk->>'ucusGidisKalkis', ''), 'varis', coalesce(nullif(v_kat->'ucus'->>'GidisVaris', ''), v_pk->>'ucusGidisVaris', ''), 'inisTarih', coalesce(nullif(v_kat->'ucus'->>'GidisInisTarih', ''), v_pk->>'ucusGidisInisTarih', '')),
        'donusUcusu', jsonb_build_object('no', coalesce(v_pk->>'ucusDonusNo', ''), 'guzergah', coalesce(v_pk->>'ucusDonusGuzergah', ''), 'tarih', coalesce(nullif(v_kat->'ucus'->>'DonusTarih', ''), v_pk->>'ucusDonusTarih', ''), 'kalkis', coalesce(nullif(v_kat->'ucus'->>'DonusKalkis', ''), v_pk->>'ucusDonusKalkis', ''), 'varis', coalesce(nullif(v_kat->'ucus'->>'DonusVaris', ''), v_pk->>'ucusDonusVaris', ''), 'inisTarih', coalesce(nullif(v_kat->'ucus'->>'DonusInisTarih', ''), v_pk->>'ucusDonusInisTarih', '')),
        'hizmetler', (select coalesce(jsonb_agg(distinct m->>'ad'), '[]'::jsonb) from jsonb_array_elements(coalesce(v_veri->'maliyetler', '[]'::jsonb)) m
                      where m->>'grupId' = v_g and coalesce(m->>'durum', '') <> 'iptal' and coalesce(m->>'yontem', '') <> 'otel'
                        and (jsonb_array_length(coalesce(m->'paketler', '[]'::jsonb)) = 0 or m->'paketler' ? v_pid)
                        and coalesce(v_kat->'hizmetDisi'->>(m->>'id'), 'false') <> 'true'),
        'not', coalesce(v_pk->>'hizmetler', '')) end,
      'program', (select coalesce(jsonb_agg(jsonb_build_object('tarih', x->>'tarih', 'saat', coalesce(x->>'saat', ''), 'baslik', x->>'baslik', 'yer', coalesce(x->>'yer', ''), 'konum', coalesce(x->>'konum', ''), 'aciklama', coalesce(x->>'aciklama', ''))
                                   order by x->>'tarih', coalesce(x->>'saat', '')), '[]'::jsonb)
                  from jsonb_array_elements(coalesce(v_veri->'programlar', '[]'::jsonb)) x
                  where x->>'grupId' = v_g and coalesce(x->>'durum', '') <> 'iptal'
                    and (jsonb_array_length(coalesce(x->'paketler', '[]'::jsonb)) = 0 or (v_pid is not null and x->'paketler' ? v_pid)))
    ));
  end loop;
  return v_out;
end $$;
revoke all on function public.misafir_paketim(text, text[], smallint) from public;
grant execute on function public.misafir_paketim(text, text[], smallint) to anon, authenticated;

-- 3) Dekont deposu (Supabase Storage). Silme ve üzerine yazma politikası YOK → yüklenen dekont silinemez.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('finans-dekont', 'finans-dekont', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'finans_dekont_oku') then
    create policy finans_dekont_oku on storage.objects for select to authenticated using (bucket_id = 'finans-dekont' and public.finans_yetkili_mi());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'finans_dekont_yukle') then
    create policy finans_dekont_yukle on storage.objects for insert to authenticated with check (bucket_id = 'finans-dekont' and public.finans_yetkili_mi());
  end if;
end $$;
