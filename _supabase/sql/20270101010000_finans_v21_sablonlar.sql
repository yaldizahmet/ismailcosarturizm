-- Supabase migration 20270101010000 (finans_v21_sablonlar)
-- Umre Finans V2.1: hazır paket şablonları (paketSablonlari) ve hazır program şablonları (programSablonlari)
-- finans belgesinin (3/4) iki yeni bölümüdür. Yönetici zaten her bölümü değiştirebilir; bu güncelleme
-- operasyon rolüne de bu iki bölümü açar (paketleri ve programı zaten operasyon giriyor).
-- Yalnız finans_v2_izinli() genişler; tablo, satır ve diğer fonksiyonlar değişmez. Tekrar çalıştırılabilir.
create or replace function public.finans_v2_izinli(p_rol text, p_bolum text) returns boolean
language sql immutable set search_path = '' as $$
  select p_rol = 'yonetici'
      or p_bolum in ('meta', 'kurlar', 'katilim')
      or (p_rol = 'muhasebe'  and p_bolum in ('firmalar', 'hizmetler', 'maliyetler', 'hesaplar', 'tahsilatlar', 'odemeler', 'transferler', 'digerHareket'))
      or (p_rol = 'operasyon' and p_bolum in ('paketler', 'firmalar', 'hizmetler', 'maliyetler', 'grupAyarlari', 'ekOteller', 'programlar', 'paketSablonlari', 'programSablonlari'))
      or (p_rol = 'satis'     and p_bolum in ('tahsilatlar'))
$$;
revoke all on function public.finans_v2_izinli(text, text) from public, anon;
