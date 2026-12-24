-- Supabase migration 20261222150426 (basvuru_ziyaret_sinirlari); canlıya uygulandı.
-- Güvenlik denetimi (Aralık 2026): anonim başvuru ve ziyaret kayıtlarına boyut ve hız sınırı.
-- IP adresi saklanmaz; yalnızca günlük değişen tuzla alınmış kısa özeti tutulur.

alter table public.basvurular add column if not exists kaynak text;
alter table public.basvurular
  add constraint basvurular_boyut check (
    coalesce(length(ad_soyad),0) <= 200 and coalesce(length(telefon),0) <= 40 and coalesce(length(eposta),0) <= 200
    and coalesce(length(mesaj),0) <= 4000 and coalesce(length(program),0) <= 300 and coalesce(length(hizmet),0) <= 200
    and coalesce(length(kisi_sayisi),0) <= 40 and coalesce(length(sayfa),0) <= 300 and coalesce(length(form),0) <= 60
    and coalesce(length(kaynak),0) <= 40 and coalesce(octet_length(veri::text),0) <= 8000) not valid;
alter table public.basvurular validate constraint basvurular_boyut;

create or replace function public.istek_ozeti()
 returns text language sql stable security definer set search_path = '' as $$
  select left(md5(
    coalesce(nullif(current_setting('request.headers', true), '')::json->>'cf-connecting-ip',
             split_part(coalesce(nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for', ''), ',', 1), '')
    || '|' || (now() at time zone 'Europe/Istanbul')::date::text || '|'
    || coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'ziyaret_tuz'), '')), 16)
$$;
revoke all on function public.istek_ozeti() from public, anon, authenticated;

create or replace function public.basvuru_spam_isaretle()
 returns trigger language plpgsql security definer set search_path = public as $function$
declare neden text; oz text := public.istek_ozeti();
begin
  -- aynı kaynaktan bir saatte en çok 5 başvuru
  if (select count(*) from basvurular where kaynak = oz and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Çok fazla başvuru gönderildi, lütfen biraz sonra tekrar deneyin.' using errcode = 'P0001';
  end if;
  new.kaynak := oz;
  if not tel_gecerli(new.telefon) then neden := 'geçersiz telefon';
  elsif coalesce(new.mesaj,'') || ' ' || coalesce(new.ad_soyad,'') || ' ' || coalesce(new.program,'') || ' ' || coalesce(new.hizmet,'') ~* '(https?://|www\.|[a-z0-9-]+\.(com|net|org|io|ru|info|biz|xyz|top|site|online|shop|co)\M)' then neden := 'mesajda bağlantı';
  end if;
  if neden is not null then
    new.durum := 'spam';
    new.veri := coalesce(new.veri, '{}'::jsonb) || jsonb_build_object('spam_nedeni', neden);
  end if;
  return new;
end $function$;

alter table public.ziyaretler add column if not exists ip_ozet text;
create index if not exists ziyaretler_ip_ozet_idx on public.ziyaretler (ip_ozet, zaman);

create or replace function public.ziyaret_kaydet(p_sayfa text, p_kaynak text default null, p_cihaz text default null)
 returns void language plpgsql security definer set search_path = public, extensions as $function$
declare
  h json := coalesce(nullif(current_setting('request.headers', true), '')::json, '{}'::json);
  ip text := coalesce(h->>'cf-connecting-ip', split_part(h->>'x-forwarded-for', ',', 1), '');
  ua text := coalesce(h->>'user-agent', '');
  u text := upper(coalesce(h->>'cf-ipcountry', ''));
  tuz text; z text; zi text;
begin
  if p_sayfa is null or length(p_sayfa) = 0 or length(p_sayfa) > 200 then return; end if;
  if ua ~* '(bot|crawl|spider|slurp|facebookexternalhit|meta-externalagent|preview|lighthouse|headless|python|curl|wget)' then return; end if;
  if u !~ '^[A-Z]{2}$' or u in ('XX', 'T1') then u := null; end if;
  select decrypted_secret into tuz from vault.decrypted_secrets where name = 'ziyaret_tuz';
  z := left(md5(ip || '|' || ua || '|' || (now() at time zone 'Europe/Istanbul')::date::text || '|' || coalesce(tuz, '')), 16);
  zi := left(md5(ip || '|' || (now() at time zone 'Europe/Istanbul')::date::text || '|' || coalesce(tuz, '')), 16);
  -- aynı kişi aynı sayfayı 30 sn içinde yenilerse bir kez say
  if exists (select 1 from ziyaretler where ziyaretci = z and sayfa = p_sayfa and zaman > now() - interval '30 seconds') then return; end if;
  -- aynı IP'den günde en çok 300 kayıt (tarayıcı adını değiştirerek sayacı şişirmeyi önler)
  if (select count(*) from ziyaretler where ip_ozet = zi and zaman > now() - interval '24 hours') >= 300 then return; end if;
  insert into ziyaretler (sayfa, kaynak, cihaz, ziyaretci, ulke, ip_ozet)
  values (p_sayfa, left(nullif(p_kaynak, ''), 100), case when p_cihaz in ('telefon', 'tablet', 'bilgisayar') then p_cihaz end, z, u, zi);
end $function$;
