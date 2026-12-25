-- Supabase migration 20261225124120 (finans_test_ortami); canlıya uygulandı.
-- Finans V1.5 test ortamı: belge 1 = canlı, belge 2 = test (canlının kopyası). Canlı davranış değişmez.
alter table public.finans_belge drop constraint finans_belge_id_check;
alter table public.finans_belge add constraint finans_belge_id_check check (id in (1, 2));
alter table public.finans_islem_gecmisi add column belge smallint not null default 1;
alter table public.finans_surumler add column belge smallint not null default 1;
create index finans_gecmis_belge_idx on public.finans_islem_gecmisi (belge, id);

drop function public.finans_kaydet(jsonb, integer, jsonb);
create or replace function public.finans_kaydet(p_veri jsonb, p_surum integer, p_gecmis jsonb default '[]'::jsonb, p_belge smallint default 1)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_eposta text;
  v_eski public.finans_belge%rowtype;
  v_yeni integer;
  v_son timestamptz;
begin
  if not public.finans_yetkili_mi() then
    raise exception 'Finans modülüne erişim yetkiniz yok.' using errcode = '42501';
  end if;
  if p_belge not in (1, 2) then raise exception 'Geçersiz belge.'; end if;
  if jsonb_typeof(p_veri) <> 'object' or jsonb_typeof(coalesce(p_gecmis, '[]'::jsonb)) <> 'array' then
    raise exception 'Geçersiz veri.';
  end if;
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

  select email into v_eposta from auth.users where id = v_uid;
  select * into v_eski from public.finans_belge where id = p_belge for update;

  if found then
    if v_eski.surum <> p_surum then
      raise exception 'Veriler başka bir yerde değiştirildi (sürüm %, sizdeki %). Sayfayı yenileyin.', v_eski.surum, p_surum using errcode = '40001';
    end if;
    select max(zaman) into v_son from public.finans_surumler where belge = p_belge;
    if v_son is null or v_son < now() - interval '30 minutes' then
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
revoke all on function public.finans_kaydet(jsonb, integer, jsonb, smallint) from public, anon;
grant execute on function public.finans_kaydet(jsonb, integer, jsonb, smallint) to authenticated;

create or replace function public.finans_test_kopyala()
returns integer
language plpgsql security definer set search_path = '' as $$
declare v_canli public.finans_belge%rowtype; v_test public.finans_belge%rowtype; v_yeni integer;
begin
  if not public.finans_yetkili_mi() then
    raise exception 'Finans modülüne erişim yetkiniz yok.' using errcode = '42501';
  end if;
  select * into v_canli from public.finans_belge where id = 1;
  if not found then raise exception 'Canlıda henüz veri yok.'; end if;
  select * into v_test from public.finans_belge where id = 2 for update;
  if found then
    insert into public.finans_surumler (kullanici, surum, veri, belge) values (v_test.guncelleyen, v_test.surum, v_test.veri, 2);
    v_yeni := v_test.surum + 1;
    update public.finans_belge set veri = v_canli.veri, surum = v_yeni, guncelleyen = auth.uid(), guncellendi = now() where id = 2;
  else
    v_yeni := 1;
    insert into public.finans_belge (id, veri, surum, guncelleyen) values (2, v_canli.veri, 1, auth.uid());
  end if;
  return v_yeni;
end $$;
revoke all on function public.finans_test_kopyala() from public, anon;
grant execute on function public.finans_test_kopyala() to authenticated;

insert into public.finans_belge (id, veri, surum, guncelleyen)
select 2, veri, 1, guncelleyen from public.finans_belge where id = 1
on conflict (id) do nothing;
