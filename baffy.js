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
const SUGGEST = ["¿Cómo ves mi swing?", "¿Qué trabajo esta semana?", "¿A qué hándicap puedo llegar?"];
const PARTS = { semana: "Tu semana", mes: "Tu mes", proyeccion: "A dónde puedes llegar" };
const WANT = { semana: "Prepárame la semana", mes: "Prepárame el mes", proyeccion: "¿A qué hándicap puedo llegar?" };

let lastDay = "";
function dayLabel(t) {
  const d = new Date(t), n = new Date(), y = new Date(n - 864e5);
  const hm = d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === n.toDateString()) return ["Hoy", hm];
  if (d.toDateString() === y.toDateString()) return ["Ayer", hm];
  return [d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }), hm];
}
function bubble(role, text, t) {
  if (t) {
    const [day, hm] = dayLabel(t);
    if (day !== lastDay) { const s = document.createElement("p"); s.className = "ask-day"; s.textContent = `${day} · ${hm}`; $("ask-log").appendChild(s); lastDay = day; }
  }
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

// El plan no se enseña en la conversación: queda un aviso corto que lo abre, y vive en el menú.
function savedNote(parts) {
  parts.forEach((k) => {
  const b = document.createElement("button");
  b.className = "ask-saved";
  b.innerHTML = `<span><b>${PARTS[k]}</b>${esc(planLine(k))}</span><i>Ver</i>`;
  b.onclick = () => openSheet(k);
  $("ask-log").appendChild(b);
  });
}
function planLine(k) {
  const p = plan && plan[k];
  return !p ? "Pídeselo a Baffy" : k === "semana" ? `${p.titulo} · ${p.bolas} bolas` : k === "mes" ? p.objetivo : p.frase;
}
function openSheet(k) {
  const p = plan && plan[k];
  if (!p) { closeDrawer(); return ask(WANT[k]); }
  let h = `<p class="over">${PARTS[k]}</p>`;
  if (k === "semana") h += `<h1>${esc(p.titulo)}</h1><p class="meta">${p.bolas} bolas · ${p.minutos} min</p><p class="why">${esc(p.porque)}</p>` +
    p.bloques.map((b, i) => `<div class="ask-block"><small>${i + 1} · ${b.bolas} bolas</small><b>${esc(b.nombre)}</b>${b.piensa ? `<span class="think">Piensa en: ${esc(b.piensa)}</span>` : ""}<span>${esc(b.ejercicio)}</span></div>`).join("");
  else if (k === "mes") h += `<h1>${esc(p.objetivo)}</h1><p class="why">${esc(p.como)}</p>`;
  else h += `<h1>${esc(p.frase)}</h1><ul>${p.condiciones.map((c) => `<li>${esc(c)}</li>`).join("")}</ul><p class="why">Es una estimación, no una promesa. La revisamos cada mes.</p>`;
  h += `<button class="btn ghost" id="b-ask-change">Cambiarlo hablando con Baffy</button>`;
  $("ask-sheet-body").innerHTML = h; $("ask-sheet-body").scrollTop = 0;
  $("b-ask-change").onclick = () => { $("ask-sheet").hidden = true; $("ask-input").focus(); };
  closeDrawer(); $("ask-sheet").hidden = false;
}

function render() {
  $("ask-log").innerHTML = ""; lastDay = "";
  chat.forEach((m) => bubble(m.role, m.content, m.t));
  const name = (load("baffy.profile", {}).name || "").split(" ")[0];
  $("ask-hello").textContent = name ? `Hola, ${name}. ¿Qué trabajamos hoy?` : "Hola. ¿Qué trabajamos hoy?";
  $("ask-chips").innerHTML = SUGGEST.map((s) => `<button>${s}</button>`).join("");
  $("ask-chips").querySelectorAll("button").forEach((b) => (b.onclick = () => ask(b.textContent)));
  $("ask-empty").hidden = chat.length > 0;
  Object.keys(PARTS).forEach((k) => ($("ask-m-" + k).textContent = planLine(k)));
  const pr = load("baffy.profile", {}), pg = load("baffy.progress", {});
  $("ask-m-profile").textContent = [pr.name, pr.hcp != null ? `hándicap ${pr.hcp}` : "", pg.clubs ? `${pg.clubs} de 14 palos` : ""].filter(Boolean).join(" · ");
  $("b-ask-profile").hidden = !(window.BaffyProfile && window.BaffyProfile.open);
  bar(); scrollDown();
}

// ---------- hablar con el servidor ----------
async function ask(text) {
  text = text.trim();
  if (!text || busy) return;
  busy = true; $("ask-input").value = ""; grow(); $("ask-empty").hidden = true; $("ask-sheet").hidden = true; $("b-ask-send").disabled = true;
  let savedParts = [];
  const now = Date.now();
  chat.push({ role: "user", content: text, t: now }); bubble("user", text, now);
  const el = bubble("assistant", ""); el.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>'; bar(); scrollDown();
  let answer = "", failed = "";
  try {
    if (!API) throw new Error("off");
    const res = await fetch(API, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(API_KEY ? { apikey: API_KEY, Authorization: `Bearer ${API_KEY}` } : {}) },
      body: JSON.stringify({ messages: chat.slice(-30).filter((m, i) => i > 0 || m.role === "user").map(({ role, content }) => ({ role, content })), context: context() }),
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
        if (ev.t === "text") { answer += ev.v; setText(el, answer); scrollDown(); }
        else if (ev.t === "plan") {
          const before = plan || {};
          savedParts = Object.keys(PARTS).filter((k) => ev.v[k] && JSON.stringify(ev.v[k]) !== JSON.stringify(before[k]));
          plan = { ...ev.v, fecha: Date.now() }; save("baffy.plan", plan);
          Object.keys(PARTS).forEach((k) => ($("ask-m-" + k).textContent = planLine(k)));
        }
        else if (ev.t === "dato") remember(ev.v);
        else if (ev.t === "error") failed = ev.v;
      }
    }
  } catch (e) {
    if (!failed) failed = e.message === "off" ? "Todavía no estoy conectado para contestar. Falta muy poco." : "No he podido conectar. Mira si tienes cobertura y prueba otra vez.";
  }
  answer = answer.trim();
  if (answer) { chat.push({ role: "assistant", content: answer, t: Date.now() }); if (speak) say(answer); }
  else { chat.pop(); if (!failed) el.remove(); } // sin respuesta, la pregunta no se guarda: así la conversación sigue bien formada
  if (failed) { if (answer) bubble("assistant", failed).classList.add("err"); else { setText(el, failed); el.classList.add("err"); $("ask-input").value = text; grow(); } }
  if (savedParts.length) savedNote(savedParts);
  save("baffy.chat", chat.slice(-30));
  $("ask-empty").hidden = chat.length > 0;
  busy = false; $("b-ask-send").disabled = false; bar(); scrollDown();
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
  $("ask-m-voice").textContent = on ? "Sí" : "No";
  if (window.speechSynthesis) { speechSynthesis.cancel(); if (on) speechSynthesis.speak(new SpeechSynthesisUtterance("")); } // el iPhone solo deja hablar tras un toque
}

// ---------- pantalla ----------
// Como en cualquier chat: el micrófono mientras no hay nada escrito, la flecha de enviar cuando lo hay.
function bar() { const has = !!$("ask-input").value.trim(); $("b-ask-send").hidden = !!SR && !has; $("b-ask-mic").hidden = !SR || has; }
function grow() { const t = $("ask-input"); t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight + 2, 110) + "px"; bar(); }
function goto(id) { document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === id)); }
function open() {
  back = (document.querySelector(".screen.active") || {}).id || "s-intro";
  $("ask-sheet").hidden = true; closeDrawer();
  goto("s-ask"); render();
}
function close() { if (window.speechSynthesis) speechSynthesis.cancel(); closeDrawer(); goto(back === "s-ask" ? "s-intro" : back); }
function openDrawer() { $("ask-shade").hidden = false; $("ask-drawer").inert = false; $("ask-drawer").classList.add("open"); }
function closeDrawer() { $("ask-shade").hidden = true; $("ask-drawer").inert = true; $("ask-drawer").classList.remove("open"); }
function newChat() { if (busy) return; chat = []; save("baffy.chat", chat); $("ask-sheet").hidden = true; closeDrawer(); render(); }

const GO = {
  new: newChat,
  swing: () => { close(); goto("s-intro"); $("b-start").click(); },
  semana: () => openSheet("semana"), mes: () => openSheet("mes"), proyeccion: () => openSheet("proyeccion"),
  profile: () => { closeDrawer(); window.BaffyProfile.open("s-ask"); },
  voice: () => setSpeak(!speak),
  home: () => { back = "s-intro"; close(); },
};
document.querySelectorAll("#ask-drawer [data-go]").forEach((b) => (b.onclick = () => GO[b.dataset.go]()));
document.querySelectorAll("[data-ask]").forEach((b) => (b.onclick = open));
$("b-ask-menu").onclick = openDrawer;
$("ask-shade").onclick = closeDrawer;
$("b-ask-sheet-back").onclick = () => ($("ask-sheet").hidden = true);
$("b-ask-send").onclick = () => ask($("ask-input").value);
$("ask-input").oninput = grow;
$("ask-input").onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask($("ask-input").value); } };
if (SR) $("b-ask-mic").onclick = dictate;
$("b-ask-voice").hidden = !window.speechSynthesis;
$("b-ask-profile").hidden = !(window.BaffyProfile && window.BaffyProfile.open);
$("b-ask-voice").setAttribute("aria-pressed", String(speak)); $("ask-m-voice").textContent = speak ? "Sí" : "No";
