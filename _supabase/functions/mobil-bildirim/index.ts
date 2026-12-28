// Supabase Edge Function: mobil-bildirim
// Mobil uygulamaya (Expo push → Firebase) anlık bildirim gönderir. Web push'tan (kafile-bildirim) bağımsızdır.
//   • {"is":"duyuru","id":N}  → grubun mobil uygulamayı kurmuş misafirlerine duyuru (kafile_duyurular tetikleyicisi çağırır)
//   • {"is":"yardim","id":N}  → "Kayboldum" isteği: grubun rehberlerine ve yöneticilere (yardim_iste çağırır)
// {"deneme": true} eklenirse gönderilmez; kime ve ne gideceği döndürülür.
// Kimlik doğrulama: x-bildirim-anahtar başlığı = kasadaki bildirim_anahtar.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const json = (v: unknown, durum = 200) => new Response(JSON.stringify(v), { status: durum, headers: { "Content-Type": "application/json" } });
function esit(a: string, b: string) { if (a.length !== b.length) return false; let f = 0; for (let i = 0; i < a.length; i++) f |= a.charCodeAt(i) ^ b.charCodeAt(i); return f === 0; }
type Mesaj = { to: string; title: string; body: string; sound: "default"; priority: "high"; channelId: string; data: Record<string, unknown> };

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ hata: "yalnızca POST" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: ayar } = await db.rpc("telegram_ayarlari");
  if (!ayar?.bildirim_anahtar) return json({ hata: "ayarlar okunamadı" }, 500);
  if (!esit(req.headers.get("x-bildirim-anahtar") ?? "", ayar.bildirim_anahtar)) return json({ hata: "yetkisiz" }, 401);
  let g: { is?: string; id?: number; deneme?: boolean } = {};
  try { g = await req.json(); } catch { /* boş */ }

  let jetonlar: string[] = [];
  let baslik = "", govde = "", kanal = "duyuru", veri: Record<string, unknown> = {};

  if (g.is === "duyuru" && g.id) {
    const { data: d } = await db.from("kafile_duyurular").select("kafile_id, baslik, metin, onemli").eq("id", g.id).single();
    if (!d) return json({ gonderildi: 0, neden: "duyuru yok" });
    const { data: j } = await db.from("mobil_push_jetonlari").select("jeton").eq("kafile_id", d.kafile_id);
    jetonlar = (j || []).map((x) => x.jeton);
    baslik = `${d.onemli ? "❗ " : "📢 "}${d.baslik || "Yeni duyuru"}`;
    govde = String(d.metin || "").slice(0, 300);
    veri = { tip: "duyuru", yol: "/duyurular" };
  } else if (g.is === "yardim" && g.id) {
    const { data: y } = await db.from("yardim_istekleri").select("kafile_id, ad").eq("id", g.id).single();
    if (!y) return json({ gonderildi: 0, neden: "kayıt yok" });
    const [{ data: reh }, { data: adm }, { data: k }] = await Promise.all([
      db.from("kafile_rehberleri").select("user_id").eq("kafile_id", y.kafile_id),
      db.from("kullanici_rolleri").select("user_id").eq("rol", "admin"),
      db.from("kafileler").select("ad").eq("id", y.kafile_id).single(),
    ]);
    const kisiler = [...new Set([...(reh || []), ...(adm || [])].map((x) => x.user_id))];
    if (kisiler.length) {
      const { data: j } = await db.from("mobil_push_jetonlari").select("jeton").in("user_id", kisiler);
      jetonlar = (j || []).map((x) => x.jeton);
    }
    baslik = `🆘 ${y.ad || "Bir misafir"} kayboldu`;
    govde = `${k?.ad || "Grup"} · Konumu görmek için dokunun.`;
    kanal = "yardim";
    veri = { tip: "yardim", kafile: y.kafile_id };
  } else return json({ hata: "bilinmeyen iş" }, 400);

  jetonlar = [...new Set(jetonlar)];
  if (g.deneme) return json({ kisi: jetonlar.length, baslik, govde });
  if (!jetonlar.length) return json({ gonderildi: 0, neden: "kayıtlı telefon yok" });

  const mesajlar: Mesaj[] = jetonlar.map((to) => ({ to, title: baslik, body: govde, sound: "default", priority: "high", channelId: kanal, data: veri }));
  let tamam = 0; const silinecek: string[] = [];
  for (let i = 0; i < mesajlar.length; i += 100) {
    const parca = mesajlar.slice(i, i + 100);
    const r = await fetch("https://exp.host/--/api/v2/push/send", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(parca) });
    const j = await r.json().catch(() => ({}));
    (j.data || []).forEach((t: { status: string; details?: { error?: string } }, n: number) => {
      if (t.status === "ok") tamam++;
      else if (t.details?.error === "DeviceNotRegistered") silinecek.push(parca[n].to);
    });
  }
  if (silinecek.length) await db.from("mobil_push_jetonlari").delete().in("jeton", silinecek);
  return json({ gonderildi: tamam, toplam: jetonlar.length, silinen: silinecek.length });
});
