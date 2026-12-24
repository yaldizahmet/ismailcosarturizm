-- Supabase migration 20261224164009 (finans_modulu); canlıya uygulandı.
-- Finans ve Maliyet Yönetimi modülü (Umre Finans V1.4). Yalnızca finans_yetkililer tablosundaki hesaplar erişir.
create table public.finans_yetkililer (
  user_id uuid primary key references auth.users(id) on delete cascade,
  eklendi timestamptz not null default now()
);
alter table public.finans_yetkililer enable row level security;
comment on table public.finans_yetkililer is 'Finans modülüne erişebilen hesaplar. Admin rolü tek başına yetmez.';

create or replace function public.finans_yetkili_mi() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.finans_yetkililer where user_id = auth.uid())
$$;
revoke all on function public.finans_yetkili_mi() from public, anon;
grant execute on function public.finans_yetkili_mi() to authenticated;

-- Uygulamanın verisi (tek belge). Yazma yalnızca finans_kaydet() ile.
create table public.finans_belge (
  id smallint primary key default 1 check (id = 1),
  veri jsonb not null,
  surum integer not null default 1,
  guncelleyen uuid,
  guncellendi timestamptz not null default now()
);
alter table public.finans_belge enable row level security;
create policy finans_belge_oku on public.finans_belge for select to authenticated using (public.finans_yetkili_mi());

-- İşlem geçmişi: yalnızca eklenir, değiştirilemez, silinemez.
create table public.finans_islem_gecmisi (
  id bigserial primary key,
  zaman timestamptz not null default now(),
  kullanici uuid,
  kullanici_eposta text,
  kayit jsonb not null
);
alter table public.finans_islem_gecmisi enable row level security;
create policy finans_gecmis_oku on public.finans_islem_gecmisi for select to authenticated using (public.finans_yetkili_mi());

-- Önceki hâllerin kopyası (geri dönüş için): yalnızca eklenir.
create table public.finans_surumler (
  id bigserial primary key,
  zaman timestamptz not null default now(),
  kullanici uuid,
  surum integer not null,
  veri jsonb not null
);
alter table public.finans_surumler enable row level security;
create policy finans_surum_oku on public.finans_surumler for select to authenticated using (public.finans_yetkili_mi());

create or replace function public.finans_degistirilemez() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Bu kayıt değiştirilemez ve silinemez.';
end $$;
create trigger finans_gecmis_kilit before update or delete on public.finans_islem_gecmisi for each row execute function public.finans_degistirilemez();
create trigger finans_surum_kilit before update or delete on public.finans_surumler for each row execute function public.finans_degistirilemez();
create trigger finans_gecmis_kilit_t before truncate on public.finans_islem_gecmisi execute function public.finans_degistirilemez();
create trigger finans_surum_kilit_t before truncate on public.finans_surumler execute function public.finans_degistirilemez();

revoke all on public.finans_yetkililer, public.finans_belge, public.finans_islem_gecmisi, public.finans_surumler from anon;
revoke insert, update, delete, truncate on public.finans_belge, public.finans_islem_gecmisi, public.finans_surumler, public.finans_yetkililer from authenticated;

-- Kaydet: sürüm kontrolü (başka yerden kaydedildiyse reddeder), işlem geçmişini sunucu kullanıcısıyla yazar,
-- kapalı organizasyonda gerekçesiz düzeltmeyi reddeder, 30 dakikada bir önceki hâlin kopyasını saklar.
create or replace function public.finans_kaydet(p_veri jsonb, p_surum integer, p_gecmis jsonb default '[]'::jsonb)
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
  select * into v_eski from public.finans_belge where id = 1 for update;

  if found then
    if v_eski.surum <> p_surum then
      raise exception 'Veriler başka bir yerde değiştirildi (sürüm %, sizdeki %). Sayfayı yenileyin.', v_eski.surum, p_surum using errcode = '40001';
    end if;
    select max(zaman) into v_son from public.finans_surumler;
    if v_son is null or v_son < now() - interval '30 minutes' then
      insert into public.finans_surumler (kullanici, surum, veri) values (v_eski.guncelleyen, v_eski.surum, v_eski.veri);
    end if;
    v_yeni := v_eski.surum + 1;
    update public.finans_belge set veri = p_veri, surum = v_yeni, guncelleyen = v_uid, guncellendi = now() where id = 1;
  else
    if p_surum <> 0 then
      raise exception 'Veriler başka bir yerde değiştirildi. Sayfayı yenileyin.' using errcode = '40001';
    end if;
    v_yeni := 1;
    insert into public.finans_belge (id, veri, surum, guncelleyen) values (1, p_veri, 1, v_uid);
  end if;

  insert into public.finans_islem_gecmisi (kullanici, kullanici_eposta, kayit)
  select v_uid, v_eposta, g || jsonb_build_object('userId', v_uid, 'user', coalesce(v_eposta, ''))
  from jsonb_array_elements(coalesce(p_gecmis, '[]'::jsonb)) with ordinality as t(g, n)
  order by n;

  return v_yeni;
end $$;
revoke all on function public.finans_kaydet(jsonb, integer, jsonb) from public, anon;
grant execute on function public.finans_kaydet(jsonb, integer, jsonb) to authenticated;

insert into public.finans_yetkililer (user_id)
select r.user_id from public.kullanici_rolleri r join auth.users u on u.id = r.user_id
where r.rol = 'admin' and u.email = 'ismailcosarturizm@gmail.com';
