// Baffy · el repaso del swing: colocación, arriba, golpe y final, con todo lo medido en cada momento.
// Cada línea lleva su estado: "ok" (bien), "bad" (para trabajar) o "info" (dato, sin nota: no hay un límite validado).
const secs = (ms) => (ms / 1000).toFixed(1).replace(".", ",");
const isNum = (v) => typeof v === "number";
export const pathText = (cm) => (!isNum(cm) ? "No las he visto bien" : cm >= 4 ? `Bajan ${cm} cm por fuera de por donde subieron` : cm <= -4 ? `Bajan ${-cm} cm por dentro de por donde subieron` : "Bajan por donde subieron");
const head = (cm) => (cm > 0 ? `Sube ${cm} cm` : cm < 0 ? `Baja ${-cm} cm` : "En su sitio");
const st = (bad) => (bad ? "bad" : "ok");

export function moments(sw) {
  const v = sw.vals, f = sw.flags, out = sw.faceOn ? front(sw, v, f) : side(sw, v, f);
  if (v.upMs > 0 && v.downMs > 0) out.push({ k: "tempo", name: "Ritmo", rows: [["Subida y bajada", `Subes en ${secs(v.upMs)} s y bajas en ${secs(v.downMs)} s`, "info"]] });
  return out;
}
function side(sw, v, f) {
  const near = f.close; // las cuatro pistas de que te enderezas solo se marcan si juntas dan el fallo
  return [
    { k: "addr", name: "Al colocarte", rows: [
      ["Espalda", f.tall ? `Muy de pie, ${v.tall}°` : f.crouch ? `Muy agachada, ${v.tall}°` : `Inclinada ${v.tall}°`, st(f.tall || f.crouch)],
      isNum(v.reach) && ["Brazos", f.reach ? `Muy estirados: manos ${v.reach} cm por delante de los hombros` : "Cuelgan bajo los hombros", st(f.reach)],
      isNum(v.knee) && ["Rodilla de atrás", `Doblada ${180 - v.knee}°`, "info"],
    ] },
    { k: "top", name: "Arriba", rows: [
      isNum(v.bend) && ["Espalda", f.bend ? `Te enderezas ${-v.bend}° al subir` : "Mantienes la inclinación", st(f.bend)],
      ["Cabeza", head(sw.riseTop), st(f.down || sw.riseTop >= 5)],
      ["Cabeza hacia la bola", v.headIn > 0 ? `Se acerca ${v.headIn} cm` : v.headIn < 0 ? `Se aleja ${-v.headIn} cm` : "En su sitio", "info"],
      isNum(v.topH) && ["Manos", v.topH >= 0 ? `${v.topH} cm sobre los hombros` : `${-v.topH} cm bajo los hombros`, "info"],
      isNum(v.knee) && isNum(v.kneeTop) && ["Rodilla de atrás", v.kneeTop - v.knee >= 4 ? `Se estira ${v.kneeTop - v.knee}°` : v.kneeTop - v.knee <= -4 ? `Se dobla ${v.knee - v.kneeTop}° más` : "Se mantiene", "info"],
    ] },
    { k: "imp", name: "En el golpe", rows: [
      ["Espalda", v.post > 0 ? `Te enderezas ${v.post}°` : v.post < 0 ? `Te inclinas ${-v.post}° más` : "La mantienes", near && v.post >= 8 ? "bad" : v.post >= 8 ? "info" : "ok"],
      ["Cabeza", head(sw.riseImp), st(sw.riseImp >= 5)],
      ["Cadera hacia la bola", v.close > 0 ? `Se acerca ${v.close} cm` : v.close < 0 ? `Se aleja ${-v.close} cm` : "En su sitio", st(v.close >= 8)],
      isNum(v.handsUp) && ["Manos", v.handsUp > 0 ? `Llegan ${v.handsUp} cm más altas que al empezar` : v.handsUp < 0 ? `Llegan ${-v.handsUp} cm más bajas que al empezar` : "A la misma altura que al empezar", near && v.handsUp >= 10 ? "bad" : "info"],
      ["Camino de las manos", pathText(v.over) + (isNum(v.over) ? " (estimación)" : ""), "info"],
    ] },
    { k: "fin", name: "El final", rows: [
      ["Equilibrio", !isNum(v.bal) ? "No te he visto bien" : f.balance ? `Tu cadera se mueve ${v.bal} cm` : "Terminas quieto", !isNum(v.bal) ? "info" : st(f.balance)],
      isNum(v.finMs) && ["Aguantas arriba", v.finMs >= 1000 ? "Un segundo o más" : `${secs(v.finMs)} s`, "info"],
    ] },
  ].map(clean);
}
function front(sw, v, f) {
  return [
    { k: "addr", name: "Al colocarte", rows: [], note: "Desde atrás te miro la espalda, los brazos y la rodilla." },
    { k: "top", name: "Arriba", rows: [
      ["Cabeza", head(sw.riseTop), st(f.down || sw.riseTop >= 5)],
      ["Cadera", v.sway > 0 ? `${v.sway} cm hacia atrás` : v.sway < 0 ? `${-v.sway} cm hacia el objetivo` : "En su sitio", st(f.sway)],
      ["Giro de hombros", f.turn ? "Corto (estimación)" : "Suficiente (estimación)", "info"],
    ] },
    { k: "imp", name: "En el golpe", rows: [
      ["Cabeza", head(sw.riseImp), st(sw.riseImp >= 5)],
      ["Cadera", v.hang > 0 ? `${v.hang} cm hacia el objetivo` : v.hang < 0 ? `${-v.hang} cm hacia atrás` : "Donde empezó", st(f.hang)],
      v.group === "hierro" && v.flipSure && ["Manos", v.flip < 0 ? `${-v.flip} cm por detrás de donde empezaron (estimación)` : `${v.flip} cm por delante de donde empezaron (estimación)`, "info"],
    ] },
    { k: "fin", name: "Después del golpe", rows: [
      v.wing ? ["Brazo de delante", f.wing ? `Se encoge, ${v.wing}°` : "Sigue estirado", st(f.wing)] : ["Brazo de delante", "No te he visto bien el brazo", "info"],
    ] },
  ].map(clean);
}
const clean = (m) => ({ ...m, rows: m.rows.filter(Boolean) });

const DOT = { ok: "Bien", bad: "Para trabajar", info: "Dato" };
export function reviewHtml(sw) {
  const L = moments(sw), pics = sw.pics || {};
  return `<p class="rv-h">El repaso</p>` + L.map((m) => {
    const img = pics[m.k];
    return `<div class="rv${img ? "" : " nopic"}">${img ? `<button class="rv-pic" aria-label="Ver la imagen en grande"><img alt="" src="${img}"></button>` : ""}<div class="rv-body"><p class="rv-t">${m.name}</p>` +
      m.rows.map(([a, b, s]) => `<div class="rv-row ${s}"><i role="img" aria-label="${DOT[s]}"></i><span><b>${a}</b><em>${b}</em></span></div>`).join("") + (m.note ? `<p class="rv-note">${m.note}</p>` : "") + `</div></div>`;
  }).join("") + `<p class="rv-key"><span class="ok"><i></i>Bien</span><span class="bad"><i></i>Para trabajar</span><span class="info"><i></i>Dato, sin nota</span></p>`;
}

// La imagen de cada momento con las líneas del cuerpo que se han medido: espalda y pierna (desde atrás) u hombros y espalda (de frente).
// p: { hip, sh, shL, shR, leg: [cadera, rodilla, tobillo] | null, hands, bad }
export function drawBody(canvas, p) {
  if (!canvas) return "";
  const W = canvas.width, H = canvas.height, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d"), u = Math.min(W, H * 0.5625) / 300; x.drawImage(canvas, 0, 0);
  x.lineCap = "round"; x.lineJoin = "round";
  const line = (pts, col) => { x.beginPath(); pts.forEach((q, i) => (i ? x.lineTo(q.x * W, q.y * H) : x.moveTo(q.x * W, q.y * H))); x.strokeStyle = "rgba(17,19,15,.45)"; x.lineWidth = 6 * u; x.stroke(); x.strokeStyle = col; x.lineWidth = 3.4 * u; x.stroke(); };
  const dot = (q, col) => { x.beginPath(); x.arc(q.x * W, q.y * H, 5 * u, 0, 7); x.fillStyle = col; x.fill(); };
  const iv = "#F6F3EC", red = "#FF7A5C";
  if (p.leg) { line(p.leg, iv); dot(p.leg[1], iv); }
  if (p.shL) line([p.shL, p.shR], iv);
  line([p.hip, p.sh], p.bad ? red : iv); dot(p.hip, p.bad ? red : iv); dot(p.sh, p.bad ? red : iv);
  if (p.hands) dot(p.hands, iv);
  // Recorte alrededor del cuerpo, para que en pequeño se vea bien.
  const h = Math.min(H, (p.span || 0.8) * H), w = Math.min(W, h * 0.62), cx = Math.min(W - w / 2, Math.max(w / 2, p.hip.x * W)), y0 = Math.max(0, Math.min(H - h, (p.y0 || 0) * H));
  const o = document.createElement("canvas"); o.width = 330; o.height = Math.round((330 * h) / w);
  o.getContext("2d").drawImage(c, cx - w / 2, y0, w, h, 0, 0, o.width, o.height);
  return o.toDataURL("image/jpeg", 0.82);
}

// ---------- lo que más cambia de un swing a otro ----------
// Cada medida se compara con lo que ya varía en una tanda regular (7 swings seguidos de Vicente, 7-dic). No hace falta un modelo ideal:
// lo que cambia mucho más que eso es lo que hace que un swing salga distinto del siguiente.
const sig = (pos, neg) => (n) => (n > 0 ? `${n} cm ${pos}` : n < 0 ? `${-n} cm ${neg}` : "0 cm");
const SPREAD = {
  side: [
    ["cabeza en el golpe", (s) => s.riseImp, 2.5, sig("más alta", "más baja")], ["cabeza arriba", (s) => s.riseTop, 2, sig("más alta", "más baja")],
    ["espalda en el golpe", (s) => s.vals.post, 3, (n) => (n > 0 ? `${n}° más recta` : n < 0 ? `${-n}° más inclinada` : "0°")], ["postura al colocarte", (s) => s.vals.tall, 2.5, (n) => `${n}°`],
    ["cadera en el golpe", (s) => s.vals.close, 2.5, sig("hacia la bola", "lejos de la bola")], ["altura de las manos en el golpe", (s) => s.vals.handsUp, 2.5, sig("más altas", "más bajas")],
    ["altura de las manos arriba", (s) => s.vals.topH, 2.5, (n) => `${n} cm`],
  ],
  front: [
    ["cabeza en el golpe", (s) => s.riseImp, 2.5, sig("más alta", "más baja")], ["cabeza arriba", (s) => s.riseTop, 2, sig("más alta", "más baja")],
    ["cadera al subir el palo", (s) => s.vals.sway, 2, sig("hacia atrás", "hacia el objetivo")], ["cadera en el golpe", (s) => s.vals.hang, 2.5, sig("hacia el objetivo", "hacia atrás")],
    ["tiempo de subida", (s) => (s.vals.upMs > 0 ? s.vals.upMs : null), 80, (n) => `${secs(n)} s`],
  ],
};
export function spread(swings) {
  const isFront = swings.filter((s) => s.faceOn).length > swings.length / 2, l = swings.filter((s) => s.faceOn === isFront);
  if (l.length < 5) return null;
  const all = SPREAD[isFront ? "front" : "side"].map(([name, get, noise, say]) => {
    const v = l.map(get).filter(isNum).sort((a, b) => a - b); if (v.length < 5 || v.length < l.length * 0.7) return null;
    const at = (q) => v[Math.round((v.length - 1) * q)], lo = at(0.1), hi = at(0.9);
    return { name, say, lo, hi, r: (hi - lo) / 2.56 / noise }; // de la franja donde caen 8 de cada 10 a desviación típica
  }).filter(Boolean).sort((a, b) => b.r - a.r);
  if (all.length < 2) return null;
  const most = all[0], least = all[all.length - 1], out = {};
  if (most.r >= 1.3) out.most = `Lo que más cambia: ${most.name}. Va de ${most.say(most.lo)} a ${most.say(most.hi)}.`;
  if (least.r <= 1 && least !== most) out.least = `Lo que menos cambia: ${least.name}.`;
  return out.most || out.least ? out : null;
}
