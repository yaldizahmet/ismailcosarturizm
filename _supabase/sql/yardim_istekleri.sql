-- Mobil "Kayboldum" düğmesi (2026-12-27). Supabase'e migration olarak uygulandı; bu dosya kayıt içindir.
-- Tablo: yardim_istekleri (kafile_id, katilimci_id, ad, lat, lng, dogruluk, zaman, cozuldu)
-- RLS: admin tam yetki; rehber kendi grubunu okur ve "çözüldü" işaretler. Misafir yalnızca yardim_iste() ile ekler.
-- yardim_iste(p_kod, p_erisim, p_lat, p_lng, p_dogruluk): grup kodu + kişinin erişim anahtarı doğrulanır,
--   aynı kişi 2 dakikada bir, grup başına günde en çok 100 kayıt; eklenince telegram_cagir({"is":"yardim","id":N}).
-- Cron "yardim-temizlik" (03:20 UTC): 60 günden eski kayıtlar silinir.
create table if not exists public.yardim_istekleri (
  id bigserial primary key,
  kafile_id uuid not null references public.kafileler(id) on delete cascade,
  katilimci_id bigint references public.kafile_katilimcilar(id) on delete set null,
  ad text, lat double precision not null, lng double precision not null, dogruluk real,
  zaman timestamptz not null default now(), cozuldu boolean not null default false
);
