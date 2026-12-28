// Baffy · conversar de viva voz mientras practicas (prueba, solo socio 1).
// La llamada va por Retell; aquí se abre y se cierra, se le cuenta lo que pasa en la cámara y se recoge lo que Baffy apunta.
// Mientras está abierta manda ella en el micrófono: ni el reconocimiento de voz ni la voz del iPhone se usan (app.js pregunta por active()).
const API = localStorage.getItem("baffy.vozApi") || "https://rfkyarjmkncjcplbtiyi.supabase.co/functions/v1/baffy-voz";
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const token = () => (read("baffy.member", null) || {}).token;

// El servidor vuelve a comprobarlo; esto solo decide si se enseña la opción.
export const allowed = () => (read("baffy.member", null) || {}).number === 1 && !!token() && !!window.RTCPeerConnection;
export const wanted = () => allowed() && localStorage.getItem("baffy.charla") === "si";
export const want = (on) => localStorage.setItem("baffy.charla", on ? "si" : "no");

let S = null; // la llamada abierta: { client, id, live, seen, ... }
export const active = () => !!S;

async function api(body, keepalive = false) {
  const r = await fetch(API, { method: "POST", keepalive, headers: { "content-type": "application/json" }, body: JSON.stringify({ token: token(), ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "NET");
  return j;
}
export const voces = async () => (await api({ action: "voces" })).voces;

const WHY = {
  NO_KEY: "Falta poner la clave de Retell en Supabase.", BAD_KEY: "Retell no acepta la clave. Revísala en Supabase.", NO_CREDIT: "Se ha acabado el saldo de Retell.",
  LIMIT: "Ya has abierto seis conversaciones hoy. Mañana más.", NO_VOICE: "Tu ficha todavía no tiene la conversación por voz.",
  MIC: "No he podido usar el micrófono. Revisa el permiso para este sitio en Ajustes.",
};
const audioType = (t) => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch {} };
const remote = (s) => s.client.transport && s.client.transport.audioEl;

// on: { state(estado, texto), event(datos) }. Estados: conectando, viva, fin.
export async function start(context, on) {
  if (S) return;
  const s = (S = { on, seen: 0, live: false, hushed: false, queue: [], errors: [], t0: Date.now() });
  on.state("conectando", "");
  try {
    const { RetellWebClient } = await import("./vendor/retell-3.0.5.js");
    const c = await api({ action: "empezar", context, voz: localStorage.getItem("baffy.charla.voz") || undefined });
    if (S !== s) return;
    s.id = c.callId; s.client = new RetellWebClient();
    s.client.on("call_started", () => {
      if (S !== s) return;
      s.live = true; s.liveMs = Date.now() - s.t0; on.state("viva", "");
      apply(s); s.queue.splice(0).forEach((q) => send(s, ...q)); poll(s);
    });
    s.client.on("call_ready", () => { apply(s); s.client.startAudioPlayback().catch((e) => s.errors.push("audio " + e.name)); });
    s.client.on("call_ended", () => finish(s, "La conversación se ha cerrado. Sigo grabando tus swings.")); // al despedirte, o si se corta
    s.client.on("error", (e) => s.errors.push(String(e).slice(0, 120)));
    audioType("play-and-record");
    // El permiso se pide aparte para poder decir qué ha fallado; la llamada abre después su propio micrófono.
    const mic = await navigator.mediaDevices.getUserMedia({ audio: true }).catch((e) => { s.errors.push("micro " + e.name); throw new Error("MIC"); });
    mic.getTracks().forEach((t) => t.stop());
    if (S !== s) return;
    await s.client.startCall({ callId: c.callId, accessToken: c.accessToken, transport: c.transport, iceServers: c.iceServers });
    if (S === s && !s.live) throw new Error("NET");
  } catch (e) {
    s.errors.push(String(e && e.message).slice(0, 120));
    finish(s, WHY[e && e.message] || "No he podido abrir la conversación.");
  }
}
function finish(s, why) {
  if (S !== s) return;
  S = null; clearTimeout(s.timer);
  try { s.client && s.client.stopCall(); } catch {}
  audioType("auto");
  if (s.id) {
    api({ action: "eventos", call: s.id, desde: s.seen }).then((r) => take(s, r)).catch(() => {});
    api({ action: "fin", call: s.id, device: { ua: navigator.userAgent, standalone: !!navigator.standalone, audioSession: !!navigator.audioSession, conectar_ms: s.liveMs || null, segundos: Math.round((Date.now() - s.t0) / 1000), errores: s.errors.slice(0, 10), ...(s.on.info ? s.on.info() : {}) } }, true).catch(() => {});
  }
  s.on.state("fin", why);
}
export const stop = () => S && finish(S, "");
window.addEventListener("pagehide", stop);

function send(s, texto, habla) { api({ action: "contar", call: s.id, texto, habla }).catch((e) => s.errors.push("contar " + e.message)); }
// Contarle algo a Baffy. habla = false: solo para que lo sepa.
export function tell(texto, habla = true) {
  if (!S) return;
  if (S.live) send(S, texto, habla); else if (S.queue.length < 5) S.queue.push([texto, habla]);
}
// La colocación cambia muchas veces por segundo: se cuenta si el mismo aviso aguanta segundo y medio, y como mucho cada ocho segundos.
let hint = "", hintAt = 0, toldAt = 0;
export function cam(texto) {
  const t = performance.now();
  if (texto !== hint) { hint = texto; hintAt = t; return; }
  if (!S || !S.live || t - hintAt < 1500 || t - toldAt < 8000) return;
  toldAt = t; tell(`COLOCACIÓN: ${texto}`);
}
// Durante el swing no se oye a Baffy ni él oye el golpe.
export function hush(on) { if (S) { S.hushed = on; apply(S); } }
function apply(s) {
  if (!s.live || !s.client) return;
  if (s.hushed) s.client.mute(); else s.client.unmute();
  const a = remote(s); if (a) a.muted = s.hushed;
}

function take(s, r) { for (const e of r.eventos || []) if (e.id > s.seen) { s.seen = e.id; s.on.event(e.data); } }
async function poll(s) {
  if (S !== s) return;
  try { const r = await api({ action: "eventos", call: s.id, desde: s.seen }); if (S === s) take(s, r); } catch {}
  if (S === s) s.timer = setTimeout(() => poll(s), 2000);
}
