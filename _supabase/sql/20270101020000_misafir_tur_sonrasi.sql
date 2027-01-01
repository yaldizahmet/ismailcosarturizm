-- Supabase migration 20270101020000 (misafir_tur_sonrasi)
-- Tur sonrası modu: grup pasife alınınca (kafile_getir boş döner) misafir uygulaması kapanmaz;
-- bu fonksiyon yalnız hatıra bilgisini verir: grup adı, tarihleri, tür, rehber adı, yorum bağlantısı
-- ve (kişisel bağlantı kodu verilmişse) o kişilerin adları. Otel, program, bilet, duyuru, oda VERMEZ.
-- Grup silinmişse ya da kod yanlışsa boş döner. Yalnız ekleme: mevcut tablo ve fonksiyonlar değişmez.
create or replace function public.misafir_tur_sonrasi(p_kod text, p_erisim text[] default '{}')
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'ad', k.ad, 'baslangic', k.baslangic, 'bitis', k.bitis, 'tur_turu', k.tur_turu,
    'rehber_ad', k.rehber_ad, 'yorum_link', k.yorum_link, 'aktif', k.aktif,
    'kisiler', coalesce((select jsonb_agg(m.ad order by x.id)
                          from public.kafile_katilimcilar x join public.musteriler m on m.id = x.musteri_id
                          where x.kafile_id = k.id and coalesce(x.erisim, '') <> ''
                            and x.erisim = any ((coalesce(p_erisim, '{}'::text[]))[1:10])), '[]'::jsonb))
  from public.kafileler k
  where coalesce(btrim(p_kod), '') <> '' and k.kod = upper(btrim(p_kod))
  limit 1
$$;
revoke all on function public.misafir_tur_sonrasi(text, text[]) from public;
grant execute on function public.misafir_tur_sonrasi(text, text[]) to anon, authenticated;
