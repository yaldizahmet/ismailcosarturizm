-- Supabase migration 20270101030000 (finans_v23)
-- Umre Finans V2.3 (Ümit Bey'in sürümü, canlı sürümle birleştirildi):
-- 1) finans_v2_izinli: operasyon rolü hazır paketleri (hazirPaketler) ve hazır programları (programSablonlari) de girer.
--    'ayarlar' (yaş sınırı, makbuz no, sözleşme maddeleri) yalnız yönetici. V2.1'deki paketSablonlari izni geri uyumluluk için kalır.
-- 2) misafir_paketim: yolcuya özel uçuş (katilim.ucus: tarih, kalkış, varış) paketinkinden farklıysa misafire o gösterilir.
--    Fiyat/maliyet yine dönmez; pasif grupta yine boş döner.
-- Yalnız fonksiyon değişir; tablo ve veri değişmez. Tekrar çalıştırılabilir.
create or replace function public.finans_v2_izinli(p_rol text, p_bolum text) returns boolean
language sql immutable set search_path = '' as $$
  select p_rol = 'yonetici'
      or p_bolum in ('meta', 'kurlar', 'katilim')
      or (p_rol = 'muhasebe'  and p_bolum in ('firmalar', 'hizmetler', 'maliyetler', 'hesaplar', 'tahsilatlar', 'odemeler', 'transferler', 'digerHareket'))
      or (p_rol = 'operasyon' and p_bolum in ('paketler', 'firmalar', 'hizmetler', 'maliyetler', 'grupAyarlari', 'ekOteller', 'programlar', 'hazirPaketler', 'programSablonlari', 'paketSablonlari'))
      or (p_rol = 'satis'     and p_bolum in ('tahsilatlar'))
$$;
revoke all on function public.finans_v2_izinli(text, text) from public, anon;

create or replace function public.misafir_paketim(p_kod text, p_erisim text[], p_belge smallint default 3)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_kafile uuid; v_veri jsonb; v_out jsonb := '[]'::jsonb; r record; v_kat jsonb; v_pk jsonb; v_pid text; v_g text;
begin
  if p_belge not in (3, 4) or coalesce(btrim(p_kod), '') = '' or p_erisim is null or cardinality(p_erisim) = 0 or cardinality(p_erisim) > 10 then
    return '[]'::jsonb;
  end if;
  -- Pasif (kapatılmış) grup: diğer misafir fonksiyonları gibi hiçbir şey döndürmez
  select id into v_kafile from public.kafileler where aktif and upper(kod) = upper(btrim(p_kod)) limit 1;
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
