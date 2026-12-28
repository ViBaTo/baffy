// Baffy · perfil del jugador
// Todo vive en el móvil (localStorage). No hay servidor todavía: cuentas, número de socio,
// invitaciones y búsqueda en la federación llegarán cuando lo haya.
//
// Claves:
//   baffy.profile  { name, surname, email, phone, marketing, club, hcp, noHcp, coachHcp, classDay, since }  (al entrar solo se piden los cuatro primeros)
//   baffy.log      [{ id, date, n, counts:{fallo:n}, tempo:bool, front, side, balls:{dirección:n} }]  una entrada por sesión
//   baffy.progress resumen calculado (puntos, palos, hándicap de swing, estado de cada problema, hitos)
//   baffy.clubs    cuántos palos se han celebrado ya
//   baffy.inv      código de invitación con el que se abrió la app (?inv=CODIGO)
//   baffy.palos    [{ id, club, n, good, m }]  swings, buenos y media de metros por sesión y palo (lo escribe shots.js)
//   baffy.member   { token, number, founder, invitations:[{code, used}] }  la llave de tu ficha en el servidor
//
// Servidor (Supabase, función baffy-member): solo socios e invitaciones. El análisis sigue en el móvil.

import { palosSummary, clubName, unit, setUnit, toUnit, unitLabel } from "./shots.js?v=1";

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
  const r = await fetch(MEMBER_API, { method: "POST", headers: { "content-type": "application/json", apikey: PUBLIC_KEY, Authorization: `Bearer ${PUBLIC_KEY}` }, body: JSON.stringify({ lang: window.BaffyLang || "es", ...body }) });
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
  return (syncing ||= api({ action, token: m.token, profile: read("baffy.profile", {}), progress: read("baffy.progress", {}), log: read("baffy.log", []) })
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
const VIEW = { tall: "side", crouch: "side", close: "side", sway: "front", hang: "front", turn: "front", tempo: "front", up: "any", down: "any", wing: "front", flip: "front", reach: "side", bend: "side", balance: "side" };
const NAMES = {
  tall: "Te colocas muy de pie", crouch: "Te colocas muy agachado", up: "Subes la cabeza", down: "Bajas la cabeza", sway: "Te vas hacia atrás al subir",
  close: "Te enderezas antes de pegar", reach: "Te colocas con los brazos muy estirados", bend: "Te enderezas al subir el palo", balance: "Terminas sin equilibrio", hang: "Te quedas atrás", turn: "Giras poco los hombros", tempo: "Subes con prisa",
  wing: "Encoges el brazo de delante tras el golpe", flip: "La cabeza del palo adelanta a tus manos",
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

// Se repite: tres veces o más y al menos uno de cada cuatro swings. Casi no sale: como mucho uno de cada diez. (Las mismas cifras en app.js.)
const repeats = (count, n) => count >= 3 && count >= n / 4, rare = (count, n) => count <= n / 10;
// Hasta el 23-dic un fallo contaba solo en más de la mitad de los swings. Los puntos ganados con esa regla no se quitan.
const RULE_SINCE = Date.UTC(2026, 11, 23, 19);

function sessionFaults(s, old = false) {
  // Igual que en el resumen, con cinco swings o más. clean: tan pocas veces que cuenta para darlo por superado.
  const out = {};
  for (const k of Object.keys(VIEW)) {
    const base = VIEW[k] === "any" ? s.n : s[VIEW[k]] || 0;
    const checked = base >= RULES.minSwings;
    const count = (s.counts && s.counts[k]) || 0;
    const fault = k === "tempo" ? !!s.tempo : checked && (old ? count > base / 2 : repeats(count, base));
    out[k] = { checked: k === "tempo" ? base >= 6 : checked, fault, clean: old || k === "tempo" ? !fault : rare(count, base), rate: base ? count / base : 0 };
  }
  // Misma causa: no se cuenta dos veces. Se queda la que más sale; la otra ni suma ni se da por superada.
  if (out.up.fault && out.close.fault) { if (old) { out.close.fault = false; out.close.clean = true; } else out[out.close.rate >= out.up.rate / 2 ? "up" : "close"].checked = false; }
  return out;
}

// Pone al día el estado de cada problema con una sesión y devuelve los puntos que da.
function track(faults, s, f) {
  const won = [];
  for (const k of Object.keys(f)) {
    const x = f[k]; if (!x.checked) continue;
    const st = faults[k];
    if (x.fault) {
      if (!st) faults[k] = { k, state: "visto", first: s.date, last: s.date, times: 1, clean: 0, rate: x.rate };
      else {
        if (st.state === "superado") st.back = s.date;
        st.state = st.back ? "vuelto" : "trabajando";
        if (x.rate <= st.rate - 0.2) won.push([RULES.improve, "mejora"]);
        st.last = s.date; st.times++; st.clean = 0; st.rate = x.rate;
      }
    } else if (st && st.state !== "superado") {
      st.clean = x.clean ? st.clean + 1 : 0; st.rate = x.rate;
      if (st.clean >= 2) { st.state = "superado"; st.done = s.date; won.push([st.back ? RULES.overcome / 2 : RULES.overcome, "superado"]); }
      else { st.state = "mejorando"; won.push([RULES.improve, "mejora"]); }
    }
  }
  return won;
}

export function compute(log = read("baffy.log", []), profile = read("baffy.profile", {}), now = Date.now()) {
  const sessions = [...log].sort((a, b) => a.date - b.date);
  const faults = {}, oldFaults = {}, events = [], perSession = [];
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
    // Antes del cambio de regla los puntos salen de la regla antigua; el estado de cada problema, siempre de la nueva.
    const won = track(faults, s, sessionFaults(s));
    for (const [pts, why] of s.date < RULE_SINCE ? track(oldFaults, s, sessionFaults(s, true)) : won) add(s.date, pts, why);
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
  const entry = { id: s.id, date: i >= 0 ? log[i].date : s.id, n: s.n, counts: s.counts || {}, tempo: !!s.tempo, front: s.front || 0, side: s.side || 0, balls: s.balls || {} };
  if (i >= 0) log[i] = entry; else log.push(entry);
  write("baffy.log", log);
  const p = snapshot(compute(log));
  const saved = keepMedia(s, entry);
  if (evoKeep.n !== `${s.id}:${s.n}`) { evoKeep.n = `${s.id}:${s.n}`; evoKeep(s.id, s.pics).then(() => renderSummaryCard(p, p.points - prevPts)); }
  renderSummaryCard(p, p.points - prevPts);
  // Si en esta sesión se ha superado algo, se ofrece su antes y después.
  const done = p.faults.find((f) => f.state === "superado" && f.done === entry.date);
  if (done) saved.then(() => offerBeforeAfter(done.k, $("sum-progress")));
  const shown = read("baffy.clubs", 0);
  if (p.clubs > shown) { write("baffy.clubs", p.clubs); pendingClub = { c: CLUBS[p.clubs - 1], n: p.clubs }; }
  renderSummaryCard(p, p.points - prevPts);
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
<section id="s-profile" class="screen profile">
  <header class="pf-bar-top"><button class="pf-ico" id="pf-back" aria-label="Volver"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><span>Perfil</span><button class="pf-txt" id="pf-edit">Editar</button></header>
  <div id="pf-body"></div>
</section>
<section id="s-evo" class="screen profile evo">
  <header class="pf-bar-top"><button class="pf-ico" id="evo-back" aria-label="Volver"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><span>Tu evolución</span><i class="pf-ico"></i></header>
  <div id="evo-body"></div>
</section>
<section id="s-profile-edit" class="screen">
  <div class="sum-head"><p class="over">Tu ficha de socio</p><h1>Tus datos</h1></div>
  <div class="pf-form">
    <label>Nombre<input id="pf-name" autocomplete="given-name"></label>
    <label>Apellidos<input id="pf-surname" autocomplete="family-name"></label>
    <label>Correo<input id="pf-email" type="email" inputmode="email" autocomplete="email" autocapitalize="none"></label>
    <label>Teléfono<input id="pf-phone" type="tel" inputmode="tel" autocomplete="tel"></label>
    <label class="consent"><input type="checkbox" id="pf-news"><span>Quiero recibir por correo novedades y consejos de Baffy.</span></label>
    <p class="pf-sep">Tu golf. Todo esto es opcional y puedes rellenarlo cuando quieras.</p>
    <label>Tu club<input id="pf-club"></label>
    <label>Hándicap de tu licencia<input id="pf-hcp" inputmode="decimal" placeholder="Por ejemplo, 36"><small>Si no lo sabes, <a href="https://rfegolf.es/consulta-handicap" target="_blank" rel="noopener">míralo en la federación</a> con tu nombre.</small></label>
    <label>Si tienes profesor, ¿qué hándicap dice que juegas?<input id="pf-coach" inputmode="decimal" placeholder="Por ejemplo, 28"></label>
    <label>Día de clase<select id="pf-day"><option value="">No tengo clase fija</option><option value="1">Lunes</option><option value="2">Martes</option><option value="3">Miércoles</option><option value="4">Jueves</option><option value="5">Viernes</option><option value="6">Sábado</option><option value="0">Domingo</option></select></label>
    <p class="note" id="pf-msg"></p>
  </div>
  <div class="btn-row sticky"><button class="btn" id="pf-save">Guardar</button><button class="btn ghost" id="pf-cancel">Ahora no</button></div>
</section>
<section id="s-hcp" class="screen join hcp">
  <button class="back" id="hc-back" aria-label="Volver"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>
  <p class="wordmark">Baffy</p>
  <div id="hc-ask">
    <h1>¿Tienes hándicap?</h1>
    <p class="sub">Es el número de tu licencia de golf. Si acabas de empezar, puede que aún no lo tengas.</p>
    <div class="hc-opts"><button id="hc-yes">Sí, lo sé<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></button><button id="hc-dunno">Sí, pero no sé cuál es<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></button><button id="hc-no">Todavía no<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></button></div>
  </div>
  <div id="hc-num" hidden>
    <h1>Tu hándicap</h1>
    <p class="sub" id="hc-sub"></p>
    <a class="hc-link" id="hc-link" href="https://rfegolf.es/consulta-handicap" target="_blank" rel="noopener">Mirarlo en la federación</a>
    <form class="field code" id="hc-form"><input id="hc-q" inputmode="decimal" autocomplete="off" placeholder="Por ejemplo, 36"><button id="hc-go">Guardar</button></form>
    <p class="help" id="hc-help"></p>
    <div class="hc-foot"><span></span><button class="link-btn" id="hc-skip">Ahora no</button></div>
  </div>
</section>
<div id="pf-ceremony" class="ceremony" hidden></div>`);

// La puerta: decidido por Vicente el 7-dic, sin invitación no se pasa de la portada.
// Es una puerta de cortesía (vive en la app, no protege datos): los datos de socios están en el servidor.
// Dos pasos, con estructura tomada de Mobbin: el código solo (Aave, "Invite Code") y después cuatro datos (OpenTable, "Welcome to OpenTable").
function gate() {
  const s = $("s-intro"), body = s && s.querySelector(".intro-body");
  if (!body || member()) return;
  s.classList.add("locked");
  body.insertAdjacentHTML("beforeend", `<div class="gate"><p class="lead">Se entra por invitación de un socio.</p><button class="btn light" id="gate-open">Tengo una invitación</button><button class="link-btn gate-in" id="gate-login">Ya soy socio</button><p class="gate-foot">¿No tienes invitación? Pídesela a un socio de Baffy.</p></div>`);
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
<section id="s-login" class="screen join">
  <button class="back" id="lg-back" aria-label="Volver"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>
  <p class="wordmark">Baffy</p>
  <div id="lg-mail">
    <h1>Entra en tu ficha</h1>
    <p class="sub">Escribe el correo con el que te hiciste socio y te mando un código.</p>
    <div class="fields"><input id="lg-email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" placeholder="Correo"></div>
    <p class="help" id="lg-mhelp"></p>
    <button class="btn" id="lg-send">Enviarme el código</button>
    <button class="link-btn lg-alt" id="lg-device">Tengo un código de otro dispositivo</button>
  </div>
  <div id="lg-step" hidden>
    <h1 id="lg-title">Mira tu correo</h1>
    <p class="sub" id="lg-sub"></p>
    <div class="field code"><input id="lg-code" autocapitalize="characters" autocomplete="one-time-code" autocorrect="off" spellcheck="false" maxlength="6" placeholder="Código"><button id="lg-paste">Pegar</button></div>
    <p class="help" id="lg-help"></p>
    <button class="btn" id="lg-go" disabled>Entrar</button>
    <button class="link-btn lg-alt" id="lg-again">Enviar otro código</button>
  </div>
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
  <label class="consent"><input type="checkbox" id="jd-news"><span>Quiero recibir por correo novedades y consejos de Baffy.</span></label>
  <p class="help err" id="jd-msg"></p>
  <button class="btn" id="jd-go">Continuar</button>
  <p class="legal">Baffy guarda estos datos para tu ficha de socio y para que puedas entrar con tu correo. Puedes pedir que se borren cuando quieras.</p>
</section>`);
  const code = $("jc-code"), go = $("jc-go");
  const clean = () => { code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6); go.disabled = code.value.length < 6; $("jc-help").classList.remove("err"); $("jc-help").textContent = ""; };
  code.value = localStorage.getItem("baffy.inv") || ""; clean(); code.oninput = clean;
  $("gate-open").onclick = () => { show("s-join-code"); if (!code.value) code.focus(); };
  $("jc-back").onclick = () => show("s-intro");
  // Ya soy socio: entrar con un código enviado al correo, o con el que enseña otro dispositivo donde ya está tu ficha.
  const lc = $("lg-code"), lgo = $("lg-go"), lh = $("lg-help"), le = $("lg-email"), lm = $("lg-mhelp");
  let mode = "mail";
  const lclean = () => { lc.value = lc.value.toUpperCase().replace(mode === "mail" ? /\D/g : /[^A-Z0-9]/g, "").slice(0, 6); lgo.disabled = lc.value.length < 6; lh.classList.remove("err"); lh.textContent = ""; };
  const lstep = (m) => {
    mode = m || mode; $("lg-mail").hidden = !!m; $("lg-step").hidden = !m; lc.value = ""; lclean();
    if (m === "mail") { $("lg-title").textContent = "Mira tu correo"; $("lg-sub").textContent = `Si ${le.value.trim().toLowerCase()} es el correo de un socio, acabo de enviarle un código de seis cifras. Caduca en diez minutos.`; lc.inputMode = "numeric"; }
    if (m === "device") { $("lg-title").textContent = "Código de otro dispositivo"; $("lg-sub").textContent = "En el móvil donde ya tienes Baffy, abre Perfil y toca «Entrar en otro dispositivo». Escribe aquí el código que te da."; lc.inputMode = "text"; }
    $("lg-again").hidden = m !== "mail";
    if (m) lc.focus();
  };
  lc.oninput = lclean; le.oninput = () => { lm.classList.remove("err"); lm.textContent = ""; };
  $("gate-login").onclick = () => { lstep(null); show("s-login"); le.focus(); };
  $("lg-back").onclick = () => ($("lg-step").hidden ? show("s-intro") : lstep(null));
  $("lg-device").onclick = () => lstep("device");
  $("lg-paste").onclick = async () => { try { lc.value = await navigator.clipboard.readText(); lclean(); } catch { lc.focus(); } };
  const send = async (btn) => {
    const email = le.value.trim().toLowerCase();
    lm.classList.add("err");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { lm.textContent = "Revisa el correo."; return; }
    btn.disabled = true; lm.textContent = "";
    try { await api({ action: "mail_start", email }); lstep("mail"); }
    catch (e) {
      const t = e.message === "MAIL_OFF" ? "La entrada por correo estará lista muy pronto. Mientras, usa un código de otro dispositivo."
        : e.message === "MAIL_WAIT" ? "Acabo de enviarte uno. Espera un minuto antes de pedir otro."
        : e.message === "MAIL_FAIL" ? "No he podido enviar el correo. Prueba otra vez en un momento."
        : "No he podido conectar. Comprueba que tienes internet y prueba otra vez.";
      if ($("lg-step").hidden) lm.textContent = t; else { lh.classList.add("err"); lh.textContent = t; }
    }
    btn.disabled = false;
  };
  $("lg-send").onclick = () => send($("lg-send")); $("lg-again").onclick = () => send($("lg-again"));
  lgo.onclick = async () => {
    lgo.disabled = true;
    try {
      const { profile, log, ...c } = await api(mode === "mail" ? { action: "mail_login", email: le.value.trim().toLowerCase(), code: lc.value } : { action: "login", code: lc.value });
      write("baffy.profile", { ...read("baffy.profile", {}), ...profile });
      if (Array.isArray(log) && log.length > read("baffy.log", []).length) write("baffy.log", log);
      write("baffy.member", c); snapshot(compute()); evoCloud();
      body.querySelector(".gate").remove(); s.classList.remove("locked");
      window.dispatchEvent(new Event("baffy:member"));
      open("s-intro");
    } catch (e) { lh.classList.add("err"); lh.textContent = e.message === "CODE_BAD" ? (mode === "mail" ? "Ese código no vale o ha caducado. Revisa el correo o pide otro." : "Ese código no vale o ha caducado. Pide uno nuevo en tu otro dispositivo.") : "No he podido conectar. Comprueba que tienes internet y prueba otra vez."; }
    lgo.disabled = lc.value.length < 6;
  };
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
    const d = { name: v("jd-name"), surname: v("jd-surname"), email: v("jd-email").toLowerCase(), phone: v("jd-phone").replace(/[^0-9+]/g, ""), marketing: $("jd-news").checked };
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
  $("cer-ok").onclick = () => { el.hidden = true; el.innerHTML = ""; findHcp("s-intro"); };
}
const fullName = (pr) => [pr && pr.name, pr && pr.surname].filter(Boolean).join(" ");

// Entradas al perfil: en la bienvenida y en el resumen de la sesión.
const intro = document.querySelector("#s-intro .intro-body");
if (intro) { intro.insertAdjacentHTML("beforeend", `<button class="link-btn" id="b-profile">Mi perfil</button>`); $("b-profile").onclick = () => open("s-intro"); }
gate();
const foot = $("sum-foot");
if (foot) foot.insertAdjacentHTML("beforeend", `<div class="pf-sum" id="sum-progress" hidden></div>`);

// En el resumen, el progreso es una sola línea al pie que abre el perfil. Si hay palo nuevo, se anuncia aquí
// y su ceremonia se abre al salir del resumen, para no tapar el análisis.
function renderSummaryCard(p, gained) {
  const el = $("sum-progress"); if (!el) return;
  const has = !!read("baffy.profile", null);
  el.hidden = false;
  const club = pendingClub ? `Palo nuevo: ${pendingClub.c.name.toLowerCase()}` : `${p.clubs} de 14 palos`;
  const news = evoNews();
  el.innerHTML = `${news ? `<button class="pf-sumline evo-new" id="b-sum-evo"><span><b>${news.line}</b> Mira tu antes y después</span><i aria-hidden="true">›</i></button>` : ""}<button class="pf-sumline" id="b-sum-profile"><span><b>+${gained} puntos</b> · ${club}</span><i aria-hidden="true">›</i></button>`;
  $("b-sum-profile").onclick = () => { flushCeremony(); has ? open("s-summary") : edit("s-summary"); };
  if (news) $("b-sum-evo").onclick = () => { flushCeremony(); evoBack = "s-summary"; openEvo(news.k); };
}
let pendingClub = null;
export function flushCeremony() {
  if (!pendingClub) return;
  const { c, n } = pendingClub; pendingClub = null; ceremony(c, n);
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
  const left = mb ? mb.invitations.filter((i) => !i.used).length : 0;
  $("pf-body").innerHTML = `
  <div class="ficha">
    <div class="ficha-top"><span>Baffy</span><span>${mb ? socio(mb) : "Ficha de socio"}</span></div>
    <h1>${esc(name)}</h1>
    <p class="ficha-club">${pr && pr.club ? esc(pr.club) + " · " : ""}Desde ${mes(p.since)}</p>
  </div>
  ${hcp === null && p.swingHcp === null ? "" : `<div class="pf-cols two">
    <div><small>Tu licencia dice</small><b>${hcp !== null ? fmtH(hcp) : "—"}</b></div>
    <div class="now"><small>Tu swing juega como un</small><b>${p.swingHcp !== null ? p.swingHcp : "—"}</b></div>
  </div>`}
  <p class="pf-line">${two && hcp - p.swingHcp >= 1 ? `Tienes ${Math.round(hcp - p.swingHcp)} golpes esperándote en el campo.` : hcp === null ? (pr && pr.noHcp ? `Aún no tienes hándicap. <button class="link-btn inline" id="pf-addhcp">Cuando lo tengas, añádelo aquí.</button>` : `<button class="link-btn inline" id="pf-addhcp">Añade el hándicap de tu licencia</button> para ver tus dos números.`) : "El segundo número aparece cuando superes tu primer problema."}</p>
  ${p.idle ? `<p class="pf-line warn">Llevas ${p.idleWeeks} semanas sin practicar y tu swing empieza a notarlo.</p>` : p.idleWeeks === 3 && p.swingHcp !== null ? `<p class="pf-line warn">Llevas tres semanas sin practicar. Tu ${p.swingHcp} empieza a peligrar.</p>` : ""}
  <button class="pf-action" id="pf-share">Compartir mi ficha</button>

  <div class="pf-cols"><div><small>${p.sessions === 1 ? "Sesión" : "Sesiones"}</small><b>${p.sessions}</b></div><div><small>Localizados</small><b>${p.found}</b></div><div><small>Superados</small><b>${p.overcome}</b></div></div>

  ${evoCard()}

  ${swingCard()}

  ${palosCard()}

  <div class="pf-head"><span>Tu bolsa</span><span>${p.clubs} de 14</span></div>
  <div class="bag">${CLUBS.map((c, i) => `<button class="bag-slot${i < p.clubs ? " got" : ""}" data-club="${i}" aria-label="${c.name}${i < p.clubs ? "" : ", por ganar"}">${clubSvg(c)}<span>${i <= p.clubs ? c.name : ""}</span></button>`).join("")}</div>
  <div class="pf-bar"><i style="width:${p.next ? Math.min(100, Math.round(((p.points - (p.clubs ? CLUBS[p.clubs - 1].at : 0)) / (p.next.at - (p.clubs ? CLUBS[p.clubs - 1].at : 0))) * 100)) : 100}%"></i></div>
  <p class="pf-note"><b>${p.points} puntos.</b> ${p.next ? nextText(p) : "Tienes la bolsa completa."} Se ganan practicando y mejorando, y nunca se pierden.</p>

  <div class="pf-head"><span>Tus problemas</span></div>
  ${p.faults.length ? `<div class="pf-list">${p.faults.map((f) => `<div class="pf-row ${f.state}" data-fault="${f.k}"><i></i><b>${esc(faultName(f.k))}</b><span>${STATE[f.state]}${f.done && f.state === "superado" ? " · " + fecha(f.done) : ""}</span></div>`).join("")}</div>` : `<p class="pf-note">${p.sessions ? "Todavía no he visto nada que se repita. Con cinco swings o más en una sesión te lo digo." : "Graba tu primera sesión y aquí aparecerá lo que vea."}</p>`}

  ${mb ? `<div class="pf-head"><span>Tus invitaciones</span><span>${mb.unlimited ? "Sin límite" : `${left} por repartir`}</span></div>
  ${mb.unlimited ? `<button class="pf-action" id="pf-newinv">Crear invitación</button>` : ""}
  <div class="inv-grid">${(mb.unlimited ? mb.invitations.filter((i) => !i.used).reverse() : mb.invitations).map((i) => `<button class="inv${i.used ? " used" : ""}${i.code === newInvite.last ? " new" : ""}" data-inv="${i.code}" ${i.used ? "disabled" : ""}><b>${i.code}</b><span>${i.used ? "Usada" : "Enviar"}</span></button>`).join("")}</div>
  <p class="pf-note">Cada una sirve para una persona, que entra como invitada por el socio n.º ${String(mb.number).padStart(4, "0")}.${mb.unlimited ? ` Ya han entrado ${mb.invitations.filter((i) => i.used).length} con las tuyas.` : ""}</p>`
  : ""}

  ${pastList()}

  <div class="pf-head"><span>Tus hitos</span></div>
  ${p.hitos.length ? `<div class="pf-list">${p.hitos.map((h) => `<div class="pf-row hito"><b>${esc(h.text)}</b><span>${fecha(h.date)}</span></div>`).join("")}</div>` : `<p class="pf-note">Aquí se quedan, con su fecha, los días que recordarás.</p>`}
  ${mb ? `<div class="pf-head"><span>Tu cuenta</span></div>
  <div class="pf-list"><button class="pf-row nav" id="pf-link"><b>Entrar en otro dispositivo</b><span>›</span></button></div>` : ""}
  <div class="pf-head"><span>Idioma</span></div>
  <div class="pf-list"><button class="pf-row nav" data-lang-switch><b>Idioma</b><span data-lang-name></span></button></div>
  `;
  $("pf-share").onclick = share;
  if ($("pf-unit")) $("pf-unit").onclick = () => { setUnit(unit() === "m" ? "yd" : "m"); open(); };
  if ($("pf-evo")) $("pf-evo").onclick = () => { evoBack = "s-profile"; openEvo(evoNews()?.k); };
  if ($("pf-link")) $("pf-link").onclick = linkDevice;
  $("pf-edit").onclick = () => edit("s-profile");
  if ($("pf-addhcp")) $("pf-addhcp").onclick = () => findHcp("s-profile");
  if ($("pf-newinv")) $("pf-newinv").onclick = () => newInvite(mb);
  document.querySelectorAll("#pf-body .inv:not(.used)").forEach((b) => (b.onclick = () => invite(b.dataset.inv, mb)));
  // Trae del servidor qué invitaciones se han usado ya; si cambia algo, se vuelve a pintar.
  if (mb && !open.fresh) sync("me").then((n) => { if (n && JSON.stringify(n.invitations) !== JSON.stringify(mb.invitations) && $("s-profile").classList.contains("active")) { open.fresh = true; open(); open.fresh = false; } });
  p.faults.filter((f) => f.state === "superado").forEach((f) => offerBeforeAfter(f.k, document.querySelector(`#pf-body .pf-row[data-fault="${f.k}"]`), true));
  document.querySelectorAll("#pf-body .pf-row[data-fault]").forEach((r) => (r.onclick = (e) => { if (!e.target.closest(".ba-btn")) faultDetail(r.dataset.fault, p); }));
  document.querySelectorAll("#pf-body [data-past]").forEach((r) => (r.onclick = () => window.BaffyPast?.(+r.dataset.past, "s-profile")));
  document.querySelectorAll("#pf-body .bag-slot.got").forEach((b) => (b.onclick = () => ceremony(CLUBS[+b.dataset.club], +b.dataset.club + 1, true)));
  show("s-profile");
}
// La entrada a "Tu evolución" desde el perfil: qué hay ya y qué viene.
let evoBack = "s-profile";
function evoCard() {
  const plan = evoPlan(); if (!plan.first) return "";
  const news = evoNews(), next = plan.marks.find((m) => !m.session), got = [...plan.marks].reverse().find((m) => m.session);
  const days = next ? Math.max(1, Math.ceil((next.at - Date.now()) / DAY)) : 0;
  const sub = news ? "Mira tu antes y después" : got ? `Tu antes y después de ${got.of}` : plan.last ? "Tu primer día junto al de hoy" : next ? `Tu primer antes y después, el ${dia(next.at)}` : "";
  return `<div class="pf-head"><span>Tu evolución</span><span>${next && !news ? (days === 1 ? "Falta un día" : `Faltan ${days} días`) + ` para ${next.of}` : ""}</span></div>
  <div class="pf-list"><button class="pf-row nav${news ? " evo-new" : ""}" id="pf-evo"><b>${news ? news.line : "Antes y después"}</b><span>${sub}</span></button></div>`;
}
// ---------- tus palos ----------
// Por cada palo usado: cuántos buenos de cada diez y la media de distancia apuntada (últimas sesiones y hace un mes).
function palosCard() {
  const rows = palosSummary();
  if (!rows.length) return "";
  const u = unitLabel();
  return `<div class="pf-head"><span>Tus palos</span><span>${rows.length === 1 ? "1 palo" : rows.length + " palos"}</span></div><div class="pf-list">${rows.map((r) => {
    const bits = [r.m ? `${toUnit(r.m)} ${u}` : "", r.m && r.before && Math.abs(r.m - r.before) >= 3 ? `hace un mes, ${toUnit(r.before)} ${u}` : "", r.n >= 5 ? `${r.per10} buenos de cada 10` : `${r.n} ${r.n === 1 ? "swing" : "swings"}`].filter(Boolean);
    return `<div class="pf-row palo"><b>${esc(clubName(r.club))}</b><span>${bits.join(" · ")}</span></div>`;
  }).join("")}<button class="pf-row nav" id="pf-unit"><b>Distancias en ${unit() === "yd" ? "yardas" : "metros"}</b><span>›</span></button></div>
  <p class="pf-note">La distancia es la media que apuntas al terminar cada sesión. Los buenos son los que marcas tú.</p>`;
}
// ---------- tu swing: cada medida ----------
// Cada medida con su estado, a partir de las dos últimas sesiones grabadas desde la vista que la ve.
const MEASURES = [
  { name: "Postura al colocarte", ks: ["tall", "crouch"], view: "side" },
  { name: "Cabeza al subir el palo", ks: ["down"] },
  { name: "Cabeza en el golpe", ks: ["up"] },
  { name: "Te enderezas al bajar", ks: ["close"], view: "side" },
  { name: "Brazos al colocarte", ks: ["reach"], view: "side" },
  { name: "Espalda al subir el palo", ks: ["bend"], view: "side" },
  { name: "Equilibrio al final", ks: ["balance"], view: "side" },
  { name: "Cadera al subir el palo", ks: ["sway"], view: "front" },
  { name: "Cadera en el golpe", ks: ["hang"], view: "front" },
  { name: "Giro de hombros", ks: ["turn"], view: "front", est: true },
  { name: "Ritmo", ks: ["tempo"], view: "front" },
  { name: "Brazo después del golpe", ks: ["wing"], view: "front" },
];
function swingCard() {
  const log = read("baffy.log", []);
  if (!log.length) return "";
  const rows = MEASURES.map((m) => {
    const seen = log.filter((e) => (m.view === "front" ? e.front > e.side : m.view === "side" ? e.side >= e.front : true) && e.n && (m.ks[0] === "tempo" || m.ks.some((k) => k in (e.counts || {})))).slice(-2); // las sesiones de antes no traen las medidas nuevas
    if (!seen.length) return `<div class="pf-row msr na"><b>${m.name}</b><span>Grábate ${m.view === "front" ? "de frente" : "desde atrás"}</span></div>`;
    if (m.est) return `<div class="pf-row msr info"><b>${m.name}</b><span>Estimación</span></div>`;
    const bad = (e) => (m.ks[0] === "tempo" ? !!e.tempo : m.ks.some((k) => repeats(e.counts[k] || 0, e.n)));
    const last = seen[seen.length - 1];
    const st = bad(last) ? "Trabajándolo" : seen.some(bad) ? "Mejorando" : "Bien";
    return `<div class="pf-row msr ${st === "Bien" ? "ok" : "work"}"><b>${m.name}</b><span>${st}</span></div>`;
  }).join("");
  return `<div class="pf-head"><span>Tu swing</span><span>${MEASURES.length} medidas</span></div><div class="pf-list">${rows}</div>`;
}
// Un problema, en detalle: la imagen de cuando apareció, la imagen mental, el ejercicio y cuántas veces ha salido.
async function faultDetail(k, p) {
  const F = (window.BaffyFaults || {})[k], f = p.faults.find((x) => x.k === k);
  if (!F || !f) return;
  const log = read("baffy.log", []), times = log.filter((e) => repeats(e.counts[k] || 0, e.n)).length;
  const a = await mediaGet(k + ":antes");
  const el = $("pf-ceremony");
  el.innerHTML = `<div class="cer-in fd"><p class="over">${STATE[f.state]}</p><h1>${esc(F.seen)}</h1>${a ? `<img class="fd-img" alt="" src="${a.src}">` : ""}
    <p class="fd-title">${esc(F.title)}</p><p class="lead">${esc(F.image)}</p><p class="lead">${esc(F.drill)}</p>
    <p class="fd-meta">Ha salido en ${times} ${times === 1 ? "sesión" : "sesiones"} · visto por primera vez el ${fecha(f.first)}</p><button class="btn" id="cer-ok">Cerrar</button></div>`;
  el.hidden = false;
  $("cer-ok").onclick = () => { el.hidden = true; el.innerHTML = ""; };
}
// Tus sesiones: las diez últimas, con su vídeo.
function pastList() {
  const h = read("baffy.hist", []);
  if (!h.length) return "";
  return `<div class="pf-head"><span>Tus sesiones</span><span>${h.length}</span></div><div class="pf-list">${[...h].reverse().map((x) =>
    `<button class="pf-row nav" data-past="${x.id}"><b>${esc(x.title)}</b><span>${new Date(x.id).toLocaleDateString("es-ES", { day: "numeric", month: "short" })} · ${x.n} swings ›</span></button>`).join("")}</div>`;
}

// ---------- hándicap de la licencia ----------
// Decidido por Vicente el 7-dic: se escribe a mano. La federación no deja usar su buscador desde fuera de su página.
function findHcp(from) {
  const pr = read("baffy.profile", {}), q = $("hc-q"), help = $("hc-help");
  const leave = () => (from === "s-profile" ? open() : show(from));
  const step = (n, dunno) => { $("hc-ask").hidden = n; $("hc-num").hidden = !n; $("hc-link").hidden = !dunno;
    $("hc-sub").textContent = dunno ? "La federación te lo dice con tu nombre y tus apellidos. Míralo y escríbelo aquí." : "El que pone en tu licencia."; if (n && !dunno) q.focus(); };
  q.value = pr.hcp ?? ""; help.textContent = ""; help.className = "help"; step(false);
  $("hc-back").onclick = () => ($("hc-num").hidden ? leave() : step(false)); $("hc-skip").onclick = leave;
  $("hc-yes").onclick = () => step(true, false); $("hc-dunno").onclick = () => step(true, true);
  $("hc-no").onclick = () => { write("baffy.profile", { ...read("baffy.profile", {}), hcp: null, noHcp: true }); sync(); leave(); };
  $("hc-form").onsubmit = (e) => {
    e.preventDefault();
    const h = num(q.value);
    if (h === null || h < -5 || h > 54) { help.className = "help err"; help.textContent = "Escribe un número, por ejemplo 36 o 28,4."; return; }
    write("baffy.profile", { ...read("baffy.profile", {}), hcp: h, noHcp: false });
    sync(); q.blur(); open(from === "s-profile" ? undefined : from);
  };
  show("s-hcp");
}
const fmtH = (h) => (Number.isInteger(h) ? String(h) : h.toFixed(1).replace(".", ","));

function edit(from) {
  const pr = read("baffy.profile", {});
  for (const [id, k] of [["pf-name", "name"], ["pf-surname", "surname"], ["pf-email", "email"], ["pf-phone", "phone"], ["pf-club", "club"], ["pf-hcp", "hcp"], ["pf-coach", "coachHcp"], ["pf-day", "classDay"]]) $(id).value = pr[k] ?? "";
  $("pf-msg").textContent = "";
  $("pf-news").checked = !!pr.marketing;
  $("pf-cancel").onclick = () => (from === "s-profile" ? open() : show(from));
  $("pf-save").onclick = () => {
    const h = num($("pf-hcp").value), c = num($("pf-coach").value), v = (id) => $(id).value.trim();
    write("baffy.profile", { ...pr, name: v("pf-name"), surname: v("pf-surname"), email: v("pf-email").toLowerCase(), phone: v("pf-phone"), marketing: $("pf-news").checked, club: v("pf-club"),
      hcp: h === null ? null : Math.min(54, Math.max(-5, h)), coachHcp: c === null ? null : Math.min(54, Math.max(-5, c)),
      classDay: $("pf-day").value === "" ? null : +$("pf-day").value, since: pr.since || (read("baffy.log", [])[0] || {}).date || Date.now() });
    if (from !== "s-profile") backTo = from;
    sync(); open();
  };
  show("s-profile-edit");
}
$("pf-back").onclick = () => show(backTo);
$("evo-back").onclick = () => (evoBack === "s-profile" ? open() : show(evoBack));
async function invite(code, mb) {
  const url = `${location.origin}${location.pathname}?inv=${code}`;
  const n = String(mb.number).padStart(4, "0");
  const text = mb.unlimited ? `Te invito a Baffy, mi profesor de golf para los días que practico solo. Se entra con invitación de un socio. Te invita el socio n.º ${n}, y este es tu código: ${code}`
    : `Te invito a Baffy, mi profesor de golf para los días que practico solo. Se entra con invitación de un socio. Soy el n.º ${n} y esta es una de mis diez: ${code}`;
  try {
    if (navigator.share) await navigator.share({ text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); const b = document.querySelector(`.inv[data-inv="${code}"] span`); if (b) b.textContent = "Copiada"; }
  } catch {}
}

// Socios sin límite (el n.º 0001): crea un código nuevo de un solo uso y lo manda en el momento.
async function newInvite(mb) {
  const b = $("pf-newinv"); if (!b || b.disabled) return;
  b.disabled = true; b.textContent = "Creando…";
  try {
    const r = await api({ action: "invite", token: mb.token });
    const n = { ...mb, ...r }; delete n.code; write("baffy.member", n);
    // El menú de compartir de iPhone necesita un toque reciente: el código nuevo sale el primero y se manda tocándolo.
    newInvite.last = r.code; open.fresh = true; open(); open.fresh = false;
  } catch (e) {
    b.disabled = false; b.textContent = e.message === "INV_WAIT" ? "Muchas en poco rato. Prueba en un rato" : "No he podido. Prueba otra vez";
  }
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
               close: "Me enderezaba antes de pegar.", reach: "Estiraba mucho los brazos.", bend: "Me enderezaba al subir.", balance: "Terminaba sin equilibrio.", hang: "Me quedaba atrás.", turn: "Giraba poco los hombros.", wing: "Encogía el brazo tras el golpe.", flip: "El palo adelantaba a mis manos." };
async function offerBeforeAfter(k, host, inRow) {
  if (!host || !PAST[k]) return;
  const a = await mediaGet(k + ":antes"), d = await mediaGet(k + ":despues");
  if (!a || !d || host.querySelector(".ba-btn")) return;
  const b = document.createElement("button");
  b.className = inRow ? "ba-btn link-btn" : "ba-btn btn small ghost"; b.textContent = inRow ? "Antes y después" : `Has superado un problema. Ver tu antes y después`;
  b.onclick = () => openBeforeAfter(k, a, d);
  host.appendChild(b);
}
// El logo (la línea y la bola) seguido de "Baffy", dibujado en un lienzo.
function drawLogo(x, px, py, size, col) {
  const h = size * 0.72, w = h * 608 / 432, k = w / 608, top = py - size * 0.36 - h / 2;
  x.fillStyle = col; x.beginPath(); x.roundRect(px, top, w, 25.6 * k, 3.2 * k); x.fill();
  x.beginPath(); x.arc(px + 304 * k, top + 272 * k, 160 * k, 0, Math.PI * 2); x.fill();
  x.font = `500 ${size}px Newsreader, Georgia, serif`; x.textAlign = "left"; x.fillText("Baffy", px + w + size * 0.36, py);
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
  x.textBaseline = "alphabetic"; drawLogo(x, 64, 100, 46, INK);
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
async function openBeforeAfter(k, a, d, custom) {
  const el = $("pf-ceremony"), W = 1080, H = 1350;
  el.innerHTML = `<div class="cer-in ba"><canvas id="ba-canvas" width="${W}" height="${H}"></canvas><div class="btn-row"><button class="btn" id="ba-share">Compartir vídeo</button><button class="btn ghost" id="ba-close">Cerrar</button></div><p class="sum-note" id="ba-note"></p></div>`;
  el.hidden = false;
  try { await document.fonts.load("400 84px Newsreader"); await document.fonts.load("500 46px Newsreader"); } catch {}
  const c = $("ba-canvas"), x = c.getContext("2d"), A = await loadImg(a.src), D = await loadImg(d.src);
  let alive = true, start = performance.now();
  const DUR = 6000;
  const draw = (t) => (custom ? custom(x, W, H, A, D, t) : paintBA(x, W, H, k, A, D, a, d, t));
  const tick = (now) => { if (!alive) return; draw(((now - start) % DUR) / DUR); requestAnimationFrame(tick); };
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
    if (!file) { draw(0.9); const blob = await new Promise((r) => c.toBlob(r, "image/png")); file = new File([blob], "antes-y-despues-baffy.png", { type: "image/png" }); }
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] });
      else { const l = document.createElement("a"); l.href = URL.createObjectURL(file); l.download = file.name; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 4000); }
    } catch {}
    if ($("ba-share")) { b.disabled = false; b.textContent = "Compartir vídeo"; }
  };
}

// ---------- tu evolución ----------
// El antes y el después a la semana, al mes y a los dos meses: la imagen del mejor swing de tu primer día junto a la de ahora,
// en la misma vista y en el mismo instante. Debajo, cada problema sesión a sesión y cómo baja "tu swing juega como un".
// Estructura de Mobbin: Cal AI ("Progress Photos": fotos con su fecha encima), WHOOP ("Exercise details": píldoras de periodo sobre el dato)
// y Lifesum (una cifra grande con su frase). Las imágenes se guardan en este móvil (IndexedDB, clave evo:SESION) y en el servidor.
//   baffy.evo      [id de sesión] sesiones con imagen guardada en este móvil
//   baffy.evoUp    [id] las que ya están en el servidor
//   baffy.evoCloud [id] las que hay en el servidor (se traen al entrar en un móvil nuevo)
//   baffy.evoSeen  cuántos hitos (semana, mes, dos meses) se han enseñado ya
const MARKS = [
  { k: "w1", days: 7, tol: 1, chip: "1 semana", of: "una semana", label: "UNA SEMANA", line: "Una semana con Baffy." },
  { k: "m1", days: 30, tol: 3, chip: "1 mes", of: "un mes", label: "UN MES", line: "Un mes con Baffy." },
  { k: "m2", days: 60, tol: 5, chip: "2 meses", of: "dos meses", label: "DOS MESES", line: "Dos meses con Baffy." },
];
const evoIds = () => read("baffy.evo", []);
async function evoKeep(id, pics) {
  if (!pics) return;
  const out = { date: id };
  for (const v of ["front", "side"]) { const p = pics[v] && (await pics[v]); if (p) out[v] = p; }
  if (!out.front && !out.side) return;
  await mediaPut("evo:" + id, out);
  write("baffy.evo", [...new Set([...evoIds(), id])].sort((a, b) => a - b));
  write("baffy.evoUp", read("baffy.evoUp", []).filter((x) => x !== id)); // si la sesión sigue y sale un swing mejor, se vuelve a subir
  evoUpload();
}
// Sube lo que falte. Sin red no pasa nada: se queda en el móvil y se sube en la próxima sesión.
let evoBusy = false;
async function evoUpload() {
  const m = member(); if (!m || evoBusy) return;
  evoBusy = true;
  try {
    for (const id of evoIds().filter((x) => !read("baffy.evoUp", []).includes(x))) {
      const d = await mediaGet("evo:" + id); if (!d) continue;
      await api({ action: "pic_put", token: m.token, session: id, pics: { front: d.front, side: d.side } });
      write("baffy.evoUp", [...read("baffy.evoUp", []), id]);
    }
  } catch {}
  evoBusy = false;
}
// ---------- las medidas de cada swing ----------
// app.js las manda tras cada swing. Se guardan en este móvil (IndexedDB, clave swings:SESION) y se suben al terminar y al abrir la app.
//   baffy.swingsPend {sesión: versión} las que tienen algo sin subir
async function keepSwings(id, data, up) {
  const rev = Date.now() + Math.random();
  write("baffy.swingsPend", { ...read("baffy.swingsPend", {}), [id]: rev });
  await mediaPut("swings:" + id, data);
  if (up) swingsUpload();
}
let swingsBusy = false;
async function swingsUpload() {
  const m = member(); if (!m || swingsBusy) return;
  swingsBusy = true;
  for (const [id, rev] of Object.entries(read("baffy.swingsPend", {}))) {
    const data = await mediaGet("swings:" + id); if (!data) continue;
    try { await api({ action: "swings_put", token: m.token, session: +id, data }); } catch { continue; } // sin red se queda pendiente
    const left = read("baffy.swingsPend", {});
    if (left[id] === rev) { delete left[id]; write("baffy.swingsPend", left); } // si ha cambiado mientras subía, sigue pendiente
  }
  swingsBusy = false;
}
// En un móvil nuevo: pregunta al servidor qué sesiones tienen imagen.
async function evoCloud() {
  const m = member(); if (!m) return;
  try { const r = await api({ action: "pics", token: m.token }); if (Array.isArray(r.sessions)) write("baffy.evoCloud", r.sessions); } catch {}
}
async function evoGet(id) {
  const d = await mediaGet("evo:" + id);
  if (d || !read("baffy.evoCloud", []).includes(id) || !member()) return d;
  try {
    const r = await api({ action: "pic_get", token: member().token, sessions: [id] }), p = (r.pics || [])[0];
    if (!p) return null;
    const out = { date: id, ...(p.front ? { front: p.front } : {}), ...(p.side ? { side: p.side } : {}) };
    await mediaPut("evo:" + id, out);
    write("baffy.evo", [...new Set([...evoIds(), id])].sort((a, b) => a - b)); write("baffy.evoUp", [...new Set([...read("baffy.evoUp", []), id])]);
    return out;
  } catch { return null; }
}
// Qué se puede comparar: el primer día y, de cada hito, la primera sesión que lo alcanza. "Hoy" es la última.
export function evoPlan(log = read("baffy.log", []), now = Date.now()) {
  const withPic = new Set([...evoIds(), ...read("baffy.evoCloud", [])]);
  const ss = [...log].filter((s) => s.n).sort((a, b) => a.date - b.date);
  const first = ss[0] || null;
  const marks = MARKS.map((m) => {
    const at = first ? first.date + m.days * DAY : null;
    const s = first ? ss.find((x) => x.date >= at - m.tol * DAY && x.id !== first.id) : null;
    return { ...m, at, session: s || null, due: !!first && now >= at - m.tol * DAY };
  });
  const last = ss.length > 1 ? ss[ss.length - 1] : null;
  // La imagen del "antes" es la de la primera sesión que la tiene (las sesiones anteriores a esta pantalla no guardaron imagen).
  return { first, last, marks, sessions: ss, picFirst: ss.find((s) => withPic.has(s.id)) || null, reached: marks.filter((m) => m.session).length, hasPic: (s) => !!s && withPic.has(s.id) };
}
// De una sesión, cuántos swings salieron bien de cada problema (solo si se miró con cinco o más).
function okOf(s, k) {
  const base = VIEW[k] === "any" ? s.n : s[VIEW[k]] || 0;
  if (k === "tempo" || base < RULES.minSwings) return null;
  const bad = Math.min(base, (s.counts && s.counts[k]) || 0);
  return { ok: base - bad, n: base, rate: (base - bad) / base };
}
// La frase del antes y el después: el problema que más ha cambiado entre las dos sesiones. Si nada ha mejorado, se dice.
function evoLine(a, b, faults) {
  let best = null;
  for (const f of faults) {
    const x = okOf(a, f.k), y = okOf(b, f.k); if (!x || !y) continue;
    const d = y.rate - x.rate; if (!best || d > best.d) best = { k: f.k, x, y, d };
  }
  if (!best) return { title: "Mismo momento del swing, las dos fechas.", sub: "Cuando grabes las dos veces desde el mismo lado, aquí te digo qué ha cambiado." };
  const name = faultName(best.k).toLowerCase();
  const bad = (o) => `${o.n - o.ok} de ${o.n}`;
  if (best.d >= 0.15) return { k: best.k, good: true, over: faultName(best.k), title: `Antes, en ${bad(best.x)} swings. Ahora, en ${bad(best.y)}.`, sub: "Es lo que más ha cambiado desde tu primer día.", nums: [bad(best.x), bad(best.y)] };
  if (best.d <= -0.15) return { k: best.k, title: "Hoy ha costado más que el primer día.", sub: `Lo que más se nota: ${name}. Pasa al cambiar algo; mira la línea de abajo, no un solo día.` };
  return { k: best.k, title: "Todavía se parece al primer día.", sub: "Es normal: un cambio en el swing tarda semanas en quedarse. Sigue con tu ejercicio." };
}
// Línea pequeña: un punto por sesión, de 0 (abajo) a 1 (arriba).
function spark(vals, { w = 96, h = 28, mark = -1 } = {}) {
  if (vals.length < 2) return "";
  const X = (i) => 3 + (i * (w - 6)) / (vals.length - 1), Y = (v) => h - 4 - v * (h - 8);
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path d="${vals.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join("")}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>${mark >= 0 ? `<circle cx="${X(mark).toFixed(1)}" cy="${Y(vals[mark]).toFixed(1)}" r="3.4" fill="var(--gr)"/>` : `<circle cx="${X(vals.length - 1).toFixed(1)}" cy="${Y(vals[vals.length - 1]).toFixed(1)}" r="2.6" fill="currentColor"/>`}</svg>`;
}
const corta = (t) => new Date(t).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
let evoSel = null, evoShot = "imp", evoView = null;
export async function openEvo(pick) {
  const log = read("baffy.log", []), pr = read("baffy.profile", {}), p = compute(log, pr), plan = evoPlan(log);
  const el = $("evo-body");
  if (!plan.first) {
    el.innerHTML = `<h1>Tu evolución</h1><p class="lead">Graba tu primera sesión. Ese día queda guardado como tu punto de partida, y a la semana, al mes y a los dos meses te enseño tu swing de entonces junto al de ahora.</p>`;
    return show("s-evo");
  }
  // Con qué se compara: lo pedido, o el hito más lejano alcanzado, o la última sesión.
  const opts = [...plan.marks.map((m) => ({ ...m, on: !!m.session })), { k: "hoy", chip: "Hoy", label: "HOY", line: "Mi swing, hoy.", session: plan.last, on: !!plan.last }];
  if (pick) evoSel = pick;
  if (!evoSel || !(opts.find((o) => o.k === evoSel) || {}).on) evoSel = ([...opts].reverse().find((o) => o.on && o.k !== "hoy") || opts.find((o) => o.on) || {}).k || null;
  const cur = opts.find((o) => o.k === evoSel) || null;
  write("baffy.evoSeen", Math.max(read("baffy.evoSeen", 0), plan.reached));
  const pf = plan.picFirst && (!cur || plan.picFirst.id !== cur.session.id) ? plan.picFirst : null;
  const A = pf ? await evoGet(pf.id) : null, B = cur ? await evoGet(cur.session.id) : null;
  const la = pf && pf.id !== plan.first.id ? `ANTES · ${corta(pf.date)}` : `PRIMER DÍA · ${corta(plan.first.date)}`;
  const views = ["front", "side"].filter((v) => A && A[v] && (!cur || (B && B[v])));
  if (!views.includes(evoView)) evoView = views[0] || (A && (A.front ? "front" : A.side ? "side" : null));
  const a = A && evoView ? A[evoView] : null, b = B && evoView ? B[evoView] : null;
  const line = cur ? evoLine(plan.first, cur.session, p.faults) : null;
  const next = plan.marks.find((m) => !m.session);
  const days = next ? Math.max(1, Math.ceil((next.at - Date.now()) / DAY)) : 0;
  const nextText = !next ? "" : Date.now() >= next.at - next.tol * DAY ? `Ya puedes ver tu antes y después de ${next.of}: graba una sesión y aparece aquí.` : `Tu antes y después de ${next.of} llega el ${dia(next.at)}. ${days === 1 ? "Falta un día" : `Faltan ${days} días`}.`;
  const pic = (src, cls, lab) => `<figure class="evo-pic ${cls}">${src ? `<img alt="" src="${src}">` : `<div class="evo-none">De este día no hay imagen</div>`}<figcaption>${lab}</figcaption></figure>`;

  // Cada problema, sesión a sesión.
  const rows = p.faults.filter((f) => f.k !== "tempo").map((f) => {
    const pts = plan.sessions.map((s) => ({ s, o: okOf(s, f.k) })).filter((x) => x.o);
    if (!pts.length) return "";
    const f0 = pts[0].o, f1 = pts[pts.length - 1].o, mark = f.done && f.state === "superado" ? pts.findIndex((x) => x.s.date === f.done) : -1;
    return `<div class="evo-row${f.state === "superado" ? " done" : ""}"><div><b>${esc(faultName(f.k))}</b><span>${pts.length > 1 ? `Bien ${f0.ok} de ${f0.n} el primer día. Ahora, ${f1.ok} de ${f1.n}.` : `Bien ${f1.ok} de ${f1.n}. Con otra sesión verás la línea.`}${f.state === "superado" ? ` Superado el ${dia(f.done)}.` : ""}</span></div>${spark(pts.map((x) => x.o.rate), { mark })}</div>`;
  }).join("");

  // Tu swing juega como un…, sesión a sesión.
  const hs = plan.sessions.map((s, i) => compute(plan.sessions.slice(0, i + 1), pr, s.date).swingHcp).filter((v) => v !== null);
  const hcp = num(pr.hcp), h0 = hs[0], h1 = p.swingHcp;
  const hBlock = hs.length && h1 !== null ? `<div class="pf-head"><span>Tu swing juega como un</span></div>
    <div class="evo-h"><div><small>El primer día</small><b>${h0}</b></div><div class="now"><small>Hoy</small><b>${h1}</b></div>${hcp !== null ? `<div><small>Tu licencia dice</small><b>${fmtH(hcp)}</b></div>` : ""}</div>
    <p class="pf-note">${h1 < h0 ? `${h0 - h1 === 1 ? "Un golpe menos" : `${h0 - h1} golpes menos`} desde que empezaste. Baja cada vez que superas un problema.` : "Baja cada vez que superas un problema."}</p>` : "";

  el.innerHTML = `<h1>Tu evolución</h1>
  <p class="lead">${cur ? "Tu mejor swing del primer día y el de ahora, en el mismo momento." : "Este es tu punto de partida. Con tu próxima sesión ya tendrás con qué compararlo."}</p>
  <div class="evo-chips" role="tablist">${opts.map((o) => `<button role="tab" data-evo="${o.k}" ${o.on ? "" : "disabled"} aria-selected="${o.k === evoSel}">${o.chip}</button>`).join("")}</div>
  <div class="evo-pair${cur ? "" : " one"}">${pic(a && a[evoShot], "", la)}${cur ? pic(b && b[evoShot], "now", `${cur.label} · ${corta(cur.session.date)}`) : ""}</div>
  <div class="evo-tog"${a || b ? "" : " hidden"}><div class="seg">${[["top", "Arriba"], ["imp", "En el golpe"]].map(([k, t]) => `<button data-shot="${k}" aria-pressed="${k === evoShot}">${t}</button>`).join("")}</div>
  ${views.length > 1 ? `<div class="seg">${[["front", "De frente"], ["side", "Desde atrás"]].map(([k, t]) => `<button data-view="${k}" aria-pressed="${k === evoView}">${t}</button>`).join("")}</div>` : ""}</div>
  ${line ? `${line.over ? `<p class="evo-over">${esc(line.over)}</p>` : ""}<p class="evo-title${line.good ? " evo-good" : ""}">${esc(line.title)}</p><p class="pf-note">${esc(line.sub)}</p>` : ""}
  ${cur && a && b ? `<button class="btn" id="evo-share">Compartir mi antes y después</button>` : ""}
  ${nextText ? `<p class="pf-note evo-next">${nextText}</p>` : ""}
  <div class="pf-cols"><div><small>${p.sessions === 1 ? "Sesión" : "Sesiones"}</small><b>${p.sessions}</b></div><div><small>Swings</small><b>${p.swings}</b></div><div><small>Superados</small><b>${p.overcome}</b></div></div>
  ${rows ? `<div class="pf-head"><span>Problema a problema</span><span>Swings bien por sesión</span></div><div class="evo-rows">${rows}</div>` : ""}
  ${hBlock}
  <p class="pf-note evo-foot">Las imágenes son de tu mejor swing de cada sesión. Solo las ves tú.</p>`;
  el.querySelectorAll("[data-evo]").forEach((c) => (c.onclick = () => openEvo(c.dataset.evo)));
  el.querySelectorAll("[data-shot]").forEach((c) => (c.onclick = () => { evoShot = c.dataset.shot; openEvo(); }));
  el.querySelectorAll("[data-view]").forEach((c) => (c.onclick = () => { evoView = c.dataset.view; openEvo(); }));
  if ($("evo-share")) $("evo-share").onclick = () => shareEvo(cur, pf, pf.id === plan.first.id, a, b, line);
  if (!$("s-evo").classList.contains("active")) show("s-evo");
}
// El vídeo para compartir: el primer día, el de ahora y los dos juntos con la frase.
function shareEvo(cur, first, isFirst, a, b, line) {
  const INK = "#1C1F1A", GR = "#1F4D36", MUT = "#5A5D54";
  const serif = (px, w = 400) => `${w} ${px}px Newsreader, Georgia, serif`, sans = (px, w = 600) => `${w} ${px}px -apple-system, "Helvetica Neue", Arial, sans-serif`;
  const la = `${isFirst ? "PRIMER DÍA" : "ANTES"} · ${dia(first.date)}`, lb = `${cur.label} · ${dia(cur.session.date)}`;
  const nums = line && line.good && PAST[line.k] ? [`${PAST[line.k].replace(/\.$/, "")} en ${line.nums[0]}.`, `Ahora, en ${line.nums[1]}.`] : null;
  const paint = (x, W, H, A, D, t) => {
    x.fillStyle = "#F6F3EC"; x.fillRect(0, 0, W, H);
    const cover = (img, X, Y, w, h) => { if (!img) return; const r = Math.max(w / img.width, h / img.height), sw = w / r, sh = h / r; x.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, X, Y, w, h); };
    const label = (txt, X, Y, col) => { x.font = sans(26); const w = x.measureText(txt).width + 36; x.fillStyle = "#FFFDF8"; x.beginPath(); x.roundRect(X, Y, w, 50, 25); x.fill(); x.fillStyle = col; x.fillText(txt, X + 18, Y + 34); };
    x.textBaseline = "alphabetic"; x.textAlign = "left"; drawLogo(x, 64, 100, 46, INK);
    if (t < 0.6) {
      const one = t < 0.3;
      cover(one ? A : D, 64, 140, W - 128, H - 330); label(one ? la : lb, 88, 164, one ? INK : GR);
      x.font = serif(64); x.fillStyle = one ? INK : GR; x.fillText(one ? (isFirst ? "Mi primer día." : "Antes.") : cur.line, 64, H - 96);
    } else {
      const PW = (W - 128 - 16) / 2, PH = PW * 1.5;
      cover(A, 64, 140, PW, PH); cover(D, 64 + PW + 16, 140, PW, PH); label(la, 80, 156, INK); label(lb, 80 + PW + 16, 156, GR);
      x.font = serif(nums ? 54 : 84); x.fillStyle = INK; x.fillText(nums ? nums[0] : cur.line, 64, 140 + PH + 130);
      x.fillStyle = GR; x.fillText(nums ? nums[1] : "", 64, 140 + PH + 204);
      const pr = read("baffy.profile", {}); x.font = sans(26, 500); x.fillStyle = MUT; x.fillText([fullName(pr), nums ? cur.line.replace(/\.$/, "") : pr.club].filter(Boolean).join(" · "), 64, H - 70);
    }
  };
  openBeforeAfter(null, { src: a[evoShot] }, { src: b[evoShot] }, paint);
}
// Aviso de hito nuevo (una semana, un mes, dos meses): una línea que abre la pantalla. Se enseña hasta que se abre.
function evoNews() {
  const plan = evoPlan(), seen = read("baffy.evoSeen", 0);
  if (plan.reached <= seen) return null;
  const m = [...plan.marks].reverse().find((x) => x.session);
  return m && plan.picFirst && plan.picFirst.id !== m.session.id && plan.hasPic(m.session) ? m : null;
}

// ---------- la ficha para compartir ----------
async function svgImage(svg, w, h) {
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.replace("<svg ", `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" `));
  await img.decode().catch(() => {});
  return img;
}
// La ficha para compartir: cuatro diseños de 1080 x 1350. shareCard(estilo) devuelve el lienzo.
export const CARD_STYLES = [["clasica", "Clásica"], ["numeros", "Dos números"], ["bolsa", "La bolsa"], ["carne", "Carné de socio"]];
export async function shareCard(style = "clasica") {
  const pr = read("baffy.profile", {}), p = compute(), hcp = num(pr.hcp), mb = member();
  const W = 1080, H = 1350, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d"), INK = "#1C1F1A", GR = "#1F4D36", MUT = "#5A5D54", IV = "#F6F3EC", LINE = "#CFC7B4";
  try { await document.fonts.load('400 96px Newsreader'); await document.fonts.load('500 40px Newsreader'); } catch {}
  const serif = (px, w = 400) => `${w} ${px}px Newsreader, Georgia, serif`, sans = (px, w = 500) => `${w} ${px}px -apple-system, "Helvetica Neue", Arial, sans-serif`;
  const text = (t, px, py, font, col, align = "left") => { x.font = font; x.fillStyle = col; x.textAlign = align; x.fillText(t, px, py); x.textAlign = "left"; };
  const rule = (y, col = LINE, x0 = 112, x1 = W - 112) => { x.strokeStyle = col; x.lineWidth = 1; x.beginPath(); x.moveTo(x0, y); x.lineTo(x1, y); x.stroke(); };
  const who = fullName(pr) || "Socio de Baffy", tag = (socio(mb) || "Ficha de socio").toUpperCase(), sub = pr.club || `Con Baffy desde ${mes(p.since)}`;
  const two = hcp !== null && p.swingHcp !== null && hcp - p.swingHcp >= 1;
  const bag = async (x0, y0, cw, cols, on, off, gapY = 0) => {
    const rows = Math.ceil(14 / cols), gap = cols > 1 ? (W - 2 * x0 - cw * cols) / (cols - 1) : 0, ch = cw * (200 / 120);
    for (let i = 0; i < 14; i++) { const img = await svgImage(clubSvg(CLUBS[i], { ink: i < p.clubs ? on : off }), 120, 200);
      try { x.drawImage(img, x0 + (i % cols) * (cw + gap), y0 + Math.floor(i / cols) * (ch + gapY), cw, ch); } catch {} }
    return y0 + rows * ch + (rows - 1) * gapY;
  };
  x.textBaseline = "alphabetic";
  if (style === "numeros") {
    x.fillStyle = GR; x.fillRect(0, 0, W, H);
    const ON = IV, DIM = "rgba(246,243,236,.62)";
    drawLogo(x, 96, 150, 54, ON); text(tag, W - 96, 144, sans(24, 600), DIM, "right");
    if (two) {
      text("MI LICENCIA DICE", 96, 400, sans(26, 600), DIM); text(fmtH(hcp), 84, 640, serif(300), DIM);
      rule(720, "rgba(246,243,236,.3)", 96, W - 96);
      text("MI SWING DICE", 96, 800, sans(26, 600), ON); text(String(p.swingHcp), 84, 1040, serif(300), ON);
    } else {
      text(p.sessions === 1 ? "SESIÓN CON BAFFY" : "SESIONES CON BAFFY", 96, 400, sans(26, 600), DIM); text(String(p.sessions), 84, 640, serif(300), ON);
      rule(720, "rgba(246,243,236,.3)", 96, W - 96);
      text(p.overcome === 1 ? "PROBLEMA SUPERADO" : "PROBLEMAS SUPERADOS", 96, 800, sans(26, 600), DIM); text(String(p.overcome), 84, 1040, serif(300), ON);
    }
    text(who, 96, 1200, serif(48, 500), ON); text(sub, 96, 1250, sans(26), DIM);
  } else if (style === "bolsa") {
    x.fillStyle = IV; x.fillRect(0, 0, W, H);
    drawLogo(x, 96, 150, 54, INK); text(tag, W - 96, 144, sans(24, 600), MUT, "right");
    text(`${p.clubs} de 14`, 90, 330, serif(150), INK);
    text("PALOS EN MI BOLSA", 96, 390, sans(26, 600), MUT);
    const end = await bag(96, 470, 112, 7, INK, LINE, 64);
    rule(end + 44, LINE, 96, W - 96);
    text(who, 96, 1200, serif(48, 500), INK); text(sub, 96, 1250, sans(26), MUT);
    text(`${p.points} PUNTOS`, W - 96, 1250, sans(26, 600), GR, "right");
  } else if (style === "carne") {
    x.fillStyle = INK; x.fillRect(0, 0, W, H);
    const cx = 110, cy = 250, cw = W - 220, chh = 540;
    x.fillStyle = IV; x.beginPath(); x.roundRect(cx, cy, cw, chh, 28); x.fill();
    drawLogo(x, cx + 56, cy + 96, 50, INK); text(tag, cx + cw - 56, cy + 90, sans(22, 600), MUT, "right");
    text(who, cx + 56, cy + chh - 150, serif(64, 500), INK);
    text(sub, cx + 56, cy + chh - 98, sans(26), MUT);
    rule(cy + chh - 66, LINE, cx + 56, cx + cw - 56);
    text(`DESDE ${mes(p.since).toUpperCase()}`, cx + 56, cy + chh - 30, sans(20, 600), MUT);
    const cols = two ? [["LICENCIA", fmtH(hcp)], ["SWING", String(p.swingHcp)], ["PALOS", `${p.clubs}/14`]] : [[p.sessions === 1 ? "SESIÓN" : "SESIONES", String(p.sessions)], ["SUPERADOS", String(p.overcome)], ["PALOS", `${p.clubs}/14`]];
    cols.forEach(([l, v], i) => { const px = cx + i * (cw / 3); text(l, px, 910, sans(22, 600), "rgba(246,243,236,.6)"); text(v, px - 4, 1020, serif(104), i === 1 && two ? "#9CC5AC" : IV);
      if (i) { x.strokeStyle = "rgba(246,243,236,.25)"; x.beginPath(); x.moveTo(px - 28, 880); x.lineTo(px - 28, 1040); x.stroke(); } });
    text("Baffy · mi profesor de golf", W / 2, 1240, serif(34), "rgba(246,243,236,.6)", "center");
  } else {
    x.fillStyle = IV; x.fillRect(0, 0, W, H);
    x.strokeStyle = INK; x.lineWidth = 3; x.strokeRect(48, 48, W - 96, H - 96); x.lineWidth = 1; x.strokeRect(62, 62, W - 124, H - 124);
    drawLogo(x, 112, 168, 54, INK); text(tag, W - 112, 162, sans(24, 600), MUT, "right");
    rule(204);
    const lines = two ? [["Mi licencia", INK], [`dice ${fmtH(hcp)}.`, INK], ["Mi swing", GR], [`dice ${p.swingHcp}.`, GR]]
      : [[`${p.sessions} ${p.sessions === 1 ? "sesión" : "sesiones"}.`, INK], [`${p.found} ${p.found === 1 ? "problema" : "problemas"}`, INK], [p.found === 1 ? "localizado." : "localizados.", INK], [`${p.overcome} ${p.overcome === 1 ? "superado." : "superados."}`, GR]];
    let y = 400; for (const [t, col] of lines) { text(t, 108, y, serif(132), col); y += 142; }
    text(who, 112, 986, serif(52, 500), INK); text(sub, 112, 1036, sans(28), MUT);
    await bag(112, 1090, 58, 14, INK, LINE);
    text(`${p.clubs} DE 14 PALOS EN LA BOLSA`, 112, 1242, sans(26, 600), MUT); text(`${p.points} PUNTOS`, W - 112, 1242, sans(26, 600), MUT, "right");
  }
  return c;
}
// Entrar en otro dispositivo: este enseña un código de un solo uso (10 minutos) y el otro lo escribe en "Ya soy socio".
async function linkDevice() {
  const el = $("pf-ceremony"), m = member();
  el.innerHTML = `<div class="cer-in lnk"><p class="over">Entrar en otro dispositivo</p><h1 id="lnk-code">······</h1><p class="lead" id="lnk-msg">Preparando tu código…</p><button class="btn" id="lnk-ok">Hecho</button></div>`;
  el.hidden = false;
  $("lnk-ok").onclick = () => { el.hidden = true; el.innerHTML = ""; };
  try {
    const c = await api({ action: "link", token: m.token });
    if (!$("lnk-code")) return;
    $("lnk-code").textContent = c.code;
    $("lnk-msg").textContent = "En el otro dispositivo abre Baffy, toca «Ya soy socio» y escribe este código. Vale una vez y caduca en diez minutos.";
  } catch { if ($("lnk-msg")) $("lnk-msg").textContent = "No he podido conectar. Comprueba que tienes internet y prueba otra vez."; }
}
// Visualizador: se pasa de un diseño a otro con el dedo y se comparte el que está delante.
// Estructura de Mobbin: AllTrails ("Sending to someone?") y Locket ("Share with friends!"): fondo oscuro, tarjetas que asoman, puntos y dos acciones.
async function share() {
  const el = $("pf-ceremony"), X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  el.innerHTML = `<div class="shr"><button class="shr-x" id="shr-x" aria-label="Cerrar">${X}</button><p class="shr-t">Compartir mi ficha</p><p class="shr-s">Desliza para elegir el diseño</p>
    <div class="shr-track" id="shr-track">${CARD_STYLES.map(([k]) => `<div class="shr-card" data-k="${k}"></div>`).join("")}</div>
    <p class="shr-name" id="shr-name">${CARD_STYLES[0][1]}</p><div class="shr-dots" id="shr-dots">${CARD_STYLES.map((_, i) => `<i${i ? "" : ' class="on"'}></i>`).join("")}</div>
    <div class="shr-acts"><button class="btn ghost" id="shr-save">Guardar imagen</button><button class="btn" id="shr-go">Compartir</button></div></div>`;
  el.classList.add("dark"); el.hidden = false;
  const track = $("shr-track"), cards = [...track.children], canvases = {};
  let cur = 0;
  const close = () => { el.hidden = true; el.classList.remove("dark"); el.innerHTML = ""; };
  $("shr-x").onclick = close;
  const pick = () => { const mid = track.scrollLeft + track.clientWidth / 2; let best = 0, d = 1e9;
    cards.forEach((n, i) => { const dd = Math.abs(n.offsetLeft + n.offsetWidth / 2 - mid); if (dd < d) { d = dd; best = i; } });
    if (best !== cur) { cur = best; $("shr-name").textContent = CARD_STYLES[cur][1]; [...$("shr-dots").children].forEach((n, i) => n.classList.toggle("on", i === cur)); } };
  track.onscroll = pick;
  cards.forEach((n, i) => (n.onclick = () => n.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" })));
  for (const n of cards) { const cv = await shareCard(n.dataset.k); if (!el.contains(n)) return; canvases[n.dataset.k] = cv; n.appendChild(cv); }
  const out = async (save) => {
    const cv = canvases[CARD_STYLES[cur][0]]; if (!cv) return;
    const blob = await new Promise((r) => cv.toBlob(r, "image/png")), file = new File([blob], "mi-ficha-baffy.png", { type: "image/png" });
    try {
      if (!save && navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] });
      else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
    } catch {}
  };
  $("shr-go").onclick = () => out(false); $("shr-save").onclick = () => out(true);
}
window.BaffyProfile = { record, open, openEvo, evoPlan, compute, ceremony, flushCeremony, shareCard, CARD_STYLES, watching, keepSwings, openBeforeAfter, mediaPut, mediaGet, CLUBS, RULES };
// Al abrir: sube las imágenes y las medidas que falten y, si este móvil no sabe cuáles hay en el servidor, lo pregunta.
if (member()) { evoUpload(); swingsUpload(); if (!localStorage.getItem("baffy.evoCloud")) evoCloud(); }
