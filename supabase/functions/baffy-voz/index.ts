// Baffy · conversar de viva voz (Retell). Prueba: solo socios con members.voice_ok.
// Desde el móvil (con la llave del socio, token): voces, empezar, contar (algo que ha pasado en la app), eventos (lo que Baffy ha apuntado) y fin.
// Desde Retell (con ?k=secreto de voice_config.hook): ?de=apuntar (función del agente) y ?de=aviso (fin de la llamada).
// Se despliega sin verificación de JWT porque Retell no lo manda: cada entrada se comprueba aquí.
// Secreto necesario: RETELL_API_KEY. El agente se crea solo la primera vez y se actualiza cuando cambia algo de aquí o de prompt.ts.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { BOLAS, ficha, PALOS, PROMPT, saludo } from "./prompt.ts";

const MODEL = "claude-5.5-sonnet", MAX_MIN = 20, MAX_DIA = 6;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });
const URL_ = Deno.env.get("SUPABASE_URL")!;
const db = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((x) => x.toString(16).padStart(2, "0")).join("");

class RetellError extends Error { constructor(public status: number, msg: string) { super(msg); } }
async function retell(method: string, path: string, body?: unknown) {
  const r = await fetch("https://api.retellai.com" + path, {
    method, headers: { Authorization: `Bearer ${Deno.env.get("RETELL_API_KEY")}`, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(15000),
  });
  const t = await r.text();
  if (!r.ok) { console.error("retell", method, path.split("/").slice(0, 3).join("/"), r.status, t.slice(0, 600)); throw new RetellError(r.status, t); }
  return t ? JSON.parse(t) : {};
}

async function member(token: unknown) {
  if (typeof token !== "string" || token.length < 32) return null;
  const h = await sha(token), F = "id, number, voice_ok";
  const { data } = await db.from("members").select(F).eq("token_hash", h).maybeSingle();
  if (data) return data;
  const { data: t } = await db.from("member_tokens").select("member_id").eq("token_hash", h).maybeSingle();
  return t ? (await db.from("members").select(F).eq("id", t.member_id).maybeSingle()).data : null;
}

type Voz = { voice_id: string; voice_name: string; gender: string; provider: string; accent?: string; preview_audio_url?: string };
// Voces con acento español que entran en el precio normal (las de ElevenLabs cuestan más). Las tres primeras se ofrecen en la app.
async function voces(): Promise<Voz[]> {
  const all = (await retell("GET", "/list-voices")) as Voz[];
  const es = all.filter((v) => /spanish|spain|castil/i.test(v.accent || ""));
  const rank = (v: Voz) => (/spain|castil/i.test(v.accent || "") ? 0 : 2) + (v.provider === "elevenlabs" ? 4 : 0);
  const list = (es.length ? es : all).sort((a, b) => rank(a) - rank(b));
  const out: Voz[] = [];
  for (const g of ["male", "female", "male", "female"]) { const v = list.find((x) => x.gender === g && !out.includes(x)); if (v) out.push(v); }
  return out.length ? out : list.slice(0, 4);
}

async function agente(): Promise<string> {
  const { data: c } = await db.from("voice_config").select("*").eq("id", 1).single();
  const hook = (de: string) => `${URL_}/functions/v1/baffy-voz?de=${de}&k=${c.hook}`;
  const llm = {
    start_speaker: "agent", begin_message: "{{saludo}}", general_prompt: PROMPT,
    model_config: { type: "cascading", primary: { model: MODEL }, temperature: 0.3 },
    general_tools: [
      { type: "end_call", name: "colgar", description: "Termina la conversación. Solo cuando el jugador se despide o dice que ha terminado, después de despedirte." },
      {
        type: "custom", name: "apuntar", url: hook("apuntar"), method: "POST", timeout_ms: 5000,
        description: "Apunta en la app lo que el jugador acaba de decir de un swing (hacia dónde fue la bola, la distancia, si fue bueno) o el palo que va a usar. Solo lo que haya dicho.",
        speak_during_execution: false, speak_after_execution: true,
        parameters: {
          type: "object", required: [],
          properties: {
            swing: { type: "integer", description: "Número del swing, el que trae el último [APP] SWING, salvo que hable de otro." },
            bola: { type: "string", enum: BOLAS, description: "Hacia dónde fue la bola." },
            distancia: { type: "integer", description: "Distancia que ha dicho, en la unidad del jugador." },
            palo: { type: "string", enum: Object.keys(PALOS), description: "Palo que usa desde ahora: " + Object.entries(PALOS).map(([k, v]) => `${k} = ${v}`).join(", ") },
            buena: { type: "boolean", description: "true si dice que ha sido un buen swing para repetir; false si quiere quitar esa marca." },
          },
        },
      },
    ],
  };
  const ag = {
    agent_name: "Baffy (prueba de voz)", language: "es-ES",
    max_call_duration_ms: MAX_MIN * 60_000, end_call_after_silence_ms: 300_000,
    reminder_max_count: 0, interruption_sensitivity: 0.7, responsiveness: 0.93, begin_message_delay_ms: 800,
    denoising_mode: "noise-cancellation", stt_mode: "accurate", data_storage_retention_days: 1,
    boosted_keywords: ["Baffy", "hierro", "madera", "híbrido", "driver", "wedge", "sand", "pitching", "swing"],
    webhook_url: hook("aviso"), webhook_events: ["call_ended"],
  };
  const hash = await sha(JSON.stringify([llm, ag]));
  if (c.agent_id && c.hash === hash) return c.agent_id;
  let { llm_id, agent_id } = c;
  if (llm_id) await retell("PATCH", `/update-retell-llm/${llm_id}`, llm);
  else { llm_id = (await retell("POST", "/create-retell-llm", llm)).llm_id; await db.from("voice_config").update({ llm_id }).eq("id", 1); }
  if (agent_id) await retell("PATCH", `/update-agent/${agent_id}`, ag);
  else {
    const v = (await voces())[0]; if (!v) throw new Error("sin voces");
    agent_id = (await retell("POST", "/create-agent", { ...ag, voice_id: v.voice_id, response_engine: { type: "retell-llm", llm_id } })).agent_id;
  }
  await db.from("voice_config").update({ agent_id, hash }).eq("id", 1);
  return agent_id;
}

async function deRetell(de: string, k: string, b: Record<string, any>) {
  const { data: c } = await db.from("voice_config").select("hook").eq("id", 1).single();
  if (!c || k !== c.hook) return json({ error: "NO" }, 401);
  const id = String(b.call?.call_id || "");
  if (de === "prueba") { // comprobar la clave y dejar el agente creado, sin abrir ninguna llamada
    try { return json({ agente: await agente(), voces: (await voces()).map((v) => [v.voice_name, v.gender, v.accent, v.provider]) }); }
    catch (e) { return json({ error: e instanceof RetellError ? `${e.status} ${e.message.slice(0, 400)}` : String(e) }, 502); }
  }
  if (de === "aviso") {
    const l = b.call || {};
    await db.from("voice_calls").update({
      ended_at: new Date().toISOString(), duration_ms: Math.round(Number(l.duration_ms) || 0), reason: String(l.disconnection_reason || "").slice(0, 80),
      transcript: String(l.transcript || "").slice(0, 60000), stats: { latency: l.latency ?? null, cost: l.call_cost ?? null, tokens: l.llm_token_usage ?? null },
    }).eq("call_id", id);
    return json({ ok: true });
  }
  const a = b.args || {}, d: Record<string, unknown> = {}, dicho: string[] = [];
  if (Number.isInteger(a.swing) && a.swing > 0) d.swing = a.swing;
  if (BOLAS.includes(a.bola)) { d.bola = a.bola; dicho.push(`bola ${a.bola}`); }
  if (Number.isFinite(a.distancia) && a.distancia >= 10 && a.distancia <= 400) { d.distancia = Math.round(a.distancia); dicho.push(`distancia ${d.distancia}`); }
  if (typeof a.palo === "string" && a.palo in PALOS) { d.palo = a.palo; dicho.push(`palo ${PALOS[a.palo]}`); }
  if (typeof a.buena === "boolean") { d.buena = a.buena; dicho.push(a.buena ? "marcado como bueno" : "marca quitada"); }
  if (!dicho.length) return json({ resultado: "No he apuntado nada: faltaba un dato válido. Pregúntale." });
  const { error } = await db.from("voice_events").insert({ call_id: id, data: d });
  if (error) { console.error("evento", error.message); return json({ resultado: "No se ha podido apuntar. Díselo." }); }
  return json({ resultado: `Apuntado: ${dicho.join(", ")}.` });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "METHOD" }, 405);
  let b: Record<string, any>;
  try { b = await req.json(); } catch { return json({ error: "BODY" }, 400); }
  if (!b || typeof b !== "object") return json({ error: "BODY" }, 400);
  const q = new URL(req.url).searchParams, de = q.get("de");
  if (de === "apuntar" || de === "aviso" || de === "prueba") return deRetell(de, q.get("k") || "", b);

  const m = await member(b.token);
  if (!m) return json({ error: "NO_MEMBER" }, 401);
  if (!m.voice_ok) return json({ error: "NO_VOICE" }, 403);
  if (!Deno.env.get("RETELL_API_KEY")) return json({ error: "NO_KEY" }, 503);
  try {
    if (b.action === "voces") return json({ voces: (await voces()).map((v) => ({ id: v.voice_id, nombre: v.voice_name, genero: v.gender, muestra: v.preview_audio_url || null })) });
    if (b.action === "empezar") {
      if (JSON.stringify(b.context ?? {}).length > 60000) return json({ error: "BODY" }, 400);
      const { count } = await db.from("voice_calls").select("call_id", { count: "exact", head: true }).eq("member_id", m.id).gt("started_at", new Date(Date.now() - 864e5).toISOString());
      if ((count ?? 0) >= MAX_DIA) return json({ error: "LIMIT" }, 429);
      const agent_id = await agente(), voz = typeof b.voz === "string" && /^[\w-]{3,80}$/.test(b.voz) ? b.voz : null;
      const c = await retell("POST", "/v3/create-web-call", {
        agent_id, agent_version: "latest", retell_llm_dynamic_variables: { ficha: ficha(b.context), saludo: saludo(b.context) },
        ...(voz ? { agent_override: { agent: { voice_id: voz } } } : {}),
      });
      const { error } = await db.from("voice_calls").insert({ call_id: c.call_id, member_id: m.id });
      if (error) { console.error("llamada", error.message); return json({ error: "SERVER" }, 500); }
      return json({ callId: c.call_id, accessToken: c.access_token, transport: c.transport, iceServers: c.ice_servers, minutos: MAX_MIN });
    }
    // Lo demás es sobre una llamada suya.
    const id = String(b.call || "");
    const { data: call } = await db.from("voice_calls").select("call_id, ended_at").eq("call_id", id).eq("member_id", m.id).maybeSingle();
    if (!call) return json({ error: "NO_CALL" }, 404);
    if (b.action === "contar") {
      const texto = String(b.texto || "").replace(/[{}]/g, "").trim().slice(0, 1200);
      if (!texto) return json({ error: "BODY" }, 400);
      if (call.ended_at) return json({ error: "ENDED" }, 409);
      await retell("PATCH", `/v2/update-live-call/${encodeURIComponent(id)}`, { call_control: { additional_context: `[APP] ${texto}`, ...(b.habla === false ? {} : { trigger_response: true }) } });
      return json({ ok: true });
    }
    if (b.action === "eventos") {
      const { data } = await db.from("voice_events").select("id, data").eq("call_id", id).gt("id", Number(b.desde) || 0).order("id").limit(50);
      return json({ eventos: data ?? [] });
    }
    if (b.action === "fin") {
      const device = b.device && typeof b.device === "object" && JSON.stringify(b.device).length < 4000 ? b.device : null;
      if (device) await db.from("voice_calls").update({ device }).eq("call_id", id);
      return json({ ok: true });
    }
    return json({ error: "ACTION" }, 400);
  } catch (e) {
    if (e instanceof RetellError) return json({ error: e.status === 401 ? "BAD_KEY" : e.status === 402 ? "NO_CREDIT" : "RETELL" }, 502);
    console.error("baffy-voz", e);
    return json({ error: "SERVER" }, 500);
  }
});
