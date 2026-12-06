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
function show(id) {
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
function grab(quality = 0.7) {
  const w = 360, h = Math.round((video.videoHeight / video.videoWidth) * w) || 640;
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
$("b-end").onclick = stopAll;
$("b-again").onclick = () => { show("s-cam"); resetSwing(); running = true; requestAnimationFrame(loop); };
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
let addr, addrBuf, top, impact, inSwing, swingStart, prevWristY, hist, maxApart = 0;

function resetSession() {
  phase = "checks"; clubOkAt = 0; lastLightAt = 0; lightOk = true; okSince = 0;
  ["body", "light", "club"].forEach((k) => setPill(k, false));
  resetSwing();
}
function resetSwing() {
  addr = null; addrBuf = []; top = null; impact = null; inSwing = false; swingStart = 0; prevWristY = null; hist = [];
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
// 1. Postura inicial: manos por debajo de la cadera y quietas ~0,5 s.
// 2. Subida: manos por encima de los hombros. Guardamos el punto más alto.
// 3. Impacto: las manos vuelven a la altura de la cadera. Ahí medimos la cabeza.
// 4. Final: manos arriba otra vez o 1,5 s después → resultado.
function track(lm, ts) {
  if (!lm || !vis(lm[NOSE])) return;
  const head = headPoint(lm);
  const wr = [lm[L_WR], lm[R_WR]].filter(vis);
  if (!wr.length) return;
  const hands = wr.length === 2 ? mid(wr[0], wr[1]) : wr[0];
  const hip = mid(lm[L_HIP], lm[R_HIP]);
  const sh = mid(lm[L_SH], lm[R_SH]);
  const bodyH = bodyHeight(lm, head);

  if (!inSwing) {
    // buscando postura inicial
    const handsLow = hands.y > hip.y - 0.02 && handsApart(lm) < 0.6; // manos juntas, como agarrando el palo
    if (handsLow) {
      addrBuf.push({ ts, headY: head.y, handsY: hands.y, bodyH });
      addrBuf = addrBuf.filter((f) => ts - f.ts < 600);
      const still = addrBuf.length > 8 && Math.max(...addrBuf.map((f) => f.handsY)) - Math.min(...addrBuf.map((f) => f.handsY)) < 0.03;
      if (still) {
        const n = addrBuf.length;
        const fresh = !addr || ts - addr.imgTs > 400;
        addr = {
          headY: addrBuf.reduce((s, f) => s + f.headY, 0) / n,
          bodyH: addrBuf.reduce((s, f) => s + f.bodyH, 0) / n,
          ts, head: { x: head.x, y: head.y }, hipX: hip.x, torso: torsoLen(lm),
          img: fresh ? grab() : addr.img, imgTs: fresh ? ts : addr.imgTs,
        };
      }
    } else if (addr && hands.y < sh.y && handsApart(lm) < 0.6 && ts - addr.ts < 3000) {
      // empieza la subida desde una postura válida
      inSwing = true; swingStart = ts; top = null; impact = null; hist = []; maxApart = 0;
      setCam("ok", "wait", "Swing", "");
    }
    return;
  }

  hist.push({ ts, headY: head.y, handsY: hands.y });
  if (!top || hands.y < top.handsY) top = { ts, handsY: hands.y, headY: head.y, head: { x: head.x, y: head.y } };
  maxApart = Math.max(maxApart, handsApart(lm));

  // impacto: tras pasar por arriba, las manos vuelven a la altura de la cadera
  if (top && !impact && ts - top.ts > 80 && hands.y > hip.y - 0.03) {
    // ¿Ha sido un swing de verdad? Bajada rápida, sin moverte del sitio y con las manos juntas.
    const down = ts - top.ts, scale = torsoLen(lm) / addr.torso;
    const real = down < 800 && Math.abs(hip.x - addr.hipX) < 0.18 && scale > 0.75 && scale < 1.3 && maxApart < 0.9;
    if (!real) return notASwing();
    impact = { ts, headY: head.y, head: { x: head.x, y: head.y }, img: grab() };
    tone(988, 120);
  }
  const finished = impact && (ts - impact.ts > 1200 || (ts - impact.ts > 300 && hands.y < sh.y));
  const timeout = ts - swingStart > 6000;
  if (finished) return showResult();
  if (timeout) notASwing();
}

function notASwing() {
  inSwing = false; addr = null; addrBuf = []; top = null; impact = null;
  setCam("ok", "check", "Listo.<br>Haz tu swing", "Eso no parecía un swing. Colócate y dale cuando quieras.");
}

// ---------- resultado ----------
function cm(dy) { return Math.round((dy / addr.bodyH) * heightCm * 0.9); } // nariz→tobillo ≈ 90 % de la altura

function showResult() {
  running = false; swingCount++;
  const riseTop = cm(addr.headY - top.headY);      // positivo = la cabeza sube
  const riseImp = cm(addr.headY - impact.headY);
  const worst = Math.max(riseTop, riseImp);
  const where = riseImp >= riseTop ? "en el golpe" : "al subir el palo";

  let title, text;
  if (worst >= 8) {
    title = riseImp >= riseTop ? "En el golpe, te levantas." : "Al subir el palo, te levantas.";
    text = `Tu cabeza sube unos ${worst} cm ${where}. Por eso a veces le das a la bola por arriba. Prueba esto: imagina que tienes la cabeza apoyada en una pared y mantenla a la misma altura hasta después del golpe.`;
  } else if (worst >= 4) {
    title = "Subes un poco la cabeza.";
    text = `Unos ${worst} cm ${where}. No es mucho, pero es justo lo que te comenta tu profesor. Prueba a mantener las rodillas flexionadas hasta después del golpe.`;
  } else if (worst <= -6) {
    title = "Bajas la cabeza.";
    text = `Tu cabeza baja unos ${-worst} cm ${where}. Es menos habitual que levantarse. Intenta mantener la altura sin hundirte.`;
  } else {
    title = "Mantienes la altura.";
    text = "Tu cabeza se queda prácticamente a la misma altura de principio a fin. Eso es lo que buscamos.";
  }

  $("r-over").textContent = `Swing ${swingCount}`;
  $("r-title").textContent = title;
  $("r-text").textContent = text;
  $("r-numbers").innerHTML =
    `<div><b>${fmt(riseTop)}</b><span>al subir el palo</span></div><div><b>${fmt(riseImp)}</b><span>en el golpe</span></div>`;
  $("r-hint").textContent = "Prueba técnica: la medida es aproximada (unos pocos centímetros arriba o abajo) y depende de que no te muevas hacia el móvil. Desde esta vista no se puede medir el giro de cadera.";

  drawMarked($("img-address"), addr.img, addr.head, addr.head);
  drawMarked($("img-moment"), impact.img, addr.head, impact.head);
  $("cap-moment").textContent = "En el golpe";
  show("s-result");
  tone(784, 160);
  // vuelve a dejar listo el estado para el siguiente swing
  inSwing = false; addr = null; addrBuf = [];
}
const fmt = (v) => (v > 0 ? `+${v}` : `${v}`) + " cm";

function drawMarked(img, canvas, ref, now) {
  if (!canvas) { img.removeAttribute("src"); return; }
  const c = document.createElement("canvas"); c.width = canvas.width; c.height = canvas.height;
  const x = c.getContext("2d"); x.drawImage(canvas, 0, 0);
  const W = c.width, H = c.height, r = W * 0.06;
  // imagen espejada: x → 1 - x
  x.setLineDash([6, 6]); x.strokeStyle = "rgba(255,255,255,.95)"; x.lineWidth = 2;
  x.beginPath(); x.moveTo(0, ref.y * H); x.lineTo(W, ref.y * H); x.stroke();
  x.setLineDash([]); x.strokeStyle = "#1F4D36"; x.lineWidth = 4;
  x.beginPath(); x.arc((1 - now.x) * W, now.y * H, r, 0, Math.PI * 2); x.stroke();
  img.src = c.toDataURL("image/jpeg", 0.8);
}
