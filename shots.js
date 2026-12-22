// Baffy · el palo, la distancia y la voz.
// Lo usa app.js (y profile.js para "Tus palos"). Aquí solo hay datos y cuentas, sin pantalla: la lista de palos,
// cómo se entiende lo que dices por voz (en español y en inglés), el oído de Baffy (reconocimiento de voz del
// navegador, a ratos cortos), las unidades y el historial por palo.

// Los palos reales de la bolsa (no confundir con "tu bolsa" del perfil, que son los niveles).
export const CLUBS = [
  ["dr", "Driver"], ["w3", "Madera 3"], ["w5", "Madera 5"], ["hy", "Híbrido"],
  ["i4", "Hierro 4"], ["i5", "Hierro 5"], ["i6", "Hierro 6"], ["i7", "Hierro 7"], ["i8", "Hierro 8"], ["i9", "Hierro 9"],
  ["pw", "Pitching wedge"], ["gw", "Gap wedge"], ["sw", "Sand wedge"], ["lw", "Lob wedge"],
];
export const clubName = (k) => (CLUBS.find((c) => c[0] === k) || [, ""])[1];
// Corto, para la pantalla de la cámara y las filas.
export const clubShort = (k) => ({ dr: "Driver", w3: "Madera 3", w5: "Madera 5", hy: "Híbrido", pw: "PW", gw: "GW", sw: "SW", lw: "LW" }[k] || clubName(k));

// ---------- números dichos en palabras ----------
const ES_N = { cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15,
  dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintiun: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
  treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300, cuatrocientos: 400 };
const EN_N = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const plain = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
// Junta las palabras de un número seguidas ("ciento cincuenta y cinco", "one hundred fifty") y las pasa a cifras.
function wordsToDigits(t) {
  const w = t.split(" "), out = [];
  let cur = null;
  const flush = () => { if (cur !== null) out.push(String(cur)); cur = null; };
  for (let i = 0; i < w.length; i++) {
    const x = w[i];
    if (x in ES_N || x in EN_N) { const v = x in ES_N ? ES_N[x] : EN_N[x]; cur = cur === null ? v : cur + v; continue; }
    if (x === "hundred" && cur !== null) { cur *= 100; continue; }
    if ((x === "y" || x === "and") && cur !== null && i + 1 < w.length && (w[i + 1] in ES_N || w[i + 1] in EN_N)) continue;
    flush(); out.push(x);
  }
  flush();
  return out.join(" ");
}

// ---------- lo que dices después de un swing ----------
// Devuelve { ball, dist, club, undo } con lo que se haya entendido (lo demás, sin poner).
const BALL_WORDS = [
  ["suelo", /\b(suelo|rasa|rasante|topada|topado|top|toppe|toppeada|ground|grounder|topped|thin|worm burner)\b/],
  ["cielo", /\b(cielo|alta|alto|globo|arriba|sky|skied|high|balloon|pop up|popped)\b/],
  ["izquierda", /\b(izquierda|izquierdas|gancho|hook|hooked|pull|pulled|left)\b/],
  ["derecha", /\b(derecha|derechas|slice|sliced|push|pushed|fade|right)\b/],
  ["recta", /\b(recta|recto|rectas|centro|al medio|medio|perfecta|perfecto|straight|center|centre|middle|perfect|pure)\b/],
];
// Palos dichos: "driver", "madera tres", "hierro 7", "siete" solo si va con "hierro" o "palo".
function clubOf(t) {
  if (/\bdriver\b/.test(t)) return "dr";
  if (/\b(hibrido|hybrid|rescue)\b/.test(t)) return "hy";
  if (/\b(pitching|pitch|pw)\b/.test(t)) return "pw";
  if (/\b(gap|gw)\b/.test(t)) return "gw";
  if (/\b(sand|arena|sw)\b/.test(t)) return "sw";
  if (/\b(lob|lw)\b/.test(t)) return "lw";
  let m = t.match(/\b(?:madera|wood)\s*(\d)\b/) || t.match(/\b(\d)\s*wood\b/);
  if (m && (m[1] === "3" || m[1] === "5")) return "w" + m[1];
  m = t.match(/\b(?:hierro|iron|palo|club)\s*(\d)\b/) || t.match(/\b(\d)\s*iron\b/);
  if (m && +m[1] >= 4 && +m[1] <= 9) return "i" + m[1];
  return null;
}
export function parseSaid(raw) {
  let t = wordsToDigits(plain(raw || ""));
  const r = {};
  if (/\b(borra|borrar|quita|anula|deshaz|delete|undo|scratch|cancel)\b/.test(t)) { r.undo = true; return r; }
  // Marcar el bueno: «buena», «muy buena», «esta sí», «good», «great». «Mala» o «no» quita la marca.
  if (/\b(buena|bueno|buenisima|buenisimo|esta si|esa si|genial|good|great|nice|keeper)\b/.test(t)) r.good = true;
  else if (/\b(mala|malo|fatal|bad|no buena|not good)\b/.test(t)) r.good = false;
  // El palo primero, y se quita del texto para que su número no se lea como metros.
  const club = clubOf(t);
  if (club) { r.club = club; t = t.replace(/\b(?:madera|wood|hierro|iron|palo|club)\s*\d\b|\b\d\s*(?:wood|iron)\b/g, " "); }
  for (const [k, re] of BALL_WORDS) if (re.test(t)) { r.ball = k; break; }
  // "recta a la derecha" no existe: si dice derecha o izquierda, manda eso. "Derecha" también es "recta" para algunos ("ha ido derecha"):
  // solo se toma como recta si va con "ha ido derecha" / "todo derecho". Es raro y se deja como derecha.
  const n = t.match(/\b(\d{2,3})\b/);
  if (n) { const v = +n[1]; if (v >= 10 && v <= 400) r.dist = v; }
  return r;
}

// ---------- el oído de Baffy ----------
// El navegador escucha solo a ratos: tras cada swing, unos segundos. En el iPhone el reconocimiento puede no estar,
// o fallar cuando la app está en la pantalla de inicio; en ese caso todo se apunta tocando.
const SR = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
export const canListen = () => !!SR;
let rec = null, stopTimer = 0;
export function listen({ ms = 8000, onText, onEnd } = {}) {
  stopListening();
  if (!SR) { onEnd && onEnd("none"); return false; }
  try {
    const r = new SR(); rec = r;
    r.lang = (typeof window !== "undefined" && window.BaffyLocale) || "es-ES";
    r.interimResults = false; r.continuous = true; r.maxAlternatives = 3;
    let heard = "";
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) {
        // De las alternativas, la primera que diga algo que entendamos.
        const alts = [...e.results[i]].map((a) => a.transcript);
        const good = alts.find((a) => { const p = parseSaid(a); return p.ball || p.dist || p.club || p.undo || p.good !== undefined; }) || alts[0];
        heard += " " + good;
        if (onText && onText(good, heard.trim()) === "stop") stopListening();
      }
    };
    r.onerror = (e) => { if (rec === r) { rec = null; onEnd && onEnd(e.error || "error"); } };
    r.onend = () => { if (rec === r) { rec = null; onEnd && onEnd("end"); } };
    r.start();
    stopTimer = setTimeout(() => { if (rec === r) stopListening(); }, ms);
    return true;
  } catch { rec = null; onEnd && onEnd("error"); return false; }
}
export function stopListening() {
  clearTimeout(stopTimer);
  const r = rec; rec = null;
  if (r) { try { r.stop(); } catch {} }
}
export const listening = () => !!rec;

// Baffy contesta en voz alta (en el idioma de la app). En el iPhone solo funciona tras un primer toque: unlockVoice().
export function say(text, onDone) {
  let done = false, timer = 0;
  const end = () => { if (done) return; done = true; clearTimeout(timer); onDone && onDone(); };
  if (typeof window === "undefined" || !window.speechSynthesis) return end();
  const t = window.BaffyT ? window.BaffyT(text) : text;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t), L = window.BaffyLocale || "es-ES"; u.lang = L; u.rate = 1.05;
    const vs = speechSynthesis.getVoices(), v = vs.find((x) => x.lang === L) || vs.find((x) => x.lang.slice(0, 2) === L.slice(0, 2)); if (v) u.voice = v;
    u.onend = end; u.onerror = end;
    // Por si el móvil no avisa de que ha terminado de hablar: se sigue igualmente al cabo de un rato.
    timer = setTimeout(end, 1200 + t.length * 85);
    speechSynthesis.speak(u);
  } catch { end(); }
}
export function unlockVoice() { try { if (window.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance("")); } catch {} }

// ---------- unidades ----------
// Todo se guarda en metros. En inglés se enseña en yardas salvo que el jugador elija metros (baffy.unit).
export function unit() {
  let u = null; try { u = localStorage.getItem("baffy.unit"); } catch {}
  return u === "m" || u === "yd" ? u : (typeof window !== "undefined" && window.BaffyLang === "en" ? "yd" : "m");
}
export function setUnit(u) { try { localStorage.setItem("baffy.unit", u); } catch {} }
export const toUnit = (m) => (m ? Math.round(unit() === "yd" ? m / 0.9144 : m) : 0);
export const fromUnit = (v) => (v ? Math.round(unit() === "yd" ? v * 0.9144 : v) : 0);
export const unitLabel = () => (unit() === "yd" ? "yd" : "m");

// ---------- tus palos: historial por sesión y palo ----------
// baffy.palos = [{ id (sesión), club, n (swings), good (marcados como buenos), m (media de metros apuntada, 0 si no) }]
const PKEY = "baffy.palos";
export function loadPalos() { try { return JSON.parse(localStorage.getItem(PKEY) || "[]"); } catch { return []; } }
export function keepPalos(sessionId, rows) {
  const old = loadPalos().filter((r) => r.id === sessionId);
  const mine = rows.filter((r) => r.club).map((r) => ({ id: sessionId, club: r.club, n: r.n, good: r.good, m: r.m || (old.find((o) => o.club === r.club) || {}).m || 0 }));
  const all = loadPalos().filter((r) => r.id !== sessionId).concat(mine).slice(-600);
  try { localStorage.setItem(PKEY, JSON.stringify(all)); } catch {}
}
export function setPaloMeters(sessionId, club, m) {
  const all = loadPalos(), r = all.find((x) => x.id === sessionId && x.club === club);
  if (!r) return;
  r.m = m > 0 ? m : 0;
  try { localStorage.setItem(PKEY, JSON.stringify(all)); } catch {}
}
export const paloMeters = (sessionId, club) => (loadPalos().find((x) => x.id === sessionId && x.club === club) || {}).m || 0;
// Por palo: sesiones, swings, buenos de cada diez, la media de las tres últimas sesiones con metros y la de hace un mes o más.
export function palosSummary() {
  const all = loadPalos(), out = [], MONTH = 30 * 864e5, now = Date.now();
  CLUBS.forEach(([k]) => {
    const rows = all.filter((r) => r.club === k);
    if (!rows.length) return;
    const n = rows.reduce((t, r) => t + r.n, 0), good = rows.reduce((t, r) => t + r.good, 0);
    const withM = rows.filter((r) => r.m), last = withM.slice(-3);
    const m = last.length ? Math.round(last.reduce((t, r) => t + r.m, 0) / last.length) : 0;
    const old = withM.filter((r) => now - r.id >= MONTH && !last.includes(r)).slice(-3);
    const before = old.length ? Math.round(old.reduce((t, r) => t + r.m, 0) / old.length) : 0;
    out.push({ club: k, sessions: rows.length, n, good, per10: n ? Math.round((good / n) * 10) : 0, m, before });
  });
  return out;
}
