// Baffy · socios e invitaciones.
// El móvil guarda un secreto (token) que hace de llave de su ficha. Aquí solo se guarda su huella (sha-256).
// Acciones: check (¿vale esta invitación?), join (alta con invitación), me (mi ficha y mis invitaciones), sync (guardar perfil, progreso y sesiones),
// link (código de 10 minutos para entrar en otro dispositivo) y login (entrar con ese código: el dispositivo nuevo recibe su propia llave).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (s: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const hcp = (v: unknown) => { const n = Number(v); return v === null || v === undefined || v === "" || !Number.isFinite(n) ? null : Math.min(54, Math.max(-5, n)); };
const day = (v: unknown) => { const n = Number(v); return v === null || v === undefined || v === "" || !Number.isInteger(n) || n < 0 || n > 6 ? null : n; };

const FIELDS = "id, number, name, surname, email, phone, club, hcp, coach_hcp, class_day, created_at";
async function member(token: unknown) {
  if (typeof token !== "string" || token.length < 32) return null;
  const h = await sha(token);
  const { data } = await db.from("members").select(FIELDS).eq("token_hash", h).maybeSingle();
  if (data) return data;
  // Llaves de otros dispositivos del mismo socio.
  const { data: t } = await db.from("member_tokens").select("member_id").eq("token_hash", h).maybeSingle();
  if (!t) return null;
  return (await db.from("members").select(FIELDS).eq("id", t.member_id).maybeSingle()).data;
}
const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const newCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map((x) => ALPHA[x % ALPHA.length]).join("");
async function card(m: { id: string; number: number; created_at: string }) {
  const { data: inv } = await db.from("invitations").select("code, used_at").eq("owner", m.id).order("created_at");
  return { number: m.number, founder: m.number <= 1000, since: m.created_at, invitations: (inv ?? []).map((i) => ({ code: i.code, used: !!i.used_at })) };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "METHOD" }, 405);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "BODY" }, 400); }
  const p = (b.profile ?? {}) as Record<string, unknown>;

  if (b.action === "check") {
    // ¿Existe la invitación y está libre? Devuelve el número del socio que invita, para saludar.
    const { data } = await db.from("invitations").select("used_by, owner").eq("code", text(b.code, 12).toUpperCase()).maybeSingle();
    if (!data) return json({ error: "INV_NOT_FOUND" }, 400);
    if (data.used_by) return json({ error: "INV_USED" }, 400);
    const by = data.owner ? (await db.from("members").select("number").eq("id", data.owner).maybeSingle()).data?.number ?? null : null;
    return json({ ok: true, by });
  }

  if (b.action === "join") {
    const code = text(b.code, 12).toUpperCase();
    if (!code) return json({ error: "INV_NOT_FOUND" }, 400);
    const token = hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
    const { data, error } = await db.rpc("baffy_join", { p_code: code, p_hash: await sha(token), p_name: text(p.name, 80), p_surname: text(p.surname, 80), p_email: text(p.email, 120).toLowerCase(), p_phone: text(p.phone, 24) });
    if (error) {
      const known = ["INV_NOT_FOUND", "INV_USED"].find((k) => error.message.includes(k));
      return json({ error: known ?? "SERVER" }, known ? 400 : 500);
    }
    const row = data[0];
    return json({ token, ...(await card({ id: row.member_id, number: row.member_number, created_at: new Date().toISOString() })) });
  }

  if (b.action === "login") {
    // Entrar en otro dispositivo con el código que enseña uno donde ya eres socio. Vale una vez y diez minutos.
    const code = text(b.code, 12).toUpperCase();
    const { data: c } = await db.from("login_codes").update({ used_at: new Date().toISOString() }).eq("code", code).is("used_at", null).gt("expires_at", new Date().toISOString()).select("member_id").maybeSingle();
    if (!c) return json({ error: "CODE_BAD" }, 400);
    const { data: m } = await db.from("members").select(FIELDS + ", log").eq("id", c.member_id).maybeSingle();
    if (!m) return json({ error: "CODE_BAD" }, 400);
    const token = hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
    const { error } = await db.from("member_tokens").insert({ token_hash: await sha(token), member_id: m.id });
    if (error) return json({ error: "SERVER" }, 500);
    return json({ token, ...(await card(m)), profile: { name: m.name, surname: m.surname, email: m.email, phone: m.phone, club: m.club, hcp: m.hcp, coachHcp: m.coach_hcp, classDay: m.class_day, since: Date.parse(m.created_at) }, log: Array.isArray(m.log) ? m.log : [] });
  }

  const m = await member(b.token);
  if (!m) return json({ error: "NO_MEMBER" }, 401);

  if (b.action === "sync") {
    const progress = b.progress && typeof b.progress === "object" && JSON.stringify(b.progress).length < 20000 ? b.progress : undefined;
    const log = Array.isArray(b.log) && b.log.length && JSON.stringify(b.log).length < 200000 ? b.log : undefined;
    const { error } = await db.from("members").update({ name: text(p.name, 80), surname: text(p.surname, 80), email: text(p.email, 120).toLowerCase(), phone: text(p.phone, 24), club: text(p.club, 80), hcp: hcp(p.hcp), coach_hcp: hcp(p.coachHcp), class_day: day(p.classDay), ...(progress ? { progress } : {}), ...(log ? { log } : {}), updated_at: new Date().toISOString() }).eq("id", m.id);
    if (error) return json({ error: "SERVER" }, 500);
    return json(await card(m));
  }
  if (b.action === "link") {
    await db.from("login_codes").delete().eq("member_id", m.id);
    const code = newCode(), expires = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const { error } = await db.from("login_codes").insert({ code, member_id: m.id, expires_at: expires });
    if (error) return json({ error: "SERVER" }, 500);
    return json({ code, expires });
  }
  if (b.action === "me") return json(await card(m));
  return json({ error: "ACTION" }, 400);
});
