-- Telegram botu (uygulandı: 26 Ara 2026). Ayar okuma yalnız sunucuda; yeni başvuru tetikleyicisi; her sabah 09:10 eksik kontrolü.
-- Bot anahtarını Ahmet kendisi ekler (SQL Editor): select vault.create_secret('<BotFather anahtarı>', 'telegram_bot_token');
create or replace function public.telegram_ayarlari() returns jsonb
language sql security definer set search_path = public, vault as $$
  select coalesce(jsonb_object_agg(name, decrypted_secret), '{}'::jsonb) from vault.decrypted_secrets
  where name in ('telegram_bot_token', 'telegram_chat_id', 'bildirim_anahtar');
$$;
revoke all on function public.telegram_ayarlari() from public, anon, authenticated;

create or replace function public.telegram_sohbet_kaydet(p_sohbet text) returns void
language plpgsql security definer set search_path = public, vault as $$
declare v uuid;
begin
  if p_sohbet !~ '^-?[0-9]{3,20}$' then raise exception 'geçersiz sohbet'; end if;
  select id into v from vault.secrets where name = 'telegram_chat_id';
  if v is null then perform vault.create_secret(p_sohbet, 'telegram_chat_id', 'Telegram grup kimliği (bot)');
  else perform vault.update_secret(v, p_sohbet); end if;
end $$;
revoke all on function public.telegram_sohbet_kaydet(text) from public, anon, authenticated;

create or replace function public.telegram_cagir(p_govde jsonb) returns bigint
language sql security definer set search_path = public, extensions as $$
  select net.http_post(
    url := 'https://wpkjxwbvewwgdclbsdya.supabase.co/functions/v1/telegram-bot',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-bildirim-anahtar', (select decrypted_secret from vault.decrypted_secrets where name = 'bildirim_anahtar')),
    body := p_govde,
    timeout_milliseconds := 20000);
$$;
revoke all on function public.telegram_cagir(jsonb) from public, anon, authenticated;

create or replace function public.basvuru_telegram() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.durum is distinct from 'spam' then
    begin perform public.telegram_cagir(jsonb_build_object('is', 'basvuru', 'id', new.id));
    exception when others then null; end;
  end if;
  return new;
end $$;
revoke all on function public.basvuru_telegram() from public, anon, authenticated;
drop trigger if exists basvuru_telegram on public.basvurular;
create trigger basvuru_telegram after insert on public.basvurular for each row execute function public.basvuru_telegram();

select cron.schedule('telegram-eksikler', '10 6 * * *', $$select public.telegram_cagir('{"is":"eksikler"}'::jsonb)$$);
