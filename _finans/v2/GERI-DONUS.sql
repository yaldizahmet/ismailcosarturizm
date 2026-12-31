-- YENİ FİNANS MODÜLÜNÜ DONDURMA (geri dönüş) – yalnız gerekirse, yönetici onayıyla çalıştırın.
-- Hiçbir veri silinmez: belge 3/4, işlem geçmişi ve sürümler olduğu gibi kalır; yalnız yeni modülün YAZMASI kapanır.
-- Eski finans modülü (admin-finans.html, belge 1/2) bundan etkilenmez.
-- Ayrıca admin.html'deki "Finans ve Maliyet" bağlantısını yeniden admin-finans.html yapın (kod tarafı geri dönüş).
revoke execute on function public.finans_v2_kaydet(jsonb, integer, jsonb, smallint) from authenticated;
revoke execute on function public.finans_v2_test_yenile(text, jsonb) from authenticated;
-- Misafir paket bilgisi (misafir uygulaması bu durumda yalnız admin panelindeki ortak programı gösterir):
revoke execute on function public.misafir_paketim(text, text[], smallint) from anon, authenticated;
-- Yeniden açmak için:
-- grant execute on function public.finans_v2_kaydet(jsonb, integer, jsonb, smallint) to authenticated;
-- grant execute on function public.finans_v2_test_yenile(text, jsonb) to authenticated;
-- grant execute on function public.misafir_paketim(text, text[], smallint) to anon, authenticated;
