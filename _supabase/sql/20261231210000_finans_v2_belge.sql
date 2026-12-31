-- Supabase migration 20261231210000 (finans_v2_belge) – HENÜZ CANLIYA UYGULANMADI.
-- Yeni finans modülü (Umre Finans V1.6 – 5 menü) için ayrı belgeler: 3 = canlı, 4 = test.
--
-- Mevcut finans modülüne (admin-finans.html, belge 1 ve 2) DOKUNMAZ:
--   * finans_kaydet(), finans_test_kopyala(), finans_rolum(), finans_yetkili_mi() değişmez.
--   * Belge 1 ve 2'nin verisi, işlem geçmişi ve sürümleri değişmez.
--   * Tek ortak değişiklik: finans_belge.id kontrolüne 3 ve 4 eklenir (yalnızca genişletme).
-- Hiçbir tablo/satır silinmez; DROP, TRUNCATE, DELETE yoktur. Tekrar çalıştırılabilir.
--
-- Yeni belgelerde sunucu kuralları (arayüzden bağımsız):
--   * Yalnız finans_yetkililer'deki hesaplar okur/yazar (mevcut RLS: finans_yetkili_mi()).
--   * Kayıt SİLİNEMEZ: önceki hâlde olan her kayıt kimliği yeni hâlde de bulunmalı (iptal edilir, silinmez).
--   * İptal edilmiş kayıt yeniden etkinleştirilemez.
--   * Rol bazlı yazma: her rol yalnız kendi bölümlerini değiştirebilir (aşağıdaki tablo).
--   * Sürüm kontrolü (aynı anda iki kişi), 30 dakikada bir önceki hâlin değiştirilemez kopyası,
--     işlem geçmişi sunucuda kullanıcı e-postasıyla yazılır.

-- 1) Belge numaraları: 1, 2 (mevcut) + 3, 4 (yeni)
alter table public.finans_belge drop constraint if exists finans_belge_id_check;
alter table public.finans_belge add constraint finans_belge_id_check check (id in (1, 2, 3, 4));

-- 2) Rol → değiştirebileceği bölümler (yönetici hepsini değiştirir)
create or replace function public.finans_v2_izinli(p_rol text, p_bolum text) returns boolean
language sql immutable set search_path = '' as $$
  select p_rol = 'yonetici'
      or p_bolum in ('meta', 'kurlar', 'katilim')
      or (p_rol = 'muhasebe'  and p_bolum in ('firmalar', 'hizmetler', 'maliyetler', 'hesaplar', 'tahsilatlar', 'odemeler', 'transferler', 'digerHareket'))
      or (p_rol = 'operasyon' and p_bolum in ('paketler', 'firmalar', 'hizmetler', 'maliyetler', 'grupAyarlari', 'ekOteller'))
      or (p_rol = 'satis'     and p_bolum in ('tahsilatlar'))
$$;
revoke all on function public.finans_v2_izinli(text, text) from public, anon;

-- 3) Kaydet (yalnız belge 3 ve 4)
create or replace function public.finans_v2_kaydet(p_veri jsonb, p_surum integer, p_gecmis jsonb default '[]'::jsonb, p_belge smallint default 3)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_eposta text;
  v_rol text;
  v_eski public.finans_belge%rowtype;
  v_yeni integer;
  v_son timestamptz;
  v_k text;
  v_eksik text;
  v_o jsonb; v_n jsonb;
begin
  select rol into v_rol from public.finans_yetkililer where user_id = v_uid;
  if v_rol is null then
    raise exception 'Finans modülüne erişim yetkiniz yok.' using errcode = '42501';
  end if;
  if p_belge not in (3, 4) then raise exception 'Geçersiz belge.'; end if;
  if jsonb_typeof(p_veri) <> 'object' or jsonb_typeof(coalesce(p_gecmis, '[]'::jsonb)) <> 'array' then
    raise exception 'Geçersiz veri.';
  end if;
  p_veri := p_veri - '_onay' - 'denetim' - 'host';
  if octet_length(p_veri::text) > 30000000 then
    raise exception 'Veri çok büyük.';
  end if;

  select email into v_eposta from auth.users where id = v_uid;
  select * into v_eski from public.finans_belge where id = p_belge for update;

  if found then
    if v_eski.surum <> p_surum then
      raise exception 'Veriler başka bir yerde değiştirildi (sürüm %, sizdeki %). Sayfayı yenileyin.', v_eski.surum, p_surum using errcode = '40001';
    end if;

    for v_k in select k from (select jsonb_object_keys(v_eski.veri) k union select jsonb_object_keys(p_veri)) x loop
      v_o := v_eski.veri -> v_k; v_n := p_veri -> v_k;
      if v_o is null or v_o in ('[]'::jsonb, '{}'::jsonb, 'null'::jsonb) then v_o := null; end if;
      if v_n is null or v_n in ('[]'::jsonb, '{}'::jsonb, 'null'::jsonb) then v_n := null; end if;
      if v_o is not distinct from v_n then continue; end if;

      -- Rol kontrolü
      if not public.finans_v2_izinli(v_rol, v_k) then
        raise exception 'Rolünüz (%) bu bölümü değiştiremez: %', v_rol, v_k using errcode = '42501';
      end if;

      -- Silme yasağı ve iptalden geri dönüş yasağı (yalnız kayıt listeleri)
      if jsonb_typeof(v_o) = 'array' then
        if v_n is not null and jsonb_typeof(v_n) <> 'array' then
          raise exception 'Geçersiz veri: % listesi bozuk.', v_k;
        end if;
        select string_agg(i, ', ') into v_eksik from (
          select e->>'id' i from jsonb_array_elements(v_o) e where e ? 'id'
          except
          select e->>'id' from jsonb_array_elements(coalesce(v_n, '[]'::jsonb)) e
          limit 5) t;
        if v_eksik is not null then
          raise exception 'Kayıt silinemez (%: %). Kayıtlar yalnız iptal edilebilir. Sayfayı yenileyin.', v_k, v_eksik using errcode = 'P0010';
        end if;
        select string_agg(o->>'id', ', ') into v_eksik from (
          select o from jsonb_array_elements(v_o) o
          join jsonb_array_elements(v_n) n on n->>'id' = o->>'id'
          where o->>'durum' = 'iptal' and coalesce(n->>'durum', '') <> 'iptal'
          limit 5) t;
        if v_eksik is not null then
          raise exception 'İptal edilmiş kayıt yeniden etkinleştirilemez (%: %).', v_k, v_eksik using errcode = 'P0010';
        end if;
      end if;
    end loop;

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
    if v_rol <> 'yonetici' then
      raise exception 'Yeni finans belgesini ilk kez yalnız yönetici oluşturabilir.' using errcode = '42501';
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
revoke all on function public.finans_v2_kaydet(jsonb, integer, jsonb, smallint) from public, anon;
grant execute on function public.finans_v2_kaydet(jsonb, integer, jsonb, smallint) to authenticated;

-- 4) Test belgesi (4): yalnız yönetici; önceki hâl sürümlere yazılır (geri alınabilir)
--    p_kaynak = 'canli' → belge 3'ün kopyası; p_kaynak = 'veri' → p_veri (boş grup / örnek veri)
create or replace function public.finans_v2_test_yenile(p_kaynak text, p_veri jsonb default null)
returns integer
language plpgsql security definer set search_path = '' as $$
declare v_rol text; v_yeni jsonb; v_test public.finans_belge%rowtype; v_s integer;
begin
  select rol into v_rol from public.finans_yetkililer where user_id = auth.uid();
  if v_rol is distinct from 'yonetici' then
    raise exception 'Test verisini yalnız yönetici yenileyebilir.' using errcode = '42501';
  end if;
  if p_kaynak = 'canli' then
    select veri into v_yeni from public.finans_belge where id = 3;
    if v_yeni is null then raise exception 'Yeni finans modülünde henüz canlı veri yok.'; end if;
  elsif p_kaynak = 'veri' and jsonb_typeof(p_veri) = 'object' then
    v_yeni := p_veri - '_onay' - 'denetim' - 'host';
  else
    raise exception 'Geçersiz istek.';
  end if;
  select * into v_test from public.finans_belge where id = 4 for update;
  if found then
    insert into public.finans_surumler (kullanici, surum, veri, belge) values (v_test.guncelleyen, v_test.surum, v_test.veri, 4);
    v_s := v_test.surum + 1;
    update public.finans_belge set veri = v_yeni, surum = v_s, guncelleyen = auth.uid(), guncellendi = now() where id = 4;
  else
    v_s := 1;
    insert into public.finans_belge (id, veri, surum, guncelleyen) values (4, v_yeni, 1, auth.uid());
  end if;
  insert into public.finans_islem_gecmisi (kullanici, kullanici_eposta, kayit, belge)
  select auth.uid(), u.email, jsonb_build_object('islem', 'test_yenile', 'kaynak', p_kaynak, 'zaman', now()), 4 from auth.users u where u.id = auth.uid();
  return v_s;
end $$;
revoke all on function public.finans_v2_test_yenile(text, jsonb) from public, anon;
grant execute on function public.finans_v2_test_yenile(text, jsonb) to authenticated;

-- 5) Başlangıç belgeleri: iki şirket tanımlı, başka veri yok (varsa dokunulmaz)
insert into public.finans_belge (id, veri, surum)
select b, '{"sirketler":[{"id":"ICT","ad":"İsmail Coşar Turizm"},{"id":"BEGUL","ad":"Begül Turizm"}]}'::jsonb, 1
from (values (3::smallint), (4::smallint)) v(b)
on conflict (id) do nothing;
