// Baffy · socios e invitaciones.
// El móvil guarda un secreto (token) que hace de llave de su ficha. Aquí solo se guarda su huella (sha-256).
// Acciones: check (¿vale esta invitación?), join (alta con invitación), me (mi ficha y mis invitaciones), sync (guardar perfil, progreso y sesiones),
// link (código de 10 minutos para entrar en otro dispositivo) y login (entrar con ese código: el dispositivo nuevo recibe su propia llave),
// mail_start (manda un código de 6 cifras al correo del socio) y mail_login (entrar con ese código),
// invite (crea una invitación nueva; solo socios con members.inv_unlimited, hoy el n.º 0001, que reparte por clubs),
// pic_put (guarda la imagen del mejor swing de una sesión, para el antes y el después), pics (qué sesiones tienen imagen) y pic_get (hasta 6 de esas imágenes),
// swings_put (guarda las medidas de cada swing de una sesión; volver a mandarla la sustituye).
// El correo sale por Resend: hace falta el secreto RESEND_API_KEY; MAIL_FROM solo si se quiere otro remitente (por defecto "Baffy <hola@baffyapp.com>", dominio verificado en Resend).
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

const FIELDS = "id, number, name, surname, email, phone, club, hcp, coach_hcp, class_day, marketing_ok, inv_unlimited, created_at";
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
async function card(m: { id: string; number: number; created_at: string; inv_unlimited?: boolean }) {
  const { data: inv } = await db.from("invitations").select("code, used_at").eq("owner", m.id).order("created_at");
  return { number: m.number, founder: m.number <= 1000, since: m.created_at, unlimited: !!m.inv_unlimited, invitations: (inv ?? []).map((i) => ({ code: i.code, used: !!i.used_at })) };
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
    if (p.marketing === true) await db.from("members").update({ marketing_ok: true, marketing_at: new Date().toISOString() }).eq("id", row.member_id);
    return json({ token, ...(await card({ id: row.member_id, number: row.member_number, created_at: new Date().toISOString() })) });
  }

  // Da a este dispositivo su propia llave y devuelve la ficha completa del socio.
  const enter = async (id: string) => {
    const { data: m } = await db.from("members").select(FIELDS + ", log").eq("id", id).maybeSingle();
    if (!m) return json({ error: "CODE_BAD" }, 400);
    const token = hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
    const { error } = await db.from("member_tokens").insert({ token_hash: await sha(token), member_id: m.id });
    if (error) return json({ error: "SERVER" }, 500);
    return json({ token, ...(await card(m)), profile: { name: m.name, surname: m.surname, email: m.email, phone: m.phone, club: m.club, hcp: m.hcp, coachHcp: m.coach_hcp, classDay: m.class_day, marketing: m.marketing_ok, since: Date.parse(m.created_at) }, log: Array.isArray(m.log) ? m.log : [] });
  };

  if (b.action === "login") {
    // Entrar en otro dispositivo con el código que enseña uno donde ya eres socio. Vale una vez y diez minutos.
    const code = text(b.code, 12).toUpperCase();
    const { data: c } = await db.from("login_codes").update({ used_at: new Date().toISOString() }).eq("code", code).is("used_at", null).gt("expires_at", new Date().toISOString()).select("member_id").maybeSingle();
    if (!c) return json({ error: "CODE_BAD" }, 400);
    return enter(c.member_id);
  }

  if (b.action === "mail_start" || b.action === "mail_login") {
    const email = text(b.email, 120).toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "MAIL_BAD" }, 400);
    const { data: who } = await db.from("members").select("id, name").ilike("email", email.replace(/[\\%_]/g, "\\$&")).order("number").limit(1).maybeSingle();

    if (b.action === "mail_start") {
      const key = Deno.env.get("RESEND_API_KEY");
      if (!key) return json({ error: "MAIL_OFF" }, 503);
      // Se responde lo mismo exista o no el socio, para no decir a nadie qué correos son de socios.
      if (!who) return json({ ok: true });
      const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { data: recent } = await db.from("email_codes").select("created_at").eq("member_id", who.id).gt("created_at", since).order("created_at", { ascending: false });
      if ((recent ?? []).length >= 5 || (recent?.[0] && Date.now() - Date.parse(recent[0].created_at) < 45 * 1000)) return json({ error: "MAIL_WAIT" }, 429);
      const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
      const { error } = await db.from("email_codes").insert({ member_id: who.id, code_hash: await sha(`${who.id}:${code}`), expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString() });
      if (error) return json({ error: "SERVER" }, 500);
      // El correo sale en el idioma de la app (b.lang: "en" o, por defecto, "es").
      const en = b.lang === "en";
      const M = en
        ? { hi: who.name ? `Hi ${who.name},` : "Hi,", subject: `Your Baffy code: ${code}`, line: "Your code to sign in to Baffy is", foot: "It works once and expires in ten minutes. If you didn't ask for it, you can ignore this email." }
        : { hi: who.name ? `Hola, ${who.name}:` : "Hola:", subject: `Tu código de Baffy: ${code}`, line: "Tu código para entrar en Baffy es", foot: "Vale una vez y caduca en diez minutos. Si no lo has pedido tú, no hagas nada." };
      const hi = M.hi;
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST", headers: { Authorization: `Bearer ${key}`, "content-type": "application/json" },
        body: JSON.stringify({
          from: Deno.env.get("MAIL_FROM") || "Baffy <hola@baffyapp.com>", to: [email], subject: M.subject,
          text: `${hi}\n\n${M.line} ${code}\n\n${M.foot}\n\nBaffy`,
          html: `<div style="font-family:Georgia,serif;color:#1C1F1A;max-width:420px;margin:0 auto;padding:24px"><p style="font-size:20px;margin:0 0 24px">Baffy</p><p style="font-family:-apple-system,Helvetica,Arial,sans-serif;font-size:15px;margin:0 0 8px">${hi.replace(/[<>&]/g, "")}</p><p style="font-family:-apple-system,Helvetica,Arial,sans-serif;font-size:15px;margin:0 0 20px">${M.line}</p><p style="font-family:Menlo,Consolas,monospace;font-size:32px;letter-spacing:6px;margin:0 0 20px">${code}</p><p style="font-family:-apple-system,Helvetica,Arial,sans-serif;font-size:13px;color:#5A5D54;margin:0">${M.foot}</p></div>`,
        }),
      });
      if (!r.ok) { console.error("resend", r.status, await r.text()); return json({ error: "MAIL_FAIL" }, 502); }
      return json({ ok: true });
    }

    // mail_login: el último código vivo de ese socio, con cinco intentos como mucho.
    if (!who) return json({ error: "CODE_BAD" }, 400);
    const { data: c } = await db.from("email_codes").select("id, code_hash, attempts").eq("member_id", who.id).is("used_at", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!c || c.attempts >= 5) return json({ error: "CODE_BAD" }, 400);
    if (c.code_hash !== await sha(`${who.id}:${text(b.code, 6)}`)) {
      await db.from("email_codes").update({ attempts: c.attempts + 1 }).eq("id", c.id);
      return json({ error: "CODE_BAD" }, 400);
    }
    await db.from("email_codes").update({ used_at: new Date().toISOString() }).eq("id", c.id);
    return enter(who.id);
  }

  const m = await member(b.token);
  if (!m) return json({ error: "NO_MEMBER" }, 401);

  if (b.action === "sync") {
    const progress = b.progress && typeof b.progress === "object" && JSON.stringify(b.progress).length < 20000 ? b.progress : undefined;
    const log = Array.isArray(b.log) && b.log.length && JSON.stringify(b.log).length < 200000 ? b.log : undefined;
    const { error } = await db.from("members").update({ name: text(p.name, 80), surname: text(p.surname, 80), email: text(p.email, 120).toLowerCase(), phone: text(p.phone, 24), club: text(p.club, 80), hcp: hcp(p.hcp), coach_hcp: hcp(p.coachHcp), class_day: day(p.classDay), ...(progress ? { progress } : {}), ...(log ? { log } : {}), ...(typeof p.marketing === "boolean" && p.marketing !== m.marketing_ok ? { marketing_ok: p.marketing, marketing_at: new Date().toISOString() } : {}), updated_at: new Date().toISOString() }).eq("id", m.id);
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
  if (b.action === "invite") {
    // Invitaciones sin límite: cada una sigue siendo de un solo uso. Como mucho 40 por hora, por si la llave se pierde.
    if (!m.inv_unlimited) return json({ error: "NO_RIGHT" }, 403);
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count } = await db.from("invitations").select("code", { count: "exact", head: true }).eq("owner", m.id).gt("created_at", since);
    if ((count ?? 0) >= 40) return json({ error: "INV_WAIT" }, 429);
    for (let i = 0; i < 4; i++) {
      const code = newCode();
      const { error } = await db.from("invitations").insert({ code, owner: m.id });
      if (!error) return json({ code, ...(await card(m)) });
    }
    return json({ error: "SERVER" }, 500);
  }
  // Tu evolución: el mejor swing de cada sesión, parado arriba y en el golpe, de frente y desde atrás. Así no se pierde al cambiar de móvil.
  if (b.action === "pic_put") {
    const id = Number(b.session), pics = b.pics as Record<string, unknown> | undefined;
    const size = pics ? JSON.stringify(pics).length : 0;
    if (!Number.isSafeInteger(id) || id <= 0 || !pics || typeof pics !== "object" || size > 400000) return json({ error: "BODY" }, 400);
    const ok = (v: unknown) => !v || (typeof v === "object" && ["top", "imp"].every((k) => { const x = (v as Record<string, unknown>)[k]; return x === undefined || (typeof x === "string" && x.startsWith("data:image/jpeg;base64,")); }));
    if (!ok(pics.front) || !ok(pics.side)) return json({ error: "BODY" }, 400);
    const { error } = await db.from("member_pics").upsert({ member_id: m.id, session_id: id, taken_at: new Date(id).toISOString(), pics: { front: pics.front ?? null, side: pics.side ?? null } });
    if (error) return json({ error: "SERVER" }, 500);
    return json({ ok: true });
  }
  if (b.action === "pics") {
    const { data, error } = await db.from("member_pics").select("session_id").eq("member_id", m.id).order("session_id");
    if (error) return json({ error: "SERVER" }, 500);
    return json({ sessions: (data ?? []).map((r) => Number(r.session_id)) });
  }
  if (b.action === "pic_get") {
    const ids = (Array.isArray(b.sessions) ? b.sessions : []).map(Number).filter(Number.isSafeInteger).slice(0, 6);
    if (!ids.length) return json({ pics: [] });
    const { data, error } = await db.from("member_pics").select("session_id, pics").eq("member_id", m.id).in("session_id", ids);
    if (error) return json({ error: "SERVER" }, 500);
    return json({ pics: (data ?? []).map((r) => ({ session: Number(r.session_id), ...r.pics })) });
  }
  // Las medidas de cada swing. No se mira qué medidas trae, solo la forma y el tamaño: así caben medidas nuevas sin cambiar esto.
  if (b.action === "swings_put") {
    const id = Number(b.session), data = b.data as Record<string, unknown> | undefined;
    if (!Number.isSafeInteger(id) || id < 1.7e12 || id > Date.now() + 864e5 || !data || typeof data !== "object" || !Array.isArray(data.swings)) return json({ error: "BODY" }, 400);
    if (!data.swings.length || data.swings.length > 500 || JSON.stringify(data).length > 600000) return json({ error: "BODY" }, 400);
    const { error } = await db.from("member_swings").upsert({ member_id: m.id, session_id: id, taken_at: new Date(id).toISOString(), data, updated_at: new Date().toISOString() });
    if (error) return json({ error: "SERVER" }, 500);
    return json({ ok: true });
  }
  if (b.action === "me") return json(await card(m));
  return json({ error: "ACTION" }, 400);
});
