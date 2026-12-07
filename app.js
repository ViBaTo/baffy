// Baffy · prueba técnica de cámara
// Todo se analiza en el propio móvil con MediaPipe Pose Landmarker.
import { FilesetResolver, PoseLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/vision_bundle.mjs";

const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm";
const MODEL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

// Puntos del cuerpo (índices de MediaPipe Pose)
const NOSE = 0, L_SH = 11, R_SH = 12, L_WR = 15, R_WR = 16, L_HIP = 23, R_HIP = 24, L_ANK = 27, R_ANK = 28;

const $ = (id) => document.getElementById(id);
const video = $("video"), overlay = $("overlay"), octx = overlay.getContext("2d");
const snap = document.createElement("canvas"), sctx = snap.getContext("2d", { willReadFrequently: true });

const ICONS = {
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12l7 7 7-7"/></svg>',
  person: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2.5"/><path d="M12 8v7M8 22l4-7 4 7M7 11h10"/></svg>',
  arms: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="2.5"/><path d="M12 12v5M9 22l3-5 3 5M7 3l3 6M17 3l-3 6"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>',
  wait: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
};

let landmarker = null, stream = null, running = false, lastTs = -1;
let audio = null, heightCm = 175, swingCount = 0, showPoints = false;

// ---------- utilidades ----------
let replayToken = 0;
function show(id) {
  if (id !== "s-result") replayToken++; // corta la repetición si sales del resultado
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === id));
}
function tone(freq = 880, ms = 140) {
  if (!audio) return;
  const o = audio.createOscillator(), g = audio.createGain();
  o.frequency.value = freq; o.type = "sine";
  g.gain.setValueAtTime(0.0001, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.35, audio.currentTime + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + ms / 1000);
  o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + ms / 1000 + 0.02);
}
function setCam(state, icon, title, sub) {
  const s = $("s-cam");
  s.classList.toggle("ok", state === "ok");
  s.classList.toggle("busy", state === "busy");
  if ($("cam-title").textContent !== title) {
    $("cam-icon").innerHTML = ICONS[icon] || "";
    $("cam-title").innerHTML = title;
  }
  $("cam-sub").textContent = sub || "";
}
function setPill(k, ok) {
  document.querySelector(`.pill[data-k="${k}"]`).classList.toggle("ok", !!ok);
}
const vis = (p) => p && (p.visibility ?? 1) > 0.5;
// Centro de la cabeza: media de nariz y orejas visibles (más estable cuando giras la cara).
function headPoint(lm) {
  const pts = [lm[0], lm[7], lm[8]].filter(vis);
  if (!pts.length) return lm[0];
  return { x: lm[0].x, y: pts.reduce((s, p) => s + p.y, 0) / pts.length };
}
// Altura del cuerpo en pantalla (nariz a tobillo). Si no se ven los pies,
// se estima con el largo del tronco (hombros a cadera ≈ 29 % de la altura).
function bodyHeight(lm, head) {
  const aL = lm[L_ANK], aR = lm[R_ANK];
  if (vis(aL) && vis(aR) && Math.max(aL.y, aR.y) < 0.98) return Math.max(aL.y, aR.y) - head.y;
  const sh = mid(lm[L_SH], lm[R_SH]), hip = mid(lm[L_HIP], lm[R_HIP]);
  const ar = (video.videoWidth || 9) / (video.videoHeight || 16);
  const torso = Math.hypot((sh.x - hip.x) * ar, sh.y - hip.y);
  return (torso / 0.29) * 0.9;
}
// Largo del tronco en pantalla y separación entre muñecas medida en "troncos".
function torsoLen(lm) {
  const sh = mid(lm[L_SH], lm[R_SH]), hip = mid(lm[L_HIP], lm[R_HIP]);
  const ar = (video.videoWidth || 9) / (video.videoHeight || 16);
  return Math.hypot((sh.x - hip.x) * ar, sh.y - hip.y) || 0.3;
}
function handsApart(lm) {
  if (!vis(lm[L_WR]) || !vis(lm[R_WR])) return 0; // una mano tapada: no se puede saber
  const ar = (video.videoWidth || 9) / (video.videoHeight || 16);
  return Math.hypot((lm[L_WR].x - lm[R_WR].x) * ar, lm[L_WR].y - lm[R_WR].y) / torsoLen(lm);
}
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
function grab(w = 360) {
  const h = Math.round((video.videoHeight / video.videoWidth) * w) || 640;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"); x.translate(w, 0); x.scale(-1, 1); x.drawImage(video, 0, 0, w, h);
  return c;
}

// ---------- arranque ----------
$("b-start").onclick = () => {
  // El audio en iOS solo se desbloquea con un toque del usuario.
  try { audio = new (window.AudioContext || window.webkitAudioContext)(); tone(1, 1); } catch {}
  const saved = localStorage.getItem("baffy.height");
  if (saved) $("i-height").value = saved;
  show("s-setup");
  initModel(); // empieza a descargar el modelo mientras lee
};

async function initModel() {
  if (landmarker) return landmarker;
  const files = await FilesetResolver.forVisionTasks(WASM);
  const opts = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL, delegate },
    runningMode: "VIDEO", numPoses: 1,
    minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
  try { landmarker = await PoseLandmarker.createFromOptions(files, opts("GPU")); }
  catch { landmarker = await PoseLandmarker.createFromOptions(files, opts("CPU")); }
  return landmarker;
}

$("b-camera").onclick = async () => {
  heightCm = Math.min(220, Math.max(120, Number($("i-height").value) || 175));
  localStorage.setItem("baffy.height", String(heightCm));
  $("setup-msg").textContent = "";
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 1280 }, frameRate: { ideal: 30 } },
    });
  } catch (e) {
    $("setup-msg").textContent = "No he podido abrir la cámara. Revisa el permiso de cámara para este sitio en Ajustes.";
    return;
  }
  video.srcObject = stream;
  await video.play().catch(() => {});
  show("s-cam");
  setCam("busy", "wait", "Preparando", "Cargando el análisis, unos segundos");
  try { await initModel(); }
  catch (e) { setCam("busy", "wait", "Algo ha fallado", "No se ha podido cargar el análisis. Revisa la conexión y vuelve a intentarlo."); return; }
  resetSession();
  running = true;
  requestAnimationFrame(loop);
};

$("b-stop").onclick = stopAll;
$("b-results").onclick = () => { if (swings.length) openSummary(); };
$("b-end").onclick = openSummary;
$("b-again").onclick = resume;
$("b-more").onclick = resume;
$("b-exit").onclick = stopAll;
document.querySelectorAll("#mode button").forEach((b) => (b.onclick = () => setMode(b.dataset.mode)));

function resume() { show("s-cam"); resetSwing(); running = true; requestAnimationFrame(loop); }
function setMode(m) {
  mode = m;
  document.querySelectorAll("#mode button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === m)));
}
function updateCount() {
  const n = swings.length;
  $("b-results").textContent = n ? `Ver resultados · ${n} ${n === 1 ? "swing" : "swings"}` : "Aún no hay swings";
  $("b-results").disabled = !n;
}
$("b-points").onclick = () => {
  showPoints = !showPoints;
  $("s-cam").classList.toggle("points", showPoints);
  $("b-points").setAttribute("aria-pressed", String(showPoints));
  $("b-points").textContent = showPoints ? "Ocultar puntos" : "Ver puntos";
};

function stopAll() {
  running = false;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  show("s-intro");
}

// ---------- estado ----------
// fase: "checks" → "ready" → "swing" → resultado
let phase, clubOkAt, lastLightAt, lightOk, okSince;
let addr, addrBuf, top, low, frozenAt, inSwing, swingStart, frames, pre = [], maxApart = 0;
let swings = [], mode = "uno", fpsAvg = 0, lastFrameTs = 0, sessionId = 0;

function resetSession() {
  phase = "checks"; clubOkAt = 0; lastLightAt = 0; lightOk = true; okSince = 0;
  ["body", "light", "club"].forEach((k) => setPill(k, false));
  swings = []; swingCount = 0; sessionId = Date.now(); ballAnswer = null; ballAskedAt = 0; chosen = null; updateCount(); setMode(mode);
  resetSwing();
}
function resetSwing() {
  addr = null; addrBuf = []; top = null; low = null; frozenAt = 0; inSwing = false; swingStart = 0; frames = []; pre = [];
  if (phase && phase !== "checks") { phase = "ready"; setCam("ok", "check", "Listo.<br>Haz tu swing", "No hace falta que toques nada"); }
}

// ---------- bucle ----------
function loop() {
  if (!running) return;
  if (video.readyState >= 2) {
    const ts = performance.now();
    if (ts > lastTs) {
      lastTs = ts;
      const res = landmarker.detectForVideo(video, ts);
      const lm = res.landmarks?.[0] || null;
      drawPoints(lm);
      if (lastFrameTs) fpsAvg = fpsAvg ? fpsAvg * 0.9 + (1000 / (ts - lastFrameTs)) * 0.1 : 1000 / (ts - lastFrameTs);
      lastFrameTs = ts;
      if (phase === "checks") checks(lm, ts);
      else track(lm, ts);
    }
  }
  if (running) requestAnimationFrame(loop);
}

function drawPoints(lm) {
  overlay.width = video.videoWidth || 360; overlay.height = video.videoHeight || 640;
  octx.clearRect(0, 0, overlay.width, overlay.height);
  if (!showPoints || !lm) return;
  octx.strokeStyle = "rgba(255,255,255,.9)"; octx.lineWidth = 4;
  for (const c of PoseLandmarker.POSE_CONNECTIONS) {
    const a = lm[c.start], b = lm[c.end];
    if (!vis(a) || !vis(b)) continue;
    octx.beginPath(); octx.moveTo(a.x * overlay.width, a.y * overlay.height); octx.lineTo(b.x * overlay.width, b.y * overlay.height); octx.stroke();
  }
  octx.fillStyle = "#F6F3EC";
  const n = lm[NOSE]; octx.beginPath(); octx.arc(n.x * overlay.width, n.y * overlay.height, 10, 0, 7); octx.fill();
}

function measureLight(ts) {
  if (ts - lastLightAt < 600) return lightOk;
  lastLightAt = ts;
  snap.width = 32; snap.height = 32;
  sctx.drawImage(video, 0, 0, 32, 32);
  const d = sctx.getImageData(0, 0, 32, 32).data;
  let sum = 0; for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
  lightOk = sum / (d.length / 4) > 55;
  return lightOk;
}

// ---------- checks de encuadre ----------
function checks(lm, ts) {
  const light = measureLight(ts);
  setPill("light", light);
  if (!lm || !vis(lm[NOSE])) {
    setPill("body", false); okSince = 0;
    return light ? setCam("bad", "person", "No te veo", "Ponte delante del móvil, a unos 2 metros")
                 : setCam("bad", "sun", "Falta luz", "Ponte de cara a la luz");
  }
  const head = lm[NOSE], knL = lm[25], knR = lm[26];
  // Basta con verte de la cabeza a las rodillas: así el móvil puede estar a unos 2 metros.
  const feet = vis(knL) && vis(knR) && Math.max(knL.y, knR.y) < 0.98 && vis(lm[L_HIP]) && vis(lm[R_HIP]);
  const headIn = head.y > 0.06;
  const bodyH = feet ? bodyHeight(lm, head) : 1;
  const tooFar = feet && headIn && bodyH < 0.38;
  const bodyOk = feet && headIn && !tooFar;
  setPill("body", bodyOk);

  if (!bodyOk) {
    okSince = 0;
    if (tooFar) return setCam("bad", "down", "Acércate<br>un paso", "Te veo muy pequeño");
    if (!feet && !headIn) return setCam("bad", "up", "Aléjate<br>un paso", "No te veo ni la cabeza ni las rodillas");
    if (!feet) return setCam("bad", "up", "Aléjate<br>un paso", "No te veo las rodillas");
    return setCam("bad", "up", "Aléjate<br>un paso", "No te veo la cabeza");
  }
  if (!light) { okSince = 0; return setCam("bad", "sun", "Falta luz", "Ponte de cara a la luz"); }

  // Sitio para el palo: brazos arriba sin salirse por arriba
  if (!clubOkAt) {
    const wr = [lm[L_WR], lm[R_WR]].filter(vis);
    const armsUp = wr.length === 2 && wr.every((w) => w.y < head.y);
    if (armsUp && Math.min(...wr.map((w) => w.y)) > 0.1) { clubOkAt = ts; setPill("club", true); tone(660, 120); }
    else if (armsUp) return setCam("bad", "up", "Aléjate<br>un poco más", "El palo se saldría por arriba");
    else return setCam("bad", "arms", "Sube los brazos", "Como en lo alto del swing, un segundo");
  }

  // Todo bien durante medio segundo → listo
  if (!okSince) okSince = ts;
  if (ts - okSince > 500) {
    phase = "ready"; tone(880, 160); setTimeout(() => tone(1175, 200), 170);
    setCam("ok", "check", "Listo.<br>Haz tu swing", "No hace falta que toques nada");
  } else setCam("ok", "check", "Quieto un momento", "");
}

// ---------- detección del swing ----------
// 1. Postura inicial: manos juntas, por debajo de la cadera y quietas medio segundo.
// 2. Subida: las manos pasan por encima de los hombros. Guardamos cada imagen desde aquí.
// 3. Arriba: el punto más alto de las manos ANTES de que empiece la bajada.
// 4. Golpe: el punto más bajo de las manos entre la bajada y el final.
// 5. Final: manos arriba otra vez (al otro lado) o 0,7 s después de empezar a bajar.
// Las fotos del resultado son exactamente las imágenes en las que se ha medido.
function track(lm, ts) {
  if (!lm) return;
  const headOk = vis(lm[NOSE]);
  const head = headOk ? headPoint(lm) : null;
  const wr = [lm[L_WR], lm[R_WR]].filter(vis);
  const hands = wr.length === 2 ? mid(wr[0], wr[1]) : wr[0] || null;
  const hip = mid(lm[L_HIP], lm[R_HIP]);
  const sh = mid(lm[L_SH], lm[R_SH]);
  const torso = torsoLen(lm);

  if (!inSwing) {
    if (!head || !hands) return;
    const handsLow = hands.y > hip.y - 0.02 && handsApart(lm) < 0.6;
    if (handsLow) {
      pre = [];
      addrBuf.push({ ts, headY: head.y, handsY: hands.y, bodyH: bodyHeight(lm, head) });
      addrBuf = addrBuf.filter((f) => ts - f.ts < 600);
      const ys = addrBuf.map((f) => f.handsY);
      const still = addrBuf.length >= 5 && ts - addrBuf[0].ts > 350 && Math.max(...ys) - Math.min(...ys) < 0.03;
      if (still) {
        const n = addrBuf.length, fresh = !addr || ts - addr.imgTs > 400;
        addr = {
          headY: addrBuf.reduce((s, f) => s + f.headY, 0) / n,
          bodyH: addrBuf.reduce((s, f) => s + f.bodyH, 0) / n,
          ts, head: { x: head.x, y: head.y }, hipX: hip.x, torso,
          img: fresh ? grab(300) : addr.img, imgTs: fresh ? ts : addr.imgTs,
        };
      }
    } else if (addr && hands.y < sh.y && handsApart(lm) < 0.6 && ts - addr.ts < 3000) {
      inSwing = true; swingStart = ts; top = null; low = null; frozenAt = 0; frames = []; maxApart = 0;
      setCam("ok", "wait", "Swing", "");
    } else {
      // Las manos ya se mueven pero aún no es swing: guardamos estas imágenes para enseñar la subida desde el principio.
      if (addr && ts - addr.ts < 3000) { pre.push({ ts, head, img: grab(300) }); if (pre.length > 20) pre.shift(); }
      return;
    }
    if (!inSwing) return;
  }

  // Dentro del swing: guardamos cada imagen con sus medidas.
  const f = { ts, head, handsY: hands ? hands.y : null, handsX: hands ? hands.x : null, hipX: hip.x, torso, img: frames.length < 90 ? grab(300) : null };
  frames.push(f);
  if (hands) maxApart = Math.max(maxApart, handsApart(lm));

  if (!frozenAt) {
    // Subida: buscamos el punto más alto de las manos.
    if (hands && head && (!top || hands.y < top.handsY)) top = f;
    // La bajada empieza cuando las manos han caído medio tronco desde arriba,
    // o cuando reaparecen arriba al otro lado del cuerpo (se nos escapó la bajada).
    const dropped = top && hands && hands.y > top.handsY + 0.5 * torso;
    const otherSide = top && hands && ts - top.ts > 150 && hands.y < sh.y &&
      Math.sign(hands.x - hip.x) !== Math.sign(top.handsX - top.hipX) && Math.abs(hands.x - hip.x) > 0.3 * torso;
    if (dropped) { frozenAt = ts; low = f; }
    else if (otherSide) { frozenAt = ts; return finish(ts, true); }
  } else {
    if (hands && (!low || hands.y > low.handsY)) low = f;
    const upAgain = hands && low && ts - low.ts > 120 && hands.y < sh.y;
    if (upAgain || ts - frozenAt > 700) return finish(ts, false);
  }
  if (ts - swingStart > 5000) notASwing("No he visto el final del swing.");
}

function finish(ts, missedDown) {
  // Imagen del golpe: la de las manos más bajas. Si la bajada se escapó, la del medio entre arriba y ahora.
  let imp = low;
  if (missedDown || !imp) {
    const tMid = (top.ts + ts) / 2;
    imp = frames.filter((f) => f.ts > top.ts).sort((a, b) => Math.abs(a.ts - tMid) - Math.abs(b.ts - tMid))[0];
  }
  // Si en esa imagen no se ve la cabeza, usamos la más cercana en la que sí.
  if (imp && !imp.head) imp = frames.filter((f) => f.head && f.ts > top.ts).sort((a, b) => Math.abs(a.ts - imp.ts) - Math.abs(b.ts - imp.ts))[0];
  if (!top || !imp || !imp.head) return notASwing("No te he visto bien la cabeza en el golpe.");

  const down = imp.ts - top.ts, scale = imp.torso / addr.torso;
  if (down > 900) return notASwing("Eso no parecía un swing: la bajada ha sido muy lenta.");
  if (Math.abs(imp.hipX - addr.hipX) > 0.18 || scale < 0.75 || scale > 1.3) return notASwing("Te has movido del sitio. Colócate y dale otra vez.");
  if (maxApart > 0.9) return notASwing("Eso no parecía un swing.");
  saveSwing(top, imp);
}

function notASwing(why) {
  inSwing = false; addr = null; addrBuf = []; top = null; low = null; frames = []; pre = [];
  setCam("ok", "check", "Listo.<br>Haz tu swing", why || "Eso no parecía un swing.");
}

// ---------- resultado ----------
// Lo que Baffy sabe ver hoy y cómo lo dice (textos del documento "Cómo lo dice Baffy"; sin validar por un profesor).
const UP_CM = 5, DOWN_CM = -8, MIN_SWINGS = 5;
const FAULTS = {
  up: { title: "Quédate abajo", seen: "Subes la cabeza", image: "El techo bajo. Hay un techo justo encima de tu gorra. Golpea sin tocarlo.",
        ball: "Tocas la bola por arriba y sale rasa.", drill: "Una silla detrás, rozándote. Haz el swing sin separarte de ella. 10 veces sin bola, luego 10 con bola.", fits: "suelo" },
  down: { title: "Mantente alto", seen: "Bajas la cabeza", image: "El hilo. Un hilo tira de tu gorra hacia arriba durante todo el swing.",
          ball: "Das al suelo antes que a la bola.", drill: "De espaldas al sol, mira tu sombra: la cabeza no baja. 10 medios swings.", fits: null },
};
const fmt = (v) => (v > 0 ? `+${v}` : `${v}`) + " cm";

function saveSwing(topF, impF) {
  const cm = (dy) => Math.round((dy / addr.bodyH) * heightCm * 0.9); // nariz→tobillo ≈ 90 % de la altura
  const riseTop = cm(addr.headY - topF.head.y); // positivo = la cabeza sube
  const riseImp = cm(addr.headY - impF.head.y);
  const up = Math.max(riseTop, riseImp), down = Math.min(riseTop, riseImp);

  // Una sola idea por swing: titular, imagen para sentirlo y qué le pasa a la bola.
  const kind = up >= UP_CM ? "up" : down <= DOWN_CM ? "down" : "ok";
  const F = FAULTS[kind];
  const title = F ? F.title + "." : "Cabeza quieta.";
  const text = F ? F.image : "Tu cabeza se queda a la misma altura de principio a fin. Eso es lo que buscamos.";
  const ball = F ? F.ball : "";
  const short = kind === "up" ? `Subes ${fmt(up)}` : kind === "down" ? `Bajas ${fmt(down)}` : "Cabeza quieta";
  const fps = Math.round(fpsAvg);
  const hint = (fps && fps < 14
    ? `Tu móvil está analizando unas ${fps} imágenes por segundo, así que la imagen del golpe puede ir un pelín adelantada o atrasada. `
    : "") + "Prueba técnica: la medida es aproximada. Si el vídeo no se para justo donde dice, dímelo.";

  // Vídeo corto para enseñarlo "como un profesor": de la colocación al momento del fallo.
  const atTop = kind === "up" ? riseTop > riseImp : kind === "down" ? riseTop < riseImp : false;
  const target = atTop ? topF : impF, delta = atTop ? riseTop : riseImp;
  let seq = [...pre, ...frames].filter((f) => f.img && f.ts <= target.ts);
  if (seq.length > 28) { const k = seq.length / 28; seq = Array.from({ length: 28 }, (_, i) => seq[Math.min(seq.length - 1, Math.round((i + 1) * k) - 1)]); }
  const clip = addr.img && seq.length ? {
    addrSrc: addr.img.toDataURL("image/jpeg", 0.7),
    frames: seq.map((f) => ({ src: f.img.toDataURL("image/jpeg", 0.6), ts: f.ts })),
    lineY: addr.head.y, off: 0.09 * addr.bodyH, end: { x: target.head.x, y: target.head.y }, cm: delta,
    label: kind === "up" ? `Aquí has subido ${delta} cm` : kind === "down" ? `Aquí has bajado ${-delta} cm` : "Tu cabeza sigue a su altura",
    gap: kind !== "ok",
  } : null;

  swingCount++;
  const sw = {
    n: swingCount, title, text, ball, short, hint, riseTop, riseImp, clip,
    imgs: [mark(addr.img, addr.head, addr.head), mark(topF.img, addr.head, topF.head), mark(impF.img, addr.head, impF.head)],
  };
  swings.push(sw); updateCount();
  inSwing = false; addr = null; addrBuf = []; frames = []; pre = []; top = null; low = null;

  if (mode === "uno") { running = false; tone(784, 160); showDetail(sw); }
  else { tone(988, 110); setTimeout(() => tone(1319, 140), 120); setCam("ok", "check", "Listo.<br>Haz tu swing", `Swing ${sw.n} guardado`); }
}

function showDetail(sw) {
  $("r-over").textContent = `Swing ${sw.n}`;
  $("r-title").textContent = sw.title;
  $("r-text").textContent = sw.text;
  $("r-ball").textContent = sw.ball || "";
  $("r-hint").textContent = sw.hint;
  $("b-replay").onclick = () => playClip(sw);
  show("s-result");
  $("s-result").scrollTop = 0;
  playClip(sw);
}

// Enseña el swing en cuatro tiempos, con una sola línea:
// 1. parado en la colocación, aparece la línea sobre la cabeza; 2. el vídeo avanza despacio con la línea quieta;
// 3. se para y una marca señala el hueco con su medida; 4. aparece la frase y el ejercicio.
async function playClip(sw) {
  const my = ++replayToken, scr = $("s-result"), c = $("r-canvas"), x = c.getContext("2d"), cl = sw.clip;
  const cap = (t) => ($("r-cap").textContent = t);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const alive = () => my === replayToken;
  scr.classList.remove("reveal"); $("b-replay").hidden = true; cap("");
  if (!cl) { scr.classList.add("reveal"); return; }
  const load = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  const [first, ...imgs] = await Promise.all([cl.addrSrc, ...cl.frames.map((f) => f.src)].map(load));
  if (!alive() || !first) { if (alive()) scr.classList.add("reveal"); return; }
  const W = (c.width = first.width), H = (c.height = first.height);
  const y0 = (cl.lineY - cl.off) * H, y1 = (cl.end.y - cl.off) * H, hx = (1 - cl.end.x) * W; // imagen espejada
  const draw = (img, a, gap) => {
    if (img) x.drawImage(img, 0, 0, W, H);
    x.save();
    x.globalAlpha = a; x.strokeStyle = "#F6F3EC"; x.lineWidth = 2.5; x.setLineDash([7, 6]);
    x.beginPath(); x.moveTo(0, y0); x.lineTo(W * a, y0); x.stroke(); // la línea se dibuja de izquierda a derecha
    if (gap) {
      const bx = Math.min(W - 16, Math.max(16, hx + (hx < W / 2 ? 1 : -1) * W * 0.2)); // la marca, al lado libre de la cabeza
      x.setLineDash([]); x.lineWidth = 3;
      x.beginPath(); x.moveTo(hx - W * 0.16, y1); x.lineTo(hx + W * 0.16, y1); x.stroke();
      x.beginPath(); x.moveTo(bx, y0); x.lineTo(bx, y1); x.moveTo(bx - 6, y0); x.lineTo(bx + 6, y0); x.moveTo(bx - 6, y1); x.lineTo(bx + 6, y1); x.stroke();
      const t = (cl.cm > 0 ? "+" : "−") + Math.abs(cl.cm) + " cm";
      x.font = `600 ${Math.round(W * 0.055)}px -apple-system, system-ui, sans-serif`;
      const tw = x.measureText(t).width + 16, th = W * 0.085, left = bx < W / 2;
      const px = left ? bx + 10 : bx - 10 - tw, py = Math.min(H - th - 4, Math.max(4, (y0 + y1) / 2 - th / 2));
      x.fillStyle = "#F6F3EC"; x.beginPath(); x.roundRect ? x.roundRect(px, py, tw, th, th / 2) : x.rect(px, py, tw, th); x.fill();
      x.fillStyle = "#1C1F1A"; x.textBaseline = "middle"; x.fillText(t, px + 8, py + th / 2 + 1);
    }
    x.restore();
  };
  // 1. Colocación: aparece la línea.
  draw(first, 0); await wait(350); if (!alive()) return;
  cap("Aquí empiezas");
  for (let i = 1; i <= 12; i++) { draw(first, i / 12); await wait(40); if (!alive()) return; }
  await wait(1100); if (!alive()) return;
  // 2. El vídeo avanza despacio; la línea no se mueve.
  cap("");
  const fr = cl.frames, span = Math.max(1, fr[fr.length - 1].ts - fr[0].ts), dur = Math.min(5000, Math.max(2500, span * 2.5));
  for (let i = 0; i < imgs.length; i++) {
    draw(imgs[i], 1);
    await wait(i + 1 < fr.length ? Math.max(30, ((fr[i + 1].ts - fr[i].ts) / span) * dur) : 0);
    if (!alive()) return;
  }
  // 3. Se para: la marca señala el hueco.
  await wait(350); if (!alive()) return;
  draw(imgs[imgs.length - 1], 1, cl.gap); cap(cl.label);
  await wait(1500); if (!alive()) return;
  // 4. La frase y el ejercicio.
  scr.classList.add("reveal"); $("b-replay").hidden = false;
}

// ---------- resumen de la sesión ----------
// Pregunta de la bola → una idea arriba → lista de lo visto (hasta tres, la recomendada primero) → ejercicio de lo elegido.
const dev = (s) => Math.max(Math.abs(s.riseTop), Math.abs(s.riseImp)); // cuánto se mueve la cabeza
const isFault = { up: (s) => Math.max(s.riseTop, s.riseImp) >= UP_CM, down: (s) => Math.min(s.riseTop, s.riseImp) <= DOWN_CM };
let ballAnswer = null, ballAskedAt = 0, chosen = null;

const BALLS = [
  ["recta", "Recta", '<path d="M42 56V12"/><path d="M34 20l8-8 8 8"/>'],
  ["derecha", "A la derecha", '<path d="M30 56c0-22 6-34 26-40"/><path d="M45 13l11 3-5 10"/>'],
  ["izquierda", "A la izquierda", '<path d="M54 56c0-22-6-34-26-40"/><path d="M39 13l-11 3 5 10"/>'],
  ["suelo", "Por el suelo", '<path d="M8 50h68" stroke-dasharray="2 5"/><path d="M12 42h54"/><path d="M58 35l8 7-8 7"/>'],
  ["cielo", "Al cielo", '<path d="M8 56h68" stroke-dasharray="2 5"/><path d="M16 54C22 8 50 4 62 30"/><path d="M63 18l-1 12-11-4"/>'],
];
const BALL_TEXT = { recta: "bola recta", derecha: "bola a la derecha", izquierda: "bola a la izquierda", suelo: "bola por el suelo", cielo: "bola al cielo" };
$("ball-grid").innerHTML = BALLS.map(([k, t, p]) => `<button data-ball="${k}"><svg viewBox="0 0 84 64" fill="none" stroke="#1F4D36" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>${t}</button>`).join("");
document.querySelectorAll("#ball-grid button").forEach((b) => (b.onclick = () => answerBall(b.dataset.ball)));
$("b-noball").onclick = () => answerBall(null);
function answerBall(k) { ballAnswer = k; ballAskedAt = swings.length; renderSummary(); }

function sessionStats() {
  const n = swings.length, enough = n >= MIN_SWINGS;
  // Un fallo cuenta solo si aparece en más de la mitad de los swings (y hay al menos cinco).
  const seen = Object.keys(FAULTS).map((k) => ({ k, count: swings.filter(isFault[k]).length }))
    .filter((f) => enough && f.count > n / 2)
    .sort((a, b) => (FAULTS[b.k].fits === ballAnswer && ballAnswer ? 1 : 0) - (FAULTS[a.k].fits === ballAnswer && ballAnswer ? 1 : 0) || b.count - a.count)
    .slice(0, 3);
  const top = seen[0];
  return { id: sessionId, n, enough, seen, kind: top ? top.k : "ok", bad: top ? top.count : 0, ball: ballAnswer,
           avg: n ? Math.round(swings.reduce((t, s) => t + dev(s), 0) / n) : 0 };
}
function loadSessions() { try { return JSON.parse(localStorage.getItem("baffy.sessions") || "[]"); } catch { return []; } }

function openSummary() {
  running = false;
  // Al final de cada bloque con swings nuevos, primero la pregunta de la bola.
  if (swings.length && swings.length > ballAskedAt) return show("s-ball");
  renderSummary();
}

function renderSummary() {
  const n = swings.length, st = sessionStats(), straight = ballAnswer === "recta";
  const all = loadSessions().filter((s) => s.id !== sessionId);
  const prev = all[all.length - 1] || null;
  if (n) localStorage.setItem("baffy.sessions", JSON.stringify([...all, { id: st.id, n: st.n, kind: st.kind, bad: st.bad, avg: st.avg, ball: st.ball }].slice(-20)));

  $("sum-over").textContent = `Tu sesión · ${n} ${n === 1 ? "swing" : "swings"}` + (ballAnswer ? ` · ${BALL_TEXT[ballAnswer]}` : "");
  const top = st.seen[0], F = top && FAULTS[top.k];
  let title, lead;
  if (!n) { title = "Todavía no hay swings."; lead = ""; }
  else if (straight) { title = "La bola sale recta. No cambies nada."; lead = top ? `He visto que ${F.seen.toLowerCase()} en ${top.count} de ${n} swings, pero si la bola va recta, hoy no hace falta cambiarlo.` : "Sigue con el mismo swing."; }
  else if (!st.enough) { title = "Aún es pronto para decirte algo."; lead = `Con ${n} ${n === 1 ? "swing" : "swings"} no sé qué se repite. Haz al menos ${MIN_SWINGS} y te digo una sola cosa.`; }
  else if (top) { title = F.title + "."; lead = `${F.seen} en ${top.count} de ${n} swings. ${F.ball}`; }
  else { title = "Cabeza quieta."; lead = "No veo nada que se repita en la altura de tu cabeza. Sigue así."; }
  $("sum-title").textContent = title; $("sum-lead").textContent = lead;

  // Lo que he visto: hasta tres, la recomendada arriba. El jugador toca las que quiere trabajar.
  const showSeen = st.seen.length && !straight;
  if (!chosen || !chosen.every((k) => st.seen.some((f) => f.k === k))) chosen = top ? [top.k] : [];
  $("sum-seen-h").style.display = showSeen ? "" : "none";
  const box = $("sum-seen"); box.innerHTML = "";
  if (showSeen) st.seen.forEach((f, i) => {
    const X = FAULTS[f.k], b = document.createElement("button");
    b.className = "seen"; b.setAttribute("aria-pressed", String(chosen.includes(f.k)));
    const why = i === 0 ? (X.fits && X.fits === ballAnswer ? `Es lo que más se repite y encaja con la ${BALL_TEXT[ballAnswer]}.` : st.seen.length > 1 ? "Es lo que más se repite." : "Es lo único que se repite hoy.") : "";
    b.innerHTML = `<i class="tick" aria-hidden="true"></i><span>${i === 0 ? "<em>Empieza por aquí</em>" : ""}<b>${X.seen}</b><span>En ${f.count} de ${n} swings. ${why}</span></span>`;
    b.onclick = () => { chosen = chosen.includes(f.k) ? chosen.filter((k) => k !== f.k) : [...chosen, f.k]; localStorage.setItem("baffy.focus", JSON.stringify(chosen)); renderSummary(); };
    box.appendChild(b);
  });
  if (showSeen) localStorage.setItem("baffy.focus", JSON.stringify(chosen));
  $("sum-drills").innerHTML = showSeen ? st.seen.filter((f) => chosen.includes(f.k)).map((f) => {
    const X = FAULTS[f.k];
    return `<div class="sum-card"><p class="sum-label">Qué practicar ahora</p><p class="sum-drill-title">${X.title}</p><p class="sum-drill-text">${X.image}</p><p class="sum-drill-text">${X.drill}</p></div>`;
  }).join("") : "";

  // Hoy frente a la vez anterior.
  const lab = (k) => (k === "down" ? "Bajas la cabeza" : k === "ok" ? "Cabeza quieta" : "Subes la cabeza");
  const count = (s) => (s.kind === "ok" ? `${s.n - (s.bad || 0)} de ${s.n}` : `${s.bad} de ${s.n}`);
  const quiet = swings.filter((s) => !isFault.up(s) && !isFault.down(s)).length;
  const now = st.kind === "ok" ? { kind: "ok", n, bad: n - quiet } : st;
  let note = "";
  if (prev && n) {
    note = st.avg < prev.avg - 1 ? `Tu cabeza se mueve menos que la vez anterior: ${st.avg} cm de media frente a ${prev.avg}.`
      : st.avg > prev.avg + 1 ? `Tu cabeza se mueve algo más que la vez anterior: ${st.avg} cm de media frente a ${prev.avg}.`
      : `Tu cabeza se mueve igual que la vez anterior, unos ${st.avg} cm de media.`;
  } else if (n) note = `De media tu cabeza se mueve unos ${st.avg} cm. La próxima vez lo compararé con hoy.`;
  $("sum-stats").style.display = n ? "" : "none";
  $("sum-stats").innerHTML = `<div class="sum-stats"><div class="now"><small>Hoy</small><b>${count(now)}</b><span>${lab(now.kind)}</span></div>` +
    (prev ? `<div class="prev"><small>La vez anterior</small><b>${count(prev)}</b><span>${lab(prev.kind)}</span></div>` : "") +
    `</div><p class="sum-note">${note}</p>`;

  // Mejor y peor swing, lado a lado.
  const pair = $("sum-pair"); pair.innerHTML = "";
  if (n >= 2) {
    const sorted = [...swings].sort((a, b) => dev(a) - dev(b));
    const best = sorted[0], worst = sorted[n - 1];
    if (dev(worst) - dev(best) >= 2) [[best, "Tu mejor swing"], [worst, "El que más te mueves"]].forEach(([sw, lab2]) => {
      const b = document.createElement("button");
      b.innerHTML = `<small>${lab2}</small><img alt="" src="${sw.imgs[2] || ""}"><span>Swing ${sw.n} · ${fmt(sw.riseImp)}</span>`;
      b.onclick = () => showDetail(sw);
      pair.appendChild(b);
    });
  }

  $("sum-all").style.display = n > 1 ? "" : "none";
  const list = $("sum-list"); list.innerHTML = "";
  if (n > 1) swings.forEach((sw) => {
    const b = document.createElement("button");
    b.className = "sum-row";
    b.innerHTML = `<img alt="" src="${sw.imgs[2] || ""}"><span><b>Swing ${sw.n}</b><span>${sw.short}</span></span><i aria-hidden="true">›</i>`;
    b.onclick = () => showDetail(sw);
    list.appendChild(b);
  });
  const keep = $("s-summary").classList.contains("active") ? $("s-summary").scrollTop : 0;
  show("s-summary");
  $("s-summary").scrollTop = keep;
}

// Dibuja sobre la imagen la altura inicial de la cabeza (línea) y dónde está ahora (círculo).
function mark(canvas, ref, now) {
  if (!canvas) return "";
  const c = document.createElement("canvas"); c.width = canvas.width; c.height = canvas.height;
  const x = c.getContext("2d"); x.drawImage(canvas, 0, 0);
  const W = c.width, H = c.height, r = W * 0.07;
  x.setLineDash([6, 6]); x.strokeStyle = "rgba(255,255,255,.95)"; x.lineWidth = 2;
  x.beginPath(); x.moveTo(0, ref.y * H); x.lineTo(W, ref.y * H); x.stroke();
  x.setLineDash([]); x.strokeStyle = "#1F4D36"; x.lineWidth = 4;
  x.beginPath(); x.arc((1 - now.x) * W, now.y * H, r, 0, Math.PI * 2); x.stroke(); // imagen espejada: x → 1 - x
  return c.toDataURL("image/jpeg", 0.8);
}
