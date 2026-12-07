// Baffy · "Pregúntale a Baffy": la conversación con tu profesor, tu semana, tu mes y a dónde puedes llegar.
// La pantalla vive aquí; las respuestas vienen del servidor (supabase/functions/baffy-chat).

// Dirección del servidor.
// Para probar sin publicar: localStorage.setItem("baffy.api", "http://localhost:8787")
const API = localStorage.getItem("baffy.api") || "https://rfkyarjmkncjcplbtiyi.supabase.co/functions/v1/baffy-chat";
// Clave pública del proyecto de Supabase de Baffy (está pensada para ir en la app; la de Anthropic vive solo en el servidor).
const API_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJma3lhcmpta25jamNwbGJ0aXlpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NTY4NzMsImV4cCI6MjExMjIzMjg3M30.Y45XGL6b38nRM5x3TO2fYJED9_mc9pHOb53G_OCbNWk";

const $ = (id) => document.getElementById(id);
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

let chat = load("baffy.chat", []);   // [{ role, content }]
let plan = load("baffy.plan", null); // { semana, mes, proyeccion, fecha }
let busy = false, back = "s-intro", speak = localStorage.getItem("baffy.voz") === "si";

// ---------- lo que Baffy sabe de ti ----------
function context() {
  const app = window.BAFFY || {};
  return {
    hoy: new Date().toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    mano: localStorage.getItem("baffy.hand") || "right",
    perfil: load("baffy.profile", {}),
    progreso: load("baffy.progress", {}),
    notas: load("baffy.notes", {}),
    profesor: localStorage.getItem("baffy.coach"),
    notaProfesor: load("baffy.coachNote", null),
    focus: load("baffy.focus", []),
    sesiones: load("baffy.sessions", []),
    ultima: app.last ? app.last() : null,
    plan,
    fallos: app.faults || {},
  };
}

// ---------- pintar ----------
const SUGGEST = ["¿Cómo ves mi swing?", "¿Qué trabajo esta semana?", "Prepárame el mes", "¿A qué hándicap puedo llegar?"];

function bubble(role, text) {
  const d = document.createElement("div");
  d.className = "msg " + (role === "user" ? "me" : "baffy");
  setText(d, text);
  $("ask-log").appendChild(d);
  return d;
}
function setText(el, text) {
  // Baffy escribe en prosa; por si acaso se cuela algún asterisco o almohadilla, se quitan.
  const clean = text.replace(/\*\*|__|^#+\s*/gm, "").trim();
  el.innerHTML = clean.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
}
function scrollDown() { const l = $("ask-scroll"); l.scrollTop = l.scrollHeight; }

function renderPlan() {
  const box = $("ask-plan");
  if (!plan || (!plan.semana && !plan.mes && !plan.proyeccion)) { box.hidden = true; return; }
  const s = plan.semana, m = plan.mes, p = plan.proyeccion;
  let h = "";
  if (s) h += `<details${plan.fresh ? " open" : ""}><summary><small>Tu semana</small><b>${esc(s.titulo)}</b><span>${s.bolas} bolas · ${s.minutos} min</span></summary>` +
    `<p class="why">${esc(s.porque)}</p><ol>` + s.bloques.map((b) => `<li><b>${esc(b.nombre)}</b><i>${b.bolas} bolas</i>${b.piensa ? `<span class="think">Piensa en: ${esc(b.piensa)}</span>` : ""}<span>${esc(b.ejercicio)}</span></li>`).join("") + `</ol></details>`;
  if (m) h += `<details><summary><small>Tu mes</small><b>${esc(m.objetivo)}</b></summary><p class="why">${esc(m.como)}</p></details>`;
  if (p) h += `<details><summary><small>A dónde puedes llegar</small><b>${esc(p.frase)}</b></summary><ul>${p.condiciones.map((c) => `<li>${esc(c)}</li>`).join("")}</ul><p class="why">Es una estimación, no una promesa. La revisamos cada mes.</p></details>`;
  box.innerHTML = h; box.hidden = false;
}

function render() {
  $("ask-log").innerHTML = "";
  if (!chat.length) bubble("assistant", hello());
  chat.forEach((m) => bubble(m.role, m.content));
  $("ask-chips").innerHTML = SUGGEST.map((s) => `<button>${s}</button>`).join("");
  $("ask-chips").querySelectorAll("button").forEach((b) => (b.onclick = () => ask(b.textContent)));
  $("ask-chips").hidden = chat.length > 0;
  $("b-ask-new").hidden = !chat.length;
  renderPlan(); scrollDown();
}
function hello() {
  const n = load("baffy.sessions", []).length, name = (load("baffy.profile", {}).name || "").split(" ")[0];
  const hi = name ? `Hola, ${name}.` : "Hola.";
  return n ? `${hi} Tengo delante tus ${n === 1 ? "swings de la última sesión" : `últimas ${n} sesiones`}. Pregúntame lo que quieras de tu swing, o dime que te prepare la semana.`
    : `${hi} Todavía no te he visto pegar. Grábate unos swings y te digo qué veo. Mientras, pregúntame lo que quieras.`;
}

// ---------- hablar con el servidor ----------
async function ask(text) {
  text = text.trim();
  if (!text || busy) return;
  busy = true; $("ask-input").value = ""; grow(); $("ask-chips").hidden = true; $("b-ask-send").disabled = true;
  chat.push({ role: "user", content: text }); bubble("user", text);
  const el = bubble("assistant", ""); el.classList.add("wait"); scrollDown();
  let answer = "", failed = "";
  try {
    if (!API) throw new Error("off");
    const res = await fetch(API, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(API_KEY ? { apikey: API_KEY, Authorization: `Bearer ${API_KEY}` } : {}) },
      body: JSON.stringify({ messages: chat.slice(-30).filter((m, i, a) => i > 0 || m.role === "user"), context: context() }),
    });
    if (!res.ok || !res.body) { failed = (await res.json().catch(() => ({}))).error || "Algo ha fallado. Prueba otra vez."; throw new Error("http"); }
    const reader = res.body.getReader(), dec = new TextDecoder();
    let buf = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 2);
        if (!line.startsWith("data: ")) continue;
        const ev = JSON.parse(line.slice(6));
        if (ev.t === "text") { answer += ev.v; el.classList.remove("wait"); setText(el, answer); scrollDown(); }
        else if (ev.t === "plan") { plan = { ...ev.v, fecha: Date.now(), fresh: true }; save("baffy.plan", plan); renderPlan(); }
        else if (ev.t === "dato") remember(ev.v);
        else if (ev.t === "error") failed = ev.v;
      }
    }
  } catch (e) {
    if (!failed) failed = e.message === "off" ? "Todavía no estoy conectado para contestar. Falta muy poco." : "No he podido conectar. Mira si tienes cobertura y prueba otra vez.";
  }
  el.classList.remove("wait");
  answer = answer.trim();
  if (answer) { chat.push({ role: "assistant", content: answer }); if (speak) say(answer); }
  else chat.pop(); // sin respuesta, la pregunta no se guarda: así la conversación sigue bien formada
  if (failed) { if (answer) bubble("assistant", failed).classList.add("err"); else { setText(el, failed); el.classList.add("err"); $("ask-input").value = text; grow(); } }
  if (plan) { delete plan.fresh; }
  save("baffy.chat", chat.slice(-30));
  busy = false; $("b-ask-send").disabled = false; $("b-ask-new").hidden = !chat.length; scrollDown();
}

// Lo que el jugador cuenta hablando se guarda en baffy.notes y, si es su hándicap o su día de clase, también en su perfil.
const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
function remember({ clave, valor }) {
  const n = load("baffy.notes", {}); n[clave === "otro" ? `otro_${Date.now()}` : clave] = valor; save("baffy.notes", n);
  const p = load("baffy.profile", null);
  if (!p || typeof p !== "object") return;
  const low = String(valor).toLowerCase();
  if (clave === "handicap_oficial") { const h = parseFloat(low.replace(",", ".")); if (h >= -5 && h <= 54) p.hcp = h; else return; }
  else if (clave === "dia_de_clase") { const d = DAYS.findIndex((x) => low.includes(x) || low.includes(x.normalize("NFD").replace(/[\u0300-\u036f]/g, ""))); if (d >= 0) p.classDay = d; else return; }
  else return;
  save("baffy.profile", p);
}

// ---------- voz ----------
// Dictar: el reconocimiento de voz del navegador, si lo tiene. Escuchar: Baffy lee su respuesta en voz alta.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
function dictate() {
  if (rec) { rec.stop(); return; }
  rec = new SR(); rec.lang = "es-ES"; rec.interimResults = true; rec.continuous = false;
  const base = $("ask-input").value;
  $("b-ask-mic").setAttribute("aria-pressed", "true");
  rec.onresult = (e) => { $("ask-input").value = (base ? base + " " : "") + [...e.results].map((r) => r[0].transcript).join(""); grow(); };
  rec.onend = rec.onerror = () => { $("b-ask-mic").setAttribute("aria-pressed", "false"); rec = null; };
  rec.start();
}
function say(text) {
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/\*\*|#/g, "")); u.lang = "es-ES"; u.rate = 1;
  const v = speechSynthesis.getVoices().find((x) => x.lang === "es-ES"); if (v) u.voice = v;
  speechSynthesis.speak(u);
}
function setSpeak(on) {
  speak = on; localStorage.setItem("baffy.voz", on ? "si" : "no");
  $("b-ask-voice").setAttribute("aria-pressed", String(on));
  $("b-ask-voice").textContent = on ? "Voz: sí" : "Voz: no";
  if (window.speechSynthesis) { speechSynthesis.cancel(); if (on) speechSynthesis.speak(new SpeechSynthesisUtterance("")); } // el iPhone solo deja hablar tras un toque
}

// ---------- pantalla ----------
function grow() { const t = $("ask-input"); t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 120) + "px"; }
function open() {
  back = (document.querySelector(".screen.active") || {}).id || "s-intro";
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === "s-ask"));
  render();
}
function close() {
  if (window.speechSynthesis) speechSynthesis.cancel();
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === back));
}

document.querySelectorAll("[data-ask]").forEach((b) => (b.onclick = open));
$("b-ask-back").onclick = close;
$("b-ask-send").onclick = () => ask($("ask-input").value);
$("ask-input").oninput = grow;
$("ask-input").onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask($("ask-input").value); } };
$("b-ask-new").onclick = () => { chat = []; save("baffy.chat", chat); render(); };
$("b-ask-mic").hidden = !SR; if (SR) $("b-ask-mic").onclick = dictate;
$("b-ask-voice").hidden = !window.speechSynthesis; $("b-ask-voice").onclick = () => setSpeak(!speak);
$("b-ask-voice").setAttribute("aria-pressed", String(speak)); $("b-ask-voice").textContent = speak ? "Voz: sí" : "Voz: no";
