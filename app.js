// Baffy · prueba técnica de cámara
// Todo se analiza en el propio móvil con MediaPipe Pose Landmarker.
import { FilesetResolver, PoseLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/vision_bundle.mjs";
import { findShaft, shaftAngle } from "./club.js?v=1";
import { CLUBS, clubName, parseSaid, canListen, listen, stopListening, say, unlockVoice, keepPalos, setPaloMeters, paloMeters, toUnit, fromUnit, unitLabel } from "./shots.js?v=2";
import { hdReady, hdStart, hdPush, hdTake, hdTrim, hdReader, hdOff, hdState } from "./hd.js?v=1";
import { reviewHtml, drawBody, spread, pathText } from "./review.js?v=1";
import * as voz from "./voz.js?v=1";

const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm";
const MODEL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

// Puntos del cuerpo (índices de MediaPipe Pose)
const NOSE = 0, L_SH = 11, R_SH = 12, L_EL = 13, R_EL = 14, L_WR = 15, R_WR = 16, L_HIP = 23, R_HIP = 24, L_ANK = 27, R_ANK = 28;

const $ = (id) => document.getElementById(id);
const video = $("video"), overlay = $("overlay"), octx = overlay.getContext("2d");
const snap = document.createElement("canvas"), sctx = snap.getContext("2d", { willReadFrequently: true });

const ICONS = {
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12l7 7 7-7"/></svg>',
  person: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2.5"/><path d="M12 8v7M8 22l4-7 4 7M7 11h10"/></svg>',
  arms: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="2.5"/><path d="M12 12v5M9 22l3-5 3 5M7 3l3 6M17 3l-3 6"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>',
  wait: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
};

let landmarker = null, stream = null, running = false, lastTs = -1;
let audio = null, heightCm = 175, swingCount = 0, showPoints = false;
// Cámara: "front" (pantalla hacia ti, imagen en espejo) o "rear" (trasera en gran angular, solo sonidos).
let camMode = localStorage.getItem("baffy.cam") === "rear" ? "rear" : "front", mirror = true, camInfo = "";
const mx = (x) => x; // las imágenes guardadas ya no van en espejo (solo la vista previa de la cámara delantera)
let hand = localStorage.getItem("baffy.hand") === "left" ? "left" : "right";
// Los textos hablan de pie derecho e izquierdo pensando en un diestro: para un zurdo se cambian.
const lr = (t) => (hand === "left" ? t.replace(/derecho|izquierdo/g, (w) => (w === "derecho" ? "izquierdo" : "derecho")) : t);

// ---------- utilidades ----------
let replayToken = 0;
function show(id) {
  const cur = document.querySelector(".screen.active");
  if (!cur || cur.id !== id) replayToken++; // cambiar de pantalla corta la repetición que estuviera en marcha
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === id));
}
function tone(freq = 880, ms = 140, inMs = 0) {
  if (!audio) return;
  const o = audio.createOscillator(), g = audio.createGain(), t0 = audio.currentTime + inMs / 1000;
  o.frequency.value = freq; o.type = "sine";
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
  o.connect(g).connect(audio.destination); o.start(t0); o.stop(t0 + ms / 1000 + 0.02);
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
  if (camMode === "rear" && running) cue(state === "bad" ? icon : "", sub);
  if (state === "bad" && running) { const t = title.replace(/<br>/g, " ") + "."; if (voz.active()) voz.cam(`${t} ${sub || ""}`); else talkCam(t); }
}
// Con la cámara trasera no ves la pantalla: cada aviso tiene su sonido y se repite mientras siga.
// Un grave largo: aléjate. Dos graves: acércate. Tres graves: no te veo o falta luz. Uno medio: sube los brazos.
const CUES = { up: [[330, 420]], down: [[330, 150], [330, 150]], person: [[330, 120], [330, 120], [330, 120]], sun: [[330, 120], [330, 120], [330, 120]], arms: [[587, 200]] };
let lastCue = "", lastCueAt = 0;
function cue(k, sub) {
  const now = performance.now();
  if (!k) { if (sub && /no parecía|No he visto|movido|No te he visto/.test(sub) && lastCue !== sub) { lastCue = sub; tone(220, 350); } else if (!sub || !/no parecía|No he visto|movido|No te he visto/.test(sub)) lastCue = ""; return; }
  if (!CUES[k] || (k === lastCue && now - lastCueAt < 2600)) return;
  lastCue = k; lastCueAt = now;
  let t = 0; CUES[k].forEach(([f, ms]) => { setTimeout(() => tone(f, ms), t); t += ms + 110; });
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
// Hombro, codo y muñeca de cada brazo (izquierdo del modelo y derecho), con lo seguro que está el modelo de cada punto.
const armPts = (lm) => [L_SH, L_EL, L_WR, R_SH, R_EL, R_WR].map((i) => ({ x: lm[i].x, y: lm[i].y, v: lm[i].visibility ?? 1 }));
// Cadera, rodilla y tobillo de cada pierna, con lo seguro que está el modelo de cada punto.
const legPts = (lm) => [23, 25, 27, 24, 26, 28].map((i) => ({ x: lm[i].x, y: lm[i].y, v: lm[i].visibility ?? 1 }));
// Ancho de las imágenes sueltas de cada swing (fotos con la línea y repetición de reserva). La repetición nítida va aparte, en hd.js.
const GW = 480;
function grab(w = GW) {
  const h = Math.round((video.videoHeight / video.videoWidth) * w) || 640;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"); x.drawImage(video, 0, 0, w, h); // sin espejo: el resultado se ve como te ve un profesor
  return c;
}

// ---------- arranque ----------
$("b-start").onclick = () => {
  // El audio en iOS solo se desbloquea con un toque del usuario.
  try { audio = new (window.AudioContext || window.webkitAudioContext)(); tone(1, 1); } catch {}
  const saved = localStorage.getItem("baffy.height");
  if (saved) $("i-height").value = saved;
  show("s-setup");
  showCoachTopic(); setupView(); showChat();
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
  // Con este toque se desbloquea la voz del iPhone; si Baffy va a hablar, empieza ya.
  const chat = voz.wanted();
  if (talks() && !chat) { stopListening(); talkCam("Vale. Deja el móvil y colócate.", true); } else unlockVoice();
  heightCm = Math.min(220, Math.max(120, Number($("i-height").value) || 175));
  localStorage.setItem("baffy.height", String(heightCm));
  $("setup-msg").textContent = "";
  try { stream = await openCamera(); }
  catch (e) {
    $("setup-msg").textContent = "No he podido abrir la cámara. Revisa el permiso de cámara para este sitio en Ajustes.";
    return;
  }
  mirror = camMode === "front";
  $("s-cam").classList.toggle("rear", !mirror);
  if (camMode === "rear" || chat) setMode("seguida"); // sin pantalla a la vista (o hablando con Baffy), los resultados se miran al final
  video.srcObject = stream;
  await video.play().catch(() => {});
  slowSince = 0; tuned = false;
  show("s-cam"); startChat();
  setCam("busy", "wait", "Preparando", "Cargando el análisis, unos segundos");
  try { await initModel(); }
  catch (e) { setCam("busy", "wait", "Algo ha fallado", "No se ha podido cargar el análisis. Revisa la conexión y vuelve a intentarlo."); return; }
  resetSession();
  startLoop();
};

// Abre la cámara elegida con el ángulo más abierto que deje el navegador.
// Delantera: zoom mínimo si el móvil lo permite. Trasera: la lente ultra gran angular si aparece en la lista;
// si no, la trasera normal con el zoom mínimo (en los iPhone de varias lentes, el mínimo es el gran angular).
async function openCamera() {
  // 60 imágenes por segundo si la cámara las da: en el golpe las manos avanzan unos 13 cm entre dos imágenes a 30 por segundo.
  // 1080×1920 para que la repetición se vea nítida; si con eso el análisis va lento, tuneCam() baja a 720×1280.
  const base = { width: { ideal: 1080 }, height: { ideal: 1920 }, frameRate: { ideal: 60 } };
  const md = navigator.mediaDevices;
  let s = await md.getUserMedia({ audio: false, video: { ...base, facingMode: camMode === "rear" ? "environment" : "user" } });
  let lens = "";
  if (camMode === "rear") {
    try {
      const cams = (await md.enumerateDevices()).filter((d) => d.kind === "videoinput");
      const ultra = cams.find((d) => /ultra/i.test(d.label) && !/front|delanter|frontal/i.test(d.label));
      if (ultra) {
        const s2 = await md.getUserMedia({ audio: false, video: { ...base, deviceId: { exact: ultra.deviceId } } });
        s.getTracks().forEach((t) => t.stop()); s = s2; lens = "ultra";
      }
    } catch {}
  }
  const track = s.getVideoTracks()[0];
  // Con el móvil recto la imagen tiene que salir vertical. Algunas cámaras (la trasera gran angular del iPhone)
  // la entregan apaisada y se pierde altura: se prueban otras peticiones hasta que salga vertical.
  let turned = "";
  if (window.innerHeight > window.innerWidth) {
    const tries = [{ width: { ideal: 1920 }, height: { ideal: 1080 } }, { width: { ideal: 1280 }, height: { ideal: 720 } }, { aspectRatio: { ideal: 9 / 16 } }, { width: { ideal: 720 }, height: { ideal: 1280 } }];
    for (const t of tries) {
      const st0 = track.getSettings();
      if (!st0.width || st0.height > st0.width) break;
      try { await track.applyConstraints(t); turned = " · girada"; } catch {}
    }
    const st1 = track.getSettings();
    if (st1.width && st1.width > st1.height) turned = " · APAISADA";
  }
  let zoom = "";
  try {
    const caps = track.getCapabilities ? track.getCapabilities() : {};
    if (caps.zoom && caps.zoom.min < (track.getSettings().zoom || 1)) { await track.applyConstraints({ advanced: [{ zoom: caps.zoom.min }] }); }
    if (caps.zoom) zoom = ` · zoom ${track.getSettings().zoom ?? "?"} (de ${caps.zoom.min} a ${caps.zoom.max})`;
  } catch {}
  const st = track.getSettings();
  camInfo = `${track.label || "cámara"} · ${st.width}×${st.height}${st.frameRate ? ` · ${Math.round(st.frameRate)} img/s` : ""}${turned}${zoom}${lens ? " · lente gran angular" : ""}`;
  return s;
}
// Lo primero es medir bien: si con la imagen grande el móvil analiza menos de 24 imágenes por segundo durante tres segundos,
// se baja la cámara a 720×1280. Una vez por sesión y nunca con un swing a medias.
let slowSince = 0, tuned = false;
// Guardar el vídeo nítido no puede frenar la medida: si en dos swings seguidos el móvil analiza menos de 22 imágenes por segundo
// cuando en reposo pasa de 28, se deja de guardar y sigue la repetición de siempre.
let idleFps = 0, slowSwings = 0;
function watchHd(list) {
  if (list.length < 8 || hdState() !== "vídeo nítido") return;
  const gaps = list.slice(1).map((f, i) => f.ts - list[i].ts).sort((a, b) => a - b);
  slowSwings = idleFps >= 28 && 1000 / gaps[gaps.length >> 1] < 22 ? slowSwings + 1 : 0;
  if (slowSwings >= 2) hdOff();
}
function tuneCam(ts) {
  if (tuned || !fpsAvg || Math.min(video.videoWidth, video.videoHeight) <= 720) return;
  if (fpsAvg >= 24) { slowSince = 0; return; }
  if (!slowSince) slowSince = ts;
  if (ts - slowSince < 3000) return;
  tuned = true;
  const wide = video.videoWidth > video.videoHeight, track = stream.getVideoTracks()[0];
  track?.applyConstraints({ width: { ideal: wide ? 1280 : 720 }, height: { ideal: wide ? 720 : 1280 }, frameRate: { ideal: 60 } }).then(() => { camInfo += " · bajada para ir más rápido"; }, () => {});
}
document.querySelectorAll("#cam-choice button").forEach((b) => (b.onclick = () => setCamMode(b.dataset.cam)));
function setCamMode(m) {
  camMode = m; localStorage.setItem("baffy.cam", m);
  document.querySelectorAll("#cam-choice button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cam === m)));
  $("cam-help").textContent = m === "rear"
    ? "Gran angular: abarca más y puedes quedarte más cerca. No verás la pantalla. Un pitido grave largo es «aléjate», dos graves «acércate», tres «no te veo», uno medio «sube los brazos» y dos agudos «listo»."
    : "";
}
setCamMode(camMode);
document.querySelectorAll("#hand-choice button").forEach((b) => (b.onclick = () => setHand(b.dataset.hand)));
function setHand(h) {
  hand = h; localStorage.setItem("baffy.hand", h);
  document.querySelectorAll("#hand-choice button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.hand === h)));
}
setHand(hand);

// ---------- el palo ----------
// Se elige antes de empezar y se cambia en la pantalla de la cámara (o diciendo «palo hierro siete»). Cada swing guarda el suyo.
let club = localStorage.getItem("baffy.club") || "";
const CLUB_OPTS = `<option value="">Sin elegir</option>` + CLUBS.map(([k, n]) => `<option value="${k}">${n}</option>`).join("");
["club-pick", "cam-club"].forEach((id) => { $(id).innerHTML = CLUB_OPTS; $(id).onchange = (e) => setClub(e.target.value); });
function setClub(k) {
  club = clubName(k) ? k : ""; localStorage.setItem("baffy.club", club);
  $("club-pick").value = club; $("cam-club").value = club;
}
setClub(club);

// ---------- hablarle a Baffy (con cascos) ----------
// Tras cada swing Baffy escucha unos segundos: «buena» lo marca, y también entiende hacia dónde fue la bola, los metros y el palo.
// El reconocimiento de voz del iPhone puede fallar con la app en la pantalla de inicio: por eso enseña en grande lo que ha oído.
let voiceOn = canListen() && localStorage.getItem("baffy.voz.campo") === "si";
const VOICE_HELP = "Tras cada swing te escucho unos segundos. Di «buena» si quieres repetirlo. Si quieres, también hacia dónde fue («derecha», «izquierda», «por el suelo», «alta») y los metros. Para cambiar de palo: «palo hierro siete».";
function setVoice(on, why) {
  voiceOn = !!on && canListen(); localStorage.setItem("baffy.voz.campo", voiceOn ? "si" : "no");
  document.querySelectorAll("#voice-choice button").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.voice === "si") === voiceOn)));
  $("voice-help").textContent = why || (voiceOn ? VOICE_HELP : "");
}
$("row-voice").hidden = !canListen();
document.querySelectorAll("#voice-choice button").forEach((b) => (b.onclick = () => {
  const on = b.dataset.voice === "si"; setVoice(on);
  if (!on) return stopListening();
  // Con este toque se pide el permiso del micrófono y se desbloquea la voz del iPhone.
  unlockVoice();
  listen({ ms: 1500, onEnd: (why) => { if (/not-allowed|service-not-allowed|audio-capture|language/.test(why)) setVoice(false, "No he podido usar el micrófono en este móvil. Marca tus buenos levantando una mano."); } });
}));
setVoice(voiceOn);

const BALL_SAY = { recta: "Recta", derecha: "A la derecha", izquierda: "A la izquierda", suelo: "Por el suelo", cielo: "Al cielo" };
const tr = (t) => (window.BaffyT ? window.BaffyT(t) : t);
// ---------- Baffy te habla ----------
// Con la cámara trasera (no ves la pantalla) o con «Hablarle a Baffy», Baffy dice en voz lo que hace:
// que está listo, cada swing que guarda, que te escucha, y lo que ha entendido y guardado.
// En el iPhone la voz no suena mientras el micrófono escucha: por eso primero habla y después escucha.
const talks = () => voiceOn || camMode === "rear";
let lastTalk = "", lastTalkAt = 0;
// Avisos de la cámara: el mismo no se repite antes de ocho segundos, y ninguno pisa al anterior antes de dos y medio.
function talkCam(text, now) {
  if (voz.active()) return; // de la colocación se encarga la conversación (ver setCam)
  if (!talks()) return;
  const t = performance.now();
  if (!now && ((text === lastTalk && t - lastTalkAt < 8000) || t - lastTalkAt < 2500)) return;
  lastTalk = text; lastTalkAt = t; speak(text);
}
// Decir algo: se deja de escuchar, se habla y, si quedan segundos de escucha de este swing, se vuelve a escuchar.
function speak(text, then) {
  if (voz.active()) return;
  stopListening(); $("cam-ear").hidden = true;
  say(text, () => { then && then(); resumeEar(); });
}
let earFor = null, earUntil = 0, earMiss = false;
function resumeEar() {
  if (voz.active()) return;
  const left = earUntil - performance.now();
  if (!voiceOn || !earFor || !swings.includes(earFor) || inSwing || left < 2500 || !running && !$("s-result").classList.contains("active")) return;
  $("cam-ear").hidden = false;
  listen({ ms: left, onText: heard, onEnd: (why) => {
    $("cam-ear").hidden = true;
    if (/not-allowed|service-not-allowed|audio-capture/.test(why)) { earFor = null; setVoice(false, "No he podido usar el micrófono en este móvil. Marca tus buenos levantando una mano."); say("No puedo usar el micrófono en este móvil. Marca tus buenos levantando una mano."); }
  } });
}
// Tras cada swing: Baffy dice que lo ha guardado (y, si hay swings buenos guardados, qué cambia) y después escucha.
function hearShot(sw) {
  if (voz.active()) return tellSwing(sw);
  const d = snd === "voz" || talks() ? vsMolde(sw) : null, like = d ? " " + tr(d.length ? d[0].t : "Como tus buenos.") : "";
  if (!talks()) { if (snd === "voz" && like && mode === "seguida" && !drill) setTimeout(() => say(like), 500); return; }
  earFor = voiceOn ? sw : null; earMiss = false; earUntil = 0;
  setTimeout(() => speak(tr(`Swing ${sw.n} guardado.`) + like + (voiceOn ? " " + tr("Te escucho.") : ""), () => { earUntil = performance.now() + MARK_MS; }), 450);
}
function heard(text) {
  const p = parseSaid(text), sw = earFor && swings.includes(earFor) ? earFor : null, out = [];
  if (p.undo) { if (sw && (sw.good || sw.shot || sw.dist)) { if (sw.good) markGood(sw, false, true); sw.shot = null; sw.dist = 0; out.push("Borrado"); } }
  else {
    if (p.club && p.club !== club) { setClub(p.club); out.push(tr("Cambio a") + " " + tr(clubName(p.club))); }
    else if (p.club) out.push(tr("Sigues con") + " " + tr(clubName(p.club)));
    if (p.club && sw && !sw.club) sw.club = p.club; // si aún no habías elegido palo, vale también para el swing que acabas de hacer
    if (sw && p.good !== undefined) { if (p.good !== sw.good) markGood(sw, p.good, true); out.push(p.good ? "Buena, guardada" : "Quitada"); }
    if (sw && p.ball) { sw.shot = p.ball; out.push(BALL_SAY[p.ball]); }
    if (sw && p.dist) { sw.dist = fromUnit(p.dist); out.push(`${p.dist} ${tr(unitLabel() === "yd" ? "yardas" : "metros")}`); }
  }
  if (sw && out.length) keepSwings();
  // Lo que ha oído, en grande: así se ve si la voz funciona en este móvil.
  if ($("s-cam").classList.contains("active")) $("cam-sub").textContent = `Te he oído: «${text.trim()}»`;
  if (sw && $("s-result").classList.contains("active") && shownSw === sw) paintGood(sw);
  // Y de palabra: lo que ha entendido. Si no ha entendido nada, lo dice una vez por swing.
  if (out.length) speak(out.map(tr).join(". ") + ".");
  else if (!earMiss) { earMiss = true; speak("No te he entendido."); }
}

// ---------- conversar con Baffy (voz.js) ----------
// Prueba, solo para el socio 1. Con la conversación abierta, Baffy recibe cada swing y contesta de viva voz.
const CHAT_HELP = "Con los cascos puestos. Habláis mientras practicas: te comenta cada swing y apunta la bola, los metros y el palo que le digas. Como mucho, veinte minutos seguidos.";
function setChat(on) {
  voz.want(on);
  document.querySelectorAll("#chat-choice button").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.chat === "si") === on)));
  $("chat-help").textContent = on ? CHAT_HELP : ""; $("row-chat-voz").hidden = !on;
  $("row-voice").hidden = on || !canListen(); $("voice-help").hidden = on;
  if (on) loadVoces();
}
let vocesList = null;
async function loadVoces() {
  if (vocesList) return;
  try { vocesList = await voz.voces(); } catch { $("row-chat-voz").hidden = true; return; }
  const sel = $("chat-voz"), saved = localStorage.getItem("baffy.charla.voz");
  sel.replaceChildren(...vocesList.map((v, i) => new Option(`${v.genero === "female" ? "Mujer" : "Hombre"} · ${v.nombre}`, v.id, i === 0, v.id === saved)));
}
$("chat-voz").onchange = (e) => localStorage.setItem("baffy.charla.voz", e.target.value);
let sample = null;
$("b-chat-oir").onclick = () => { const v = (vocesList || []).find((x) => x.id === $("chat-voz").value); sample?.pause(); if (v && v.muestra) { sample = new Audio(v.muestra); sample.play().catch(() => {}); } };
function showChat() {
  $("row-chat").hidden = !voz.allowed();
  if (voz.allowed()) setChat(voz.wanted());
}
document.querySelectorAll("#chat-choice button").forEach((b) => (b.onclick = () => setChat(b.dataset.chat === "si")));
$("b-voz").onclick = () => voz.stop();
function startChat() {
  if (!voz.wanted() || voz.active()) return;
  sample?.pause(); stopListening(); $("cam-ear").hidden = true;
  const ctx = window.BaffyContext ? window.BaffyContext() : {};
  voz.start({ ...ctx, plan: null, ultima: null, palo: club, unidad: unitLabel() }, {
    info: () => ({ camara: camInfo, img_s: Math.round(fpsAvg) || null, swings: swings.length }),
    event: saidToBaffy,
    state: (st, why) => {
      $("b-voz").hidden = st === "fin"; $("b-voz").textContent = st === "viva" ? "Hablando con Baffy · Colgar" : "Llamando a Baffy…";
      // Al abrir el micrófono el iPhone puede parar los pitidos: se reanudan.
      if (audio && audio.state !== "running") audio.resume().catch(() => {});
      if (why) { $("cam-info").textContent = why; tone(262, 380); if (talks()) say(why); }
    },
  });
}
// Lo que ha pasado en el swing, para que Baffy lo comente.
function tellSwing(sw) {
  const F = FAULTS[sw.kind], d = vsMolde(sw), L = [`SWING ${sw.n}${sw.club ? ` con ${clubName(sw.club)}` : ""}, ${sw.faceOn ? "grabado de frente" : "grabado desde atrás"}.`];
  L.push(F ? `Medido: ${F.seen} (${sw.short}). Corrección: ${lr(F.title)}. Imagen: ${lr(F.image)}` : `Medido: ningún fallo. ${sw.text}`);
  if (d) L.push(d.length ? `Frente a sus swings buenos: ${d[0].t}` : "Se parece a sus swings buenos.");
  if (sw.vs && sw.isBest) L.push("Es su mejor swing hasta hoy en esta vista.");
  if (drill) L.push(`Está haciendo un ejercicio para: ${FAULTS[drill.k] ? FAULTS[drill.k].seen : "la pausa arriba"}. Mira solo eso.`);
  const c = REAL.map((k) => [k, swings.filter((s) => s.flags[k] && !(k === "up" && s.flags.close)).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).slice(0, 2); // levantar la cabeza y enderezarse, una sola causa
  L.push(`Hoy lleva ${swings.length} swings${c.length ? ": " + c.map(([k, n]) => `${FAULTS[k].seen} en ${n}`).join(", ") : ", ninguno con fallo"}.`);
  voz.tell(L.join(" "));
}
// Lo que Baffy ha apuntado hablando: va al swing que diga o, si no, al último.
function saidToBaffy(e) {
  if (e.palo && clubName(e.palo) && e.palo !== club) setClub(e.palo);
  const sw = swings.find((s) => s.n === e.swing) || swings[swings.length - 1];
  if (!sw) return;
  if (e.palo && !sw.club) sw.club = e.palo;
  if (e.bola) sw.shot = e.bola;
  if (e.distancia) sw.dist = fromUnit(e.distancia);
  if (typeof e.buena === "boolean" && e.buena !== sw.good) markGood(sw, e.buena, true);
  keepSwings();
  if ($("s-cam").classList.contains("active") && !inSwing) $("cam-sub").textContent = `Swing ${sw.n}: ` + [e.palo && clubName(e.palo), e.bola && BALL_SAY[e.bola], e.distancia && `${e.distancia} ${unitLabel()}`, e.buena && "Bueno"].filter(Boolean).join(" · ");
}

// ---------- tu molde: tus swings buenos de todos los días ----------
// Cada swing que marcas como bueno deja sus medidas guardadas (los últimos 20 de cada vista). Con tres o más,
// cada swing nuevo se compara con ellos: no con un profesional, contigo cuando te sale bien.
const MOLDE_MAX = 20, MOLDE_MIN = 3;
function loadMolde() { try { return JSON.parse(localStorage.getItem("baffy.molde") || "{}") || {}; } catch { return {}; } }
const moldeRow = (sw) => ({ id: sw.id, d: Date.now(), club: sw.club || "", top: sw.riseTop, imp: sw.riseImp, sway: sw.vals.sway, hang: sw.vals.hang, close: sw.vals.close, lean: sw.vals.tall, up: sw.vals.upMs, down: sw.vals.downMs, post: sw.vals.post, over: sw.vals.over });
function keepMolde(sw, on) {
  const m = loadMolde(), v = sw.faceOn ? "front" : "side";
  m[v] = (m[v] || []).filter((r) => r.id !== sw.id); if (on) m[v].push(moldeRow(sw));
  m[v] = m[v].slice(-MOLDE_MAX);
  try { localStorage.setItem("baffy.molde", JSON.stringify(m)); } catch {}
}
const moldeRows = (faceOn, but) => (loadMolde()[faceOn ? "front" : "side"] || []).filter((r) => r.id !== but);
// Lo que cambia en este swing frente a tus buenos: como mucho dos cosas, la que más se sale primero.
// Una medida cuenta si se aparta más que su mínimo (lo que la cámara distingue) y más que el doble de lo que ya cambian tus buenos entre sí.
// Devuelve null si aún no hay molde, y una lista vacía si el swing se parece a tus buenos.
function vsMolde(sw) {
  const rows = moldeRows(sw.faceOn, sw.id);
  if (rows.length < MOLDE_MIN) return null;
  const cur = moldeRow(sw), out = [];
  const add = (k, min, text, list = rows) => {
    list = list.filter((r) => typeof r[k] === "number"); if (list.length < MOLDE_MIN || typeof cur[k] !== "number") return;
    const vs = list.map((r) => r[k]), m = median(vs), d = cur[k] - m, th = Math.max(min, 2 * median(vs.map((v) => Math.abs(v - m))));
    const t = Math.abs(d) >= th ? text(Math.round(Math.abs(d)), d, m) : ""; if (t) out.push({ k, w: Math.abs(d) / th, t });
  };
  add("top", 3, (n, d) => `Arriba, tu cabeza ${d > 0 ? "sube" : "baja"} ${n} cm más que en tus buenos.`);
  add("imp", 3, (n, d) => (d > 0 ? `En el golpe te levantas ${n} cm más que en tus buenos.` : ""));
  if (sw.faceOn) {
    add("sway", 3, (n, d) => (d > 0 ? `Te vas ${n} cm más atrás que en tus buenos.` : ""));
    add("hang", 3, (n, d) => (d < 0 ? `En el golpe tu cadera llega ${n} cm menos hacia el objetivo que en tus buenos.` : ""));
  } else {
    add("close", 3, (n, d) => (d > 0 ? `Te acercas ${n} cm más a la bola que en tus buenos.` : ""));
    add("lean", 4, (n, d) => `Te colocas ${n}° más ${d < 0 ? "de pie" : "agachado"} que en tus buenos.`);
    add("post", 4, (n, d) => (d > 0 ? `En el golpe te enderezas ${n}° más que en tus buenos.` : ""));
    add("over", 4, (n, d) => `Tus manos bajan ${n} cm más por ${d > 0 ? "fuera" : "dentro"} que en tus buenos.`);
  }
  const timed = rows.filter((r) => r.up > 0);
  // El ritmo solo de frente: desde atrás el arranque se ve mal (las manos empiezan moviéndose hacia la cámara).
  if (sw.faceOn && cur.up > 0 && timed.length >= MOLDE_MIN) add("up", Math.max(150, 0.2 * median(timed.map((r) => r.up))), (n, d, m) => `Subes el palo en ${secs(cur.up)} s. En tus buenos, en ${secs(m)} s.`, timed);
  return out.sort((a, b) => b.w - a.w).slice(0, 2);
}
const LIKE = "Este swing se parece a tus buenos.";

// ---------- con cascos: oír tu swing ----------
// "ritmo": al colocarte, tres toques con el ritmo de tus buenos (arranque, arriba, golpe), para subir y bajar con ellos.
// "cabeza": mientras subes el palo, suena si la cabeza se sale de su altura (agudo si sube, grave si baja). Si no suena, va bien.
// "voz": tras cada swing, Baffy dice lo que ha cambiado frente a tus buenos.
let snd = localStorage.getItem("baffy.cascos") || "";
const SND_HELP = { ritmo: "Al colocarte oyes tres toques con el ritmo de tus buenos: arranca, arriba y golpe.",
                   cabeza: "Al subir el palo, un tono si tu cabeza se mueve: agudo si sube, grave si baja.",
                   voz: "En sesión seguida, tras cada swing te digo qué cambia frente a tus buenos." };
function setSnd(k, touched) {
  snd = SND_HELP[k] ? k : ""; localStorage.setItem("baffy.cascos", snd);
  $("snd-pick").value = snd; $("snd-help").textContent = SND_HELP[snd] || "";
  if (touched && snd === "voz") unlockVoice();
}
$("snd-pick").onchange = (e) => setSnd(e.target.value, true);
setSnd(snd);
// El ritmo que suena: el de tus buenos guardados en esta vista; sin ellos, uno de libro (sube en tres tiempos, baja en uno).
function tempoCue(faceOn) {
  const t = moldeRows(faceOn).filter((r) => r.up > 0 && r.down > 0);
  return t.length >= MOLDE_MIN ? { up: median(t.map((r) => r.up)), down: median(t.map((r) => r.down)) } : { up: 900, down: 300 };
}
let stillSince = 0, cueAt = 0;
function playCue(ts, faceOn) {
  const c = tempoCue(faceOn); cueAt = ts + c.up + c.down;
  tone(523, 90); tone(659, 90, c.up); tone(1047, 70, c.up + c.down);
}
// El tono de la cabeza: un oscilador que solo se oye mientras la cabeza está fuera de su sitio.
const HEAD_UP = 4, HEAD_DOWN = -8; // los mismos límites, más o menos, que «te levantas» y «te agachas»
let headOsc = null;
function headTone(cm) {
  if (!audio) return;
  const on = cm >= HEAD_UP || cm <= HEAD_DOWN;
  if (!headOsc) {
    if (!on) return;
    const o = audio.createOscillator(), g = audio.createGain(); o.type = "sine"; g.gain.value = 0.0001;
    o.connect(g).connect(audio.destination); o.start(); headOsc = { o, g };
  }
  const t = audio.currentTime;
  if (on) headOsc.o.frequency.setTargetAtTime(cm > 0 ? Math.min(1500, 700 + 60 * cm) : 300, t, 0.02);
  headOsc.g.gain.setTargetAtTime(on ? 0.3 : 0.0001, t, 0.03);
  headOsc.on = on;
}
// ---------- marcar el swing bueno ----------
// Después de cada swing, durante diez segundos, levantar una mano por encima de la cabeza (la otra abajo, con el palo)
// y aguantarla un segundo marca ese swing como bueno. Otra vez, se quita. Suena distinto a todo lo demás.
const MARK_MS = 10000, HOLD_MS = 800;
let markWin = null, gest = { since: 0, fired: false, lastAt: 0 };
function openMark(sw) { markWin = { sw, until: performance.now() + MARK_MS }; gest = { since: 0, fired: false, lastAt: 0 }; }
function watchMark(lm, ts) {
  if (!markWin || ts > markWin.until || !swings.includes(markWin.sw)) { markWin = null; return; }
  if (inSwing || !lm || !vis(lm[NOSE])) return;
  const head = headPoint(lm), hip = mid(lm[L_HIP], lm[R_HIP]), sh = mid(lm[L_SH], lm[R_SH]), t = torsoLen(lm);
  const a = lm[L_WR], b = lm[R_WR];
  const pose = vis(a) && vis(b) && [[a, b], [b, a]].some(([u, d]) => u.y < head.y - 0.15 * t && d.y > sh.y + 0.45 * (hip.y - sh.y));
  if (pose) {
    gest.lastAt = ts;
    if (!gest.since) gest.since = ts;
    if (!gest.fired && ts - gest.since >= HOLD_MS) { gest.fired = true; markWin.until = Math.max(markWin.until, ts + 3000); markGood(markWin.sw, !markWin.sw.good); }
  } else if (ts - gest.lastAt > 400) { gest.since = 0; gest.fired = false; }
}
function markGood(sw, on, quiet) {
  if (!swings.includes(sw) || sw.good === on) return;
  sw.good = on; keepMolde(sw, on); keepSwings();
  if (on) [784, 988, 1319].forEach((f, i) => setTimeout(() => tone(f, 110), i * 120)); else tone(262, 380);
  if (!quiet && voz.active()) voz.tell(`DATO: ha marcado el swing ${sw.n} ${on ? "como bueno" : "como no bueno"} con la mano.`, false);
  else if (!quiet && talks()) speak(on ? "Buena, guardada." : "Quitada.");
  if ($("s-cam").classList.contains("active") && phase !== "checks") {
    setCam("ok", "check", on ? "Bueno.<br>Lo guardo" : "Marca quitada", `Swing ${sw.n}`);
    clearTimeout(markGood.t); markGood.t = setTimeout(() => { if (!inSwing && phase === "ready" && $("s-cam").classList.contains("active")) setCam("ok", "check", "Listo.<br>Haz tu swing", `${goodCount()} ${goodCount() === 1 ? "bueno" : "buenos"} de ${swings.length}`); }, 1800);
  }
  if ($("s-result").classList.contains("active") && shownSw === sw) { paintGood(sw); paintMolde(sw); }
}
const goodCount = () => swings.filter((s) => s.good).length;

$("b-stop").onclick = stopAll;
$("b-results").onclick = () => { endTail(); if (drill) return endBlock(); if (swings.length) openSummary(); };
$("b-end").onclick = openSummary;
$("b-again").onclick = resume;
$("b-more").onclick = () => { window.BaffyProfile?.flushCeremony?.(); const ks = practiceList(); ks.length ? startDrill(ks) : resume(); };
$("b-exit").onclick = () => { stopAll(); window.BaffyProfile?.flushCeremony?.(); };
$("b-detail").onclick = () => { show("s-detail"); $("s-detail").scrollTop = 0; };
$("b-detail-back").onclick = () => show("s-summary");
document.querySelectorAll("#mode button").forEach((b) => (b.onclick = () => setMode(b.dataset.mode)));

// Al volver a practicar se comprueba otra vez que estás bien colocado (sin pedirte subir los brazos de nuevo).
function resume() {
  show("s-cam"); startChat(); resetSwing();
  phase = "checks"; okSince = 0; setPill("body", false);
  setCam("busy", "wait", "Colócate", "Compruebo que te veo bien");
  startLoop();
}
function setMode(m) {
  mode = m;
  document.querySelectorAll("#mode button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === m)));
}
function updateCount() {
  if (drill) { $("b-results").textContent = `Terminar bloque · ${drill.done} de ${drill.target}`; $("b-results").disabled = false; return; }
  const n = swings.length;
  $("b-results").textContent = n ? `Ver resultados · ${n} ${n === 1 ? "swing" : "swings"}` : "Aún no hay swings";
  $("b-results").disabled = !n;
}
$("b-points").onclick = () => {
  showPoints = !showPoints;
  $("s-cam").classList.toggle("points", showPoints);
  $("b-points").setAttribute("aria-pressed", String(showPoints));
  $("b-points").textContent = showPoints ? "Ocultar puntos" : "Ver puntos";
  paintCamInfo();
};

function stopAll() {
  voz.stop();
  earFor = null; try { speechSynthesis.cancel(); } catch {}
  headTone(0); stopListening(); $("cam-ear").hidden = true; markWin = null;
  running = false; tail = null; drill = null; drillHead(); renderHome();
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  show("s-intro");
}

// ---------- estado ----------
// fase: "checks" → "ready" → "swing" → resultado
let phase, clubOkAt, lastLightAt, lightOk, okSince;
let tail = null; // el swing ya medido, mientras se sigue mirando el final: { args, until }
const TAIL_MS = 1200;
let addr, addrBuf, top, low, frozenAt, inSwing, swingStart, frames, pre = [], maxApart = 0, hist = [], lastGrab = 0;
let swings = [], mode = "uno", fpsAvg = 0, lastFrameTs = 0, sessionId = 0;

function resetSession() {
  phase = "checks"; clubOkAt = 0; lastLightAt = 0; lightOk = true; okSince = 0;
  ["body", "light", "club"].forEach((k) => setPill(k, false));
  markWin = null; shownSw = null;
  swings = []; swingCount = 0; sessionId = Date.now(); chosen = null; drillLog = []; drill = null; drillHead(); updateCount(); setMode(mode);
  resetSwing();
}
function resetSwing() {
  tail = null; addr = null; addrBuf = []; top = null; low = null; frozenAt = 0; inSwing = false; swingStart = 0; frames = []; pre = [];
  if (phase && phase !== "checks") { phase = "ready"; setCam("ok", "check", "Listo.<br>Haz tu swing", "No hace falta que toques nada"); }
}

// ---------- bucle ----------
// Un solo bucle a la vez. Fuera de la pantalla de la cámara (el resultado de "swing a swing") solo sigue mirando
// si levantas la mano para marcar el swing como bueno, y se para al acabar esos segundos.
let looping = false;
function startLoop() { running = true; if (!looping) { looping = true; requestAnimationFrame(loop); } }
function loop() {
  if (!running) { looping = false; return; }
  const onCam = $("s-cam").classList.contains("active");
  if (!onCam && !markWin) { running = false; looping = false; return; }
  if (video.readyState >= 2) {
    const ts = performance.now();
    if (ts > lastTs) {
      lastTs = ts;
      const res = landmarker.detectForVideo(video, ts);
      const lm = res.landmarks?.[0] || null;
      drawPoints(lm);
      if (lastFrameTs) fpsAvg = fpsAvg ? fpsAvg * 0.9 + (1000 / (ts - lastFrameTs)) * 0.1 : 1000 / (ts - lastFrameTs);
      lastFrameTs = ts;
      if (markWin) watchMark(lm, ts);
      if (!onCam) { /* solo el gesto */ }
      else if (phase === "checks") checks(lm, ts);
      else track(lm, ts);
      if (onCam && !addr && !inSwing) { tuneCam(ts); hdReady(video); idleFps = fpsAvg; }
      if (onCam && showPoints && ts - infoAt > 500) paintCamInfo();
    }
  }
  if (running) requestAnimationFrame(loop); else looping = false;
}

let infoAt = 0;
function paintCamInfo() {
  infoAt = performance.now();
  $("cam-info").textContent = showPoints ? camInfo + (video.videoWidth ? ` · recibo ${video.videoWidth}×${video.videoHeight}` : "") + (fpsAvg ? ` · analizo ${Math.round(fpsAvg)} img/s` : "") + (stream ? ` · ${hdState()}` : "") : "";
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
    return light ? setCam("bad", "person", "No te veo", "Ponte delante del móvil, a un par de pasos")
                 : setCam("bad", "sun", "Falta luz", "Ponte de cara a la luz");
  }
  const head = lm[NOSE], hpL = lm[L_HIP], hpR = lm[R_HIP];
  // Basta con verte de la cabeza a la cadera (lo que se mide): así puedes quedarte más cerca del móvil.
  const feet = vis(hpL) && vis(hpR) && Math.max(hpL.y, hpR.y) < 0.92;
  const headIn = head.y > 0.06;
  const bodyH = feet ? bodyHeight(lm, head) : 1;
  const tooFar = feet && headIn && bodyH < 0.38;
  const bodyOk = feet && headIn && !tooFar;
  setPill("body", bodyOk);

  if (!bodyOk) {
    okSince = 0;
    if (tooFar) return setCam("bad", "down", "Acércate<br>un paso", "Te veo muy pequeño");
    if (!feet && !headIn) return setCam("bad", "up", "Aléjate<br>un paso", "No te veo ni la cabeza ni la cadera");
    if (!feet) return setCam("bad", "up", "Aléjate<br>un paso", "No te veo la cadera");
    return setCam("bad", "up", "Aléjate<br>un paso", "No te veo la cabeza");
  }
  if (!light) { okSince = 0; return setCam("bad", "sun", "Falta luz", "Ponte de cara a la luz"); }

  // Sitio para el palo: brazos arriba sin salirse por arriba
  if (!clubOkAt) {
    const wr = [lm[L_WR], lm[R_WR]].filter(vis);
    const armsUp = wr.length === 2 && wr.every((w) => w.y < head.y);
    if (armsUp && Math.min(...wr.map((w) => w.y)) > 0.02) { clubOkAt = ts; setPill("club", true); tone(660, 120); }
    else if (armsUp) return setCam("bad", "up", "Aléjate<br>un poco más", "El palo se saldría por arriba");
    else return setCam("bad", "arms", "Sube los brazos", "Como en lo alto del swing, un segundo");
  }

  // Todo bien durante medio segundo → listo
  if (!okSince) okSince = ts;
  if (ts - okSince > 500) {
    phase = "ready"; tone(880, 160); setTimeout(() => tone(1175, 200), 170);
    setCam("ok", "check", "Listo.<br>Haz tu swing", "No hace falta que toques nada");
    talkCam("Listo. Haz tu swing.", true); voz.tell("COLOCACIÓN: ya le veo bien. Dile que está listo y que tire cuando quiera.");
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
  if (tail && ts >= tail.until) return endTail();
  if (!lm) return;
  if (drill && drill.ex === "check") return trackCheck(lm, ts);
  const headOk = vis(lm[NOSE]);
  const head = headOk ? headPoint(lm) : null;
  let wr = [lm[L_WR], lm[R_WR]].filter(vis);
  // Arriba del swing, de frente, las manos quedan tapadas por la cabeza: desde la colocación vale la posición estimada.
  if ((inSwing || addr) && wr.length < 2) { const loose = [lm[L_WR], lm[R_WR]].filter((p) => p && (p.visibility ?? 1) > 0.05); wr = loose.length ? loose : [lm[L_WR], lm[R_WR]]; }
  const hands = wr.length === 2 ? mid(wr[0], wr[1]) : wr[0] || null;
  const hip = mid(lm[L_HIP], lm[R_HIP]);
  const sh = mid(lm[L_SH], lm[R_SH]);
  const torso = torsoLen(lm);

  if (!inSwing) {
    if (!head || !hands) return;
    hist.push({ ts, x: hands.x, y: hands.y }); if (hist.length > 150) hist.shift(); // para saber cuándo arrancas de verdad (ritmo)
    const handsLow = hands.y > hip.y - 0.02 && handsApart(lm) < 0.6;
    if (!handsLow) stillSince = 0;
    if (handsLow) {
      pre = [];
      addrBuf.push({ ts, headY: head.y, handsY: hands.y, handsX: hands.x, bodyH: bodyHeight(lm, head), legs: legPts(lm) });
      addrBuf = addrBuf.filter((f) => ts - f.ts < 600);
      const ys = addrBuf.map((f) => f.handsY), xs = addrBuf.map((f) => f.handsX);
      // Quietas de verdad: ni suben ni se van de lado (si no, se tomaba como colocación el arranque del swing).
      const still = addrBuf.length >= 5 && ts - addrBuf[0].ts > 350 && Math.max(...ys) - Math.min(...ys) < 0.03 && Math.max(...xs) - Math.min(...xs) < 0.05;
      if (!still) stillSince = 0; else if (!stillSince) stillSince = ts;
      if (still && snd === "ritmo" && !drill && ts - stillSince > 600 && ts > cueAt + 2200) playCue(ts, (Math.abs(lm[L_SH].x - lm[R_SH].x) * ((video.videoWidth || 9) / (video.videoHeight || 16))) / torso > FACE_ON);
      if (still) {
        const n = addrBuf.length, fresh = !addr || ts - addr.imgTs > 400;
        if (fresh) hdStart(video, ts);
        addr = {
          headY: addrBuf.reduce((s, f) => s + f.headY, 0) / n,
          restX: addrBuf.reduce((s, f) => s + f.handsX, 0) / n, restY: addrBuf.reduce((s, f) => s + f.handsY, 0) / n,
          bodyH: addrBuf.reduce((s, f) => s + f.bodyH, 0) / n,
          ts, head: { x: head.x, y: head.y }, hipX: hip.x, hip: { x: hip.x, y: hip.y }, sh: { x: sh.x, y: sh.y }, handsX: hands.x, torso, shL: { x: lm[L_SH].x, y: lm[L_SH].y }, shR: { x: lm[R_SH].x, y: lm[R_SH].y }, legsBuf: addrBuf.map((f) => f.legs), legs: legPts(lm),
          shW: (Math.abs(lm[L_SH].x - lm[R_SH].x) * ((video.videoWidth || 9) / (video.videoHeight || 16))) / torso,
          img: fresh ? grab(GW) : addr.img, imgTs: fresh ? ts : addr.imgTs,
        };
      }
    } else if (addr && hands.y < sh.y && handsApart(lm) < 0.6 && ts - addr.ts < 3000) {
      inSwing = true; voz.hush(true); swingStart = ts; top = null; low = null; frozenAt = 0; frames = []; maxApart = 0;
      setCam("ok", "wait", "Swing", "");
    } else {
      // Las manos ya se mueven pero aún no es swing: guardamos estas imágenes para enseñar la subida desde el principio.
      if (addr && ts - addr.ts < 3000) { hdPush(video, ts); pre.push({ ts, head, img: grab(GW) }); if (pre.length > 12) pre.shift(); }
      return;
    }
    if (!inSwing) return;
  }

  // Dentro del swing: guardamos cada imagen con sus medidas.
  const f = { ts, head, handsY: hands ? hands.y : null, handsX: hands ? hands.x : null, hipX: hip.x, hipY: hip.y, torso, shL: { x: lm[L_SH].x, y: lm[L_SH].y }, shR: { x: lm[R_SH].x, y: lm[R_SH].y }, arm: armPts(lm), legs: legPts(lm), img: null };
  // Las primeras 50, todas; después (el final del swing), una cada 80 ms para no llenar la memoria.
  if (frames.length < 50 || ts - lastGrab >= 80) { f.img = grab(GW); lastGrab = ts; }
  frames.push(f); hdPush(video, ts);
  if (tail) return; // ya está medido: solo se recoge el final
  if (hands) maxApart = Math.max(maxApart, handsApart(lm));

  if (snd === "cabeza" && !drill) headTone(!frozenAt && head ? ((addr.headY - head.y) / addr.bodyH) * heightCm * 0.9 : 0);
  if (!frozenAt) {
    // Subida: buscamos el punto más alto de las manos.
    if (hands && head && (!top || hands.y < top.handsY)) { top = f; if (!f.img && drill && drill.ex === "pausa") f.img = grab(GW); } // en la pausa, la imagen de arriba hace falta para ver el palo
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
  if (ts - swingStart > (drill && drill.ex === "pausa" ? 8000 : 5000)) notASwing("No he visto el final del swing.");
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
  // Arriba del todo = cuando las manos LLEGAN arriba, no su punto más alto exacto: se quedan ahí un momento
  // mientras el cuerpo ya empieza a bajar, y eso falseaba la altura de la cabeza.
  const apex = top; // para el ritmo cuenta el punto más alto de verdad
  top = frames.find((f) => f.head && f.handsY !== null && f.ts <= top.ts && f.handsY <= top.handsY + 0.04 * f.torso) || top;

  const down = imp.ts - top.ts, scale = imp.torso / addr.torso;
  if (down > (drill && drill.ex === "pausa" ? 4000 : 900)) return notASwing("Eso no parecía un swing: la bajada ha sido muy lenta."); // en la pausa, la parada arriba cuenta dentro
  if (Math.abs(imp.hipX - addr.hipX) > 0.18 || scale < 0.75 || scale > 1.3) return notASwing("Te has movido del sitio. Colócate y dale otra vez.");
  if (maxApart > 0.9) return notASwing("Eso no parecía un swing.");
  headTone(0);
  // En la pausa no se espera: el ejercicio se contesta al momento. En los demás se sigue mirando hasta el final del swing.
  if (drill && drill.ex) return saveSwing(top, imp, apex);
  tail = { args: [top, imp, apex], until: ts + TAIL_MS };
}
// El swing se guarda cuando ya se ha visto el final (o si sales antes de la cámara).
function endTail() {
  if (!tail) return;
  const a = tail.args; tail = null;
  saveSwing(...a);
}

function notASwing(why) {
  headTone(0); voz.hush(false);
  if (voz.active()) voz.tell(`NO CONTADO: ${why || "Eso no parecía un swing."}`);
  tail = null; inSwing = false; addr = null; addrBuf = []; top = null; low = null; frames = []; pre = [];
  setCam("ok", "check", "Listo.<br>Haz tu swing", why || "Eso no parecía un swing.");
  talkCam(why || "Eso no parecía un swing.", true);
}

// ---------- resultado ----------
// Lo que Baffy sabe ver hoy y cómo lo dice (textos del documento "Cómo lo dice Baffy"; sin validar por un profesor).
// El orden es la prioridad. Los de cadera solo cuentan con la vista de frente.
// Umbrales de cadera PROVISIONALES (sin vídeo de frente válido para calibrarlos): la cadera se mide en "troncos"
// (hombros a cadera ≈ 29 % de la altura): irse atrás = más de 0,15 troncos (unos 7 cm) lejos del objetivo arriba del swing;
// quedarse atrás = en el golpe la cadera no ha pasado ni 0,02 troncos (1 cm) hacia el objetivo.
// Agacharse solo cuenta arriba del todo: bajar la cabeza durante la bajada del palo es normal (un profesional baja unos 20 cm en el golpe).
const UP_CM = 5, DOWN_CM = -8, SWAY = 0.15, HANG = 0.02, TURN = 0.65, FACE_ON = 0.4, MIN_SWINGS = 5;
// Desde atrás (de lado): inclinación de la espalda al colocarte, en grados desde la vertical (referencia general con hierros: 35-45),
// y cuánto se acerca la cadera a la bola en el golpe. Ritmo: subida entre bajada (los buenos, cerca de 3) y cuánto cambia la subida entre swings.
// Todo PROVISIONAL: sin profesional grabado desde atrás y sin validar por un profesor.
const LEAN_MIN = 25, LEAN_MAX = 50, CLOSE_CM = 8, TEMPO_MIN = 2, TEMPO_VAR = 0.2, TEMPO_SWINGS = 6, START = 0.06;
// El palo, deducido del cuerpo (de frente). PROVISIONAL, sin swing con el fallo para calibrar:
// brazo de delante encogido si, en las imágenes de hasta 0,14 s después del golpe, el codo se dobla por debajo de 150° (Vicente: 161-175°);
// manos por detrás si, con un hierro, llegan al golpe por detrás de donde estaban al colocarse. Solo se mide a 45 imágenes por segundo o más,
// y por ahora es un dato, no un fallo (ver DATA_ONLY).
const WING = 150, FLIP = 0, FLIP_FPS = 45;
// Palo elegido (lo guarda el selector de palo en baffy.club): hierros, wedges e híbrido golpean bajando; driver y maderas, no.
// El resto del cuerpo desde atrás. PROVISIONAL, con margen sobre los swings de Vicente (7-dic) y sin validar por un profesor:
// brazos muy estirados si las manos quedan a más de 12 cm por delante de los hombros (16 con madera; Vicente 1-5);
// te enderezas al subir si pierdes 8° o más de inclinación (Vicente gana de 0 a 9); sin equilibrio si tras el final la cadera se mueve más de 10 cm (Vicente 2-6).
// En el golpe: 8° menos de inclinación y manos 10 cm más altas son las pistas de que te enderezas.
const REACH = 12, REACH_WOOD = 16, BEND = 8, BALANCE = 10, POST = 8, HANDS_UP = 10;
const clubGroup = (c) => (!c ? "" : /^(dr|w\d)$/.test(c) ? "madera" : "hierro");
const FAULTS = {
  tall: { title: "Inclínate desde la cadera", seen: "Te colocas muy de pie", tech: "upright posture at address", image: "La reverencia. Antes de empezar, hazle una pequeña reverencia a la bola.",
          ball: "Sin inclinación los brazos no tienen sitio y el palo pasa por encima de la bola.", drill: "Un palo pegado a la espalda: toca cabeza, espalda y trasero. Inclínate sin que se despegue y dobla un poco las rodillas.", fits: "suelo" },
  crouch: { title: "Empieza más alto", seen: "Te colocas muy agachado", tech: "excessive forward bend at address", image: "El taburete alto. Colócate como apoyado en un taburete de bar.",
            ball: "Te obliga a levantarte para llegar y el contacto cambia cada vez.", drill: "Un palo pegado a la espalda: toca cabeza, espalda y trasero. Inclínate sin que se despegue y dobla un poco las rodillas.", fits: null },
  up: { title: "Quédate abajo", seen: "Subes la cabeza", tech: "loss of posture", image: "El techo bajo. Hay un techo justo encima de tu gorra. Golpea sin tocarlo.",
        ball: "Tocas la bola por arriba y sale rasa.", drill: "Una silla detrás, rozándote. Haz el swing sin separarte de ella. 10 veces sin bola, luego 10 con bola.", fits: "suelo" },
  down: { title: "Mantente alto", seen: "Bajas la cabeza", tech: "dipping", image: "El hilo. Un hilo tira de tu gorra hacia arriba mientras subes el palo.",
          ball: "Das al suelo antes que a la bola.", drill: "De espaldas al sol, mira tu sombra: la cabeza no baja mientras subes el palo. 10 medios swings.", fits: null },
  sway: { title: "Gira, no te vayas", seen: "Te vas hacia atrás al subir", tech: "sway", image: "El barril. Giras dentro de un barril sin tocar las paredes.",
          ball: "Un golpe bueno y uno malo, sin saber por qué.", drill: "El cesto de bolas pegado por fuera del pie derecho. Sube sin que la rodilla lo toque.", fits: null },
  // Enderezarse al bajar se ve en cuatro sitios (espalda, cadera, cabeza y manos). Cuenta si la cadera se acerca mucho o si coinciden dos pistas.
  close: { title: "Deja sitio a las manos", seen: "Te enderezas antes de pegar", tech: "early extension", image: "La silla. Hay una silla detrás, tocándote el trasero hasta después del golpe.",
           ball: "Sin sitio para los brazos le das con la punta o por arriba, y a veces sale muy a la derecha.", drill: "De espaldas a una pared o una silla, con el trasero tocándola. Medios swings lentos sin despegarte hasta después del golpe.", fits: "derecha" },
  reach: { title: "Deja caer los brazos", seen: "Te colocas con los brazos muy estirados", tech: "reaching at address", image: "La plomada. Los brazos cuelgan de los hombros como un peso de una cuerda.",
           ball: "Lejos de la bola pierdes el equilibrio y le das con la punta.", drill: "Inclínate sin palo y deja caer los brazos. Donde queden las manos, coge el palo. Repítelo antes de cada una de las 10 bolas.", fits: null },
  bend: { title: "Gira sin levantarte", seen: "Te enderezas al subir el palo", tech: "loss of forward bend in backswing", image: "La mesa. Tu pecho gira por encima de una mesa inclinada, sin separarse.",
          ball: "Si cambias la inclinación al subir, tienes que recuperarla al bajar y el contacto cambia cada vez.", drill: "Brazos cruzados sobre el pecho. Gira hasta arriba y mira al suelo: el pecho sigue inclinado. 10 veces sin palo y 10 medios swings.", fits: null },
  hang: { title: "Acaba en el pie izquierdo", seen: "Te quedas atrás", tech: "hanging back", image: "La lata. Al bajar, aplasta una lata con el pie izquierdo.",
          ball: "Golpes al suelo y bolas flojas.", drill: "Pies juntos; al bajar, da un paso hacia el objetivo y golpea. Termina con el talón derecho arriba, tres segundos.", fits: "suelo" },
  // Giro de hombros, de frente y APROXIMADO: cuánto se estrechan los hombros en la imagen arriba del swing.
  // Corto si arriba siguen midiendo más del 65 % de su ancho al colocarte (referencia de un profesional: 48 %; Vicente: 73-80 %; profesional: 57 %).
  turn: { title: "Enseña la espalda", seen: "Giras poco los hombros", tech: "restricted shoulder turn", image: "La espalda al objetivo. Arriba, alguien que esté en el objetivo te ve la espalda.",
          ball: "Te falta distancia.", drill: "Palo cruzado sobre el pecho. Gira hasta que apunte a la bola. 10 veces.", fits: null },
  // El palo, deducido del cuerpo: van después del peso y el giro.
  wing: { title: "Estira los brazos después de la bola", seen: "Encoges el brazo de delante tras el golpe", tech: "chicken wing", image: "Siente que los dos brazos se estiran hacia el objetivo después de la bola.",
          ball: "Por eso pierdes metros y la bola se te abre.", drill: "Medios swings, de cadera a cadera. Después de la bola, para con los dos brazos estirados apuntando al objetivo, un segundo. 10 sin bola y 10 con bola.", fits: "derecha" },
  flip: { title: "Las manos primero", seen: "La cabeza del palo adelanta a tus manos", tech: "early release / flip", image: "Siente que la empuñadura llega a la bola antes que la cabeza del palo.",
          ball: "Por eso la bola sale floja o tocas tierra antes.", drill: "Medios swings con un hierro. En el golpe, las manos por delante de la bola y la empuñadura apuntando a tu cadera izquierda. Para ahí un segundo. 10 veces.", fits: "suelo" },
  balance: { title: "Termina quieto", seen: "Terminas sin equilibrio", tech: "unstable finish", image: "La foto. Te hacen una foto al terminar: aguanta hasta que salga.",
             ball: "Si no puedes aguantar el final, algo se ha ido durante el swing y el golpe cambia.", drill: "10 swings al 70 %. Al terminar, cuenta hasta tres sobre el pie izquierdo sin moverte.", fits: null },
  // El ritmo no es de un swing: se mira en la sesión entera (ver sessionStats) y va el último.
  tempo: { title: "Sube sin prisa", seen: "Subes con prisa", tech: "tempo", image: "Uno, dos, tres... ya. Cuentas tres al subir y «ya» al pegar.",
           ball: "Si cada swing lleva un ritmo distinto, el contacto también cambia: un golpe bueno y otro malo.", drill: "Cinco medios swings contando en voz alta «uno, dos, tres» al subir y «ya» al bajar. Después, cinco enteros con la misma cuenta.", fits: null },
};
// El giro de hombros es una estimación: se mide y se enseña, pero no se recomienda como fallo hasta que lo valide un profesor.
// Las manos en el golpe, también: en los vídeos de Vicente salen por detrás en los 7 swings (de 3 a 30 cm), y sin un swing grabado
// a 60 imágenes por segundo ni uno con el fallo hecho a propósito no se puede saber si es verdad o es el error de la medida.
const DATA_ONLY = new Set(["turn", "flip"]);
const REAL = Object.keys(FAULTS).filter((k) => !DATA_ONLY.has(k));
window.BaffyFaults = FAULTS; // para que el perfil nombre cada problema igual que el resumen
const fmt = (v) => (v > 0 ? `+${v}` : `${v}`) + " cm";

function saveSwing(topF, impF, apexF) {
  const cm = (dy) => Math.round((dy / addr.bodyH) * heightCm * 0.9); // nariz→tobillo ≈ 90 % de la altura
  const riseTop = cm(addr.headY - topF.head.y); // positivo = la cabeza sube
  const riseImp = cm(addr.headY - impF.head.y);
  const up = Math.max(riseTop, riseImp), down = Math.min(riseTop, riseImp);

  // Cadera a los lados, solo de frente. El objetivo queda al lado contrario de donde suben las manos.
  const ar = (video.videoWidth || 9) / (video.videoHeight || 16);
  const faceOn = addr.shW > FACE_ON;
  const dir = -Math.sign(topF.handsX - topF.hipX) || 1;
  if (faceOn && dir !== (hand === "right" ? 1 : -1) && !/espejo/.test(camInfo)) camInfo += " · la imagen llega en espejo";
  const toTarget = (f) => (((f.hipX - addr.hipX) * ar) / addr.torso) * dir; // en troncos; positivo = hacia el objetivo
  const hipCm = (v) => Math.round(v * 0.29 * heightCm);
  const swayV = faceOn ? toTarget(topF) : 0, hangV = faceOn ? toTarget(impF) : 1;
  const shWidth = (o) => Math.abs(o.shL.x - o.shR.x) * ar;
  const turnV = faceOn && topF.shL ? shWidth(topF) / shWidth(addr) : 0; // 1 = hombros igual de anchos que al empezar (sin giro)
  // Desde atrás: la bola queda del lado de las manos al colocarte.
  const ballDir = Math.sign(addr.handsX - addr.hipX) || 1;
  const closeV = faceOn ? 0 : hipCm((((impF.hipX - addr.hipX) * ar) / addr.torso) * ballDir); // cm que la cadera se acerca a la bola en el golpe
  const lean = faceOn ? 0 : Math.round((Math.atan2(Math.abs(addr.sh.x - addr.hip.x) * ar, addr.hip.y - addr.sh.y) * 180) / Math.PI);
  // Ritmo: de la última imagen quieto al punto más alto, y de ahí al golpe.
  // El arranque es la última imagen con las manos todavía en su sitio (a menos de una décima de tronco).
  // Arriba, las manos se quedan un momento casi quietas: para el ritmo se toma la mitad de ese rato.
  const ap = apexF || topF, held = frames.filter((f) => f.handsY !== null && f.ts <= impF.ts && f.handsY <= ap.handsY + 0.04 * f.torso);
  const apexTs = held.length ? (held[0].ts + held[held.length - 1].ts) / 2 : ap.ts, near = (h) => Math.hypot((h.x - addr.restX) * ar, h.y - addr.restY) < START * addr.torso;
  const startF = [...hist, ...frames.filter((f) => f.handsY !== null).map((f) => ({ ts: f.ts, x: f.handsX, y: f.handsY }))].filter((h) => h.ts < apexTs && near(h)).pop();
  const upMs = Math.round(apexTs - (startF ? startF.ts : addr.ts)), downMs = Math.round(impF.ts - apexTs);
  const holdMs = held.length ? Math.round(held[held.length - 1].ts - held[0].ts) : 0; // cuánto se quedan quietas las manos arriba (la pausa)
  // Brazo de delante justo después del golpe (el "ala de pollo"), solo de frente.
  // El brazo de delante es el del hombro que está del lado del objetivo al colocarte: así no importa si la imagen llega en espejo.
  const lead = (addr.shL.x - addr.shR.x) * dir > 0 ? 0 : 3; // 0: brazo izquierdo del modelo; 3: derecho
  const elbowAt = (f) => {
    const [s0, e0, w0] = f.arm.slice(lead, lead + 3);
    if (Math.min(s0.v, e0.v, w0.v) < 0.3) return null;
    const v1 = [(s0.x - e0.x) * ar, s0.y - e0.y], v2 = [(w0.x - e0.x) * ar, w0.y - e0.y];
    const c = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2) || 1);
    return { deg: Math.round((Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI), f, s0, e0, w0 };
  };
  const afterImp = frames.filter((f) => f.arm && f.ts > impF.ts && f.ts - impF.ts <= 140).map(elbowAt).filter(Boolean);
  const wingAt = afterImp.length ? [...afterImp].sort((a, b) => a.deg - b.deg)[Math.floor(afterImp.length / 2)] : null; // el del medio
  const wingV = faceOn && wingAt ? wingAt.deg : 0;
  // Manos en el golpe frente a donde estaban al colocarte, hacia el objetivo, solo de frente.
  // El golpe se afina con las imágenes de alrededor (donde las manos están más bajas), y la posición se interpola.
  const iI = frames.indexOf(impF), fa = frames[iI - 1], fb = frames[iI + 1];
  let impX = impF.handsX;
  if (fa && fb && fa.handsY !== null && fb.handsY !== null && impF.handsY !== null) {
    const den = fa.handsY - 2 * impF.handsY + fb.handsY, t = den ? Math.max(-1, Math.min(1, (fa.handsY - fb.handsY) / (2 * den))) : 0; // vértice de la parábola, en imágenes
    impX = t < 0 ? impF.handsX + (impF.handsX - fa.handsX) * t : impF.handsX + (fb.handsX - impF.handsX) * t;
  }
  const aheadV = faceOn && impX !== null ? (((impX - addr.restX) * ar) / addr.torso) * dir : 0; // en troncos; positivo = manos por delante
  // Desde atrás, además: cuánto te enderezas en el golpe, cuánto se acerca la cabeza a la bola arriba,
  // y por dónde bajan las manos frente a por donde subieron (por fuera = hacia la bola). Son datos, no fallos: sin validar por un profesor.
  const leanOf = (f) => (f.shL ? Math.round((Math.atan2(Math.abs((f.shL.x + f.shR.x) / 2 - f.hipX) * ar, f.hipY - (f.shL.y + f.shR.y) / 2) * 180) / Math.PI) : lean);
  const postV = faceOn ? 0 : lean - leanOf(impF); // grados que pierdes de inclinación; positivo = te enderezas
  const headInV = faceOn ? 0 : hipCm((((topF.head.x - addr.head.x) * ar) / addr.torso) * ballDir);
  let overV = null;
  if (!faceOn) {
    const path = [...hist.filter((h) => h.ts >= (startF ? startF.ts : addr.ts) - 100), ...frames.filter((f) => f.handsY !== null).map((f) => ({ ts: f.ts, x: f.handsX, y: f.handsY }))].sort((a, b) => a.ts - b.ts);
    const upP = path.filter((h) => h.ts <= apexTs), dnP = path.filter((h) => h.ts >= apexTs && h.ts <= impF.ts);
    const xAt = (l, y) => { for (let i = 0; i + 1 < l.length; i++) { const a = l[i], b = l[i + 1]; if ((a.y - y) * (b.y - y) <= 0 && a.y !== b.y) return a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y); } return null; };
    const d = [0.5, 0.7].map((k) => { const y = addr.restY + (addr.sh.y - addr.restY) * k, u = xAt(upP, y), w = xAt(dnP, y); return u === null || w === null ? null : (((w - u) * ar) / addr.torso) * ballDir; }).filter((v) => v !== null);
    if (d.length) overV = hipCm(d.reduce((a, b) => a + b, 0) / d.length);
  }
  const group = clubGroup(club);
  // El resto del cuerpo, desde atrás. Las que no se ven bien quedan en null.
  const inCm = (dy) => hipCm(dy / addr.torso), dg = (p, q, o) => { const a = [(p.x - q.x) * ar, p.y - q.y], b = [(o.x - q.x) * ar, o.y - q.y]; return (Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1]) / (Math.hypot(...a) * Math.hypot(...b) || 1)))) * 180) / Math.PI; };
  const legV = (l, o) => Math.min(l[o].v, l[o + 1].v, l[o + 2].v), lb = addr.legsBuf, legSide = median(lb.map((l) => legV(l, 0))) >= median(lb.map((l) => legV(l, 3))) ? 0 : 3; // la pierna que está más cerca de la cámara
  const kneeOf = (l) => (l && legV(l, legSide) >= 0.5 ? dg(l[legSide], l[legSide + 1], l[legSide + 2]) : null);
  const kA = lb.map(kneeOf).filter((v) => v !== null), kT = topF.legs ? kneeOf(topF.legs) : null;
  const S = (v) => (faceOn ? null : v);
  const reachV = S(hipCm((((addr.restX - addr.sh.x) * ar) / addr.torso) * ballDir)), bendV = S(leanOf(topF) - lean);
  const kneeV = S(kA.length ? Math.round(median(kA)) : null), kneeTopV = S(kT === null ? null : Math.round(kT));
  const topHV = S(inCm((topF.shL.y + topF.shR.y) / 2 - topF.handsY)), handsUpV = S(inCm(addr.restY - impF.handsY));
  // El final: las manos arriba al otro lado. Desde ahí, cuánto se mueve la cadera en 0,8 s y cuánto aguantas con las manos sobre los hombros.
  const aft = frames.filter((f) => f.ts > impF.ts + 120 && f.handsY !== null), finF = aft.filter((f) => f.ts < impF.ts + 900).sort((a, b) => a.handsY - b.handsY)[0] || null;
  let balV = null, finMs = null, balF = null;
  if (finF && finF.handsY < (finF.shL.y + finF.shR.y) / 2) {
    const w = aft.filter((f) => f.ts >= finF.ts && f.ts <= finF.ts + 800);
    if (w.length >= 5 && w[w.length - 1].ts - finF.ts >= 500) {
      const xs = w.map((f) => f.hipX).sort((a, b) => a - b), q = (k) => xs[Math.round((xs.length - 1) * k)]; // sin los extremos, por si un punto salta
      balV = S(hipCm(((q(0.95) - q(0.05)) * ar) / addr.torso)); balF = w.filter((f) => f.img).sort((a, b) => Math.abs(b.hipX - finF.hipX) - Math.abs(a.hipX - finF.hipX))[0] || null;
    }
    const down1 = aft.find((f) => f.ts > finF.ts && f.handsY > (f.shL.y + f.shR.y) / 2);
    finMs = S(Math.round((down1 ? down1.ts : aft[aft.length - 1].ts) - finF.ts)); if (!down1 && finMs < 1000 && finMs >= 0 && balV === null) finMs = null;
  }
  const flipSure = fpsAvg >= FLIP_FPS; // con menos imágenes por segundo el error es tan grande como lo que se mide
  const flags = { tall: !faceOn && lean < LEAN_MIN, crouch: !faceOn && lean > LEAN_MAX, up: up >= UP_CM, down: up < UP_CM && riseTop <= DOWN_CM, close: !faceOn && (closeV >= CLOSE_CM || [closeV >= 5, postV >= POST, riseImp >= UP_CM, handsUpV >= HANDS_UP].filter(Boolean).length >= 2),
                  reach: !faceOn && reachV > (group === "madera" ? REACH_WOOD : REACH), bend: !faceOn && bendV <= -BEND, balance: !faceOn && balV !== null && balV > BALANCE,
                  sway: faceOn && swayV <= -SWAY, hang: faceOn && hangV <= HANG, turn: faceOn && turnV > TURN,
                  wing: faceOn && !!wingV && wingV < WING, flip: faceOn && group === "hierro" && flipSure && aheadV < FLIP };
  const vals = { tall: lean, crouch: lean, up, down: riseTop, close: closeV, sway: hipCm(-swayV), hang: hipCm(hangV), turn: Math.round(turnV * 100), upMs, downMs,
                 holdMs, wing: wingV, flip: faceOn ? hipCm(aheadV) : 0, club, group, flipSure, post: postV, headIn: headInV, over: overV,
                 reach: reachV, bend: bendV, knee: kneeV, kneeTop: kneeTopV, topH: topHV, handsUp: handsUpV, bal: balV, finMs };

  // Una sola idea por swing: la que más se sale de su límite, no siempre la misma. Con lo mismo, manda el orden de FAULTS.
  const over1 = { tall: 1 + (LEAN_MIN - lean) / 10, crouch: 1 + (lean - LEAN_MAX) / 10, up: up / UP_CM, down: riseTop / DOWN_CM, sway: -swayV / SWAY, hang: 1 + (HANG - hangV) / SWAY,
                  close: Math.max(1, closeV / CLOSE_CM, postV / POST, riseImp / UP_CM, (handsUpV || 0) / HANDS_UP), reach: reachV / REACH, bend: -bendV / BEND, balance: (balV || 0) / BALANCE, wing: 1 + (WING - wingV) / 20 };
  const sev = Object.fromEntries(REAL.filter((k) => flags[k] && k in over1).map((k) => [k, over1[k]]));
  // Subir la cabeza y enderezarse son la misma causa: desde atrás se dice la causa.
  const kind = Object.keys(sev).filter((k) => !(k === "up" && flags.close)).sort((a, b) => sev[b] - sev[a])[0] || "ok";
  const F = FAULTS[kind];
  const title = F ? lr(F.title) + "." : "Bien hecho.";
  // Sin fallo, se enseña lo mejor de este swing: lo que menos se ha movido para lo que podría.
  const okList = (faceOn
    ? [["head", Math.max(Math.abs(riseTop) / 8, riseImp / 5), "Mantienes la altura y no te levantas antes del golpe.", "Cabeza quieta"],
       ["sway", Math.abs(swayV) / SWAY, "Giras sin irte hacia atrás.", "Cadera en su sitio"],
       wingV && ["wing", Math.max(0, 175 - wingV) / 25, "Después del golpe tus brazos siguen estirados hacia el objetivo.", "Brazos estirados"]]
    : [["head", Math.max(Math.abs(riseTop) / 8, riseImp / 5), "Mantienes la altura y no te levantas antes del golpe.", "Cabeza quieta"],
       ["post", Math.abs(postV) / POST, "Llegas al golpe con la espalda casi como al empezar.", "Espalda en su sitio"],
       ["bend", Math.abs(bendV) / BEND, "Subes el palo sin cambiar la inclinación.", "Sin levantarte al subir"],
       balV !== null && balF && ["balance", balV / BALANCE, "Terminas en equilibrio.", "Final en equilibrio"]]).filter(Boolean).sort((a, b) => a[1] - b[1]);
  const okPick = okList[0];
  const text = F ? lr(F.image) : okList.filter((o, i) => !i || (i === 1 && o[1] <= 0.5)).map((o) => o[2]).join(" ");
  const ball = F ? F.ball : "";
  const short = { up: `Subes ${fmt(up)}`, down: `Bajas ${fmt(riseTop)}`, sway: `Te vas atrás ${vals.sway} cm`, hang: "Te quedas atrás", turn: "Giro corto", ok: okPick[3],
                  reach: "Brazos muy estirados", bend: `Te enderezas ${-bendV}° al subir`, balance: `Sin equilibrio al final (${balV} cm)`,
                  tall: "Muy de pie al colocarte", crouch: "Muy agachado al colocarte", close: postV >= POST ? `Te enderezas ${postV}°` : closeV >= 5 ? `Te acercas ${closeV} cm a la bola` : "Te enderezas antes de pegar",
                  wing: `Brazo encogido tras el golpe (${wingV}°)`, flip: "El palo adelanta a tus manos" }[kind];
  const fps = Math.round(fpsAvg);
  const hint = (fps && fps < 14
    ? `Tu móvil está analizando unas ${fps} imágenes por segundo, así que la imagen del golpe puede ir un pelín adelantada o atrasada. `
    : "");

  // La línea y la marca de cada cosa: de la cabeza (horizontal) o de la cadera (vertical), arriba o en el golpe.
  const headM = (f, r) => ({ axis: "y", line: addr.head.y, off: 0.09 * addr.bodyH, end: { x: f.head.x, y: f.head.y }, cm: r, frame: f });
  const hipM = (f, v) => ({ axis: "x", line: addr.hip.x, off: 0, end: { x: f.hipX, y: f.hipY }, cm: v, frame: f });
  // La espalda: la inclinación con la que empezaste (discontinua) y la de ese momento (continua).
  const backM = (f, v) => ({ axis: "back", a: [{ x: f.hipX, y: f.hipY }, { x: (f.shL.x + f.shR.x) / 2, y: (f.shL.y + f.shR.y) / 2 }], b: [addr.hip, addr.sh], end: { x: f.hipX, y: f.hipY }, cm: v, frame: f });
  const headAtTop = riseTop > riseImp; // dónde se levanta más: arriba o en el golpe
  const M = {
    up: headAtTop ? headM(topF, riseTop) : headM(impF, riseImp), down: headM(topF, riseTop), // agacharse solo cuenta arriba del todo
    sway: hipM(topF, vals.sway), hang: hipM(impF, vals.hang), close: postV >= POST || closeV < 5 ? backM(impF, postV) : hipM(impF, closeV),
    reach: { axis: "x", line: addr.sh.x, off: 0, end: { x: addr.restX, y: addr.restY }, cm: reachV, frame: { img: addr.img, ts: addr.ts } },
    bend: backM(topF, bendV),
    tall: { axis: "lean", a: [addr.hip, addr.sh], end: { x: addr.head.x, y: addr.head.y }, cm: lean, frame: { img: addr.img, ts: addr.ts } },
    turn: { axis: "turn", a: [addr.shL, addr.shR], b: [topF.shL, topF.shR], end: { x: topF.head.x, y: topF.head.y }, cm: 0, frame: topF },
    flip: { axis: "x", line: addr.restX, off: 0, end: { x: impX ?? impF.handsX ?? addr.restX, y: impF.handsY ?? addr.restY }, cm: vals.flip, frame: impF },
  };
  if (wingAt) M.wing = { axis: "arm", a: [wingAt.s0, wingAt.e0, wingAt.w0], end: { x: wingAt.e0.x, y: wingAt.e0.y }, cm: wingAt.deg, frame: wingAt.f };
  M.crouch = M.tall;
  if (balF) M.balance = { axis: "x", line: finF.hipX, off: 0, end: { x: balF.hipX, y: balF.hipY }, cm: balV, frame: balF, late: true };
  M.ok = { head: () => headM(topF, riseTop), post: () => backM(impF, postV), bend: () => M.bend, balance: () => M.balance, sway: () => M.sway, wing: () => M.wing }[okPick[0]]();
  const LABEL = { up: (m) => `Aquí has subido ${m.cm} cm`, down: (m) => `Aquí has bajado ${-m.cm} cm`, sway: (m) => `Aquí te has ido ${m.cm} cm atrás`,
                  hang: () => "Aquí tu cadera sigue donde empezó", close: (m) => (m.axis === "x" ? `Aquí te has acercado ${m.cm} cm a la bola` : m.cm > 0 ? `Aquí te has enderezado ${m.cm}°` : "Aquí te has levantado"),
                  reach: () => "Al colocarte, tus manos quedan lejos de ti", bend: (m) => `Aquí te has enderezado ${-m.cm}°`, balance: (m) => `Al terminar te mueves ${m.cm} cm`,
                  tall: () => "Al colocarte, tu espalda está casi recta", crouch: () => "Al colocarte, estás muy echado hacia delante", turn: () => "Aquí tus hombros han girado poco", ok: () => ({ head: "Arriba, tu cabeza sigue a su altura", post: "En el golpe, tu espalda sigue casi como al empezar", bend: "Arriba, tu espalda sigue inclinada", balance: "Terminas quieto", sway: "Arriba, tu cadera sigue en su sitio", wing: "Tus brazos siguen estirados" }[okPick[0]]),
                  wing: () => "Aquí tu brazo de delante se encoge", flip: () => "Aquí tus manos van por detrás de donde empezaron" };
  const still = (m) => {
    if (!m.frame.img) return "";
    const c = document.createElement("canvas"); c.width = m.frame.img.width; c.height = m.frame.img.height;
    const x = c.getContext("2d"); x.drawImage(m.frame.img, 0, 0); paint(x, c.width, c.height, m, 1, true);
    return c.toDataURL("image/jpeg", 0.85);
  };
  const stills = {}; REAL.forEach((k) => { if (flags[k] && M[k]) stills[k] = still(M[k]); });
  // Para el antes y el después del perfil: la misma imagen, con su línea, cuando un problema que se está trabajando sale bien.
  const after = {}; (window.BaffyProfile?.watching?.(faceOn ? "front" : "side") || []).forEach((k) => { if (!flags[k] && M[k] && M[k].frame.img && (k !== "flip" || (group === "hierro" && flipSure))) after[k] = still(M[k]); });

  // Vídeo corto para enseñarlo "como un profesor": el swing entero, de la colocación al final. Cada fallo lleva su marca y el instante en que
  // se para el vídeo (t), así la misma repetición sirve para enseñar cualquiera de ellos.
  const m = M[kind], target = m.frame;
  const markOf = (k) => { const m = M[k]; return { axis: m.axis, line: m.line, off: m.off, end: m.end, cm: m.cm, a: m.a, b: m.b, late: m.late, t: m.frame.ts, label: LABEL[k](m), gap: k !== "ok" }; };
  const marks = {}; [kind, ...Object.keys(sev)].forEach((k) => { if (M[k]) marks[k] = markOf(k); });
  let seq = [...pre, ...frames].filter((f) => f.img && f.ts > addr.imgTs);
  if (seq.length > 44) { const k = seq.length / 44, must = Object.values(marks).map((x) => x.t); const pick = new Set(Array.from({ length: 44 }, (_, i) => Math.min(seq.length - 1, Math.round((i + 1) * k) - 1))); seq = seq.filter((f, i) => pick.has(i) || must.includes(f.ts)); }
  const clip = addr.img ? {
    addrSrc: addr.img.toDataURL("image/jpeg", 0.85),
    frames: seq.map((f) => ({ src: f.img.toDataURL("image/jpeg", 0.82), ts: f.ts })), ...marks[kind],
  } : null;
  watchHd(frames);
  // La misma repetición en vídeo nítido, con todas las imágenes. Tarda un instante; mientras, clip.hdWait.
  if (clip) {
    const times = [...pre, ...frames].filter((f) => f.ts > addr.imgTs).map((f) => f.ts);
    const wait = hdTake(times).catch(() => null).then((hd) => { if (hd) clip.hd = hd; delete clip.hdWait; hdTrim(swings); });
    Object.defineProperty(clip, "hdWait", { value: wait, configurable: true, enumerable: false }); // una promesa no se puede guardar con la sesión
  }

  // Tu mejor swing: se guarda parado arriba y en el golpe, con cada línea, para ponerlo al lado de los siguientes.
  swingCount++;
  const id = `${sessionId}-${swingCount}`, view = faceOn ? "front" : "side", vsKey = `${m.axis === "turn" ? "y" : m.axis}-${target === topF ? "top" : target === impF ? "imp" : "fin"}`;
  const score = dev({ riseTop, riseImp }) + 100 * REAL.filter((k) => flags[k]).length;
  const best = loadBest(), old = best[view];
  // Las cuatro imágenes de referencia de este swing (arriba y golpe, cabeza y cadera): por si lo marcas como bueno
  // y sirve de comparación para los siguientes de hoy.
  const ref = { "y-top": still(headM(topF, riseTop)), "y-imp": still(headM(impF, riseImp)), ...(faceOn ? { "x-top": still(hipM(topF, vals.sway)), "x-imp": still(hipM(impF, vals.hang)) } : { "back-top": still(backM(topF, bendV)), "back-imp": still(backM(impF, postV)) }) };
  const mine = stills[kind] || still(m);
  const vs = old && old.id !== id && old.stills[vsKey] ? { src: old.stills[vsKey], mine } : null;
  let isBest = false;
  if (!old || score < old.score) {
    isBest = !!old;
    best[view] = { id, score, date: Date.now(), stills: ref };
    try { localStorage.setItem("baffy.best2", JSON.stringify(best)); } catch {}
  }

  // En el ejercicio de la pausa hace falta la imagen de arriba del todo, con las manos y los antebrazos, para buscar el palo.
  const exTop = drill && drill.ex === "pausa" && ap.img ? { img: ap.img, hands: { x: ap.handsX, y: ap.handsY }, torso: ap.torso, arm: ap.arm } : null;
  // Las cuatro imágenes del repaso, con las líneas del cuerpo.
  const y0 = Math.max(0, Math.min(addr.head.y, topF.handsY ?? 1) - 0.1), span = Math.min(1, addr.head.y + addr.bodyH + 0.05) - y0;
  const body = (f, hands, bad) => drawBody(f.img, { hip: f.hip || { x: f.hipX, y: f.hipY }, sh: { x: (f.shL.x + f.shR.x) / 2, y: (f.shL.y + f.shR.y) / 2 }, shL: faceOn ? f.shL : null, shR: f.shR, leg: !faceOn && f.legs && legV(f.legs, legSide) >= 0.5 ? f.legs.slice(legSide, legSide + 3) : null, hands, bad, y0, span });
  const pic = (f) => (!f || f.img ? f : frames.filter((g) => g.img).sort((a, b) => Math.abs(a.ts - f.ts) - Math.abs(b.ts - f.ts))[0]), at = (f) => f && f.handsY !== null && { x: f.handsX, y: f.handsY };
  const tP = pic(topF), iP = pic(impF), eP = pic(finF || (wingAt && wingAt.f));
  const pics = { addr: body(addr, { x: addr.restX, y: addr.restY }, flags.tall || flags.crouch), top: tP && body(tP, at(tP), flags.bend), imp: iP && body(iP, at(iP), flags.close && postV >= POST), fin: eP && body(eP, null, false) };
  const sw = {
    marks, sev, pics,
    n: swingCount, id, t: Date.now(), block: drill ? drill.k : null, kind, title, text, ball, short, hint, riseTop, riseImp, clip, flags, vals, stills, after, faceOn, vs, isBest, score, exTop,
    club, good: false, shot: null, dist: 0, ref, vsKey, mine,
    imgs: [mark(addr.img, addr.head, addr.head), mark(topF.img, addr.head, topF.head), mark(impF.img, addr.head, impF.head)],
  };
  swings.push(sw); updateCount(); headTone(0); voz.hush(false);
  inSwing = false; addr = null; addrBuf = []; frames = []; pre = []; top = null; low = null;

  // Diez segundos para marcarlo como bueno (con la mano o diciendo «buena»).
  if (drill) { drillSwing(sw); if (swings.includes(sw)) { keepSwings(); openMark(sw); hearShot(sw); } return; }
  keepSwings(); openMark(sw);
  if (mode === "uno") { tone(784, 160); showDetail(sw); }
  else { tone(988, 110); setTimeout(() => tone(1319, 140), 120); setCam("ok", "check", "Listo.<br>Haz tu swing", sw.n <= 2 && !goodCount() ? `Swing ${sw.n} guardado. Si ha sido buena, levanta una mano.` : `Swing ${sw.n} guardado` + ((vsMolde(sw) || [0]).length ? "" : " · como tus buenos")); }
  hearShot(sw);
}
// Las medidas de cada swing, con su palo y lo dicho por voz, se guardan en cuanto pasa y al cambiar algo: si se cierra la app sin ver
// el resumen no se pierden. "medidas" es vals entero: una medida nueva que se añada ahí se guarda sola, sin tocar nada más.
function keepSwings(up = false) {
  if (!swings.length) return;
  window.BaffyProfile?.keepSwings?.(sessionId, {
    v: 1, camara: camMode, mano: hand, altura_cm: +localStorage.getItem("baffy.height") || null, img_s: Math.round(fpsAvg) || null,
    swings: swings.map((s) => ({ n: s.n, t: s.t, vista: s.faceOn ? "frente" : "atras", palo: s.club || null, bola: s.shot || null, metros: s.dist || null, buena: !!s.good, bloque: s.block || null,
      fallos: Object.keys(s.flags).filter((k) => s.flags[k]), cabeza_arriba_cm: s.riseTop, cabeza_golpe_cm: s.riseImp, medidas: s.vals })),
  }, up);
}
function loadBest() { try { return JSON.parse(localStorage.getItem("baffy.best2") || "{}"); } catch { return {}; } }

// Pinta la línea de referencia (a = cuánto de ella, de 0 a 1) y, si gap, la marca del hueco con su medida.
// axis "y": línea horizontal sobre la cabeza. axis "x": línea vertical en la cadera. La imagen está espejada.
function paint(x, W, H, m, a, gap) {
  const S = Math.min(W, H * 0.5625), u = S / 300; // en vídeo apaisado, las marcas se miden como si fuera vertical
  x.save(); x.globalAlpha = Math.min(1, a * 1.5); x.strokeStyle = "#F6F3EC"; x.lineWidth = 2.5 * u; x.setLineDash([7 * u, 6 * u]);
  const pill = (t, cx, cy) => {
    x.font = `600 ${Math.round(S * 0.055)}px -apple-system, system-ui, sans-serif`;
    const tw = ((x.measureText(t) || {}).width || 40) + 16 * u, th = S * 0.085;
    const px = Math.min(W - tw - 4, Math.max(4, cx - tw / 2)), py = Math.min(H - th - 4, Math.max(4, cy - th / 2));
    x.fillStyle = "#F6F3EC"; x.beginPath(); x.roundRect ? x.roundRect(px, py, tw, th, th / 2) : x.rect(px, py, tw, th); x.fill();
    x.fillStyle = "#1C1F1A"; x.textBaseline = "middle"; x.fillText(t, px + 8 * u, py + th / 2 + 1);
  };
  if (m.axis === "back") {
    // Espalda: la inclinación del principio (discontinua) y, en la marca, la de ese momento (continua), desde la misma cadera.
    const P = (p) => [mx(p.x) * W, p.y * H], [h, s] = m.a.map(P), [h0, s0] = m.b.map(P), o = gap === undefined ? h0 : h;
    x.lineWidth = 3 * u; x.beginPath(); x.moveTo(o[0], o[1]); x.lineTo(o[0] + (s0[0] - h0[0]) * 1.15 * a, o[1] + (s0[1] - h0[1]) * 1.15 * a); x.stroke();
    if (gap !== undefined) { x.setLineDash([]); x.lineWidth = 4 * u; x.beginPath(); x.moveTo(h[0], h[1]); x.lineTo(s[0], s[1]); x.stroke(); if (gap && Math.abs(m.cm) >= 3) pill(Math.abs(m.cm) + "°", s[0] + (s[0] > h[0] ? 1 : -1) * S * 0.1, s[1] - S * 0.1); }
  } else if (m.axis === "lean") {
    // Postura: una línea recta hacia arriba desde la cadera (discontinua) y la línea de tu espalda (continua), con sus grados.
    const [h, s] = m.a.map((p) => [mx(p.x) * W, p.y * H]);
    x.beginPath(); x.moveTo(h[0], h[1]); x.lineTo(h[0], h[1] + (s[1] - h[1]) * a); x.stroke();
    if (gap) { x.setLineDash([]); x.lineWidth = 4 * u; x.beginPath(); x.moveTo(h[0], h[1]); x.lineTo(s[0], s[1]); x.stroke(); pill(m.cm + "°", (h[0] + s[0]) / 2 + (s[0] > h[0] ? -1 : 1) * S * 0.16, s[1] - S * 0.06); }
  } else if (m.axis === "arm") {
    // Brazo de delante: línea recta del hombro a la muñeca (discontinua, el brazo estirado) y el brazo de verdad por el codo (continua), con sus grados.
    const [s0, e0, w0] = m.a.map((p) => [mx(p.x) * W, p.y * H]);
    x.beginPath(); x.moveTo(s0[0], s0[1]); x.lineTo(s0[0] + (w0[0] - s0[0]) * a, s0[1] + (w0[1] - s0[1]) * a); x.stroke();
    if (gap) { x.setLineDash([]); x.lineWidth = 4 * u; x.beginPath(); x.moveTo(s0[0], s0[1]); x.lineTo(e0[0], e0[1]); x.lineTo(w0[0], w0[1]); x.stroke(); pill(m.cm + "°", e0[0] + (e0[0] > W / 2 ? 1 : -1) * S * 0.14, e0[1]); }
  } else if (m.axis === "shaft") {
    // El palo: la línea de referencia (discontinua, horizontal desde las manos) y el palo visto o marcado (continua), con sus grados.
    const h = [m.a[0].x * W, m.a[0].y * H], c = [m.a[1].x * W, m.a[1].y * H], L = Math.hypot(c[0] - h[0], c[1] - h[1]), sg = c[0] >= h[0] ? 1 : -1;
    x.beginPath(); x.moveTo(h[0], h[1]); x.lineTo(h[0] + sg * L * a, h[1]); x.stroke();
    if (gap) { x.setLineDash([]); x.lineWidth = 4 * u; x.strokeStyle = "#E8C547"; x.beginPath(); x.moveTo(h[0], h[1]); x.lineTo(c[0], c[1]); x.stroke(); pill(m.cm + "°", (h[0] + c[0]) / 2, Math.min(h[1], c[1]) - S * 0.07); }
  } else if (m.axis === "turn") {
    // Línea de hombros al empezar (discontinua) y, arriba del swing, la de ahora (continua): si casi miden lo mismo, has girado poco.
    const P = (p) => [mx(p.x) * W, p.y * H], [a0, a1] = m.a.map(P), [b0, b1] = m.b.map(P);
    x.beginPath(); x.moveTo(a0[0], a0[1]); x.lineTo(a0[0] + (a1[0] - a0[0]) * a, a0[1] + (a1[1] - a0[1]) * a); x.stroke();
    if (gap) { x.setLineDash([]); x.lineWidth = 4 * u; x.beginPath(); x.moveTo(b0[0], b0[1]); x.lineTo(b1[0], b1[1]); x.stroke(); }
  } else if (m.axis === "y") {
    const y0 = (m.line - m.off) * H, y1 = (m.end.y - m.off) * H, hx = mx(m.end.x) * W;
    x.beginPath(); x.moveTo(0, y0); x.lineTo(W * a, y0); x.stroke();
    if (gap) {
      const left = hx < W / 2, bx = Math.min(W - 16 * u, Math.max(16 * u, hx + (left ? 1 : -1) * S * 0.2)); // la marca, al lado libre de la cabeza
      x.setLineDash([]); x.lineWidth = 3 * u;
      x.beginPath(); x.moveTo(hx - S * 0.16, y1); x.lineTo(hx + S * 0.16, y1); x.stroke();
      x.beginPath(); x.moveTo(bx, y0); x.lineTo(bx, y1); x.moveTo(bx - 6 * u, y0); x.lineTo(bx + 6 * u, y0); x.moveTo(bx - 6 * u, y1); x.lineTo(bx + 6 * u, y1); x.stroke();
      const t = (m.cm > 0 ? "+" : m.cm < 0 ? "−" : "") + Math.abs(m.cm) + " cm";
      pill(t, bx + (left ? 1 : -1) * S * 0.16, (y0 + y1) / 2);
    }
  } else {
    const x0 = mx(m.line) * W, x1 = mx(m.end.x) * W, hy = m.end.y * H, t0 = H * 0.18, t1 = H * 0.96;
    x.beginPath(); x.moveTo(x0, t0); x.lineTo(x0, t0 + (t1 - t0) * a); x.stroke();
    if (gap) {
      const by = hy - H * 0.13;
      x.setLineDash([]); x.lineWidth = 3 * u;
      x.beginPath(); x.moveTo(x1, hy - H * 0.09); x.lineTo(x1, hy + H * 0.09); x.stroke();
      if (Math.abs(x1 - x0) > 5 * u) {
        x.beginPath(); x.moveTo(x0, by); x.lineTo(x1, by); x.moveTo(x0, by - 6 * u); x.lineTo(x0, by + 6 * u); x.moveTo(x1, by - 6 * u); x.lineTo(x1, by + 6 * u); x.stroke();
        pill(Math.abs(m.cm) + " cm", (x0 + x1) / 2, by - H * 0.045);
      }
    }
  }
  x.restore();
}

// El botón de marcar como bueno, en el resultado de cada swing (por si no levantaste la mano a tiempo).
let shownSw = null;
function paintGood(sw) {
  const b = $("b-good"); b.setAttribute("aria-pressed", String(!!sw.good));
  b.querySelector("span").textContent = sw.good ? "Marcado como bueno" : "Marcar como bueno";
  $("r-over").textContent = `Swing ${sw.n}` + (sw.club ? ` · ${clubName(sw.club)}` : "") + (sw.good ? " · bueno" : "");
}
$("b-good").onclick = () => { if (shownSw) markGood(shownSw, !shownSw.good, true); };
function paintMolde(sw) {
  $("r-review").innerHTML = reviewHtml(sw);
  document.querySelectorAll("#r-review .rv-pic").forEach((b) => (b.onclick = () => b.parentElement.classList.toggle("big")));
  const d = vsMolde(sw), n = moldeRows(sw.faceOn, sw.id).length;
  $("r-molde").innerHTML = !d ? "" : `<p class="molde-h">Frente a tus buenos · ${n} guardados</p>` + (d.length ? d.map((x) => `<p class="molde-d">${x.t}</p>`).join("") : `<p class="good">${LIKE}</p>`);
}
function showDetail(sw) {
  shownSw = sw;
  $("r-over").textContent = `Swing ${sw.n}`;
  $("r-title").textContent = sw.title;
  $("r-text").textContent = sw.text;
  $("r-ball").textContent = sw.ball || "";
  const FD = FAULTS[sw.kind]; $("r-howto").hidden = !FD; $("r-howto").open = false; $("r-drill").textContent = FD ? lr(FD.drill) : "";
  $("r-hint").textContent = sw.hint; $("r-hint").hidden = !sw.hint;
  // Al lado, tu bueno de hoy (el último que marcaste); si no hay, tu mejor swing guardado.
  const today = [...swings].reverse().find((s) => s.good && s !== sw && s.faceOn === sw.faceOn && s.ref && s.ref[sw.vsKey]);
  $("r-vs").innerHTML = today
    ? `<figure><figcaption>Este swing</figcaption><img alt="" src="${sw.mine}"></figure><figure><figcaption>Tu bueno de hoy · swing ${today.n}</figcaption><img alt="" src="${today.ref[sw.vsKey]}"></figure>`
    : sw.vs && sw.vs.mine
    ? `<figure><figcaption>Este swing</figcaption><img alt="" src="${sw.vs.mine}"></figure><figure><figcaption>Tu mejor swing</figcaption><img alt="" src="${sw.vs.src}"></figure>`
    : sw.isBest ? `<p class="vs-best">Este es tu mejor swing hasta ahora. Lo guardo para compararlo con los siguientes.</p>` : "";
  paintMolde(sw); paintGood(sw);
  $("b-replay").onclick = () => playClip(sw);
  show("s-result");
  $("s-result").scrollTop = 0;
  playClip(sw);
}

// Enseña el swing en cuatro tiempos, con una sola línea:
// 1. parado en la colocación, aparece la línea sobre la cabeza; 2. el vídeo avanza despacio con la línea quieta;
// 3. se para y una marca señala el hueco con su medida; 4. aparece la frase y el ejercicio.
// o: dónde pintar. Por defecto, la pantalla del resultado de un swing; el resumen usa su propio hueco.
async function playClip(sw, o = { scr: $("s-result"), canvas: $("r-canvas"), cap: $("r-cap"), again: $("b-replay"), reveal: true }) {
  const my = ++replayToken, scr = o.scr, c = o.canvas, x = c.getContext("2d"), cl = sw.clip;
  const cap = (t) => (o.cap.textContent = t);
  const done = () => { if (o.reveal) scr.classList.add("reveal"); o.again.hidden = false; };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const alive = () => my === replayToken;
  if (o.reveal) scr.classList.remove("reveal");
  o.again.hidden = true; cap("");
  if (!cl) { if (o.reveal) scr.classList.add("reveal"); return; }
  if (cl.hdWait) await cl.hdWait;
  if (!alive()) return;
  const load = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  // Con vídeo nítido se lee imagen a imagen; si no lo hay o falla, las imágenes de siempre.
  const loadSmall = () => Promise.all([cl.addrSrc, ...cl.frames.map((f) => f.src)].map(load));
  const hold = document.createElement("canvas"); // la última imagen, para volver a pintar encima
  const keep = (f) => { hold.width = f.displayWidth; hold.height = f.displayHeight; hold.getContext("2d").drawImage(f, 0, 0); f.close(); return hold; };
  let rd = null, first = null, imgs = [];
  if (cl.hd && typeof VideoDecoder !== "undefined") {
    try { rd = hdReader(cl.hd); const f = await rd.next(); if (f) first = keep(f); } catch {}
    if (!first && rd) { rd.close(); rd = null; }
  }
  if (!first) [first, ...imgs] = await loadSmall();
  if (!alive() || !first) { rd?.close(); if (alive() && o.reveal) scr.classList.add("reveal"); return; }
  const W = (c.width = first.width), H = (c.height = first.height);
  const bg = c.parentElement.querySelector(".replay-bg"); if (bg && bg.src !== cl.addrSrc) bg.src = cl.addrSrc; // el mismo fondo, desenfocado, en vez de franjas negras
  // El vídeo llena el hueco: si es apaisado se recorta a los lados, centrado en ti; si es vertical se ve entero.
  const box = c.parentElement.getBoundingClientRect(), wide = W > H;
  const sc = wide ? Math.max(box.width / W, box.height / H) : Math.min(box.width / W, box.height / H);
  const dw = W * sc, dh = H * sc, cx = mx(cl.axis === "x" ? cl.line : cl.end.x);
  c.style.width = dw + "px"; c.style.height = dh + "px"; c.style.top = (box.height - dh) / 2 + "px";
  c.style.left = (dw > box.width ? Math.min(0, Math.max(box.width - dw, box.width / 2 - cx * dw)) : (box.width - dw) / 2) + "px";
  const draw = (img, a, gap) => { if (img) x.drawImage(img, 0, 0, W, H); if (a > 0) paint(x, W, H, cl, a, gap); };
  try {
    // 1. Colocación: aparece la línea.
    draw(first, 0); await wait(350); if (!alive()) return;
    cap("Aquí empiezas");
    for (let i = 1; i <= 12; i++) { draw(first, cl.late ? 0 : i / 12); await wait(40); if (!alive()) return; }
    await wait(1100); if (!alive()) return;
    // 2. El vídeo avanza despacio; la línea no se mueve.
    cap("");
    let times = rd ? cl.hd.show.map((t) => t / 1000) : cl.frames.map((f) => f.ts);
    // El instante de la marca: ahí se para. Las repeticiones guardadas antes no lo llevan, y acaban justo en la marca.
    const markAt = () => { if (cl.t === undefined) return times.length - 1; let k = -1; times.forEach((t, i) => { if (t <= cl.t + 0.5) k = i; }); return k; };
    let at = markAt(), last = first, marked = null, due = performance.now();
    const before = at > 0 ? times[at] - times[0] : 0, slow = before > 0 ? Math.min(5000, Math.max(2500, before * 2.5)) / before : 2.5;
    // 3. Se para: la marca señala el hueco.
    const stop = async () => {
      await wait(350); if (!alive()) return;
      marked = document.createElement("canvas"); marked.width = W; marked.height = H; marked.getContext("2d").drawImage(last, 0, 0, W, H);
      draw(last, 1, !!cl.gap); cap(cl.label);
      await wait(1700); due = performance.now();
      if (alive() && o.reveal) scr.classList.add("reveal"); // la frase sale ya; el vídeo sigue hasta el final
    };
    if (at < 0) { await stop(); if (!alive()) return; cap(""); }
    for (let i = 0; i < times.length; i++) {
      if (rd) {
        const f = await rd.next();
        if (!alive()) { f?.close(); return; }
        if (f) last = keep(f);
        else { // el vídeo nítido se ha cortado: se sigue con las imágenes de siempre
          const now = times[i]; rd.close(); rd = null; imgs = (await loadSmall()).slice(1); if (!alive()) return;
          times = cl.frames.map((f) => f.ts); if (!times.length) break;
          i = Math.max(0, times.findIndex((t) => t >= now)); at = marked ? -1 : Math.max(i, markAt()); last = imgs[i] || last;
        }
      } else last = imgs[i] || last;
      draw(last, !marked && !cl.late ? 1 : 0);
      if (i === at && !marked) { await stop(); if (!alive()) return; if (i + 1 < times.length) cap(""); }
      due = Math.max(due, performance.now() - 60) + (i + 1 < times.length ? Math.max(rd ? 0 : 30, (times[i + 1] - times[i]) * (marked ? 1.6 : slow)) : 0);
      await wait(Math.max(0, due - performance.now()));
      if (!alive()) return;
    }
    // Al terminar vuelve a la imagen de la marca, que es la que hay que mirar.
    if (marked && at !== times.length - 1) { await wait(700); if (!alive()) return; draw(marked, 1, !!cl.gap); cap(cl.label); }
  } finally { rd?.close(); }
  // 4. La frase, y al lado tu mejor swing parado en el mismo momento.
  done();
}

// ---------- resumen de la sesión ----------
// Una idea arriba → lista de lo visto (hasta tres, la recomendada primero) → ejercicio de lo elegido.
const dev = (s) => Math.max(Math.abs(s.riseTop), s.riseImp, 0); // lo que cuenta: moverse al subir el palo o levantarse en el golpe
const isFault = Object.fromEntries(Object.keys(FAULTS).map((k) => [k, (s) => !!(s.flags && s.flags[k])]));
// Se repite: tres veces o más y al menos uno de cada cuatro. Casi no sale: como mucho uno de cada diez. (Las mismas cifras en profile.js.)
const repeats = (count, n) => count >= 3 && count >= n / 4, rare = (count, n) => count <= n / 10;
let lastNote = "", chosen = null;

// Hacia dónde fue cada bola: solo lo que el jugador dice por voz tras el swing (Vicente, 23-dic: en una sesión las bolas son
// distintas, así que preguntar por la mayoría no sirve). Cada bola se compara con lo que pasó en ese mismo swing.
const BALL_TEXT = { recta: "bola recta", derecha: "bola a la derecha", izquierda: "bola a la izquierda", suelo: "bola por el suelo", cielo: "bola al cielo" };
function ballCounts(list = swings) {
  const c = {}; list.forEach((s) => { if (s.shot) c[s.shot] = (c[s.shot] || 0) + 1; });
  return c;
}
// Un fallo encaja con la bola si sale en al menos dos de esas bolas y en la mitad o más de ellas.
function ballFit(k) {
  const to = FAULTS[k].fits, balls = to ? swings.filter((s) => s.shot === to) : [], hit = balls.filter((s) => s.flags[k]).length;
  return hit >= 2 && hit >= balls.length / 2 ? { to, hit, of: balls.length } : null;
}
const FIT_END = { suelo: "que salieron por el suelo", derecha: "que salieron a la derecha" };
function renderBalls(st) {
  const c = ballCounts(), keys = Object.keys(c).sort((a, b) => c[b] - c[a]), said = keys.reduce((t, k) => t + c[k], 0);
  const fits = st.seen.filter((f) => f.k !== "tempo").map((f) => ({ k: f.k, x: ballFit(f.k) })).filter((f) => f.x);
  $("sum-balls").innerHTML = !said ? "" : `<p class="sum-section">Tus bolas</p><div class="ball-chips">${keys.map((k) => `<span><b>${c[k]}</b> <i>${BALL_SAY[k]}</i></span>`).join("")}</div>` +
    fits.map(({ k, x }) => `<p class="sum-note line">${FAULTS[k].seen} en ${x.hit} de las ${x.of} ${FIT_END[x.to]}.</p>`).join("") +
    `<p class="sum-note">Me has dicho hacia dónde fue la bola en ${said} de ${swings.length}.</p>`;
}

// ---------- tus swings buenos ----------
// Tu mejor swing: el marcado como bueno con menos fallos; sin marcas, el que menos se mueve.
const faultsOf = (s) => REAL.filter((k) => s.flags[k]).length;
function bestSwing(list = swings) {
  const goods = list.filter((s) => s.good), pool = goods.length ? goods : list;
  return [...pool].sort((a, b) => faultsOf(a) - faultsOf(b) || dev(a) - dev(b))[0] || null;
}
// Lo que tienen en común tus buenos: solo lo que sale bien en todos ellos, con las frases de "Lo que haces bien".
function goodCommon(g) {
  const all = (f) => g.every(f), front = g.filter((s) => s.faceOn).length > g.length / 2, out = [];
  const sameView = g.filter((s) => s.faceOn === front);
  if (all((s) => !s.flags.up && !s.flags.down)) out.push("Mantienes la altura y no te levantas antes del golpe.");
  if (front && sameView.every((s) => !s.flags.sway)) out.push("Giras sin irte hacia atrás.");
  if (front && sameView.every((s) => !s.flags.hang)) out.push(lr("Pasas el peso al pie izquierdo."));
  if (!front && sameView.every((s) => !s.flags.tall && !s.flags.crouch)) out.push(`Te colocas bien, con la espalda a ${Math.round(median(sameView.map((s) => s.vals.tall)))}°.`);
  if (!front && sameView.every((s) => !s.flags.close)) out.push("Dejas sitio a las manos en el golpe.");
  const t = g.filter((s) => s.vals.upMs > 0 && s.vals.downMs > 0);
  if (t.length) out.push(`Subes en ${secs(median(t.map((s) => s.vals.upMs)))} s y bajas en ${secs(median(t.map((s) => s.vals.downMs)))} s.`);
  return out;
}
// Lo que cambia en los demás: el fallo que más separa (con al menos tres de cada) o, si no, la subida del palo.
function goodDiff(g, rest) {
  if (g.length < 3 || rest.length < 3) return "";
  const rate = (l, k) => l.filter((s) => s.flags[k]).length / l.length;
  const k = REAL.map((k) => ({ k, d: rate(rest, k) - rate(g, k) })).sort((a, b) => b.d - a.d)[0];
  if (k && k.d >= 0.4) return `En los demás, ${FAULTS[k.k].seen.toLowerCase()} en ${rest.filter((s) => s.flags[k.k]).length} de ${rest.length}.`;
  const up = (l) => median(l.filter((s) => s.vals.upMs > 0).map((s) => s.vals.upMs)), a = up(g), b = up(rest);
  if (a && b && Math.abs(a - b) / Math.max(a, b) >= 0.15) return `En tus buenos subes el palo en ${secs(a)} s. En los demás, en ${secs(b)} s.`;
  return "";
}
// Los palos usados hoy, con sus swings y sus buenos.
function clubsToday() {
  const m = new Map();
  swings.forEach((s) => { const k = s.club || ""; if (!m.has(k)) m.set(k, []); m.get(k).push(s); });
  return [...m.entries()].map(([k, l]) => ({ club: k, list: l, good: l.filter((s) => s.good) }));
}
// Cuántos swings de hoy se parecen a tus buenos guardados (sin contar los propios buenos de hoy).
function likeToday() {
  const l = swings.filter((s) => !s.good).map(vsMolde).filter(Boolean);
  return l.length ? { like: l.filter((d) => !d.length).length, of: l.length } : null;
}
function renderGoods() {
  const n = swings.length, groups = clubsToday(), split = groups.length > 1, box = $("sum-goods");
  if (!n) { box.innerHTML = ""; return; }
  const lk = likeToday(), likeLine = lk ? `<p class="sum-note line">${lk.like} de ${lk.of} swings de hoy se parecen a tus buenos.</p>` : "";
  if (!goodCount()) {
    box.innerHTML = lk ? `<p class="sum-section">Tus swings buenos</p>${likeLine}<p class="sum-note">Si hoy te sale una buena, levanta una mano y la sumo a tus buenos.</p>` : n >= 3 ? `<p class="sum-section">Tus swings buenos</p><p class="sum-note">Cuando te salga una buena, levanta una mano por encima de la cabeza un segundo y la guardo. Al final te digo qué tienen en común.</p>` : "";
    return;
  }
  box.innerHTML = groups.filter((g) => g.good.length).map((g, gi) => {
    const head = `Tus swings buenos · ${split ? (g.club ? clubName(g.club) : "Sin palo elegido") + " · " : ""}${g.good.length} de ${g.list.length}`;
    const common = goodCommon(g.good), diff = goodDiff(g.good, g.list.filter((s) => !s.good));
    return `<p class="sum-section">${head}</p><div class="goods">${g.good.map((s) => `<button data-good="${s.n}"><img alt="" src="${s.imgs[2] || ""}"><span>Swing ${s.n}</span></button>`).join("")}</div>` +
      (common.length ? `<p class="goods-h">${g.good.length === 1 ? "Lo que hiciste" : "Lo que tienen en común"}</p>` + common.map((c) => `<p class="good">${c}</p>`).join("") : "") +
      (diff ? `<p class="sum-note line">${diff}</p>` : "");
  }).join("") + likeLine;
  box.querySelectorAll("[data-good]").forEach((b) => (b.onclick = () => showDetail(swings.find((s) => s.n === +b.dataset.good))));
}
// Tus palos de hoy: la media de distancia, a ojo, una vez por palo. Opcional.
function renderPalos() {
  const groups = clubsToday().filter((g) => g.club), box = $("sum-palos");
  // Lo que se le haya dicho por voz sirve de primera media.
  keepPalos(sessionId, groups.map((g) => { const d = g.list.filter((s) => s.dist).map((s) => s.dist); return { club: g.club, n: g.list.length, good: g.good.length, m: d.length ? Math.round(d.reduce((a, b) => a + b, 0) / d.length) : 0 }; }));
  if (!groups.length) { box.innerHTML = ""; return; }
  const u = unitLabel();
  box.innerHTML = `<p class="sum-section">Tus palos de hoy</p><div class="palos">` + groups.map((g) => {
    const m = toUnit(paloMeters(sessionId, g.club));
    return `<label class="palos-row"><span><b>${clubName(g.club)}</b><small>${g.list.length} ${g.list.length === 1 ? "swing" : "swings"} · ${g.good.length} ${g.good.length === 1 ? "bueno" : "buenos"}</small></span><span class="palos-in"><input type="number" inputmode="numeric" min="10" max="450" data-palo="${g.club}" value="${m || ""}" placeholder="Media" aria-label="Media de hoy">${u}</span></label>`;
  }).join("") + `</div><p class="sum-note">Si estás en el campo de prácticas, apunta a ojo la distancia media de hoy con cada palo. La verás en tu perfil.</p>`;
  box.querySelectorAll("[data-palo]").forEach((i) => (i.onchange = () => { const v = Math.round(+i.value); setPaloMeters(sessionId, i.dataset.palo, v >= 10 && v <= 450 ? fromUnit(v) : 0); }));
}
const median = (a) => { const b = [...a].sort((p, q) => p - q), m = b.length >> 1; return b.length ? (b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2) : 0; };
// Ritmo de la sesión: cuánto tardas en subir y en bajar (medianas), la relación entre los dos y cuánto cambia la subida de un swing a otro.
function tempoStats() {
  const t = swings.filter((s) => s.vals && s.vals.upMs > 0 && s.vals.downMs > 0);
  if (!t.length) return null;
  const ups = t.map((s) => s.vals.upMs), up = median(ups), down = median(t.map((s) => s.vals.downMs));
  const ratio = median(t.map((s) => s.vals.upMs / s.vals.downMs));
  const spread = Math.sqrt(ups.reduce((a, v) => a + (v - up) ** 2, 0) / ups.length) / up;
  // A 30 imágenes por segundo, con menos swings no se puede afirmar. Y desde atrás el arranque se ve mal
  // (las manos empiezan moviéndose hacia la cámara): ahí el ritmo se enseña como dato, no como fallo.
  const sure = t.length >= TEMPO_SWINGS && t.filter((s) => s.faceOn).length > t.length / 2;
  return { n: t.length, up, down, ratio, spread, rushed: sure && ratio < TEMPO_MIN, uneven: sure && spread > TEMPO_VAR };
}
const secs = (ms) => (ms / 1000).toFixed(1).replace(".", ",");
function sessionStats() {
  const n = swings.length, enough = n >= MIN_SWINGS, order = REAL, tp = tempoStats();
  const fit = (k) => (k !== "tempo" && ballFit(k) ? 1 : 0);
  // Un fallo cuenta si se repite: al menos tres veces y en uno de cada cuatro swings (y hay al menos cinco).
  // Vicente, 23-dic: con la regla de «más de la mitad», 9 de 20 swings levantándose se quedaban sin decir.
  let found = order.map((k) => ({ k, count: swings.filter(isFault[k]).length })).filter((f) => enough && repeats(f.count, n));
  // Acercarse a la bola y levantarse son la misma causa: no se cuentan dos veces; se enseña la que más sale y la otra la explica.
  const upF = found.find((f) => f.k === "up"), closeF = found.find((f) => f.k === "close"), both = !!(upF && closeF);
  // Se queda la causa (te enderezas) salvo que casi todo venga de la cabeza.
  if (both) { const drop = closeF.count >= upF.count / 2 ? "up" : "close"; found = found.filter((f) => f.k !== drop); }
  if (tp && (tp.rushed || tp.uneven)) found.push({ k: "tempo", count: tp.n, tempo: tp });
  // Orden: primero lo que sale en la mayoría; después lo que encaja con la bola. Entre los de la mayoría manda el orden de un profesor
  // (primero lo que pasa antes de mover el palo; el ritmo, al final); entre los demás, el que más sale.
  const most = (f) => (f.count > n / 2 && f.k !== "tempo" ? 1 : 0);
  const seen = found.sort((a, b) => most(b) - most(a) || fit(b.k) - fit(a.k) || (most(a) ? 0 : (a.k === "tempo") - (b.k === "tempo") || b.count - a.count) || order.indexOf(a.k) - order.indexOf(b.k)).slice(0, 3);
  const top = seen[0];
  // Con 3 o 4 swings se adelanta lo que más se repite, sin ejercicio ni registro en el perfil.
  const soon = !enough && n >= 3 ? order.map((k) => ({ k, count: swings.filter(isFault[k]).length })).filter((f) => f.count > n / 2) : [];
  const early = (soon[0]?.k === "up" && soon.find((f) => f.k === "close")) || soon[0] || null; // la misma causa que arriba: te enderezas
  return { id: sessionId, n, enough, seen, early, both, tempo: tp, kind: top ? top.k : "ok", bad: top ? top.count : 0, balls: ballCounts(),
           avg: n ? Math.round(swings.reduce((t, s) => t + dev(s), 0) / n) : 0 };
}
// Cómo se dice cada cosa vista en la sesión.
// Dónde se nota que te enderezas: las pistas que salen en un cuarto de los swings o más.
function clues(n) {
  const c = (g) => swings.filter((s) => !s.faceOn && g(s)).length;
  const l = [["la cabeza sube", c((s) => s.riseImp >= UP_CM)], ["la espalda se pone recta", c((s) => s.vals.post >= POST)], ["la cadera va hacia la bola", c((s) => s.vals.close >= 5)], ["las manos llegan altas", c((s) => s.vals.handsUp >= HANDS_UP)]]
    .filter((x) => x[1] >= 3 && x[1] >= n / 4).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return l.length ? ` Se nota en que ${l.map(([t, k]) => `${t} (${k})`).join(", ")}.` : "";
}
function seenText(f, n, st) {
  if (f.k === "tempo") {
    const t = f.tempo, base = `Subes en ${secs(t.up)} s y bajas en ${secs(t.down)} s.`;
    return { name: t.rushed ? "Subes con prisa" : "Tu ritmo cambia de un swing a otro", line: base + (t.rushed ? " Los buenos jugadores tardan en subir unas tres veces lo que tardan en bajar." : " Unas veces subes rápido y otras despacio.") };
  }
  const extra = f.k === "up" && st.both ? " Además te enderezas antes de pegar: es la misma causa." : f.k === "close" ? clues(n) : "";
  return { name: FAULTS[f.k].seen, line: `En ${f.count} de ${n} swings.` + extra };
}
function loadSessions() { try { return JSON.parse(localStorage.getItem("baffy.sessions") || "[]"); } catch { return []; } }

function openSummary() {
  running = false; voz.stop();
  earFor = null; stopListening(); $("cam-ear").hidden = true; markWin = null;
  keepSwings(true);
  renderSummary();
}

// Lo que sale bien: hasta dos frases, solo de medidas vistas en la vista grabada y que salen bien en casi todos los swings.
// Se eligen las más alejadas de lo que hay que arreglar (si el fallo es de cabeza, se elogia cadera o ritmo).
const ZONE = { up: "cabeza", down: "cabeza", sway: "cadera", hang: "cadera", close: "cadera", tall: "postura", crouch: "postura", tempo: "ritmo", turn: "giro", wing: "palo", flip: "palo", reach: "brazos", bend: "giro", balance: "final" };
function goodThings(st) {
  const n = swings.length; if (!n || !st.enough) return [];
  const front = swings.filter((s) => s.faceOn).length > n / 2;
  const fine = (k) => rare(swings.filter(isFault[k]).length, n) && !st.seen.some((f) => f.k === k);
  const leans = swings.filter((s) => !s.faceOn).map((s) => s.vals.tall), lean = Math.round(median(leans));
  const tp = st.tempo;
  const all = [
    tp && tp.n >= TEMPO_SWINGS && front && !tp.rushed && !tp.uneven && { z: "ritmo", t: `Tu ritmo es constante: subes en ${secs(tp.up)} s y bajas en ${secs(tp.down)} s.` },
    front && fine("sway") && { z: "cadera", t: "Giras sin irte hacia atrás." },
    front && fine("hang") && { z: "cadera", t: lr("Pasas el peso al pie izquierdo.") },
    front && fine("wing") && swings.some((s) => s.vals.wing) && { z: "palo", t: "Después del golpe tus brazos siguen estirados hacia el objetivo." },
    !front && fine("close") && { z: "cadera", t: "Dejas sitio a las manos en el golpe." },
    !front && fine("tall") && fine("crouch") && leans.length && { z: "postura", t: `Te colocas bien, con la espalda a ${lean}°.` },
    !front && fine("balance") && swings.filter((s) => typeof s.vals.bal === "number").length >= n / 2 && { z: "final", t: "Terminas en equilibrio." },
    !front && fine("bend") && { z: "giro", t: "Subes el palo sin perder la inclinación." },
    !front && fine("reach") && { z: "brazos", t: "Los brazos te cuelgan sueltos al colocarte." },
    fine("down") && { z: "cabeza", t: "Mantienes la altura mientras subes el palo." },
    fine("up") && { z: "cabeza", t: "No te levantas antes del golpe." },
  ].filter(Boolean);
  const avoid = st.seen.map((f) => ZONE[f.k]);
  const picked = [];
  [...all.filter((g) => !avoid.includes(g.z)), ...all.filter((g) => avoid.includes(g.z))].forEach((g) => { if (picked.length < 2 && !picked.some((p) => p.z === g.z)) picked.push(g); });
  return picked.map((g) => g.t);
}
// El mismo swing con la repetición parada en otro de sus fallos.
function withMark(s, k) {
  if (s.kind === k) return s;
  const clip = { ...s.clip, ...s.marks[k] }, w = s.clip.hdWait;
  if (w) Object.defineProperty(clip, "hdWait", { value: w.then(() => { if (s.clip.hd) clip.hd = s.clip.hd; }), configurable: true, enumerable: false });
  return { ...s, kind: k, clip };
}
// El swing que mejor enseña lo de hoy: del fallo recomendado, el que más se nota. Sin fallo, el mejor.
function heroSwing(st) {
  const withClip = swings.filter((s) => s.clip);
  if (!withClip.length) return null;
  const top = st.seen[0] || st.early;
  if (top && top.k !== "tempo") {
    const hit = withClip.filter((s) => s.marks && s.marks[top.k]);
    if (hit.length) return withMark([...hit].sort((a, b) => b.sev[top.k] - a.sev[top.k])[0], top.k);
  }
  return [...withClip].sort((a, b) => dev(a) - dev(b))[0];
}
const sumView = { scr: $("s-summary"), canvas: $("sum-canvas"), cap: $("sum-cap"), again: $("b-sum-replay"), reveal: false };

// Tu evolución: de cada vista, el mejor swing de la sesión parado arriba y en el golpe, con su línea, en pequeño.
// El perfil lo guarda (en el móvil y en el servidor) para enseñar el antes y el después a la semana, al mes y a los dos meses.
function small(src, w = 300) {
  return new Promise((ok) => {
    if (!src) return ok(null);
    const i = new Image();
    i.onload = () => { const c = document.createElement("canvas"); c.width = w; c.height = Math.round((i.height / i.width) * w); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); ok(c.toDataURL("image/jpeg", 0.72)); };
    i.onerror = () => ok(null); i.src = src;
  });
}
function sessionPics() {
  const out = {};
  for (const [view, face] of [["front", true], ["side", false]]) {
    const best = swings.filter((s) => s.faceOn === face && s.imgs[1] && s.imgs[2]).sort((a, b) => (b.good ? 1 : 0) - (a.good ? 1 : 0) || a.score - b.score)[0];
    if (best) out[view] = Promise.all([small(best.imgs[1]), small(best.imgs[2])]).then(([top, imp]) => (top && imp ? { top, imp, n: best.n } : null));
  }
  return Object.keys(out).length ? out : null;
}

function renderSummary() {
  const n = swings.length, st = sessionStats();
  const fresh = !$("s-summary").classList.contains("active"); // al abrir el resumen se reproduce el vídeo; al tocar una opción, no
  const all = loadSessions().filter((s) => s.id !== sessionId);
  const prev = all[all.length - 1] || null;
  if (n) localStorage.setItem("baffy.sessions", JSON.stringify([...all, { id: st.id, n: st.n, kind: st.kind, bad: st.bad, avg: st.avg, balls: st.balls, vista: swings.filter((s) => s.faceOn).length > n / 2 ? "de frente" : "desde atrás", seen: st.seen.map((f) => ({ k: f.k, count: f.count })), blocks: drillLog, good: goodCount(),
    clubs: clubsToday().filter((g) => g.club).map((g) => ({ club: g.club, n: g.list.length, good: g.good.length })) }].slice(-20)));
  // El perfil (profile.js) lleva la cuenta de todas las sesiones: puntos, bolsa y estado de cada problema.
  window.BaffyProfile?.record({ id: st.id, n, counts: Object.fromEntries(Object.keys(FAULTS).map((k) => [k, DATA_ONLY.has(k) || !st.enough ? 0 : swings.filter(isFault[k]).length])),
    tempo: st.seen.some((f) => f.k === "tempo"), front: swings.filter((s) => s.faceOn).length, side: swings.filter((s) => !s.faceOn).length, balls: st.balls,
    before: Object.fromEntries(Object.keys(FAULTS).map((k) => [k, swings.find((s) => s.stills[k])?.stills[k]]).filter((e) => e[1])),
    after: Object.fromEntries(Object.keys(FAULTS).map((k) => [k, [...swings].reverse().find((s) => s.after && s.after[k])?.after[k]]).filter((e) => e[1])),
    pics: sessionPics() });

  $("sum-over").textContent = `Tu sesión · ${n} ${n === 1 ? "swing" : "swings"}`;
  const top = st.seen[0], F = top && FAULTS[top.k], good = goodThings(st);
  let title, lead;
  if (!n) { title = "Todavía no hay swings."; lead = ""; }
  else if (!st.enough && st.early) { const E = FAULTS[st.early.k]; title = lr(E.title) + "."; lead = `${E.seen} en ${st.early.count} de ${n}. Haz ${MIN_SWINGS - n} más y te lo confirmo.`; }
  else if (!st.enough) { title = "Aún es pronto para decirte algo."; lead = `Con ${n} ${n === 1 ? "swing" : "swings"} no sé qué se repite. Haz al menos ${MIN_SWINGS} y te digo una sola cosa.`; }
  else if (top) { const T = seenText(top, n, st); title = lr(F.title) + "."; lead = top.k === "tempo" ? `${T.line} ${F.ball}` : `${F.seen} en ${top.count} de ${n} swings.${top.k === "close" ? clues(n) : ""} ${F.ball}`; }
  else {
    const some = REAL.map((k) => ({ k, count: swings.filter(isFault[k]).length })).sort((a, b) => b.count - a.count)[0];
    title = "Hoy no veo nada que se repita.";
    lead = (some && some.count ? `Lo que más ha salido: ${FAULTS[some.k].seen.toLowerCase()}, en ${some.count} de ${n}. ` : `En los ${n} swings no he visto ningún fallo. `) + `${swings.filter((s) => s.faceOn).length > n / 2 ? "La próxima vez grábate desde atrás y miro tu postura." : "La próxima vez grábate de frente y miro tu cadera."}`;
  }
  $("sum-title").textContent = title; $("sum-lead").textContent = lead;
  $("sum-good").innerHTML = good.length ? `<p class="sum-section">Lo que haces bien</p>` + good.map((g) => `<p class="good">${g}</p>`).join("") : "";
  const sp = spread(swings);
  $("sum-spread").innerHTML = sp ? `<p class="sum-section">De un swing a otro</p>` + [sp.most, sp.least].filter(Boolean).map((t) => `<p class="sum-note line">${t}</p>`).join("") : "";
  renderBalls(st); renderGoods(); renderPalos();

  // El vídeo de arriba: se reproduce solo al abrir el resumen.
  const hero = heroSwing(st);
  $("sum-hero").hidden = !hero;
  if (hero) $("b-sum-replay").onclick = () => playClip(hero, sumView);

  // Qué trabajar: hasta tres, la recomendada arriba. El jugador toca las que quiere trabajar.
  const showSeen = st.seen.length;
  if (!chosen || !chosen.every((k) => st.seen.some((f) => f.k === k))) chosen = top ? [top.k] : [];
  $("sum-seen-h").style.display = showSeen ? "" : "none";
  const box = $("sum-seen"); box.innerHTML = "";
  if (showSeen) st.seen.forEach((f, i) => {
    const X = FAULTS[f.k], b = document.createElement("button");
    b.className = "seen"; b.setAttribute("aria-pressed", String(chosen.includes(f.k)));
    const T = seenText(f, n, st);
    const why = i === 0 ? (f.k !== "tempo" && ballFit(f.k) ? `Encaja con la ${BALL_TEXT[X.fits]}.` : "Empieza por aquí.") : "";
    b.innerHTML = `<i class="tick" aria-hidden="true"></i><span><b>${T.name}</b><span>${f.k === "tempo" ? T.line.split(". ")[0] + "." : `En ${f.count} de ${n}.`} ${why}</span></span>`;
    b.onclick = () => { chosen = chosen.includes(f.k) ? chosen.filter((k) => k !== f.k) : [...chosen, f.k]; localStorage.setItem("baffy.focus", JSON.stringify(chosen)); renderSummary(); };
    box.appendChild(b);
  });
  if (showSeen) localStorage.setItem("baffy.focus", JSON.stringify(chosen));
  $("b-more").textContent = practiceList().length ? "Practicar esto ahora" : "Seguir practicando";
  // Los ejercicios del palo: siempre a mano, porque el palo solo se ve con el swing parado.
  $("sum-ex").innerHTML = n ? `<div class="sum-card ex-card"><p class="sum-label">Ejercicios con el palo</p><p class="sum-note">Con el palo parado sí lo veo: te digo si lo haces bien y dónde queda el palo.</p>
    <div class="btn-row"><button class="btn small ghost" data-ex="pausa">La pausa</button><button class="btn small ghost" data-ex="check">El checkpoint</button></div></div>` : "";
  document.querySelectorAll("#sum-ex [data-ex]").forEach((b) => (b.onclick = () => { window.BaffyProfile?.flushCeremony?.(); startExercise(b.dataset.ex); }));
  renderDetail(st, n, prev, showSeen);

  // La imagen clave de la sesión, para la portada.
  if (fresh && hero) { const src = (top && hero.stills[top.k]) || hero.stills[hero.kind] || hero.imgs[1]; if (src) window.BaffyProfile?.mediaPut?.("last", { src, date: Date.now() }); }
  if (fresh && n) keepSession(hero, title, lead);
  renderHome();
  const keep = fresh ? 0 : $("s-summary").scrollTop;
  show("s-summary");
  $("s-summary").scrollTop = keep;
  if (fresh && hero) playClip(hero, sumView);
}

// Manos en el golpe: solo con un hierro, de frente y con imágenes de sobra para saber dónde estaban justo al golpear.
function handsRow(front, n) {
  const name = "Manos en el golpe";
  if (!front) return `<li class="na"><span>${name}</span><em>Hace falta grabarte de frente</em></li>`;
  const irons = swings.filter((s) => s.faceOn && s.vals.group === "hierro"), woods = swings.filter((s) => s.faceOn && s.vals.group === "madera");
  if (!irons.length) return `<li class="${woods.length ? "info" : "na"}"><span>${name}</span><em>${woods.length ? "Con el driver deja que el palo pase. Aquí no hace falta adelantar las manos." : "Elige el palo antes de empezar y lo miro con los hierros"}</em></li>`;
  const sure = irons.filter((s) => s.vals.flipSure);
  if (!sure.length) return `<li class="info"><span>${name}</span><em>Tu móvil me da ${Math.round(fpsAvg) || "pocas"} imágenes por segundo: con menos de ${FLIP_FPS} no sé dónde estaban justo al golpear</em></li>`;
  const cm = Math.round(median(sure.map((s) => s.vals.flip)));
  return `<li class="info"><span>${name}</span><em>${cm < 0 ? `${-cm} cm por detrás` : `${cm} cm por delante`} de donde empezaron, con el hierro (estimación)</em></li>`;
}

// Todo el análisis: lo que no cabe en el resumen.
function renderDetail(st, n, prev, showSeen) {
  $("sum-drills").innerHTML = showSeen ? st.seen.filter((f) => chosen.includes(f.k)).map((f) => {
    const X = FAULTS[f.k];
    return `<div class="sum-card"><p class="sum-label">Qué practicar</p><p class="sum-drill-title">${lr(X.title)}</p><p class="sum-drill-text">${lr(X.image)}</p><p class="sum-drill-text">${lr(X.drill)}</p></div>`;
  }).join("") : "";

  // Hoy frente a la vez anterior, en lo que se recomienda trabajar.
  const top = st.seen[0];
  let note = "";
  if (n && top && top.k !== "tempo") {
    const name = FAULTS[top.k].seen.toLowerCase(), was = prev && (prev.seen || []).find((f) => f.k === top.k);
    note = !prev ? `Hoy ${name} en ${top.count} de ${n}. La próxima vez lo compararé con hoy.`
      : was ? `La vez anterior ${name} en ${was.count} de ${prev.n}. Hoy, en ${top.count} de ${n}.`
      : `La vez anterior esto no se repetía. Hoy ${name} en ${top.count} de ${n}.`;
  } else if (n && prev && (prev.seen || []).length && !top) note = `La vez anterior ${FAULTS[prev.seen[0].k] ? FAULTS[prev.seen[0].k].seen.toLowerCase() : "había algo que se repetía"}. Hoy no se repite nada.`;
  lastNote = note || (n ? `De media tu cabeza se sale de su altura unos ${st.avg} cm.` : "");
  $("sum-stats").innerHTML = note ? `<p class="sum-section">Frente a la vez anterior</p><p class="sum-note line">${note}</p>` : "";

  // Todo lo que ha mirado Baffy, también lo que está bien, y lo que todavía no sabe mirar.
  const front = swings.filter((s) => s.faceOn).length > n / 2;
  const cnt = (k) => swings.filter(isFault[k]).length;
  const side = n > 0 && !front;
  const row = (name, k, view) => (view === "front" && !front) || (view === "side" && !side)
    ? `<li class="na"><span>${name}</span><em>Hace falta grabarte ${view === "front" ? "de frente" : "desde atrás"}</em></li>`
    : cnt(k) ? `<li class="bad"><span>${name}</span><em>${FAULTS[k].seen} en ${cnt(k)} de ${n}</em></li>` : `<li class="ok"><span>${name}</span><em>Bien en los ${n}</em></li>`;
  const turnRow = () => !front ? row("Giro de hombros", "turn", "front")
    : `<li class="info"><span>Giro de hombros</span><em>${cnt("turn") ? `Corto en ${cnt("turn")} de ${n}` : `Suficiente en los ${n}`} (estimación)</em></li>`;
  const leans = swings.filter((s) => !s.faceOn).map((s) => s.vals.tall), lean = Math.round(median(leans));
  const posture = !side ? row("Postura al colocarte", "tall", "side")
    : cnt("tall") + cnt("crouch") ? `<li class="bad"><span>Postura al colocarte</span><em>${FAULTS[cnt("tall") >= cnt("crouch") ? "tall" : "crouch"].seen} en ${cnt("tall") + cnt("crouch")} de ${n}</em></li>`
    : `<li class="ok"><span>Postura al colocarte</span><em>Bien: espalda inclinada ${lean}°</em></li>`;
  const sideL = swings.filter((s) => !s.faceOn), medOf = (k) => Math.round(median(sideL.map((s) => s.vals[k]).filter((v) => typeof v === "number")));
  const hasOver = sideL.some((s) => typeof s.vals.over === "number");
  const sideRows = !side ? "" :
    `<li class="info"><span>Inclinación en el golpe</span><em>${medOf("post") > 0 ? `Te colocas a ${lean}° y llegas al golpe a ${lean - medOf("post")}°: te enderezas ${medOf("post")}°` : "La mantienes hasta el golpe"}</em></li>` +
    `<li class="info"><span>Cabeza hacia la bola</span><em>${medOf("headIn") > 0 ? `Arriba se acerca ${medOf("headIn")} cm` : medOf("headIn") < 0 ? `Arriba se aleja ${-medOf("headIn")} cm` : "En su sitio"}</em></li>` +
    `<li class="${hasOver ? "info" : "na"}"><span>Camino de las manos</span><em>${hasOver ? pathText(medOf("over")) + " (estimación)" : "No las he visto bien"}</em></li>`;
  const dato = (name, k, say) => { const v = medOf(k); return sideL.some((s) => typeof s.vals[k] === "number") ? `<li class="info"><span>${name}</span><em>${say(v)}</em></li>` : `<li class="na"><span>${name}</span><em>No te he visto bien</em></li>`; };
  const moreSide = !side ? "" : row("Brazos al colocarte", "reach", "side") + row("Espalda al subir el palo", "bend", "side") + (sideL.some((s) => typeof s.vals.bal === "number") ? row("Equilibrio al final", "balance", "side") : dato("Equilibrio al final", "bal", String)) +
    dato("Manos arriba", "topH", (v) => (v >= 0 ? `${v} cm sobre los hombros` : `${-v} cm bajo los hombros`)) + dato("Manos en el golpe", "handsUp", (v) => (v > 0 ? `${v} cm más altas que al empezar` : v < 0 ? `${-v} cm más bajas que al empezar` : "A la misma altura que al empezar")) +
    dato("Rodilla de atrás", "knee", (v) => `Doblada ${180 - v}° al colocarte`);
  const tp = st.tempo;
  const tempo = !tp ? "" : `<li class="${tp.rushed || tp.uneven ? "bad" : "ok"}"><span>Ritmo</span><em>Subes en ${secs(tp.up)} s y bajas en ${secs(tp.down)} s${tp.rushed ? ": subes con prisa" : tp.uneven ? ": cambia de un swing a otro" : ""}</em></li>`;
  $("sum-looked").innerHTML = n ? `<p class="sum-section">Lo que he mirado</p><ul class="looked">` + posture +
    row("Cabeza al subir el palo", "down") + row("Cabeza en el golpe", "up") + row("Te enderezas al bajar", "close", "side") + sideRows + moreSide +
    row("Cadera al subir el palo", "sway", "front") + row("Cadera en el golpe", "hang", "front") + turnRow() + tempo +
    (front && !swings.some((s) => s.vals.wing) ? `<li class="na"><span>Brazo después del golpe</span><em>No te he visto bien el brazo</em></li>` : row("Brazo después del golpe", "wing", "front")) + (side ? "" : handsRow(front, n)) +
    `</ul><p class="sum-note">${front ? "Grábate también desde atrás para que mire tu postura, si la mantienes, y el camino de tus manos. " : "Grábate también de frente para que mire la cadera a los lados, el giro y el brazo. "}Todavía no sé mirar cómo coges el palo. El palo lo miro en los ejercicios de la pausa y el checkpoint.</p>` : "";

  // Profesor: se pregunta una vez. Si tiene, la hoja para la clase va la primera.
  const coach = localStorage.getItem("baffy.coach");
  $("sum-coach").innerHTML = !n || coach === "no" ? ""
    : coach === "si" ? `<button class="pf-row nav sheet-row" id="b-sheet"><span><b>Hoja para tu profesor</b><small>Todo lo de hoy en una pantalla, para enseñársela o enviársela.</small></span><i aria-hidden="true">›</i></button>`
    : `<div class="ask-coach"><p class="sum-drill-title">¿Tienes profesor?</p><p class="sum-note">Si tienes, te preparo una hoja con lo de hoy para enseñársela en clase.</p><div class="btn-row"><button class="btn small" data-coach="si">Sí</button><button class="btn small ghost" data-coach="no">No</button></div></div>`;
  document.querySelectorAll("#sum-coach [data-coach]").forEach((b) => (b.onclick = () => { localStorage.setItem("baffy.coach", b.dataset.coach); renderDetail(st, n, prev, showSeen); }));
  if ($("b-sheet")) $("b-sheet").onclick = openSheet;

  // Mejor y peor swing, lado a lado.
  const pair = $("sum-pair"); pair.innerHTML = "";
  if (n >= 2) {
    const sorted = [...swings].sort((a, b) => dev(a) - dev(b));
    const best = bestSwing(), worst = sorted[n - 1];
    if (best !== worst && (best.good || dev(worst) - dev(best) >= 2)) [[best, "Tu mejor swing"], [worst, "El que más te mueves"]].forEach(([sw, lab2]) => {
      const b = document.createElement("button");
      b.innerHTML = `<small>${lab2}</small><img alt="" src="${sw.imgs[2] || ""}"><span>Swing ${sw.n} · ${sw.short}</span>`;
      b.onclick = () => showDetail(sw);
      pair.appendChild(b);
    });
  }

  $("sum-all").style.display = n > 1 ? "" : "none";
  const list = $("sum-list"); list.innerHTML = "";
  if (n > 1) [...swings.filter((s) => s.good), ...swings.filter((s) => !s.good)].forEach((sw) => {
    const b = document.createElement("button");
    b.className = "sum-row" + (sw.good ? " is-good" : "");
    b.innerHTML = `<img alt="" src="${sw.imgs[2] || ""}"><span><b>Swing ${sw.n}${sw.good ? " · bueno" : ""}</b><span>${[sw.short, sw.club && clubName(sw.club)].filter(Boolean).join(" · ")}</span></span><i aria-hidden="true">›</i>`;
    b.onclick = () => showDetail(sw);
    list.appendChild(b);
  });
}

// ---------- bloque guiado ----------
// Después del resumen: diez bolas pensando en una sola cosa. Baffy mira solo eso, avisa con un sonido en cada swing
// (dos agudos: bien; uno grave: mal) y al final compara con lo de antes del bloque.
const DRILL_BALLS = 10;
const VIEW_NEED = { sway: "front", hang: "front", turn: "front", tempo: "front", close: "side", tall: "side", crouch: "side", reach: "side", bend: "side", balance: "side", wing: "front", flip: "front", check: "front" };
const DRILL_OK = { up: "sin levantarte", down: "sin bajar la cabeza", sway: "sin irte atrás", hang: "pasando el peso al pie izquierdo", close: "dejando sitio a las manos", reach: "con los brazos sueltos", bend: "sin enderezarte al subir", balance: "terminando quieto", tall: "con buena postura", crouch: "con buena postura", tempo: "subiendo sin prisa",
                   wing: "con los brazos estirados", flip: "con las manos primero", pausa: "parando arriba", check: "en el sitio" };
const DRILL_BAD = { up: "Te has levantado", down: "Has bajado", sway: "Te has ido atrás", hang: "Te has quedado atrás", close: "Te has enderezado", reach: "Brazos muy estirados", bend: "Te has enderezado al subir", balance: "Aguanta el final", tall: "Revisa la postura", crouch: "Revisa la postura", tempo: "Con prisa",
                    wing: "Has encogido el brazo", flip: "El palo ha adelantado a las manos" };
let drill = null, drillLog = [];
// Un swing sale bien para el bloque si no tiene ese fallo. El ritmo, si la subida dura al menos el doble que la bajada.
const drillOk = (k, s) => (k === "tempo" ? s.vals.upMs >= TEMPO_MIN * s.vals.downMs : !s.flags[k]);
const viewFits = (k, s) => !VIEW_NEED[k] || (VIEW_NEED[k] === "front") === !!s.faceOn;

function practiceList() {
  if (!swings.length) return [];
  const st = sessionStats();
  return st.seen.filter((f) => (chosen || []).includes(f.k)).map((f) => f.k);
}
function drillHead() {
  const h = $("cam-drill");
  h.hidden = !drill;
  $("s-cam").classList.toggle("drilling", !!drill);
  if (drill) h.textContent = `${lr(DX(drill.k).title)} · ${drill.done} de ${drill.target}`;
  updateCount();
}
function startDrill(ks, again) {
  const k = ks[0], before = swings.filter((s) => viewFits(k, s));
  drill = { ks, k, target: DRILL_BALLS, done: 0, ok: 0, from: swings.length, ended: false,
            before: { ok: before.filter((s) => drillOk(k, s)).length, n: before.length }, again: !!again };
  const X = FAULTS[k], left = ks.length;
  $("di-over").textContent = `Bloque guiado · ${DRILL_BALLS} bolas` + (left > 1 ? ` · quedan ${left}` : "");
  $("di-title").textContent = lr(X.title) + ".";
  $("di-image").textContent = lr(X.image);
  $("di-drill").textContent = lr(X.drill);
  $("di-how").textContent = `Deja el móvil donde estaba. En cada swing miro solo esto: dos pitidos agudos si sale bien, uno grave si no. Al final te digo cuántos de ${DRILL_BALLS}.`;
  const need = VIEW_NEED[k], now = swings.length && swings[swings.length - 1].faceOn ? "front" : "side";
  $("di-view").textContent = need && need !== now ? (need === "front" ? "Para esto, pon el móvil de frente a ti." : "Para esto, pon el móvil detrás de ti, mirando hacia el objetivo.") : "";
  $("b-drill-go").textContent = `Empezar · ${DRILL_BALLS} bolas`;
  show("s-drill-intro");
}
$("b-drill-go").onclick = () => { setMode("seguida"); drillHead(); resume(); };
$("b-drill-skip").onclick = () => { drill = null; cp = null; drillHead(); renderSummary(); };

function drillSwing(sw) {
  if (drill.ex) return pauseSwing(sw);
  sw.block = drillLog.length + 1;
  if (!viewFits(drill.k, sw)) {
    swings.pop(); // no cuenta: desde esta vista no se ve
    tone(330, 350);
    return setCam("bad", "x", "No lo veo desde aquí", VIEW_NEED[drill.k] === "front" ? "Pon el móvil de frente a ti" : "Pon el móvil detrás de ti");
  }
  const ok = drillOk(drill.k, sw);
  sw.drillOk = ok;
  drill.done++; if (ok) drill.ok++;
  if (ok && (!drill.best || dev(sw) < dev(drill.best))) drill.best = sw;
  if (!drill.any || dev(sw) < dev(drill.any)) drill.any = sw;
  if (ok) { tone(988, 110); setTimeout(() => tone(1319, 140), 120); setCam("ok", "check", "Bien", `${drill.ok} de ${drill.done} ${DRILL_OK[drill.k]}`); }
  else { tone(330, 350); setCam("bad", "x", DRILL_BAD[drill.k], `${drill.ok} de ${drill.done} ${DRILL_OK[drill.k]}`); }
  drillHead();
  if (drill.done >= drill.target) setTimeout(endBlock, 1400);
}
function endBlock() {
  if (!drill) return;
  voz.stop(); running = false; drill.ended = true; cp = null;
  keepSwings(true);
  if (!drill.done) { drill = null; drillHead(); return renderSummary(); }
  if (drill.ex === "check") return exerciseResult(); // en el checkpoint no se golpea la bola
  earFor = null; stopListening(); $("cam-ear").hidden = true; markWin = null;
  drillResult();
}
const drillView = { scr: $("s-drill-result"), canvas: $("dr-canvas"), cap: $("dr-cap"), again: $("b-dr-replay"), reveal: false };
function drillResult() {
  if (drill.ex) return exerciseResult();
  const d = drill, X = FAULTS[d.k];
  drillLog.push({ k: d.k, n: d.done, ok: d.ok, before: d.before });
  saveBlocks();
  $("dr-over").textContent = `Bloque · ${lr(X.title)}`;
  $("dr-title").textContent = `${d.ok} de ${d.done} ${DRILL_OK[d.k]}.`;
  const was = d.before.n ? d.before.ok / d.before.n : null, now = d.ok / d.done;
  $("dr-lead").textContent = was === null ? "Es la primera vez que lo mido." :
    `Antes del bloque, ${d.before.ok} de ${d.before.n}. ` + (now > was + 0.1 ? "Lo estás consiguiendo." : now < was - 0.1 ? "Hoy ha costado más: es normal al pensar en algo nuevo." : "Sigue igual: dale otra tanda.");
  $("dr-dots").innerHTML = swings.slice(-d.done).map((s) => `<i class="${s.drillOk ? "ok" : ""}"></i>`).join("");
  const rest = d.ks.slice(1), hero = d.best || d.any;
  $("dr-btns").innerHTML = (rest.length ? `<button class="btn" id="b-dr-next">Siguiente: ${lr(FAULTS[rest[0]].title).toLowerCase()}</button>` : "") +
    `<button class="btn ${rest.length ? "ghost" : ""}" id="b-dr-again">Otras ${DRILL_BALLS}</button><button class="btn ghost" id="b-dr-end">Terminar</button>`;
  if ($("b-dr-next")) $("b-dr-next").onclick = () => startDrill(rest);
  $("b-dr-again").onclick = () => startDrill(d.ks, true);
  $("b-dr-end").onclick = () => { drill = null; drillHead(); renderSummary(); };
  $("dr-hero").hidden = !(hero && hero.clip);
  if (hero && hero.clip) $("b-dr-replay").onclick = () => playClip(hero, drillView);
  show("s-drill-result");
  if (hero && hero.clip) playClip(hero, drillView);
}
// ---------- ejercicios del palo: la pausa y el checkpoint ----------
// En un swing normal el palo va demasiado rápido para la cámara. En estos dos ejercicios se para, y ahí sí se ve:
// Baffy comprueba con el cuerpo que el ejercicio se hace bien y busca la varilla en la imagen parada (de frente).
// Si no la encuentra, al terminar el jugador la marca con el dedo. Ejercicios y textos sin validar por un profesor.
const EXERCISES = {
  pausa: { title: "La pausa", image: "Subes, paras un segundo arriba del todo y luego bajas y golpeas.", why: "Ordena la bajada: primero las piernas, luego los brazos.",
           drill: "Cuenta «uno» arriba antes de bajar. Primero sin bola y después con bola.", target: 6 },
  check: { title: "El checkpoint", image: "Subes hasta que las manos llegan a la altura de la cadera y paras ahí, con el palo tumbado.", why: "Controla por dónde sube el palo.",
           drill: "Para un segundo con el palo paralelo al suelo, vuelve a colocarte y repite. No hace falta bola.", target: 6 },
};
const DX = (k) => FAULTS[k] || EXERCISES[k];
// La pausa vale si las manos se quedan quietas arriba al menos 0,6 s. Arriba, el palo se pasa de la horizontal si la cabeza del palo
// queda más de 10° por debajo de las manos. En el checkpoint, el palo va tumbado si no se separa más de 20° de la horizontal, y las manos
// tienen que parar cerca de la altura de la cadera (de 0,35 troncos por encima a 0,3 por debajo). Todo PROVISIONAL.
const PAUSE_MS = 600, PAST_DEG = 10, FLAT_DEG = 20, CP_UP = 0.35, CP_DOWN = 0.3, CP_AWAY = 0.4;
let cp = null; // el checkpoint en marcha: dónde te colocaste y si ya se ha medido esta repetición

function startExercise(k) {
  const E = EXERCISES[k];
  drill = { ex: k, ks: [k], k, target: E.target, done: 0, ok: 0, reps: [], from: swings.length, ended: false, before: { ok: 0, n: 0 } };
  cp = null;
  $("di-over").textContent = `Ejercicio con el palo · ${E.target} repeticiones`;
  $("di-title").textContent = E.title + ".";
  $("di-image").textContent = E.image;
  $("di-drill").textContent = `${E.why} ${E.drill}`;
  $("di-how").textContent = k === "pausa"
    ? "En cada swing miro si paras arriba y, si te grabas de frente, dónde queda el palo: dos pitidos agudos si está bien, uno grave si no."
    : "Cada vez que pares con las manos a la altura de la cadera miro dónde queda el palo: dos pitidos agudos si está bien, uno grave si no.";
  const front = swings.length ? swings[swings.length - 1].faceOn : true;
  $("di-view").textContent = k === "check" && !front ? "Para esto, pon el móvil de frente a ti." : k === "pausa" && !front ? "Desde atrás miro la pausa. Para ver el palo, grábate de frente." : "";
  $("b-drill-go").textContent = `Empezar · ${E.target} repeticiones`;
  show("s-drill-intro");
}

// El palo en una imagen parada: lo busca, lo pinta y lo mide. hands en coordenadas de 0 a 1; arm, los puntos de los brazos (para no confundirlos con el palo).
function shaftOn(img, hands, torso, arm) {
  const W = img.width, H = img.height, ar = W / H;
  const avoid = (arm || []).filter((p, i) => i % 3 === 1 && p.v > 0.3).map((e) => Math.atan2((e.y - hands.y) * H, (e.x - hands.x) * W)); // hacia los codos van los antebrazos
  const r = findShaft(img, hands, torso * H, avoid); // torso viene en alturas de imagen
  return r.found ? { found: true, end: r.end, ...shaftAngle(hands, r.end, ar), sure: r.sure } : { found: false };
}
function shaftStill(img, hands, sh) {
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const x = c.getContext("2d"); x.drawImage(img, 0, 0);
  if (sh && sh.found) paint(x, c.width, c.height, { axis: "shaft", a: [hands, sh.end], cm: sh.deg }, 1, true);
  return c.toDataURL("image/jpeg", 0.85);
}
function repFeedback(ok, bad, sub) {
  drill.done++; if (ok) drill.ok++;
  const tail = `${drill.ok} de ${drill.done} ${DRILL_OK[drill.k]}`;
  if (ok) { tone(988, 110); setTimeout(() => tone(1319, 140), 120); setCam("ok", "check", "Bien", sub ? `${sub} · ${tail}` : tail); }
  else { tone(330, 350); setCam("bad", "x", bad, sub ? `${sub} · ${tail}` : tail); }
  drillHead();
  if (drill.done >= drill.target) setTimeout(endBlock, 1400);
}

// La pausa: el swing se analiza como siempre y aquí se mira la parada y el palo arriba. No cuenta para los fallos de la sesión.
function pauseSwing(sw) {
  swings.pop(); updateCount();
  const holdOk = sw.vals.holdMs >= PAUSE_MS, t = sw.exTop;
  const sh = sw.faceOn && t ? shaftOn(t.img, t.hands, t.torso, t.arm) : null;
  const past = !!(sh && sh.found && sh.below && sh.deg > PAST_DEG);
  const rep = { ok: holdOk && !past, holdMs: sw.vals.holdMs, sh, past, faceOn: sw.faceOn, hands: t && t.hands, img: t && t.img, still: t ? shaftStill(t.img, t.hands, sh) : "", sw };
  rep.mark = !!(sw.faceOn && t && !(sh && sh.found)); // de frente y sin palo visto: se puede marcar con el dedo al terminar
  drill.reps.push(rep);
  if (!holdOk) return repFeedback(false, "No has parado", "Cuenta «uno» arriba antes de bajar");
  if (past) return repFeedback(false, "El palo se pasa", "Arriba el palo se te cae por detrás. Para un poco antes");
  repFeedback(true, "", sh && !sh.found ? "Has parado arriba. No veo bien el palo" : "Has parado arriba. Ahora baja sin prisa");
}

// El checkpoint: no es un swing. Te colocas, subes hasta que las manos llegan a la cadera y paras; ahí se mide.
function trackCheck(lm, ts) {
  const head = vis(lm[NOSE]) ? headPoint(lm) : null;
  const wr = [lm[L_WR], lm[R_WR]].filter((p) => p && (p.visibility ?? 1) > 0.2);
  if (!head || !wr.length) return;
  const hands = wr.length === 2 ? mid(wr[0], wr[1]) : wr[0];
  const hip = mid(lm[L_HIP], lm[R_HIP]), sh = mid(lm[L_SH], lm[R_SH]), torso = torsoLen(lm), ar = (video.videoWidth || 9) / (video.videoHeight || 16);
  if (!cp) cp = { buf: [], rest: null, done: true };
  cp.buf.push({ ts, x: hands.x, y: hands.y }); cp.buf = cp.buf.filter((b) => ts - b.ts < 500);
  const xs = cp.buf.map((b) => b.x), ys = cp.buf.map((b) => b.y);
  const still = cp.buf.length >= 5 && ts - cp.buf[0].ts > 350 && (Math.max(...xs) - Math.min(...xs)) * ar < 0.06 * torso && Math.max(...ys) - Math.min(...ys) < 0.06 * torso;
  const away = cp.rest ? (Math.abs(hands.x - cp.rest.x) * ar) / torso : 0;
  // Colocado: manos juntas y bajas, quietas y delante del cuerpo (en el checkpoint quedan a un lado, fuera de la cadera).
  const centred = (Math.abs(hands.x - hip.x) * ar) / torso < 0.3;
  if (still && centred && hands.y > hip.y - 0.02 && handsApart(lm) < 0.6) {
    if (cp.done || !cp.rest) setCam("ok", "check", "Sube hasta la cadera<br>y para", "Con el palo tumbado, un segundo");
    cp.rest = { x: hands.x, y: hands.y }; cp.done = false;
    return;
  }
  if (!cp.rest || cp.done || !still || away < CP_AWAY || hands.y < sh.y) return;
  // Parado lejos de donde te colocaste y por debajo de los hombros: es el checkpoint.
  cp.done = true;
  const faceOn = (Math.abs(lm[L_SH].x - lm[R_SH].x) * ar) / torso > FACE_ON;
  if (!faceOn) { tone(330, 350); return setCam("bad", "x", "No lo veo desde aquí", "Pon el móvil de frente a ti"); }
  const img = grab(GW), dy = (hands.y - hip.y) / torso; // negativo = manos por encima de la cadera
  const sh0 = shaftOn(img, hands, torso, armPts(lm));
  const high = dy < -CP_UP, low = dy > CP_DOWN, steep = !!(sh0.found && sh0.deg > FLAT_DEG);
  const rep = { ok: !high && !low && !steep, dy, sh: sh0, hands: { x: hands.x, y: hands.y }, img, still: shaftStill(img, hands, sh0), faceOn: true };
  rep.mark = !sh0.found;
  drill.reps.push(rep);
  if (high) return repFeedback(false, "Has parado muy arriba", "Para cuando las manos lleguen a la cadera, con el palo tumbado");
  if (low) return repFeedback(false, "Has parado antes", "Para cuando las manos lleguen a la cadera, con el palo tumbado");
  if (steep) return repFeedback(false, "El palo no va tumbado", sh0.below ? "La cabeza del palo apunta al suelo" : "La cabeza del palo apunta hacia arriba");
  repFeedback(true, "", sh0.found ? "Palo tumbado y a la altura de la cadera. Ese es el sitio" : "Manos a la altura de la cadera. No veo bien el palo");
}

// Al terminar: cuántas bien, la imagen con el palo pintado y, si no se vio el palo, marcarlo con el dedo.
function verdict(rep, k) {
  if (!rep.sh || !rep.sh.found) return rep.faceOn ? "No he visto el palo" : "Desde atrás solo miro la pausa";
  if (k === "pausa") return rep.past ? `Arriba el palo se pasa de la horizontal (${rep.sh.deg}° por debajo)` : `Arriba el palo no se pasa de la horizontal (${rep.sh.deg}° ${rep.sh.below ? "por debajo" : "por encima"})`;
  return rep.sh.deg > FLAT_DEG ? `El palo va ${rep.sh.deg}° separado del suelo` : `Palo tumbado: ${rep.sh.deg}° con el suelo`;
}
function shaftSummary(d) {
  const seen = d.reps.filter((r) => r.sh && r.sh.found);
  if (!seen.length) return "";
  if (d.k === "pausa") { const past = seen.filter((r) => r.past).length; return past ? `El palo se pasa de la horizontal en ${past} de ${seen.length}.` : `El palo no se pasa de la horizontal en ninguna de ${seen.length}.`; }
  const flat = seen.filter((r) => r.sh.deg <= FLAT_DEG).length; return `El palo va tumbado en ${flat} de ${seen.length}.`;
}
function showRep(rep, label) {
  const c = $("dr-canvas"), i = new Image();
  i.onload = () => {
    c.width = i.width; c.height = i.height; c.getContext("2d").drawImage(i, 0, 0);
    const box = c.parentElement.getBoundingClientRect(), sc = Math.min(box.width / i.width, box.height / i.height);
    c.style.width = i.width * sc + "px"; c.style.height = i.height * sc + "px"; c.style.top = (box.height - i.height * sc) / 2 + "px"; c.style.left = (box.width - i.width * sc) / 2 + "px";
    const bg = c.parentElement.querySelector(".replay-bg"); if (bg) bg.src = rep.still;
  };
  i.src = rep.still; $("dr-cap").textContent = label || "";
}
function exerciseResult() {
  const d = drill, E = EXERCISES[d.k];
  const log = { k: d.k, n: d.done, ok: d.ok, before: d.before, ex: true, shaft: shaftSummary(d) };
  if (!d.log) { d.log = log; drillLog.push(log); } else Object.assign(d.log, log); // al marcar el palo se actualiza el mismo
  saveBlocks();
  $("dr-over").textContent = `Ejercicio · ${E.title}`;
  $("dr-title").textContent = `${d.ok} de ${d.done} ${DRILL_OK[d.k]}.`;
  $("dr-lead").textContent = [shaftSummary(d), d.reps.some((r) => r.mark) ? "En alguna no he visto bien el palo: márcalo tú con el dedo." : ""].filter(Boolean).join(" ");
  $("dr-dots").innerHTML = d.reps.map((r) => `<i class="${r.ok ? "ok" : ""}"></i>`).join("");
  const toMark = d.reps.filter((r) => r.mark && r.img);
  const hero = toMark[0] || d.reps.find((r) => r.ok && r.sh && r.sh.found) || d.reps.find((r) => r.sh && r.sh.found) || d.reps.find((r) => r.still);
  $("dr-hero").hidden = !hero; $("b-dr-replay").hidden = true; replayToken++;
  if (hero) showRep(hero, toMark[0] ? "No veo bien el palo" : verdict(hero, d.k));
  $("dr-btns").innerHTML = (toMark.length ? `<button class="btn" id="b-dr-mark">Marcar el palo con el dedo</button>` : "") +
    `<button class="btn ${toMark.length ? "ghost" : ""}" id="b-dr-again">Otras ${E.target}</button><button class="btn ghost" id="b-dr-end">Terminar</button>`;
  if ($("b-dr-mark")) $("b-dr-mark").onclick = () => markShaft(toMark[0]);
  $("b-dr-again").onclick = () => startExercise(d.k);
  $("b-dr-end").onclick = () => { drill = null; cp = null; drillHead(); renderSummary(); };
  show("s-drill-result");
}
// Marcar el palo: con la imagen parada, un toque en la cabeza del palo. Las manos ya las sé.
function markShaft(rep) {
  showRep(rep, "Toca la cabeza del palo");
  $("b-dr-mark").textContent = "Toca la cabeza del palo en la imagen"; $("b-dr-mark").disabled = true;
  const c = $("dr-canvas");
  c.onclick = (e) => {
    const r = c.getBoundingClientRect(), end = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    c.onclick = null;
    rep.sh = { found: true, end, marked: true, ...shaftAngle(rep.hands, end, c.width / c.height) };
    rep.mark = false;
    if (drill.k === "pausa") { rep.past = rep.sh.below && rep.sh.deg > PAST_DEG; const ok = rep.holdMs >= PAUSE_MS && !rep.past; if (ok !== rep.ok) { drill.ok += ok ? 1 : -1; rep.ok = ok; } }
    else { const ok = rep.dy >= -CP_UP && rep.dy <= CP_DOWN && rep.sh.deg <= FLAT_DEG; if (ok !== rep.ok) { drill.ok += ok ? 1 : -1; rep.ok = ok; } }
    rep.still = shaftStill(rep.img, rep.hands, rep.sh);
    exerciseResult();
    if (!drill.reps.some((x) => x.mark)) showRep(rep, verdict(rep, drill.k));
  };
}

// Los bloques quedan guardados con la sesión (para la portada y la conversación).
function saveBlocks() {
  const all = loadSessions(), i = all.findIndex((s) => s.id === sessionId);
  if (i >= 0) { all[i].blocks = drillLog; localStorage.setItem("baffy.sessions", JSON.stringify(all)); }
}

// ---------- antes de empezar: la vista que falta y lo que ya sé ----------
// Desde dónde te grabas. Baffy lo reconoce solo al verte; esto sirve para decirte dónde poner el móvil y qué va a mirar.
const VISTA_HELP = { side: "Miro tu espalda, los brazos, la rodilla, la cabeza, la cadera, las manos y cómo terminas.",
                     front: "Miro tu cabeza, tu cadera, el giro, el brazo tras el golpe y tu ritmo." };
function setVista(v) {
  v = v === "front" ? "front" : "side"; localStorage.setItem("baffy.vista", v);
  document.querySelectorAll("#vista-choice button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.vista === v)));
  $("vista-help").textContent = VISTA_HELP[v];
  $("tip-view").textContent = v === "side" ? "A un par de pasos, detrás de ti, mirando al objetivo" : "A un par de pasos, de frente a ti";
}
document.querySelectorAll("#vista-choice button").forEach((b) => (b.onclick = () => setVista(b.dataset.vista)));
function setupView() {
  const sess = loadSessions().slice(-3), front = sess.some((x) => x.vista === "de frente"), side = sess.some((x) => x.vista === "desde atrás");
  const want = !sess.length ? "" : !side ? "side" : !front ? "front" : "";
  $("view-ask").textContent = want === "side" ? "Hoy grábate desde atrás: me falta ver tu postura y si te acercas a la bola." : want === "front" ? "Hoy grábate de frente: me falta ver tu cadera y tu ritmo." : "";
  setVista(want || localStorage.getItem("baffy.vista") || "side");
  const h = localStorage.getItem("baffy.height"), known = !!(h && localStorage.getItem("baffy.hand"));
  $("row-known").hidden = !known; $("row-hand").hidden = known; $("row-height").hidden = known;
  if (known) $("known-text").textContent = `${hand === "left" ? "Zurdo" : "Diestro"} · ${h} cm`;
}
$("b-known").onclick = () => { $("row-known").hidden = true; $("row-hand").hidden = false; $("row-height").hidden = false; };

// ---------- tus sesiones ----------
// Al cerrar el resumen se guarda el vídeo clave de la sesión (las diez últimas) para volver a verlo desde el perfil.
const HIST = 10;
function keepSession(hero, title, lead) {
  if (!hero || !hero.clip) return;
  let h = []; try { h = JSON.parse(localStorage.getItem("baffy.hist") || "[]"); } catch {}
  h = h.filter((x) => x.id !== sessionId);
  h.push({ id: sessionId, n: swings.length, title });
  const drop = h.length > HIST ? h.splice(0, h.length - HIST) : [];
  localStorage.setItem("baffy.hist", JSON.stringify(h));
  window.BaffyProfile?.mediaPut?.("session:" + sessionId, { clip: hero.clip, title, lead, over: $("sum-over").textContent });
  drop.forEach((x) => window.BaffyProfile?.mediaPut?.("session:" + x.id, null));
}
const pastView = { scr: $("s-past"), canvas: $("ps-canvas"), cap: $("ps-cap"), again: $("b-ps-replay"), reveal: false };
let pastBack = "s-profile";
window.BaffyPast = async (id, back) => {
  const d = await window.BaffyProfile?.mediaGet?.("session:" + id);
  if (!d) return;
  pastBack = back || "s-profile";
  $("ps-over").textContent = (d.over || "") + " · " + new Date(id).toLocaleDateString("es-ES", { day: "numeric", month: "long" });
  $("ps-title").textContent = d.title || ""; $("ps-lead").textContent = d.lead || "";
  const sw = { clip: d.clip };
  $("b-ps-replay").onclick = () => playClip(sw, pastView);
  show("s-past"); playClip(sw, pastView);
};
$("b-ps-back").onclick = () => { if (pastBack === "s-profile" && window.BaffyProfile) window.BaffyProfile.open(); else show(pastBack); };

// ---------- portada viva ----------
// Sin sesiones, la portada de siempre. Con sesiones: tu última imagen, lo que estás trabajando, cómo fue la última vez y tu clase.
const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
async function renderHome() {
  const sess = loadSessions(), last = sess[sess.length - 1], s = $("s-intro");
  const live = !!(last && last.n);
  s.classList.toggle("live", live); $("home-live").hidden = !live;
  $("b-start").textContent = live ? "Practicar" : "Analizar mi swing";
  if (!live) { $("home-img").hidden = true; return; }
  let focus = []; try { focus = JSON.parse(localStorage.getItem("baffy.focus") || "[]"); } catch {}
  const k = focus.find((x) => FAULTS[x] && (last.seen || []).some((f) => f.k === x)) || (last.seen && last.seen[0] && last.seen[0].k);
  const day0 = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const days = Math.round((day0(Date.now()) - day0(last.id)) / 864e5);
  const when = days <= 0 ? "Hoy" : days === 1 ? "Ayer" : `Hace ${days} días`;
  const blk = (last.blocks || []).slice(-1)[0];
  const res = blk ? `${blk.ok} de ${blk.n} ${DRILL_OK[blk.k]} en el bloque`
    : last.seen && last.seen.length && FAULTS[last.seen[0].k] ? `${FAULTS[last.seen[0].k].seen.toLowerCase()} en ${last.seen[0].count} de ${last.n}`
    : `${last.n} swings, nada que se repita`;
  let pr = {}; try { pr = JSON.parse(localStorage.getItem("baffy.profile") || "{}") || {}; } catch {}
  let cls = "";
  if (pr.classDay !== null && pr.classDay !== undefined && pr.classDay !== "") {
    const today = new Date().getDay(), until = (pr.classDay - today + 7) % 7;
    cls = `<div><span>Tu clase</span><em>${until === 0 ? "Hoy" : until === 1 ? "Mañana" : "El " + DAYS[pr.classDay]}${until <= 2 && localStorage.getItem("baffy.coach") === "si" ? " · llévale la hoja" : ""}</em></div>`;
  }
  const other = last.vista === "de frente" ? "Hoy grábate desde atrás y miro tu postura." : "Hoy grábate de frente y miro tu cadera.";
  $("home-live").innerHTML = (k && FAULTS[k]
    ? `<p class="over">Estás trabajando</p><p class="home-focus">${lr(FAULTS[k].title)}</p><p class="home-image">${lr(FAULTS[k].image)}</p>`
    : `<p class="over">Tu swing</p><p class="home-focus">La última vez no vi nada que se repitiera</p><p class="home-image">${other}</p>`) +
    `<div class="home-rows"><div><span>Tu última sesión</span><em>${when} · ${res}</em></div>${cls}</div>`;
  const img = await window.BaffyProfile?.mediaGet?.("last");
  $("home-img").hidden = !(img && img.src); if (img && img.src) $("home-img").src = img.src;
}

// ---------- hoja para el profesor ----------
// Una pantalla por sesión para enseñarla en clase: qué vio Baffy, la bola, qué se practicó, cómo va, y lo que diga el profesor.
function openSheet() {
  const n = swings.length, st = sessionStats();
  const front = swings.filter((s) => s.faceOn).length > n / 2;
  const date = new Date().toLocaleDateString("es-ES", { day: "numeric", month: "long" });
  const unit = { up: (v) => `Media: sube ${v} cm`, down: (v) => `Media: baja ${-v} cm`, sway: (v) => `Media: ${v} cm hacia atrás`, hang: () => "La cadera no pasa de donde empezó", close: (v) => `Media: la cadera se acerca ${v} cm a la bola en el golpe`,
                 tall: (v) => `Inclinación media del tronco: ${v}° (referencia 35-45°)`, crouch: (v) => `Inclinación media del tronco: ${v}° (referencia 35-45°)`, turn: (v) => `Arriba los hombros miden el ${v} % de su ancho inicial (medida aproximada)`,
                 wing: (v) => `Codo del brazo de delante tras el golpe: ${v}° de media (estirado, 180°)`, flip: (v) => `Media: las manos llegan ${-v} cm por detrás de donde empezaron` };
  const bg = goodCount() ? bestSwing() : null;
  const goodItem = bg ? `<div class="sheet-item">${bg.imgs[2] ? `<img alt="" src="${bg.imgs[2]}">` : ""}<div><b>Su mejor swing de hoy</b><i>swing ${bg.n}${bg.club ? " · " + clubName(bg.club) : ""}</i>${goodCommon(swings.filter((s) => s.good)).map((t) => `<span>${t}</span>`).join("")}</div></div>` : "";
  const seen = st.seen.map((f) => {
    if (f.k === "tempo") { const t = f.tempo; return `<div class="sheet-item"><div><b>${seenText(f, n, st).name}</b><i>tempo</i><span>Subida ${secs(t.up)} s, bajada ${secs(t.down)} s, relación ${t.ratio.toFixed(1).replace(".", ",")} a 1. La subida varía un ${Math.round(t.spread * 100)} % entre swings.</span></div></div>`; }
    const X = FAULTS[f.k], hit = swings.filter(isFault[f.k]);
    const worst = [...hit].sort((a, b) => (["down", "hang", "tall", "wing", "flip"].includes(f.k) ? a.vals[f.k] - b.vals[f.k] : b.vals[f.k] - a.vals[f.k]))[0];
    const avg = Math.round(hit.reduce((t, s) => t + s.vals[f.k], 0) / hit.length);
    return `<div class="sheet-item">${worst.stills[f.k] ? `<img alt="" src="${worst.stills[f.k]}">` : ""}<div><b>${X.seen}</b><i>${X.tech}</i><span>En ${f.count} de ${n} swings. ${unit[f.k](avg)}.${f.k === "up" && st.both ? " También se acerca a la bola (early extension)." : ""}</span><span>Imagen: swing ${worst.n}.</span></div></div>`;
  }).join("");
  const bc = st.balls, balls = Object.keys(bc).sort((a, b) => bc[b] - bc[a]).map((k) => `<li><b>${BALL_SAY[k]}</b> <span>${bc[k]}</span></li>`).join("") || "<li>No ha dicho hacia dónde fueron.</li>";
  const drills = drillLog.length ? drillLog.map((b) => b.ex ? `<li><b>${DX(b.k).title}.</b> ${b.n} repeticiones, ${b.ok} bien.${b.shaft ? " " + b.shaft : ""}</li>`
      : `<li><b>${lr(FAULTS[b.k].title)}.</b> ${b.n} bolas, ${b.ok} bien (antes del bloque, ${b.before.ok} de ${b.before.n}). ${lr(FAULTS[b.k].drill)}</li>`).join("")
    : st.seen.filter((f) => (chosen || []).includes(f.k)).map((f) => `<li><b>${lr(FAULTS[f.k].title)}.</b> ${lr(FAULTS[f.k].drill)}</li>`).join("");
  $("sheet-body").innerHTML = `
    <div class="sum-head"><p class="over">Hoja para la clase</p><h1>Sesión del ${date}</h1>
    <p class="lead">${n} ${n === 1 ? "swing" : "swings"} · vista ${front ? "de frente" : "de lado"}</p></div>
    <p class="sum-section">Qué vio Baffy</p>
    ${goodItem}${seen || `<div class="sum-card"><p class="sum-note" style="margin:0">${st.enough ? "Nada que se repita." : `Con menos de ${MIN_SWINGS} swings Baffy no afirma nada.`}</p></div>`}
    <p class="sheet-small">Baffy mide la altura de la cabeza y el ritmo; de frente, la cadera a los lados y el giro de hombros; desde atrás, la postura al colocarse y si la cadera se acerca a la bola. Las medidas son aproximadas.</p>
    <p class="sum-section">Cómo salió la bola</p><ul class="sheet-list">${balls}${goodCount() ? `<li>Swings buenos (los marca el jugador): ${goodCount()} de ${n}${clubsToday().length > 1 ? " · " + clubsToday().filter((g) => g.good.length).map((g) => `${g.club ? clubName(g.club) : "sin palo"} ${g.good.length} de ${g.list.length}`).join(", ") : ""}.</li>` : ""}${clubsToday().filter((g) => g.club && paloMeters(sessionId, g.club)).map((g) => `<li>${clubName(g.club)}: media de hoy ${toUnit(paloMeters(sessionId, g.club))} ${unitLabel()}.</li>`).join("")}</ul>
    <p class="sum-section">Qué se practicó</p><ul class="sheet-list">${drills || "<li>Ningún ejercicio elegido.</li>"}</ul>
    <p class="sum-section">Cómo va</p><ul class="sheet-list"><li>${lastNote || "Primera sesión guardada."}</li></ul>`;
  let saved = {}; try { saved = JSON.parse(localStorage.getItem("baffy.coachNote") || "{}"); } catch {}
  $("coach-note").value = saved.text || "";
  show("s-sheet"); $("s-sheet").scrollTop = 0;
}
// La hoja como imagen, para mandarla por WhatsApp o guardarla.
$("b-sheet-send").onclick = async () => {
  const blob = await sheetImage();
  const file = new File([blob], `baffy-sesion-${new Date().toISOString().slice(0, 10)}.png`, { type: "image/png" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: "Mi sesión de Baffy" }); return; } catch { return; } }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};
async function sheetImage() {
  const W = 1080, P = 72, c = document.createElement("canvas"), x = c.getContext("2d");
  c.width = W; c.height = 3000;
  x.fillStyle = "#F6F3EC"; x.fillRect(0, 0, W, c.height);
  let y = P;
  const font = (w, px, serif) => (x.font = `${w} ${px}px ${serif ? "Newsreader, Georgia, serif" : "-apple-system, system-ui, sans-serif"}`);
  const wrap = (t, maxW, lh, color = "#1C1F1A") => { x.fillStyle = color; const words = String(t).split(" "); let line = ""; for (const w of words) { const tl = line ? line + " " + w : w; if (x.measureText(tl).width > maxW && line) { x.fillText(line, P, y); y += lh; line = w; } else line = tl; } if (line) { x.fillText(line, P, y); y += lh; } };
  const load = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  const body = $("sheet-body");
  font(600, 26); x.fillStyle = "#5A5D54"; x.fillText("BAFFY · HOJA PARA LA CLASE", P, y); y += 64;
  font(400, 60, true); wrap(body.querySelector("h1").textContent, W - 2 * P, 70);
  font(400, 30); wrap(body.querySelector(".lead").textContent, W - 2 * P, 40, "#5A5D54"); y += 20;
  const items = [...body.querySelectorAll(".sheet-item")];
  for (const it of items) {
    x.strokeStyle = "#E3DDCF"; x.lineWidth = 2; x.beginPath(); x.moveTo(P, y); x.lineTo(W - P, y); x.stroke(); y += 28;
    const im = it.querySelector("img"), top = y; let tx = P;
    if (im) { const i = await load(im.src); if (i) { const w = 240, h = Math.round((w * 4) / 3); x.save(); x.beginPath(); x.rect(P, y, w, h); x.clip(); const sc = Math.max(w / i.width, h / i.height); x.drawImage(i, P + (w - i.width * sc) / 2, y, i.width * sc, i.height * sc); x.restore(); tx = P + w + 32; } }
    const old = P, maxW = W - tx - P; y = top + 36;
    const txt = (t, w, px, col, lh) => { font(w, px); x.fillStyle = col; const words = t.split(" "); let line = ""; for (const wd of words) { const tl = line ? line + " " + wd : wd; if (x.measureText(tl).width > maxW && line) { x.fillText(line, tx, y); y += lh; line = wd; } else line = tl; } if (line) { x.fillText(line, tx, y); y += lh; } };
    txt(it.querySelector("b").textContent, 700, 34, "#1C1F1A", 44);
    const tech = it.querySelector("i"); if (tech) txt(`(${tech.textContent})`, 400, 26, "#5A5D54", 36);
    it.querySelectorAll("span").forEach((sp) => txt(sp.textContent, 400, 28, "#1C1F1A", 38));
    y = Math.max(y, top + (im ? 340 : 0)) + 20; void old;
  }
  for (const sec of body.querySelectorAll(".sum-section")) {
    const list = sec.nextElementSibling; if (!list || !list.classList.contains("sheet-list")) continue;
    y += 16; font(600, 24); x.fillStyle = "#5A5D54"; x.fillText(sec.textContent.toUpperCase(), P, y); y += 44;
    font(400, 30); list.querySelectorAll("li").forEach((li) => { wrap("· " + li.textContent, W - 2 * P, 42); y += 6; });
  }
  const note = $("coach-note").value.trim();
  if (note) { y += 16; font(600, 24); x.fillStyle = "#5A5D54"; x.fillText("LO QUE DICE MI PROFESOR", P, y); y += 44; font(400, 30); wrap(note, W - 2 * P, 42); }
  y += 40; font(400, 22); x.fillStyle = "#8A8C83"; x.fillText("Medidas aproximadas tomadas con la cámara del móvil.", P, y); y += P;
  const out = document.createElement("canvas"); out.width = W; out.height = y; out.getContext("2d").drawImage(c, 0, 0);
  return new Promise((r) => out.toBlob(r, "image/png"));
}
$("b-sheet-save").onclick = () => {
  const text = $("coach-note").value.trim();
  if (text) localStorage.setItem("baffy.coachNote", JSON.stringify({ text, date: Date.now() })); else localStorage.removeItem("baffy.coachNote");
  show("s-detail");
};
// Lo que dijo el profesor es el tema de la siguiente sesión: se recuerda antes de empezar.
function showCoachTopic() {
  let saved = {}; try { saved = JSON.parse(localStorage.getItem("baffy.coachNote") || "{}"); } catch {}
  $("coach-topic").textContent = saved.text ? `Tema de hoy, de tu profesor: «${saved.text}»` : "";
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
  x.beginPath(); x.arc(mx(now.x) * W, now.y * H, r, 0, Math.PI * 2); x.stroke();
  return c.toDataURL("image/jpeg", 0.8);
}

// ---------- lo que la conversación con Baffy puede leer (baffy.js) ----------
// El catálogo de fallos y el detalle de la sesión que está abierta ahora mismo.
window.BAFFY = {
  faults: Object.fromEntries(Object.entries(FAULTS).map(([k, f]) => [k, { title: f.title, seen: f.seen, image: f.image, ball: f.ball, drill: f.drill }])),
  last() {
    if (!swings.length) return null;
    const st = sessionStats(), t = st.tempo, cnt = (k) => swings.filter(isFault[k]).length;
    return { swings: st.n, suficientes: st.enough, bolas_que_ha_dicho_por_voz: st.balls, bola_y_fallo_en_el_mismo_swing: st.seen.filter((f) => f.k !== "tempo" && ballFit(f.k)).map((f) => { const x = ballFit(f.k); return `${FAULTS[f.k].seen} en ${x.hit} de las ${x.of} ${FIT_END[x.to]}`; }), vistos: st.seen.map((f) => ({ fallo: FAULTS[f.k].seen, veces: f.count })),
             veces_por_medida: Object.fromEntries(Object.keys(isFault).map((k) => [(FAULTS[k] ? FAULTS[k].seen : k) + (DATA_ONLY.has(k) ? " (estimación, no es un fallo confirmado)" : ""), cnt(k)])),
             ritmo: t ? { subida_s: +(t.up / 1000).toFixed(2), bajada_s: +(t.down / 1000).toFixed(2), relacion: +t.ratio.toFixed(1) } : null,
             cabeza_fuera_de_su_altura_cm: st.avg,
             swings_buenos: goodCount() ? { cuantos: goodCount(), en_comun: goodCommon(swings.filter((s) => s.good)), diferencia: goodDiff(swings.filter((s) => s.good), swings.filter((s) => !s.good)) || null } : null,
             desde_atras: (() => { const l = swings.filter((s) => !s.faceOn), md = (k) => { const v = l.map((s) => s.vals[k]).filter((x) => typeof x === "number"); return v.length ? Math.round(median(v)) : null; };
               return l.length ? { espalda_al_colocarse_grados: md("tall"), grados_que_se_endereza_en_el_golpe: md("post"), cabeza_hacia_la_bola_arriba_cm: md("headIn"), cadera_hacia_la_bola_en_el_golpe_cm: md("close"), manos_por_delante_de_los_hombros_al_colocarse_cm: md("reach"), grados_que_cambia_la_espalda_al_subir: md("bend"), manos_sobre_los_hombros_arriba_cm: md("topH"), manos_mas_altas_en_el_golpe_que_al_colocarse_cm: md("handsUp"), rodilla_de_atras_al_colocarse_grados: md("knee"), rodilla_de_atras_arriba_grados: md("kneeTop"), movimiento_de_cadera_tras_el_final_cm: md("bal"), "manos_bajan_por_fuera_de_por_donde_subieron_cm (estimación; negativo = por dentro)": md("over") } : null; })(),
             frente_a_sus_buenos_guardados: likeToday() ? { se_parecen: likeToday().like, de: likeToday().of } : null,
             de_un_swing_a_otro: (() => { const x = spread(swings); return x ? [x.most, x.least].filter(Boolean) : null; })(),
             palos: clubsToday().filter((g) => g.club).map((g) => ({ palo: clubName(g.club), swings: g.list.length, buenos: g.good.length, media_metros: paloMeters(sessionId, g.club) || null })) };
  },
};
// Imágenes paradas de la sesión abierta, para que Baffy las vea al hablar: tu mejor bueno de hoy y el fallo que más se repite.
window.BAFFY.pics = () => {
  if (!swings.length) return Promise.resolve([]);
  const st = sessionStats(), out = [], small = (src) => new Promise((r) => {
    const i = new Image(); i.onerror = () => r(""); i.onload = () => { const k = Math.min(1, 512 / Math.max(i.width, i.height)), c = document.createElement("canvas"); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); r(c.toDataURL("image/jpeg", 0.8).split(",")[1] || ""); }; i.src = src;
  });
  const g = goodCount() ? bestSwing() : null;
  if (g && g.imgs[1]) out.push([`Swing ${g.n}, marcado como bueno por el jugador: arriba del swing.`, g.imgs[1]], [`Swing ${g.n}, marcado como bueno por el jugador: en el golpe.`, g.imgs[2]]);
  const k = st.seen[0] && st.seen[0].k !== "tempo" ? st.seen[0].k : st.early ? st.early.k : null, bad = k && [...swings].reverse().find((s) => s.flags[k] && s.stills[k] && s !== g);
  if (bad) out.push([`Swing ${bad.n}, con el fallo que más se repite hoy («${FAULTS[k].seen}»). La línea y la medida las ha dibujado la app.`, bad.stills[k]]);
  if (!out.length) { const l = swings[swings.length - 1]; if (l.imgs[2]) out.push([`Swing ${l.n}, el último: en el golpe.`, l.imgs[2]]); }
  return Promise.all(out.filter((o) => o[1]).slice(0, 3).map(async ([que, src]) => ({ que, data: await small(src) }))).then((l) => l.filter((o) => o.data));
};

renderHome();
