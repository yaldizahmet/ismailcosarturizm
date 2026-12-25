-- Supabase migration 20261225142624; canlıya uygulandı.
-- V1.6: finans rolü sunucuda; toplu silme ve kapalı organizasyon düzeltmesi yalnız yönetici; veri kaybı koruması
alter table public.finans_yetkililer add column if not exists rol text not null default 'yonetici'
  check (rol in ('yonetici', 'muhasebe', 'satis', 'operasyon'));

create or replace function public.finans_rolum() returns text
language sql stable security definer set search_path = '' as $$
  select rol from public.finans_yetkililer where user_id = auth.uid()
$$;
revoke all on function public.finans_rolum() from public, anon;
grant execute on function public.finans_rolum() to authenticated;

create or replace function public.finans_kaydet(p_veri jsonb, p_surum integer, p_gecmis jsonb default '[]'::jsonb, p_belge smallint default 1)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_eposta text;
  v_rol text;
  v_eski public.finans_belge%rowtype;
  v_yeni integer;
  v_son timestamptz;
  v_toplu boolean := coalesce(p_veri->>'_onay', '') = 'toplu';
  v_k text; v_o int; v_n int;
begin
  select rol into v_rol from public.finans_yetkililer where user_id = v_uid;
  if v_rol is null then
    raise exception 'Finans modülüne erişim yetkiniz yok.' using errcode = '42501';
  end if;
  if p_belge not in (1, 2) then raise exception 'Geçersiz belge.'; end if;
  if jsonb_typeof(p_veri) <> 'object' or jsonb_typeof(coalesce(p_gecmis, '[]'::jsonb)) <> 'array' then
    raise exception 'Geçersiz veri.';
  end if;
  p_veri := p_veri - '_onay';
  if octet_length(p_veri::text) > 30000000 then
    raise exception 'Veri çok büyük.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(coalesce(p_gecmis, '[]'::jsonb)) g
    where coalesce(g->>'col', '') <> 'orgs'
      and coalesce((g->>'closed')::boolean, false)
      and btrim(coalesce(g->>'reason', '')) = ''
  ) then
    raise exception 'Kapalı organizasyonda düzeltme için gerekçe zorunludur.';
  end if;
  if v_rol <> 'yonetici' and exists (
    select 1 from jsonb_array_elements(coalesce(p_gecmis, '[]'::jsonb)) g where coalesce((g->>'closed')::boolean, false)
  ) then
    raise exception 'Kapalı organizasyonda değişikliği yalnız yönetici yapabilir.' using errcode = '42501';
  end if;

  select email into v_eposta from auth.users where id = v_uid;
  select * into v_eski from public.finans_belge where id = p_belge for update;

  if found then
    if v_eski.surum <> p_surum then
      raise exception 'Veriler başka bir yerde değiştirildi (sürüm %, sizdeki %). Sayfayı yenileyin.', v_eski.surum, p_surum using errcode = '40001';
    end if;
    -- Veri kaybı koruması: bir kayıt türü yarıdan fazla azalıyor ya da tamamen boşalıyorsa açık onay ve yönetici rolü gerekir
    foreach v_k in array array['orgs','passengers','collections','payments','costs','quotes','hotels','services','vendors','accounts','transfers'] loop
      v_o := coalesce(jsonb_array_length(case when jsonb_typeof(v_eski.veri->v_k) = 'array' then v_eski.veri->v_k end), 0);
      v_n := coalesce(jsonb_array_length(case when jsonb_typeof(p_veri->v_k) = 'array' then p_veri->v_k end), 0);
      if v_o >= 3 and (v_n = 0 or (v_o >= 10 and v_n < v_o / 2)) then
        if not v_toplu then
          raise exception 'Toplu silme algılandı (% kayıt: % → %). Kaydedilmedi; sayfayı yenileyin.', v_k, v_o, v_n using errcode = 'P0010';
        elsif v_rol <> 'yonetici' then
          raise exception 'Toplu silmeyi yalnız yönetici yapabilir.' using errcode = '42501';
        end if;
      end if;
    end loop;
    select max(zaman) into v_son from public.finans_surumler where belge = p_belge;
    if v_toplu or v_son is null or v_son < now() - interval '30 minutes' then
      insert into public.finans_surumler (kullanici, surum, veri, belge) values (v_eski.guncelleyen, v_eski.surum, v_eski.veri, p_belge);
    end if;
    v_yeni := v_eski.surum + 1;
    update public.finans_belge set veri = p_veri, surum = v_yeni, guncelleyen = v_uid, guncellendi = now() where id = p_belge;
  else
    if p_surum <> 0 then
      raise exception 'Veriler başka bir yerde değiştirildi. Sayfayı yenileyin.' using errcode = '40001';
    end if;
    v_yeni := 1;
    insert into public.finans_belge (id, veri, surum, guncelleyen) values (p_belge, p_veri, 1, v_uid);
  end if;

  insert into public.finans_islem_gecmisi (kullanici, kullanici_eposta, kayit, belge)
  select v_uid, v_eposta, g || jsonb_build_object('userId', v_uid, 'user', coalesce(v_eposta, '')), p_belge
  from jsonb_array_elements(coalesce(p_gecmis, '[]'::jsonb)) with ordinality as t(g, n)
  order by n;

  return v_yeni;
end $$;
