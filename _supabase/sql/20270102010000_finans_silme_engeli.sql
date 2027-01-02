-- Supabase migration 20270102010000 (finans_silme_engeli)
-- Finansta parası olan kayıt ana yönetimden silinerek sahipsiz kalmasın (web admin, mobil yönetici, her yol):
--   * Kişi gruptan (kafile_katilimcilar) silinemez: canlı finansta (belge 3) o kişinin iptal edilmemiş tahsilatı varsa.
--   * Grup (kafileler) silinemez: grubun yolcularına ait iptal edilmemiş tahsilat ya da gruba ait iptal edilmemiş
--     firma ödemesi varsa. Bunun yerine grup pasife alınır (misafire kapanır, finans kayıtları korunur).
-- Tahsilatsız yolcunun finans kaydı engel değildir (finans sayfası onu kendiliğinden iptal eder).
-- Müşteri silindiğinde zincirleme silinen katılımcılar için de aynı kural çalışır.
-- Yalnız tetikleyici ekler; tablo ve veri değişmez. Tekrar çalıştırılabilir. Test belgesi (4) dikkate alınmaz.
create or replace function public.finans_silme_denetle() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v jsonb; n int;
begin
  select veri into v from public.finans_belge where id = 3;
  if v is null then return old; end if;
  if tg_table_name = 'kafile_katilimcilar' then
    select count(*) into n
    from jsonb_array_elements(coalesce(v->'tahsilatlar', '[]'::jsonb)) t
    where coalesce(t->>'durum', '') <> 'iptal'
      and t->>'katilimId' in (select e->>'id' from jsonb_array_elements(coalesce(v->'katilim', '[]'::jsonb)) e
                              where e->>'yolcuId' = old.id::text and e->>'grupId' = old.kafile_id::text);
    if n > 0 then
      raise exception 'Bu kişinin finansta % tahsilatı var; gruptan silinemez. Önce Finans’ta tahsilatı iade/iptal edin ya da kişiyi başka gruba aktarın.', n
        using errcode = 'P0011';
    end if;
  else
    select count(*) into n
    from jsonb_array_elements(coalesce(v->'tahsilatlar', '[]'::jsonb)) t
    where coalesce(t->>'durum', '') <> 'iptal'
      and (t->>'grupId' = old.id::text
           or t->>'katilimId' in (select e->>'id' from jsonb_array_elements(coalesce(v->'katilim', '[]'::jsonb)) e where e->>'grupId' = old.id::text));
    select n + count(*) into n
    from jsonb_array_elements(coalesce(v->'odemeler', '[]'::jsonb)) o
    where coalesce(o->>'durum', '') <> 'iptal'
      and (o->>'grupId' = old.id::text
           or exists (select 1 from jsonb_array_elements(coalesce(o->'dagitim', '[]'::jsonb)) d
                      where d->>'maliyetId' in (select m->>'id' from jsonb_array_elements(coalesce(v->'maliyetler', '[]'::jsonb)) m where m->>'grupId' = old.id::text)));
    if n > 0 then
      raise exception 'Bu grubun finansta % tahsilat/ödeme kaydı var; grup silinemez. Silmek yerine grubu pasife alın (misafire kapanır, finans kayıtları korunur).', n
        using errcode = 'P0011';
    end if;
  end if;
  return old;
end $$;
revoke all on function public.finans_silme_denetle() from public, anon, authenticated;

drop trigger if exists finans_silme_denetle on public.kafile_katilimcilar;
create trigger finans_silme_denetle before delete on public.kafile_katilimcilar
  for each row execute function public.finans_silme_denetle();
drop trigger if exists finans_silme_denetle on public.kafileler;
create trigger finans_silme_denetle before delete on public.kafileler
  for each row execute function public.finans_silme_denetle();
