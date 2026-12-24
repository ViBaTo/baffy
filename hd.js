// Baffy · el vídeo nítido de cada swing
// Las imágenes de cada swing se guardaban a 480 píxeles de ancho porque en bruto no caben en la memoria del móvil.
// Aquí se comprimen como vídeo, con el chip del móvil, al tamaño que da la cámara, y cada imagen conserva su instante exacto:
// así la línea y la marca caen en la misma imagen en la que se midió.
// Al abrir la cámara se prueba solo: comprime unas imágenes, las vuelve a abrir y mira que salgan iguales. Hasta que pasa, no se usa.
// Si el navegador no puede (Safari anterior a 16.4) o algo falla, no se guarda nada y la repetición usa las imágenes de siempre.
const CODECS = [["avc1.64002a", { avc: { format: "avc" } }], ["avc1.4d002a", { avc: { format: "avc" } }], ["vp09.00.41.08", {}], ["vp8", {}]];
const BITRATE = 12e6, KEY_EVERY = 15, MAX_BYTES = 80e6, WAIT = 3000; // bits por segundo; imagen completa cada 15; memoria para toda la sesión; lo más que se espera al codificador, en ms

let enc = null, conf = null, size = "", state = "idle"; // idle → opening → on | off
let buf = null, sinceKey = 0, gen = 0, fails = 0;
const pending = new Map(); // instante → grabación a la que pertenece (el codificador entrega con retraso)
const cv = document.createElement("canvas"), cx = cv.getContext("2d", { alpha: false });
const us = (ts) => Math.round(ts * 1000);

const within = (p, ms = WAIT) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error("tarda demasiado")), ms); })]).finally(() => clearTimeout(t)); };
function drop() { gen++; buf = null; pending.clear(); try { if (enc && enc.state !== "closed") enc.close(); } catch {} enc = null; }
// Se deja de usar en toda la sesión.
export function hdOff() { drop(); state = "off"; }
// Un fallo suelto (al volver de otra app, por ejemplo): se vuelve a abrir y a probar. A la tercera se deja.
function failed() { if (++fails >= 3) return hdOff(); drop(); state = "idle"; size = ""; }
export const hdState = () => (state === "on" ? "vídeo nítido" : state === "off" ? "vídeo normal" : "probando el vídeo");

async function open(video, w, h) {
  drop(); state = "opening"; size = `${w}x${h}`;
  let my = gen;
  if (typeof VideoEncoder === "undefined" || typeof VideoDecoder === "undefined") return hdOff();
  for (const [codec, extra] of CODECS) {
    const c = { codec, width: w, height: h, bitrate: BITRATE, framerate: 30, latencyMode: "quality", ...extra };
    let ok = false; try { ok = (await VideoEncoder.isConfigSupported(c)).supported; } catch {}
    if (my !== gen) return;
    if (!ok) continue;
    try {
      conf = null;
      enc = new VideoEncoder({
        output: (chunk, meta) => {
          if (my !== gen) return;
          if (meta && meta.decoderConfig) { const d = meta.decoderConfig; conf = { codec: d.codec, codedWidth: d.codedWidth || w, codedHeight: d.codedHeight || h, ...(d.description ? { description: copy(d.description) } : {}) }; }
          const rec = pending.get(chunk.timestamp); pending.delete(chunk.timestamp);
          if (!rec) return;
          const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data);
          rec.conf = conf; rec.bytes += data.length; rec.chunks.push({ t: chunk.timestamp, key: chunk.type === "key", data });
        },
        error: () => { if (my === gen && state === "on") failed(); },
      });
      enc.configure(c); cv.width = w; cv.height = h;
      const good = await selfTest(video);
      if (my !== gen) return;
      if (good) { state = "on"; return; }
    } catch { if (my !== gen) return; }
    drop(); my = gen; // este formato no va: se prueba el siguiente
  }
  hdOff();
}
// Comprime cuatro imágenes de la cámara, las abre y compara la última con la original (así se ve también si sale girada o en negro).
async function selfTest(video) {
  const rec = { chunks: [], bytes: 0, conf: null };
  const tiny = document.createElement("canvas"), tx = tiny.getContext("2d", { willReadFrequently: true }); tiny.width = tiny.height = 16;
  const look = (src) => { tx.drawImage(src, 0, 0, 16, 16); return tx.getImageData(0, 0, 16, 16).data; };
  let before = null;
  for (let i = 0; i < 4; i++) {
    cx.drawImage(video, 0, 0, cv.width, cv.height); before = look(cv);
    const f = new VideoFrame(cv, { timestamp: i * 33000 }); pending.set(i * 33000, rec);
    enc.encode(f, { keyFrame: !i }); f.close();
  }
  await within(enc.flush());
  if (rec.chunks.length !== 4 || !rec.conf) return false;
  const rd = hdReader({ chunks: rec.chunks, conf: rec.conf, t0: 0, show: [33000, 66000, 99000] });
  try {
    let n = 0, after = null;
    for (; n < 4; n++) { const f = await rd.next(); if (!f) break; after = look(f); f.close(); }
    if (n < 4) return false;
    let d = 0; for (let i = 0; i < before.length; i++) d += Math.abs(before[i] - after[i]);
    return d / before.length < 12;
  } finally { rd.close(); }
}
const copy = (d) => new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0));

// Prepara el codificador para el tamaño que está dando la cámara.
export function hdReady(video) {
  const w = video.videoWidth & ~1, h = video.videoHeight & ~1;
  if (!w || !h || state === "off" || `${w}x${h}` === size) return;
  open(video, w, h);
}
// Empieza de cero con la imagen de la colocación.
export function hdStart(video, ts) { hdReady(video); if (state !== "on") { buf = null; return; } buf = { chunks: [], bytes: 0, conf: null, w: cv.width, h: cv.height, t0: us(ts) }; sinceKey = KEY_EVERY; hdPush(video, ts); }
// Añade una imagen del swing.
export function hdPush(video, ts) {
  if (!buf || state !== "on") return;
  if ((video.videoWidth & ~1) !== cv.width || (video.videoHeight & ~1) !== cv.height) { buf = null; return; } // la cámara ha cambiado de tamaño a medias
  if (enc.encodeQueueSize > 8) { buf = null; return; } // el móvil no da abasto: mejor la repetición de siempre que frenar el análisis
  try {
    cx.drawImage(video, 0, 0, cv.width, cv.height);
    const f = new VideoFrame(cv, { timestamp: us(ts) }), keyFrame = sinceKey >= KEY_EVERY;
    sinceKey = keyFrame ? 1 : sinceKey + 1;
    pending.set(us(ts), buf);
    try { enc.encode(f, { keyFrame }); } finally { f.close(); }
  } catch { failed(); }
}
// Cierra la grabación: { chunks, conf, w, h, t0, show } o null. show = instantes que se enseñan después de la colocación.
export async function hdTake(times) {
  const rec = buf; buf = null;
  if (!rec || state !== "on") return null;
  const my = gen;
  try { await within(enc.flush()); } catch { if (my === gen) failed(); return null; }
  const show = times.map(us), last = Math.max(rec.t0, ...show);
  const have = new Set(rec.chunks.map((c) => c.t));
  if (!rec.conf || !have.has(rec.t0) || !show.every((t) => have.has(t))) return null;
  const chunks = rec.chunks.slice(0, rec.chunks.findIndex((c) => c.t === last) + 1);
  return { chunks, conf: rec.conf, w: rec.w, h: rec.h, t0: rec.t0, show, bytes: chunks.reduce((s, c) => s + c.data.length, 0) };
}
// Si la sesión es muy larga, los swings más antiguos sin marcar vuelven a la repetición de siempre para no llenar la memoria.
export function hdTrim(swings) {
  let sum = swings.reduce((s, w) => s + (w.clip?.hd?.bytes || 0), 0);
  for (const w of swings) { if (sum <= MAX_BYTES) return; if (w.clip?.hd && !w.good) { sum -= w.clip.hd.bytes; delete w.clip.hd; } }
}

// Lector: next() da la siguiente imagen que toca enseñar (la primera, la colocación). Hay que cerrarla con close().
// Descomprime solo unas pocas por delante, para no gastar memoria.
export function hdReader(hd) {
  const want = new Set([hd.t0, ...hd.show]), q = [];
  let i = 0, done = false, dead = false, wake = null;
  const ring = () => { if (wake) { const w = wake; wake = null; w(); } };
  const dec = new VideoDecoder({
    output: (f) => { if (dead || !want.has(f.timestamp)) f.close(); else q.push(f); ring(); },
    error: () => { dead = true; ring(); },
  });
  const feed = () => {
    while (!dead && i < hd.chunks.length && q.length + dec.decodeQueueSize < 4) {
      const c = hd.chunks[i++];
      dec.decode(new EncodedVideoChunk({ type: c.key ? "key" : "delta", timestamp: c.t, data: c.data }));
      if (i === hd.chunks.length) dec.flush().then(() => { done = true; ring(); }, () => { dead = true; ring(); });
    }
  };
  dec.ondequeue = () => { try { feed(); } catch { dead = true; } ring(); };
  const close = () => { dead = true; q.splice(0).forEach((f) => f.close()); try { if (dec.state !== "closed") dec.close(); } catch {} ring(); };
  try { dec.configure({ ...hd.conf, optimizeForLatency: true }); } catch { dead = true; }
  return {
    close,
    async next() {
      const until = performance.now() + 2000;
      while (!q.length) {
        if (dead || done || performance.now() > until) return null;
        try { feed(); } catch { return null; }
        if (!q.length) await new Promise((r) => { wake = r; setTimeout(r, 60); });
      }
      const f = q.shift(); try { feed(); } catch {}
      return f;
    },
  };
}
