// Supabase Edge Function: telegram-bot
// İsmail Coşar Turizm Telegram botu (Ahmet + Ümit Bey'in grubu). İki iş yapar:
//   • {"is":"basvuru","id":N}  → siteden yeni başvuru gelince anında haber (basvurular tablosundaki tetikleyici çağırır; spam olanlar gelmez)
//   • {"is":"eksikler"}         → her sabah, 14 gün içinde yola çıkacak aktif gruplardaki eksikleri listeler (eksik yoksa mesaj atmaz)
//   • {"is":"yardim","id":N}   → mobil uygulamada misafir "Kayboldum"a basınca konumuyla birlikte haber (yardim_iste fonksiyonu çağırır)
//   • {"is":"selam"}            → bağlantı denemesi ("Bot bağlandı" mesajı)
// {"deneme": true} eklenirse mesaj gönderilmez, metin döndürülür.
// Kimlik doğrulama: x-bildirim-anahtar başlığı, kasadaki (vault) bildirim_anahtar ile aynı olmalı (dogum-gunu-mail ile aynı düzen).
// Bot anahtarı kasada "telegram_bot_token" adıyla durur (Ahmet kendisi ekler). Grup kimliği ilk çalışmada botun eklendiği gruptan bulunup kasaya yazılır.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const PANEL = "https://ismailcosarturizm.com.tr/admin.html";
const json = (v: unknown, durum = 200) => new Response(JSON.stringify(v), { status: durum, headers: { "Content-Type": "application/json" } });
function esit(a: string, b: string) { if (a.length !== b.length) return false; let f = 0; for (let i = 0; i < a.length; i++) f |= a.charCodeAt(i) ^ b.charCodeAt(i); return f === 0; }
const bugunTR = () => new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
const gunEkle = (t: string, n: number) => { const d = new Date(t + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const gunFark = (a: string, b: string) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000);
const AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const trTarih = (t: string) => { const d = new Date(t + "T12:00:00Z"); return `${d.getUTCDate()} ${AYLAR[d.getUTCMonth()]}`; };
const FORM_AD: Record<string, string> = { "umre-kayit": "Umre kayıt", "hac-kayit": "Hac kayıt", "tur-kayit": "Tur kayıt", "iletisim-formu": "İletişim formu", "ana-sayfa-iletisim": "Ana sayfa formu" };
function waNumara(tel: string) { let d = String(tel || "").replace(/\D/g, ""); if (d.length === 10 && d[0] === "5") d = "90" + d; else if (d.length === 11 && d[0] === "0") d = "9" + d; else if (d.startsWith("00")) d = d.slice(2); return d.length >= 11 ? d : ""; }
const koordinatVar = (o: { lat?: unknown; lng?: unknown }) => o && o.lat != null && o.lat !== "" && isFinite(Number(o.lat)) && isFinite(Number(o.lng)) && !(Number(o.lat) === 0 && Number(o.lng) === 0);

type Db = ReturnType<typeof createClient>;

async function tg(anahtar: string, yontem: string, govde: Record<string, unknown> = {}) {
  const r = await fetch(`https://api.telegram.org/bot${anahtar}/${yontem}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(govde) });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok && j.ok, j };
}

// Grup kimliği yoksa: botun eklendiği / yazıldığı en son grubu bul ve kasaya kaydet
async function sohbetBul(db: Db, anahtar: string, kayitli: string | undefined) {
  if (kayitli) return kayitli;
  const r = await tg(anahtar, "getUpdates", { allowed_updates: ["message", "my_chat_member"], limit: 100 });
  if (!r.ok) return null;
  const gruplar = (r.j.result || []).map((u: Record<string, { chat?: { id: number; type: string } }>) => (u.message || u.my_chat_member)?.chat).filter((c: { type: string } | undefined) => c && (c.type === "group" || c.type === "supergroup"));
  const son = gruplar[gruplar.length - 1];
  if (!son) return null;
  await db.rpc("telegram_sohbet_kaydet", { p_sohbet: String(son.id) });
  return String(son.id);
}

async function basvuruMetni(db: Db, id: number) {
  const { data: b, error } = await db.from("basvurular").select("*").eq("id", id).single();
  if (error || !b) return null;
  if (b.durum === "spam") return null;
  const s = ["📥 YENİ BAŞVURU", "", `👤 ${b.ad_soyad || "(isim yok)"}`];
  if (b.telefon) s.push(`📞 ${b.telefon}`);
  s.push(`📝 ${b.program || FORM_AD[b.form] || b.form || "Form"}${b.hizmet ? " · " + b.hizmet : ""}${b.kisi_sayisi ? " · " + b.kisi_sayisi + (/^\d+$/.test(b.kisi_sayisi) ? " kişi" : "") : ""}`);
  if (b.mesaj) s.push("", `“${String(b.mesaj).slice(0, 400)}${String(b.mesaj).length > 400 ? "…" : ""}”`);
  const wa = waNumara(b.telefon || "");
  if (wa) s.push("", `💬 WhatsApp: https://wa.me/${wa}`);
  s.push(`🗂 Panel: ${PANEL}`);
  return s.join("\n");
}

async function yardimVerisi(db: Db, id: number) {
  const { data: y, error } = await db.from("yardim_istekleri").select("ad, lat, lng, dogruluk, zaman, kafile_id").eq("id", id).single();
  if (error || !y) return null;
  const { data: k } = await db.from("kafileler").select("ad, kod, rehber_ad, rehber_tel").eq("id", y.kafile_id).single();
  const saat = new Date(y.zaman).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
  const s = ["🆘 KAYBOLDUM — YARDIM İSTEĞİ", "", `👤 ${y.ad || "(isim yok)"}`, `🧳 ${k?.ad || "Grup"}${k?.kod ? " (" + k.kod + ")" : ""}`, `🕐 ${saat} (TR saati)`];
  s.push(`📍 https://maps.google.com/?q=${Number(y.lat).toFixed(6)},${Number(y.lng).toFixed(6)}${y.dogruluk ? ` (±${Math.round(Number(y.dogruluk))} m)` : ""}`);
  if (k?.rehber_ad || k?.rehber_tel) s.push(`🧭 Rehber: ${k?.rehber_ad || ""}${k?.rehber_tel ? " · " + k.rehber_tel : ""}`);
  const wa = waNumara(k?.rehber_tel || "");
  if (wa) s.push(`💬 Rehbere yaz: https://wa.me/${wa}`);
  return { metin: s.join("\n"), lat: Number(y.lat), lng: Number(y.lng) };
}

async function eksiklerMetni(db: Db) {
  const bugun = bugunTR(), sinir = gunEkle(bugun, 14);
  const { data: gruplar, error } = await db.from("kafileler").select("*").eq("aktif", true).gte("baslangic", bugun).lte("baslangic", sinir).order("baslangic");
  if (error) throw new Error(error.message);
  if (!gruplar?.length) return null;
  const ids = gruplar.map((g) => g.id);
  const [{ data: kat }, { data: reh }] = await Promise.all([
    db.from("kafile_katilimcilar").select("kafile_id, odalar, son_giris, veli_id").in("kafile_id", ids),
    db.from("kafile_rehberleri").select("kafile_id").in("kafile_id", ids),
  ]);
  const adSay: Record<string, number> = {};
  gruplar.forEach((g) => { adSay[g.ad] = (adSay[g.ad] || 0) + 1; });
  const bolumler: string[] = [];
  for (const g of gruplar) {
    const kalan = gunFark(bugun, g.baslangic), e: string[] = [];
    const kl = (kat || []).filter((k) => k.kafile_id === g.id), yetiskin = kl.filter((k) => k.veli_id == null);
    const oteller = (g.oteller || []).filter((o: { ad?: string }) => o && o.ad);
    if (!kl.length) e.push("Katılımcı listesi boş");
    if (!(g.program || []).length) e.push("Gün gün program girilmemiş");
    if (!oteller.length) e.push("Otel bilgisi yok");
    const konumsuz = oteller.filter((o: Record<string, unknown>) => !koordinatVar(o)).length;
    if (konumsuz) e.push(`${konumsuz} otelin harita konumu yok ("Otelim nerede?" haritası çıkmaz)`);
    const tarihsiz = oteller.filter((o: { giris?: string; cikis?: string }) => !o.giris || !o.cikis).length;
    if (tarihsiz) e.push(`${tarihsiz} otelin giriş/çıkış tarihi yok`);
    // Oda numaraları genelde otelde belli olur; yolculuk öncesi yalnız oda tipi/numarası hiç olmayanlar sayılır
    const odasiz = kl.filter((k) => !k.odalar || !Object.values(k.odalar).some((v) => (typeof v === "string" ? v : (v as { no?: string; tip?: string })?.no || (v as { tip?: string })?.tip))).length;
    if (kl.length && odasiz) e.push(`${odasiz} kişinin oda tipi girilmemiş`);
    if (!g.rehber_ad || !g.rehber_tel) e.push("Rehber adı/telefonu eksik (misafirin Acil ekranında görünür)");
    if (!(reh || []).some((r) => r.kafile_id === g.id)) e.push("Rehber hesabı atanmamış");
    if (yetiskin.length) {
      const giren = yetiskin.filter((k) => k.son_giris).length;
      if (giren < yetiskin.length && kalan <= 7) e.push(`Uygulamaya giren ${giren}/${yetiskin.length}${giren === 0 ? " — link misafirlere gönderilmemiş olabilir" : ""}`);
    }
    if (adSay[g.ad] > 1) e.push(`Aynı adla ${adSay[g.ad]} grup var (${g.kod}) — bilerek mi ayrıldı?`);
    if (!e.length) continue;
    bolumler.push(`🧳 ${g.ad} — ${trTarih(g.baslangic)} (${kalan === 0 ? "bugün" : kalan + " gün kaldı"}) · ${kl.length} kişi\n` + e.map((x) => `   • ${x}`).join("\n"));
  }
  if (!bolumler.length) return null;
  return [`⚠️ YOLCULUK ÖNCESİ EKSİKLER (${trTarih(bugun)})`, "", bolumler.join("\n\n"), "", `Düzeltmek için: ${PANEL}`].join("\n");
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ hata: "yalnızca POST" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: ayar, error: ayarHata } = await db.rpc("telegram_ayarlari");
  if (ayarHata || !ayar?.bildirim_anahtar) return json({ hata: "ayarlar okunamadı" }, 500);
  if (!esit(req.headers.get("x-bildirim-anahtar") ?? "", ayar.bildirim_anahtar)) return json({ hata: "yetkisiz" }, 401);
  let g: { is?: string; id?: number; deneme?: boolean } = {};
  try { g = await req.json(); } catch { /* boş */ }

  let metin: string | null = null;
  let konum: { lat: number; lng: number } | null = null;
  try {
    if (g.is === "basvuru" && g.id) metin = await basvuruMetni(db, Number(g.id));
    else if (g.is === "yardim" && g.id) { const y = await yardimVerisi(db, Number(g.id)); if (y) { metin = y.metin; konum = { lat: y.lat, lng: y.lng }; } }
    else if (g.is === "eksikler") metin = await eksiklerMetni(db);
    else if (g.is === "selam") metin = "✅ İsmail Coşar Turizm botu bu gruba bağlandı.\n\nBuraya şunlar gelecek:\n• Siteden yeni başvuru gelince anında haber\n• Her sabah, yola çıkacak gruplarda eksik varsa liste";
    else return json({ hata: "bilinmeyen iş" }, 400);
  } catch (e) { return json({ hata: String((e as Error).message || e) }, 500); }
  if (!metin) return json({ gonderildi: false, neden: "gönderilecek bir şey yok" });
  if (g.deneme) return json({ metin });

  const anahtar = ayar.telegram_bot_token;
  if (!anahtar) return json({ gonderildi: false, neden: "bot anahtarı kasada yok" });
  const sohbet = await sohbetBul(db, anahtar, ayar.telegram_chat_id);
  if (!sohbet) return json({ gonderildi: false, neden: "bot henüz bir gruba eklenmemiş ya da grupta mesaj yok" });
  const r = await tg(anahtar, "sendMessage", { chat_id: sohbet, text: metin.slice(0, 4000), disable_web_page_preview: true });
  if (!r.ok) return json({ gonderildi: false, neden: "telegram reddetti", ayrinti: r.j?.description }, 502);
  if (konum) await tg(anahtar, "sendLocation", { chat_id: sohbet, latitude: konum.lat, longitude: konum.lng });
  return json({ gonderildi: true });
});
