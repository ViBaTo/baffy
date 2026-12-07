// Baffy · perfil del jugador
// Todo vive en el móvil (localStorage). No hay servidor todavía: cuentas, número de socio,
// invitaciones y búsqueda en la federación llegarán cuando lo haya.
//
// Claves:
//   baffy.profile  { name, surname, email, phone, club, hcp, coachHcp, classDay, since, licence, hcpDate, hcpChecked }  (al entrar solo se piden los cuatro primeros;
//                  licence, hcpDate y hcpChecked salen de la consulta de la federación y no salen del móvil)
//   baffy.log      [{ id, date, n, counts:{fallo:n}, tempo:bool, front, side, ball }]  una entrada por sesión
//   baffy.progress resumen calculado (puntos, palos, hándicap de swing, estado de cada problema, hitos)
//   baffy.clubs    cuántos palos se han celebrado ya
//   baffy.inv      código de invitación con el que se abrió la app (?inv=CODIGO)
//   baffy.member   { token, number, founder, invitations:[{code, used}] }  la llave de tu ficha en el servidor
//
// Servidor (Supabase, función baffy-member): solo socios e invitaciones. El análisis sigue en el móvil.

const $ = (id) => document.getElementById(id);
const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const inv = new URLSearchParams(location.search).get("inv");
if (inv) localStorage.setItem("baffy.inv", inv.slice(0, 40));

// ---------- socios e invitaciones (servidor) ----------
const MEMBER_API = localStorage.getItem("baffy.memberApi") || "https://rfkyarjmkncjcplbtiyi.supabase.co/functions/v1/baffy-member";
const PUBLIC_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJma3lhcmpta25jamNwbGJ0aXlpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NTY4NzMsImV4cCI6MjExMjIzMjg3M30.Y45XGL6b38nRM5x3TO2fYJED9_mc9pHOb53G_OCbNWk"; // clave pública (anon) del proyecto, la misma que usa baffy.js: está pensada para ir en la app
async function api(body) {
  const r = await fetch(MEMBER_API, { method: "POST", headers: { "content-type": "application/json", apikey: PUBLIC_KEY, Authorization: `Bearer ${PUBLIC_KEY}` }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "SERVER");
  return j;
}
const member = () => read("baffy.member", null);
const socio = (m) => (m ? `${m.founder ? "Socio fundador" : "Socio"} n.º ${String(m.number).padStart(4, "0")}` : "");
let syncing = null;
// Guarda la ficha y el progreso en el servidor y trae el estado de las invitaciones. Sin red no pasa nada: se queda en el móvil.
function sync(action = "sync") {
  const m = member(); if (!m) return Promise.resolve(null);
  return (syncing ||= api({ action, token: m.token, profile: read("baffy.profile", {}), progress: read("baffy.progress", {}) })
    .then((c) => { const n = { ...m, ...c }; write("baffy.member", n); return n; }).catch(() => null).finally(() => { syncing = null; }));
}

// ---------- reglas (BORRADOR: cifras por ajustar con Vicente) ----------
export const RULES = {
  session: 10,        // terminar una sesión (cinco swings o más)
  swing: 1, swingCap: 30,
  bothViews: 5,       // grabarte de frente y desde atrás en la misma sesión
  streakStep: 5, streakCap: 25, // semanas seguidas practicando
  improve: 20,        // un problema sale menos que la vez anterior
  overcome: 100,      // bien dos sesiones seguidas
  minSwings: 5,
};
// Qué vista hace falta para mirar cada cosa.
const VIEW = { tall: "side", crouch: "side", close: "side", sway: "front", hang: "front", turn: "front", tempo: "front", up: "any", down: "any" };
const NAMES = {
  tall: "Te colocas muy de pie", crouch: "Te colocas muy agachado", up: "Subes la cabeza", down: "Bajas la cabeza", sway: "Te vas hacia atrás al subir",
  close: "Te acercas a la bola", hang: "Te quedas atrás", turn: "Giras poco los hombros", tempo: "Subes con prisa",
};
const faultName = (k) => (window.BaffyFaults && window.BaffyFaults[k] && window.BaffyFaults[k].seen) || NAMES[k] || k;

// La bolsa: 14 palos antiguos. Puntos necesarios y, en los tres últimos, problemas superados.
// Pensado para que quien practica una vez por semana tarde unos dos años en completarla.
export const CLUBS = [
  { k: "putter", name: "Putter", at: 10, kind: "putter", story: "El palo con el que se termina cada hoyo. Por eso es el primero: todo empieza sabiendo acabar." },
  { k: "niblick", name: "Niblick", at: 80, kind: "iron", face: 24, len: 24, story: "El hierro más abierto de la bolsa antigua. Era el de los apuros: arena, hierba alta y malos sitios." },
  { k: "mashie-niblick", name: "Mashie-niblick", at: 170, kind: "iron", face: 21, len: 26, story: "A medio camino entre el mashie y el niblick. Para los golpes altos cerca del green." },
  { k: "mashie", name: "Mashie", at: 290, kind: "iron", face: 18, len: 28, story: "El hierro de aproximación de hace un siglo. Con él se buscaba la bandera." },
  { k: "spade-mashie", name: "Spade mashie", at: 550, kind: "iron", face: 20, len: 30, story: "Un mashie de cara más honda, pensado para sacar la bola de sitios cerrados." },
  { k: "mashie-iron", name: "Mashie iron", at: 850, kind: "iron", face: 15, len: 30, story: "Un mashie más largo y con menos apertura, para llegar al green desde lejos." },
  { k: "mid-iron", name: "Mid-iron", at: 1200, kind: "iron", face: 13, len: 31, story: "El hierro medio, para los golpes largos desde la calle." },
  { k: "jigger", name: "Jigger", at: 1600, kind: "iron", face: 11, len: 27, short: true, story: "Mango corto y poca apertura. Servía para golpes bajos que ruedan hasta la bandera." },
  { k: "cleek", name: "Cleek", at: 2050, kind: "iron", face: 9, len: 34, story: "Hoja larga y estrecha, casi sin apertura. Uno de los hierros más difíciles de pegar bien." },
  { k: "driving-iron", name: "Driving iron", at: 2550, kind: "iron", face: 11, len: 33, story: "Un hierro largo y recto para salir desde el tee." },
  { k: "spoon", name: "Spoon", at: 3150, kind: "wood", size: 0.82, story: "Una madera de cara abierta. La llamaban cuchara por la forma curva de su cara." },
  { k: "brassie", name: "Brassie", at: 4200, need: 1, kind: "wood", size: 0.92, plate: true, story: "Una madera con una placa de latón en la suela para pegar desde suelo duro. De ahí su nombre." },
  { k: "driver", name: "Driver", at: 5600, need: 2, kind: "wood", size: 1.04, story: "Antes se llamaba play club. El palo más largo, el del primer golpe." },
  { k: "baffy", name: "Baffy", at: 7500, need: 3, kind: "wood", size: 0.72, baffy: true, story: "Una madera corta y abierta para acercarse al green. Su nombre viene de «baff», rozar el suelo al pegar. Es el palo que da nombre a todo esto." },
];

// ---------- cálculo ----------
const DAY = 864e5;
const weekOf = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return Math.round(d.getTime() / DAY / 7); };

function sessionFaults(s) {
  // Igual que en el resumen: cuenta si sale en más de la mitad de los swings, con cinco o más.
  const out = {};
  for (const k of Object.keys(VIEW)) {
    const base = VIEW[k] === "any" ? s.n : s[VIEW[k]] || 0;
    const checked = base >= RULES.minSwings;
    const count = (s.counts && s.counts[k]) || 0;
    const fault = k === "tempo" ? !!s.tempo : checked && count > base / 2;
    out[k] = { checked: k === "tempo" ? base >= 6 : checked, fault, rate: base ? count / base : 0 };
  }
  if (out.up.fault && out.close.fault) out.close.fault = false; // misma causa: no se cuenta dos veces
  return out;
}

export function compute(log = read("baffy.log", []), profile = read("baffy.profile", {}), now = Date.now()) {
  const sessions = [...log].sort((a, b) => a.date - b.date);
  const faults = {}, events = [], perSession = [];
  let points = 0, swings = 0, streak = 0, lastWeek = null, bestStreak = 0;
  const add = (date, pts, why) => { points += pts; events.push({ date, pts, why }); return pts; };

  for (const s of sessions) {
    const before = points;
    swings += s.n;
    add(s.date, Math.min(s.n, RULES.swingCap) * RULES.swing, "swings");
    if (s.n >= RULES.minSwings) add(s.date, RULES.session, "sesión");
    if ((s.front || 0) >= 3 && (s.side || 0) >= 3) add(s.date, RULES.bothViews, "frente y atrás");
    const w = weekOf(s.date);
    if (w !== lastWeek) {
      streak = lastWeek !== null && w === lastWeek + 1 ? streak + 1 : 1;
      bestStreak = Math.max(bestStreak, streak);
      if (streak >= 2) add(s.date, Math.min((streak - 1) * RULES.streakStep, RULES.streakCap), "racha");
      lastWeek = w;
    }
    const f = sessionFaults(s);
    for (const k of Object.keys(f)) {
      const x = f[k]; if (!x.checked) continue;
      const st = faults[k];
      if (x.fault) {
        if (!st) faults[k] = { k, state: "visto", first: s.date, last: s.date, times: 1, clean: 0, rate: x.rate };
        else {
          if (st.state === "superado") st.back = s.date;
          st.state = st.back ? "vuelto" : "trabajando";
          if (x.rate <= st.rate - 0.2) add(s.date, RULES.improve, "mejora");
          st.last = s.date; st.times++; st.clean = 0; st.rate = x.rate;
        }
      } else if (st && st.state !== "superado") {
        st.clean++; st.rate = x.rate;
        if (st.clean >= 2) { st.state = "superado"; st.done = s.date; add(s.date, st.back ? RULES.overcome / 2 : RULES.overcome, "superado"); }
        else { st.state = "mejorando"; add(s.date, RULES.improve, "mejora"); }
      }
    }
    perSession.push({ id: s.id, date: s.date, pts: points - before, total: points, done: Object.values(faults).filter((x) => x.state === "superado").length });
  }

  const list = Object.values(faults).sort((a, b) => (a.state === "superado") - (b.state === "superado") || b.last - a.last);
  const overcome = list.filter((x) => x.state === "superado").length;
  const everOvercome = list.filter((x) => x.done).length;

  // La bolsa
  let clubs = 0;
  while (clubs < CLUBS.length && points >= CLUBS[clubs].at && everOvercome >= (CLUBS[clubs].need || 0)) clubs++;
  const next = CLUBS[clubs] || null;
  // Fecha en la que se ganó cada palo
  const clubDates = CLUBS.slice(0, clubs).map((c) => (perSession.find((p) => p.total >= c.at && p.done >= (c.need || 0)) || perSession[perSession.length - 1] || {}).date);

  // Tu swing juega como un X. Criterio, no ciencia: parte de lo que diga tu profesor (o de tu hándicap oficial),
  // baja con cada problema superado, sube la mitad si vuelve, y sube poco a poco tras tres semanas sin practicar.
  const base = num(profile.coachHcp) ?? num(profile.hcp);
  const last = sessions.length ? sessions[sessions.length - 1].date : null;
  const idleWeeks = last ? Math.floor((now - last) / DAY / 7) : 0;
  let swingHcp = null, idle = 0;
  if (base !== null && (num(profile.coachHcp) !== null || everOvercome > 0)) {
    const step = Math.max(0.5, base * 0.055);
    const back = list.filter((x) => x.state === "vuelto").length;
    idle = idleWeeks > 3 ? Math.min(2, Math.ceil((idleWeeks - 3) / 2) * 0.5) : 0;
    swingHcp = Math.max(0, Math.round(base - step * everOvercome + (step / 2) * back + idle));
  }

  // Hitos
  const hitos = [];
  if (sessions.length) hitos.push({ date: sessions[0].date, text: "Tu primer swing grabado" });
  const firstFull = sessions.find((s) => s.n >= RULES.minSwings);
  if (firstFull) hitos.push({ date: firstFull.date, text: "Tu primera sesión completa" });
  const firstSeen = list.length ? Math.min(...list.map((x) => x.first)) : null;
  if (firstSeen) hitos.push({ date: firstSeen, text: "Primer problema localizado" });
  const firstDone = list.filter((x) => x.done).sort((a, b) => a.done - b.done)[0];
  if (firstDone) hitos.push({ date: firstDone.done, text: `Primer problema superado: ${faultName(firstDone.k).toLowerCase()}` });
  if (bestStreak >= 4) hitos.push({ date: last, text: "Cuatro semanas seguidas practicando" });
  CLUBS.slice(0, clubs).forEach((c, i) => hitos.push({ date: clubDates[i], text: `${c.name} en la bolsa`, club: c.k }));
  hitos.sort((a, b) => b.date - a.date);

  const current = lastWeek !== null && weekOf(now) - lastWeek <= 1 ? streak : 0;
  return { points, swings, sessions: sessions.length, found: list.length, overcome, faults: list, clubs, next, clubDates, swingHcp, idleWeeks, idle,
           streak: current, hitos, perSession, events, since: profile.since || (sessions[0] && sessions[0].date) || now };
}
// Resumen guardado para quien lo quiera leer sin calcular (la conversación con Baffy).
function snapshot(p) {
  write("baffy.progress", { points: p.points, clubs: p.clubs, nextClub: p.next ? { name: p.next.name, at: p.next.at } : null, swingHcp: p.swingHcp, sessions: p.sessions, swings: p.swings,
    found: p.found, overcome: p.overcome, streakWeeks: p.streak, idleWeeks: p.idleWeeks, faults: p.faults.map((f) => ({ k: f.k, name: faultName(f.k), state: f.state, first: f.first, last: f.last, done: f.done || null })),
    hitos: p.hitos.map((h) => ({ date: h.date, text: h.text })) });
  return p;
}
function num(v) { const n = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : null; }

// ---------- dibujo de los palos (tinta) ----------
// Cada palo es un trazo sobre un lienzo de 120 x 200: mango arriba a la derecha, cabeza abajo a la izquierda.
export function clubSvg(c, { cls = "", draw = false, ink = "#1C1F1A" } = {}) {
  const top = c.short ? 46 : c.kind === "wood" ? 8 : 20, sx = 86, hx = 58, hy = c.kind === "wood" ? 150 : 158;
  const P = [];
  const p = (d, w = 1.6) => P.push(`<path d="${d}" stroke-width="${w}"${draw ? ' pathLength="1"' : ""}/>`);
  // mango y empuñadura (con su vendaje)
  p(`M${sx} ${top} L${hx} ${hy}`, 2);
  const gx = (t) => sx + (hx - sx) * t, gy = (t) => top + (hy - top) * t;
  p(`M${gx(0) - 2.2} ${gy(0) + 0.6} L${gx(0.26) - 2.2} ${gy(0.26)} M${gx(0) + 2.2} ${gy(0) - 0.6} L${gx(0.26) + 2.2} ${gy(0.26)}`, 1.2);
  for (let i = 1; i <= 6; i++) p(`M${gx(i * 0.04) - 2.6} ${gy(i * 0.04) + 1.4} L${gx(i * 0.04) + 2.6} ${gy(i * 0.04) - 1.4}`, 0.9);
  if (c.kind === "wood") {
    const s = c.size || 1, X = (v) => hx + v * s, Y = (v) => hy + v * s;
    // cabeza de madera, en forma de pera
    p(`M${X(2)} ${Y(-2)} C${X(8)} ${Y(16)} ${X(2)} ${Y(36)} ${X(-22)} ${Y(38)} C${X(-46)} ${Y(40)} ${X(-54)} ${Y(24)} ${X(-44)} ${Y(13)} C${X(-34)} ${Y(3)} ${X(-12)} ${Y(8)} ${X(-3)} ${Y(-3)}`, 1.8);
    for (let i = 0; i < 5; i++) p(`M${X(-3.5 + i * 0.5)} ${Y(-12 + i * 3)} L${X(3.5 + i * 0.4)} ${Y(-14 + i * 3)}`, 0.9); // cordón del cuello
    for (let i = 0; i < 6; i++) p(`M${X(-40 + i * 6)} ${Y(30 - i * 0.6)} L${X(-34 + i * 6)} ${Y(35 - i * 0.2)}`, 0.8); // sombra
    p(`M${X(-44)} ${Y(18)} C${X(-36)} ${Y(12)} ${X(-22)} ${Y(13)} ${X(-12)} ${Y(12)}`, 0.8);
    if (c.plate) p(`M${X(-44)} ${Y(33)} L${X(-2)} ${Y(30)}`, 1.2);
    if (c.baffy) { p(`M${X(-30)} ${Y(22)} L${X(-18)} ${Y(21)}`, 1); p(`M${X(-24)} ${Y(17)} L${X(-24)} ${Y(27)}`, 1); }
  } else {
    const face = c.kind === "putter" ? 8 : c.face, len = c.kind === "putter" ? 26 : c.len, by = hy + 22;
    // cuello y hoja
    p(`M${hx + 2.4} ${hy - 6} L${hx - 1} ${by} L${hx - len} ${by + 2} Q${hx - len - 7} ${by + 1} ${hx - len - 4} ${by - face * 0.8} L${hx - 4} ${by - face * 0.45} L${hx - 2.6} ${hy - 6}`, 1.8);
    const lines = Math.max(2, Math.round(face / 4));
    for (let i = 1; i <= lines; i++) { const t = i / (lines + 1); p(`M${hx - 6} ${by - face * 0.42 * t - 1} L${hx - len - 2} ${by + 1 - face * 0.74 * t}`, 0.8); }
    for (let i = 0; i < 4; i++) p(`M${hx - 1.8 + i * 0.3} ${hy - 4 + i * 3} L${hx + 2.4 - i * 0.2} ${hy - 5 + i * 3}`, 0.9);
  }
  return `<svg class="club ${cls}" viewBox="0 0 120 200" fill="none" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P.join("")}</svg>`;
}

// ---------- imágenes del antes y el después (IndexedDB, solo en este móvil) ----------
let dbp = null;
function db() {
  return (dbp ||= new Promise((ok, no) => { const r = indexedDB.open("baffy-media", 1); r.onupgradeneeded = () => r.result.createObjectStore("img"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
}
async function mediaGet(key) { try { const d = await db(); return await new Promise((ok) => { const r = d.transaction("img").objectStore("img").get(key); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); }); } catch { return null; } }
async function mediaPut(key, val) { try { const d = await db(); await new Promise((ok) => { const t = d.transaction("img", "readwrite"); t.objectStore("img").put(val, key); t.oncomplete = ok; t.onerror = ok; }); } catch {} }
// Problemas que se están trabajando y se ven desde esta vista: de esos se guarda también la imagen cuando salen bien.
export function watching(view) {
  return compute().faults.filter((f) => f.state !== "superado" && f.k !== "tempo" && (VIEW[f.k] === "any" || VIEW[f.k] === view)).map((f) => f.k);
}
async function keepMedia(s, entry) {
  const f = sessionFaults(entry);
  for (const k of Object.keys(s.before || {})) if (f[k] && f[k].fault && !(await mediaGet(k + ":antes"))) await mediaPut(k + ":antes", { src: s.before[k], date: entry.date });
  for (const k of Object.keys(s.after || {})) if (f[k] && f[k].checked && !f[k].fault) await mediaPut(k + ":despues", { src: s.after[k], date: entry.date });
}

// ---------- registrar una sesión (lo llama app.js desde el resumen) ----------
export function record(s) {
  if (!s || !s.id || !s.n) { const el = $("sum-progress"); if (el) el.hidden = true; return null; }
  const log = read("baffy.log", []);
  const i = log.findIndex((x) => x.id === s.id);
  const prevPts = compute(log.filter((x) => x.id !== s.id)).points;
  const entry = { id: s.id, date: i >= 0 ? log[i].date : s.id, n: s.n, counts: s.counts || {}, tempo: !!s.tempo, front: s.front || 0, side: s.side || 0, ball: s.ball || null };
  if (i >= 0) log[i] = entry; else log.push(entry);
  write("baffy.log", log);
  const p = snapshot(compute(log));
  const saved = keepMedia(s, entry);
  renderSummaryCard(p, p.points - prevPts);
  // Si en esta sesión se ha superado algo, se ofrece su antes y después.
  const done = p.faults.find((f) => f.state === "superado" && f.done === entry.date);
  if (done) saved.then(() => offerBeforeAfter(done.k, $("sum-progress")));
  const shown = read("baffy.clubs", 0);
  if (p.clubs > shown) { write("baffy.clubs", p.clubs); ceremony(CLUBS[p.clubs - 1], p.clubs); }
  sync();
  return p;
}

// ---------- pantallas ----------
const fecha = (t) => new Date(t).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });
const mes = (t) => new Date(t).toLocaleDateString("es-ES", { month: "long", year: "numeric" });
const STATE = { visto: "Visto", trabajando: "Trabajándolo", mejorando: "Mejorando", superado: "Superado. Lo sigo vigilando", vuelto: "Ha vuelto" };
let backTo = "s-intro";
function show(id) { document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === id)); window.scrollTo(0, 0); }

document.body.insertAdjacentHTML("beforeend", `
<section id="s-profile" class="screen profile"><div id="pf-body"></div>
  <div class="btn-row sticky"><button class="btn" id="pf-share">Compartir mi ficha</button><button class="btn ghost" id="pf-back">Volver</button></div>
</section>
<section id="s-profile-edit" class="screen">
  <div class="sum-head"><p class="over">Tu ficha de socio</p><h1>Tus datos</h1></div>
  <div class="pf-form">
    <label>Nombre<input id="pf-name" autocomplete="given-name"></label>
    <label>Apellidos<input id="pf-surname" autocomplete="family-name"></label>
    <label>Correo<input id="pf-email" type="email" inputmode="email" autocomplete="email" autocapitalize="none"></label>
    <label>Teléfono<input id="pf-phone" type="tel" inputmode="tel" autocomplete="tel"></label>
    <p class="pf-sep">Tu golf. Todo esto es opcional y puedes rellenarlo cuando quieras.</p>
    <label>Tu club<input id="pf-club"></label>
    <label>Hándicap de tu licencia<input id="pf-hcp" inputmode="decimal" placeholder="Por ejemplo, 36"><small>Si no lo sabes, <button type="button" class="link-btn inline" id="pf-findhcp">te busco en la federación</button> con tu nombre.</small></label>
    <label>Si tienes profesor, ¿qué hándicap dice que juegas?<input id="pf-coach" inputmode="decimal" placeholder="Por ejemplo, 28"></label>
    <label>Día de clase<select id="pf-day"><option value="">No tengo clase fija</option><option value="1">Lunes</option><option value="2">Martes</option><option value="3">Miércoles</option><option value="4">Jueves</option><option value="5">Viernes</option><option value="6">Sábado</option><option value="0">Domingo</option></select></label>
    <p class="note" id="pf-msg"></p>
  </div>
  <div class="btn-row sticky"><button class="btn" id="pf-save">Guardar</button><button class="btn ghost" id="pf-cancel">Ahora no</button></div>
</section>
<section id="s-hcp" class="screen join hcp">
  <button class="back" id="hc-back" aria-label="Volver"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>
  <p class="wordmark">Baffy</p>
  <h1>Tu hándicap</h1>
  <p class="sub">Te busco en la federación por tu nombre. Tú solo me dices quién eres.</p>
  <form class="field code" id="hc-form"><input id="hc-q" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Nombre y apellidos"><button id="hc-go">Buscar</button></form>
  <p class="help" id="hc-help"></p>
  <div class="hc-list" id="hc-list"></div>
  <div class="hc-foot"><button class="link-btn" id="hc-manual">Prefiero escribirlo yo</button><button class="link-btn" id="hc-skip">Ahora no</button></div>
</section>
<div id="pf-ceremony" class="ceremony" hidden></div>`);

// La puerta: decidido por Vicente el 7-dic, sin invitación no se pasa de la portada.
// Es una puerta de cortesía (vive en la app, no protege datos): los datos de socios están en el servidor.
// Dos pasos, con estructura tomada de Mobbin: el código solo (Aave, "Invite Code") y después cuatro datos (OpenTable, "Welcome to OpenTable").
function gate() {
  const s = $("s-intro"), body = s && s.querySelector(".intro-body");
  if (!body || member()) return;
  s.classList.add("locked");
  body.insertAdjacentHTML("beforeend", `<div class="gate"><p class="lead">Se entra por invitación de un socio.</p><button class="btn light" id="gate-open">Tengo una invitación</button><p class="gate-foot">¿No tienes? Pídesela a un socio de Baffy.</p></div>`);
  document.body.insertAdjacentHTML("beforeend", `
<section id="s-join-code" class="screen join">
  <button class="back" id="jc-back" aria-label="Volver"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>
  <p class="wordmark">Baffy</p>
  <h1>Tu invitación</h1>
  <p class="sub">Escribe el código que te ha enviado un socio.</p>
  <div class="field code"><input id="jc-code" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="6" placeholder="Código"><button id="jc-paste">Pegar</button></div>
  <p class="help" id="jc-help"></p>
  <button class="btn" id="jc-go" disabled>Continuar</button>
</section>
<section id="s-join-data" class="screen join">
  <button class="back" id="jd-back" aria-label="Volver"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>
  <p class="wordmark">Baffy</p>
  <h1>Crea tu ficha</h1>
  <p class="sub" id="jd-sub">Cuatro datos y estás dentro.</p>
  <div class="fields">
    <input id="jd-name" autocomplete="given-name" placeholder="Nombre">
    <input id="jd-surname" autocomplete="family-name" placeholder="Apellidos">
    <input id="jd-email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" placeholder="Correo">
    <div class="tel"><span>+34</span><input id="jd-phone" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="Teléfono"></div>
  </div>
  <p class="help err" id="jd-msg"></p>
  <button class="btn" id="jd-go">Continuar</button>
  <p class="legal">Baffy guarda estos datos solo para tu ficha de socio y para avisarte de lo tuyo. Puedes pedir que se borren cuando quieras.</p>
</section>`);
  const code = $("jc-code"), go = $("jc-go");
  const clean = () => { code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6); go.disabled = code.value.length < 6; $("jc-help").classList.remove("err"); $("jc-help").textContent = ""; };
  code.value = localStorage.getItem("baffy.inv") || ""; clean(); code.oninput = clean;
  $("gate-open").onclick = () => { show("s-join-code"); if (!code.value) code.focus(); };
  $("jc-back").onclick = () => show("s-intro");
  $("jd-back").onclick = () => show("s-join-code");
  $("jc-paste").onclick = async () => { try { code.value = await navigator.clipboard.readText(); clean(); } catch { code.focus(); } };
  const fail = (el, e) => { el.classList.add("err"); el.textContent = e.message === "INV_USED" ? "Esa invitación ya la ha usado otra persona. Pide otra a quien te invitó." : e.message === "INV_NOT_FOUND" ? "No encuentro esa invitación. Revisa el código." : "No he podido conectar. Comprueba que tienes internet y prueba otra vez."; };
  go.onclick = async () => {
    go.disabled = true;
    try {
      const c = await api({ action: "check", code: code.value });
      $("jd-sub").textContent = c.by ? `Te invita el socio n.º ${String(c.by).padStart(4, "0")}. Cuatro datos y estás dentro.` : "Cuatro datos y estás dentro.";
      show("s-join-data"); $("jd-name").focus();
    } catch (e) { fail($("jc-help"), e); }
    go.disabled = code.value.length < 6;
  };
  document.querySelectorAll("#s-join-data input").forEach((i) => i.addEventListener("input", () => ($("jd-msg").textContent = "")));
  $("jd-go").onclick = async () => {
    const v = (id) => $(id).value.trim(), msg = $("jd-msg"), b = $("jd-go");
    const d = { name: v("jd-name"), surname: v("jd-surname"), email: v("jd-email").toLowerCase(), phone: v("jd-phone").replace(/[^0-9+]/g, "") };
    msg.classList.add("err");
    if (!d.name || !d.surname) { msg.textContent = "Escribe tu nombre y tus apellidos."; return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) { msg.textContent = "Revisa el correo."; return; }
    if (d.phone.replace(/\D/g, "").length < 9) { msg.textContent = "Revisa el teléfono."; return; }
    if (!d.phone.startsWith("+")) d.phone = "+34" + d.phone;
    b.disabled = true; msg.textContent = "";
    try {
      const pr = { ...read("baffy.profile", {}), ...d, since: read("baffy.profile", {}).since || Date.now() };
      const c = await api({ action: "join", code: code.value, profile: pr });
      write("baffy.profile", pr); write("baffy.member", c); localStorage.removeItem("baffy.inv");
      body.querySelector(".gate").remove(); s.classList.remove("locked");
      show("s-intro"); welcome(c);
    } catch (e) { fail(msg, e); }
    b.disabled = false;
  };
}
function welcome(c) {
  const el = $("pf-ceremony");
  el.innerHTML = `<div class="cer-in"><p class="over">Bienvenido a Baffy</p><h1>${socio(c)}</h1><p class="lead">Ese número ya es tuyo y no cambia. Tienes diez invitaciones para repartir: están en tu perfil.</p><button class="btn" id="cer-ok">Empezar</button></div>`;
  el.hidden = false; el.querySelectorAll(".cer-in > *").forEach((n, i) => (n.style.animationDelay = `${0.1 + i * 0.5}s`));
  $("cer-ok").onclick = () => { el.hidden = true; el.innerHTML = ""; findHcp("s-intro", true); };
}
const fullName = (pr) => [pr && pr.name, pr && pr.surname].filter(Boolean).join(" ");

// Entradas al perfil: en la bienvenida y en el resumen de la sesión.
const intro = document.querySelector("#s-intro .intro-body");
if (intro) { intro.insertAdjacentHTML("beforeend", `<button class="link-btn" id="b-profile">Mi perfil</button>`); $("b-profile").onclick = () => open("s-intro"); }
gate();
const stats = $("sum-stats");
if (stats) stats.insertAdjacentHTML("beforebegin", `<div class="sum-card pf-sum" id="sum-progress" hidden></div>`);

function renderSummaryCard(p, gained) {
  const el = $("sum-progress"); if (!el) return;
  const has = !!read("baffy.profile", null);
  el.hidden = false;
  el.innerHTML = `<p class="sum-label">Tu progreso</p>
    <div class="pf-sumrow"><div><b>+${gained}</b><span>puntos hoy</span></div><div><b>${p.clubs} de 14</b><span>palos en tu bolsa</span></div><div><b>${p.streak || 1}</b><span>${(p.streak || 1) === 1 ? "semana" : "semanas seguidas"}</span></div></div>
    <p class="sum-note">${p.next ? nextText(p) : "Tienes la bolsa completa."}</p>
    <button class="btn small" id="b-sum-profile">${has ? "Ver mi perfil" : "Crear mi ficha de socio"}</button>`;
  $("b-sum-profile").onclick = () => (has ? open("s-summary") : edit("s-summary"));
}
function nextText(p) {
  const c = p.next, left = c.at - p.points, need = (c.need || 0) - p.faults.filter((x) => x.done).length;
  if (left > 0) return `Te faltan ${left} puntos para el ${c.name.toLowerCase()}.`;
  return `Para el ${c.name.toLowerCase()} te falta superar ${need === 1 ? "un problema" : need + " problemas"}.`;
}

export function open(from) {
  if (from) backTo = from;
  const pr = read("baffy.profile", null), p = snapshot(compute());
  if (!pr && !p.sessions) return edit(backTo);
  const name = fullName(pr) || "Tu nombre", hcp = pr ? num(pr.hcp) : null, mb = member();
  const two = hcp !== null && p.swingHcp !== null;
  $("pf-body").innerHTML = `
  <div class="ficha">
    <div class="ficha-top"><span>Baffy</span><span>${mb ? socio(mb) : "Ficha de socio"}</span></div>
    <h1>${esc(name)}</h1>
    ${pr && pr.club ? `<p class="ficha-club">${esc(pr.club)}</p>` : ""}
    <div class="ficha-hcp">
      <div><small>Tu licencia dice</small><b>${hcp !== null ? fmtH(hcp) : "—"}</b></div>
      <div class="now"><small>Tu swing juega como un</small><b>${p.swingHcp !== null ? p.swingHcp : "—"}</b></div>
    </div>
    <p class="ficha-line">${two && hcp - p.swingHcp >= 1 ? `Tienes ${Math.round(hcp - p.swingHcp)} golpes esperándote en el campo.` : hcp === null ? `<button class="link-btn inline" id="pf-addhcp">Añade el hándicap de tu licencia</button> para ver tus dos números.` : "Baffy todavía te está conociendo. El segundo número aparece cuando superes tu primer problema."}</p>
    ${p.idle ? `<p class="ficha-warn">Llevas ${p.idleWeeks} semanas sin practicar y tu swing empieza a notarlo.</p>` : p.idleWeeks === 3 && p.swingHcp !== null ? `<p class="ficha-warn">Llevas tres semanas sin practicar. Tu ${p.swingHcp} empieza a peligrar.</p>` : ""}
    <div class="ficha-foot"><span>Con Baffy desde ${mes(p.since)}</span><button class="link-btn" id="pf-edit">Editar</button></div>
  </div>

  <div class="pf-three"><div><b>${p.sessions}</b><span>${p.sessions === 1 ? "sesión" : "sesiones"}</span></div><div><b>${p.found}</b><span>${p.found === 1 ? "problema localizado" : "problemas localizados"}</span></div><div><b>${p.overcome}</b><span>${p.overcome === 1 ? "superado" : "superados"}</span></div></div>

  <p class="sum-section">Tu bolsa · ${p.clubs} de 14</p>
  <div class="bag">${CLUBS.map((c, i) => `<button class="bag-slot${i < p.clubs ? " got" : ""}" data-club="${i}" aria-label="${c.name}${i < p.clubs ? "" : ", por ganar"}">${clubSvg(c)}<span>${i < p.clubs ? c.name : i === p.clubs ? c.name : ""}</span></button>`).join("")}</div>
  <div class="sum-card"><div class="pf-bar"><i style="width:${p.next ? Math.min(100, Math.round(((p.points - (p.clubs ? CLUBS[p.clubs - 1].at : 0)) / (p.next.at - (p.clubs ? CLUBS[p.clubs - 1].at : 0))) * 100)) : 100}%"></i></div>
    <p class="sum-note"><b>${p.points} puntos.</b> ${p.next ? nextText(p) : "Tienes la bolsa completa."}</p>
    <p class="sum-note">Los puntos se ganan practicando y, sobre todo, mejorando. Nunca se pierden.</p></div>

  <p class="sum-section">Tus problemas</p>
  ${p.faults.length ? `<div class="pf-list">${p.faults.map((f) => `<div class="pf-row ${f.state}" data-fault="${f.k}"><i></i><span><b>${esc(faultName(f.k))}</b><span>${STATE[f.state]}${f.done && f.state === "superado" ? " · " + fecha(f.done) : ""}</span></span></div>`).join("")}</div>` : `<p class="sum-note pad">${p.sessions ? "Todavía no he visto nada que se repita. Con cinco swings o más en una sesión te lo digo." : "Graba tu primera sesión y aquí aparecerá lo que vea."}</p>`}

  ${mb ? `<p class="sum-section">Tus invitaciones · ${mb.invitations.filter((i) => !i.used).length} por repartir</p>
  <div class="inv-grid">${mb.invitations.map((i) => `<button class="inv${i.used ? " used" : ""}" data-inv="${i.code}" ${i.used ? "disabled" : ""}><b>${i.code}</b><span>${i.used ? "Usada" : "Enviar"}</span></button>`).join("")}</div>
  <p class="sum-note pad">Cada invitación sirve para una persona. Quien entra con la tuya aparece como invitado por el socio n.º ${String(mb.number).padStart(4, "0")}.</p>`
  : ""}

  <p class="sum-section">Tus hitos</p>
  ${p.hitos.length ? `<div class="pf-list">${p.hitos.map((h) => `<div class="pf-row hito"><span><b>${esc(h.text)}</b><span>${fecha(h.date)}</span></span></div>`).join("")}</div>` : `<p class="sum-note pad">Aquí se quedan, con su fecha, los días que recordarás.</p>`}
  `;
  $("pf-edit").onclick = () => edit("s-profile");
  if ($("pf-addhcp")) $("pf-addhcp").onclick = () => findHcp("s-profile");
  refreshHcp();
  document.querySelectorAll("#pf-body .inv:not(.used)").forEach((b) => (b.onclick = () => invite(b.dataset.inv, mb)));
  // Trae del servidor qué invitaciones se han usado ya; si cambia algo, se vuelve a pintar.
  if (mb && !open.fresh) sync("me").then((n) => { if (n && JSON.stringify(n.invitations) !== JSON.stringify(mb.invitations) && $("s-profile").classList.contains("active")) { open.fresh = true; open(); open.fresh = false; } });
  p.faults.filter((f) => f.state === "superado").forEach((f) => offerBeforeAfter(f.k, document.querySelector(`#pf-body .pf-row[data-fault="${f.k}"]`), true));
  document.querySelectorAll("#pf-body .bag-slot.got").forEach((b) => (b.onclick = () => ceremony(CLUBS[+b.dataset.club], +b.dataset.club + 1, true)));
  show("s-profile");
}
// ---------- hándicap de la licencia (consulta pública de la federación) ----------
// El móvil del jugador pregunta a la misma consulta pública que usa la página de la federación
// (rfegolf.es/consulta-handicap), con su nombre. No pasa por el servidor de Baffy y solo se guarda lo del propio jugador.
// SIN PROBAR contra la federación de verdad: si no deja (red, permisos), se escribe a mano.
const RFEG = "https://rfegolf.es/wp-json/handicap-search/v1/search";
const RFEG_PAGE = "https://rfegolf.es/consulta-handicap";
const LEVEL = { P: "Profesional", S: "Sénior", M: "Mayor", J: "Júnior", C: "Cadete", I: "Infantil", A: "Alevín", B: "Benjamín" };
const hcpOf = (d) => { const v = parseFloat(d.handicap); return Number.isFinite(v) && v <= 54 ? v : null; };
async function rfeg(q, size = 10) {
  const r = await fetch(`${RFEG}?q=${encodeURIComponent(q)}&size=${size}`, { headers: { Accept: "application/json" } });
  if (r.status === 429) throw new Error("BUSY");
  if (!r.ok) throw new Error("RFEG");
  const j = await r.json(), hits = Array.isArray(j?.data?.hits) ? j.data.hits : [];
  return { found: Number(j?.data?.found) || hits.length, list: hits.map((h) => h.document || h).filter((d) => d.full_name && d.guid_licence) };
}
function takeHcp(d) {
  const pr = read("baffy.profile", {}), h = hcpOf(d);
  write("baffy.profile", { ...pr, licence: String(d.guid_licence), hcp: h ?? pr.hcp ?? null, club: d.club_title || pr.club || "", hcpDate: d.date_hdc_updated_at || null, hcpChecked: Date.now(), since: pr.since || Date.now() });
  sync();
}
function findHcp(from, auto) {
  const pr = read("baffy.profile", {}), q = $("hc-q"), help = $("hc-help"), list = $("hc-list");
  const leave = () => (from === "s-profile" ? open() : show(from));
  q.value = fullName(pr); help.textContent = ""; help.className = "help"; list.innerHTML = "";
  $("hc-back").onclick = leave; $("hc-skip").onclick = leave;
  $("hc-manual").onclick = () => { edit(from); $("pf-hcp").scrollIntoView({ block: "center" }); $("pf-hcp").focus(); };
  let turn = 0;
  const run = async () => {
    const term = q.value.trim().replace(/\s+/g, " "), mine = ++turn;
    list.innerHTML = "";
    if (term.length < 5) { help.textContent = "Escribe tu nombre y tus apellidos."; return; }
    help.className = "help"; help.textContent = "Buscando en la federación…";
    try {
      const { found, list: docs } = await rfeg(term);
      if (mine !== turn) return;
      if (!docs.length) { help.textContent = "No te encuentro con ese nombre. Prueba con tus dos apellidos, o como aparece en tu licencia."; return; }
      help.textContent = docs.length === 1 ? "¿Eres tú?" : found > docs.length ? `Hay ${found} personas con ese nombre. Añade tu segundo apellido para afinar, o tócate si ya te ves.` : "¿Cuál eres tú?";
      list.innerHTML = docs.map((d, i) => { const h = hcpOf(d); return `<button class="hc-item" data-i="${i}"><span><b>${esc(d.full_name)}</b><span>${esc(d.guid_licence)}${d.federation_title ? " · " + esc(d.federation_title) : ""}</span>${d.club_title ? `<span>${esc(d.club_title)}</span>` : ""}<span>${[LEVEL[d.level_code], d.date_hdc_updated_at && !isNaN(new Date(d.date_hdc_updated_at)) ? "al día el " + new Date(d.date_hdc_updated_at).toLocaleDateString("es-ES") : ""].filter(Boolean).join(" · ")}</span></span><i>${h !== null ? fmtH(h) : "—"}</i><em>Soy yo</em></button>`; }).join("");
      list.querySelectorAll(".hc-item").forEach((b) => (b.onclick = () => { takeHcp(docs[+b.dataset.i]); open(from === "s-profile" ? undefined : from); }));
    } catch (e) {
      if (mine !== turn) return;
      help.className = "help err";
      help.innerHTML = e.message === "BUSY" ? "La federación pide un respiro. Espera unos segundos y vuelve a buscar." : `Ahora no llego a la federación. Puedes <a href="${RFEG_PAGE}" target="_blank" rel="noopener">mirarlo en su página</a> y escribirlo tú.`;
    }
  };
  $("hc-form").onsubmit = (e) => { e.preventDefault(); q.blur(); run(); };
  show("s-hcp");
  if (auto && q.value.trim().length >= 5) run();
}
// Una vez a la semana, al abrir el perfil, se vuelve a mirar el hándicap de la licencia guardada. Si ha cambiado, se actualiza.
async function refreshHcp() {
  const pr = read("baffy.profile", {});
  if (!pr.licence || refreshHcp.busy || Date.now() - (pr.hcpChecked || 0) < 7 * 864e5) return;
  refreshHcp.busy = true;
  try {
    const d = (await rfeg(pr.licence, 5)).list.find((x) => String(x.guid_licence) === String(pr.licence));
    const now = read("baffy.profile", {});
    if (d) { const h = hcpOf(d), changed = h !== null && h !== num(now.hcp);
      write("baffy.profile", { ...now, hcp: h ?? now.hcp, hcpDate: d.date_hdc_updated_at || now.hcpDate || null, hcpChecked: Date.now() });
      if (changed) { sync(); if ($("s-profile").classList.contains("active")) open(); } }
    else write("baffy.profile", { ...now, hcpChecked: Date.now() });
  } catch {}
  refreshHcp.busy = false;
}
const fmtH = (h) => (Number.isInteger(h) ? String(h) : h.toFixed(1).replace(".", ","));

function edit(from) {
  const pr = read("baffy.profile", {});
  for (const [id, k] of [["pf-name", "name"], ["pf-surname", "surname"], ["pf-email", "email"], ["pf-phone", "phone"], ["pf-club", "club"], ["pf-hcp", "hcp"], ["pf-coach", "coachHcp"], ["pf-day", "classDay"]]) $(id).value = pr[k] ?? "";
  $("pf-msg").textContent = "";
  $("pf-findhcp").onclick = () => findHcp(from === "s-profile" ? "s-profile" : from);
  $("pf-cancel").onclick = () => (from === "s-profile" ? open() : show(from));
  $("pf-save").onclick = () => {
    const h = num($("pf-hcp").value), c = num($("pf-coach").value), v = (id) => $(id).value.trim();
    write("baffy.profile", { ...pr, name: v("pf-name"), surname: v("pf-surname"), email: v("pf-email").toLowerCase(), phone: v("pf-phone"), club: v("pf-club"),
      hcp: h === null ? null : Math.min(54, Math.max(-5, h)), coachHcp: c === null ? null : Math.min(54, Math.max(-5, c)),
      classDay: $("pf-day").value === "" ? null : +$("pf-day").value, since: pr.since || (read("baffy.log", [])[0] || {}).date || Date.now() });
    if (from !== "s-profile") backTo = from;
    sync(); open();
  };
  show("s-profile-edit");
}
$("pf-back").onclick = () => show(backTo);
async function invite(code, mb) {
  const url = `${location.origin}${location.pathname}?inv=${code}`;
  const text = `Te invito a Baffy, mi profesor de golf para los días que practico solo. Se entra con invitación de un socio. Soy el n.º ${String(mb.number).padStart(4, "0")} y esta es una de mis diez: ${code}`;
  try {
    if (navigator.share) await navigator.share({ text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); const b = document.querySelector(`.inv[data-inv="${code}"] span`); if (b) b.textContent = "Copiada"; }
  } catch {}
}

// ---------- la ceremonia del palo ----------
export function ceremony(c, n, again) {
  const el = $("pf-ceremony");
  el.innerHTML = `<div class="cer-in"><p class="over">${again ? `Palo ${n} de 14` : `Palo nuevo · ${n} de 14`}</p>${clubSvg(c, { cls: "big", draw: true })}<h1>${c.name}</h1><p class="lead">${c.story}</p><button class="btn" id="cer-ok">${again ? "Cerrar" : "A la bolsa"}</button></div>`;
  el.hidden = false;
  el.querySelectorAll("svg path").forEach((p, i, all) => { p.style.animationDelay = `${(i / all.length) * 2.2}s`; });
  $("cer-ok").onclick = () => { el.hidden = true; el.innerHTML = ""; };
}

// ---------- el antes y el después ----------
const PAST = { up: "Subía la cabeza.", down: "Bajaba la cabeza.", tall: "Me colocaba muy de pie.", crouch: "Me colocaba muy agachado.", sway: "Me iba hacia atrás al subir.",
               close: "Me acercaba a la bola.", hang: "Me quedaba atrás.", turn: "Giraba poco los hombros." };
async function offerBeforeAfter(k, host, inRow) {
  if (!host || !PAST[k]) return;
  const a = await mediaGet(k + ":antes"), d = await mediaGet(k + ":despues");
  if (!a || !d || host.querySelector(".ba-btn")) return;
  const b = document.createElement("button");
  b.className = inRow ? "ba-btn link-btn" : "ba-btn btn small ghost"; b.textContent = inRow ? "Antes y después" : `Has superado un problema. Ver tu antes y después`;
  b.onclick = () => openBeforeAfter(k, a, d);
  host.appendChild(b);
}
const loadImg = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
const dia = (t) => new Date(t).toLocaleDateString("es-ES", { day: "numeric", month: "long" });
// Dibuja un momento del vídeo (t de 0 a 1): primero el antes, luego el después, y al final los dos juntos con la frase.
function paintBA(x, W, H, k, A, D, a, d, t) {
  const INK = "#1C1F1A", GR = "#1F4D36", MUT = "#5A5D54";
  const serif = (px, w = 400) => `${w} ${px}px Newsreader, Georgia, serif`, sans = (px, w = 600) => `${w} ${px}px -apple-system, "Helvetica Neue", Arial, sans-serif`;
  x.fillStyle = "#F6F3EC"; x.fillRect(0, 0, W, H);
  const cover = (img, X, Y, w, h) => { if (!img) return; const r = Math.max(w / img.width, h / img.height), sw = w / r, sh = h / r; x.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, X, Y, w, h); };
  const label = (txt, X, Y, col) => { x.font = sans(26); const w = x.measureText(txt).width + 36; x.fillStyle = "#FFFDF8"; x.beginPath(); x.roundRect(X, Y, w, 50, 25); x.fill(); x.fillStyle = col; x.fillText(txt, X + 18, Y + 34); };
  x.textBaseline = "alphabetic"; x.fillStyle = INK; x.font = serif(46, 500); x.fillText("Baffy", 64, 100);
  if (t < 0.6) {
    const first = t < 0.3, img = first ? A : D, PW = W - 128, PH = H - 330;
    cover(img, 64, 140, PW, PH);
    label(first ? `ANTES · ${dia(a.date)}` : `HOY · ${dia(d.date)}`, 88, 164, first ? INK : GR);
    x.font = serif(64); x.fillStyle = first ? INK : GR; x.fillText(first ? PAST[k] : "Ya no.", 64, H - 96);
  } else {
    const PW = (W - 128 - 16) / 2, PH = PW * 1.5;
    cover(A, 64, 140, PW, PH); cover(D, 64 + PW + 16, 140, PW, PH);
    label(`ANTES · ${dia(a.date)}`, 80, 156, INK); label(`HOY · ${dia(d.date)}`, 80 + PW + 16, 156, GR);
    x.font = serif(84); x.fillStyle = INK; x.fillText(PAST[k], 64, 140 + PH + 130);
    x.fillStyle = GR; x.fillText("Ya no.", 64, 140 + PH + 230);
    const pr = read("baffy.profile", {}); x.font = sans(26, 500); x.fillStyle = MUT; x.fillText([fullName(pr), pr.club].filter(Boolean).join(" · "), 64, H - 70);
  }
}
async function openBeforeAfter(k, a, d) {
  const el = $("pf-ceremony"), W = 1080, H = 1350;
  el.innerHTML = `<div class="cer-in ba"><canvas id="ba-canvas" width="${W}" height="${H}"></canvas><div class="btn-row"><button class="btn" id="ba-share">Compartir vídeo</button><button class="btn ghost" id="ba-close">Cerrar</button></div><p class="sum-note" id="ba-note"></p></div>`;
  el.hidden = false;
  try { await document.fonts.load("400 84px Newsreader"); await document.fonts.load("500 46px Newsreader"); } catch {}
  const c = $("ba-canvas"), x = c.getContext("2d"), A = await loadImg(a.src), D = await loadImg(d.src);
  let alive = true, start = performance.now();
  const DUR = 6000;
  const tick = (now) => { if (!alive) return; paintBA(x, W, H, k, A, D, a, d, ((now - start) % DUR) / DUR); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  $("ba-close").onclick = () => { alive = false; el.hidden = true; el.innerHTML = ""; };
  $("ba-share").onclick = async () => {
    const b = $("ba-share"); b.disabled = true; b.textContent = "Preparando";
    let file = null;
    try {
      // Graba el lienzo durante una vuelta entera. Si el móvil no sabe grabar, se comparte la imagen final.
      const type = ["video/mp4", "video/webm;codecs=vp9", "video/webm"].find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
      if (type && c.captureStream) {
        const rec = new MediaRecorder(c.captureStream(30), { mimeType: type, videoBitsPerSecond: 4e6 }), parts = [];
        rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
        const stopped = new Promise((ok) => (rec.onstop = ok));
        start = performance.now(); rec.start(); await new Promise((r) => setTimeout(r, DUR - 80)); rec.stop(); await stopped;
        if (parts.length) file = new File(parts, "antes-y-despues-baffy." + (type.includes("mp4") ? "mp4" : "webm"), { type: type.split(";")[0] });
      }
    } catch {}
    if (!file) { paintBA(x, W, H, k, A, D, a, d, 0.9); const blob = await new Promise((r) => c.toBlob(r, "image/png")); file = new File([blob], "antes-y-despues-baffy.png", { type: "image/png" }); }
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] });
      else { const l = document.createElement("a"); l.href = URL.createObjectURL(file); l.download = file.name; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 4000); }
    } catch {}
    if ($("ba-share")) { b.disabled = false; b.textContent = "Compartir vídeo"; }
  };
}

// ---------- la ficha para compartir ----------
async function svgImage(svg, w, h) {
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.replace("<svg ", `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" `));
  await img.decode().catch(() => {});
  return img;
}
export async function shareCard() {
  const pr = read("baffy.profile", {}), p = compute(), hcp = num(pr.hcp);
  const W = 1080, H = 1350, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d"), INK = "#1C1F1A", GR = "#1F4D36", MUT = "#5A5D54";
  try { await document.fonts.load('400 96px Newsreader'); await document.fonts.load('500 40px Newsreader'); } catch {}
  const serif = (px, w = 400) => `${w} ${px}px Newsreader, Georgia, serif`, sans = (px, w = 500) => `${w} ${px}px -apple-system, "Helvetica Neue", Arial, sans-serif`;
  x.fillStyle = "#F6F3EC"; x.fillRect(0, 0, W, H);
  x.strokeStyle = INK; x.lineWidth = 3; x.strokeRect(48, 48, W - 96, H - 96); x.lineWidth = 1; x.strokeRect(62, 62, W - 124, H - 124);
  x.fillStyle = INK; x.textBaseline = "alphabetic";
  x.font = serif(54, 500); x.fillText("Baffy", 112, 168);
  x.font = sans(24, 600); x.fillStyle = MUT; x.textAlign = "right"; x.fillText((socio(member()) || "Ficha de socio").toUpperCase(), W - 112, 162); x.textAlign = "left";
  x.strokeStyle = "#CFC7B4"; x.beginPath(); x.moveTo(112, 204); x.lineTo(W - 112, 204); x.stroke();
  // la frase
  const two = hcp !== null && p.swingHcp !== null && hcp - p.swingHcp >= 1;
  const lines = two ? [["Mi licencia", INK], [`dice ${fmtH(hcp)}.`, INK], ["Mi swing", GR], [`dice ${p.swingHcp}.`, GR]]
    : [[`${p.sessions} ${p.sessions === 1 ? "sesión" : "sesiones"}.`, INK], [`${p.found} ${p.found === 1 ? "problema" : "problemas"}`, INK], [p.found === 1 ? "localizado." : "localizados.", INK], [`${p.overcome} ${p.overcome === 1 ? "superado." : "superados."}`, GR]];
  x.font = serif(132); let y = 400;
  for (const [t, col] of lines) { x.fillStyle = col; x.fillText(t, 108, y); y += 142; }
  // nombre y club
  x.fillStyle = INK; x.font = serif(52, 500); x.fillText(fullName(pr) || "Socio de Baffy", 112, 986);
  x.fillStyle = MUT; x.font = sans(28); x.fillText(pr.club || `Con Baffy desde ${mes(p.since)}`, 112, 1036);
  // la bolsa
  const cw = 58, gap = (W - 224 - cw * 14) / 13;
  for (let i = 0; i < 14; i++) {
    const img = await svgImage(clubSvg(CLUBS[i], { ink: i < p.clubs ? INK : "#CFC7B4" }), 120, 200);
    try { x.drawImage(img, 112 + i * (cw + gap), 1090, cw, cw * (200 / 120)); } catch {}
  }
  x.fillStyle = MUT; x.font = sans(26, 600); x.fillText(`${p.clubs} DE 14 PALOS EN LA BOLSA`, 112, 1242);
  x.textAlign = "right"; x.fillText(`${p.points} PUNTOS`, W - 112, 1242); x.textAlign = "left";
  return c;
}
$("pf-share").onclick = async () => {
  const b = $("pf-share"); b.disabled = true;
  try {
    const c = await shareCard();
    const blob = await new Promise((r) => c.toBlob(r, "image/png"));
    const file = new File([blob], "mi-ficha-baffy.png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] });
    else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  } catch {}
  b.disabled = false;
};

window.BaffyProfile = { record, open, compute, ceremony, shareCard, watching, openBeforeAfter, mediaPut, CLUBS, RULES };
