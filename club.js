// Baffy · ver el palo en una imagen parada.
// Solo sirve con el palo quieto o casi (la pausa arriba, el checkpoint): en movimiento, a 30 o 60 imágenes por segundo, sale borroso.
// Busca la varilla como una línea recta y fina que sale de las manos: para cada dirección, recorre la línea desde cerca de las manos
// hacia fuera y compara cada punto con los de los lados. Una varilla da una diferencia de luz del mismo signo a lo largo de toda la línea.
// Devuelve dónde acaba lo que ha visto (la cabeza del palo, más o menos) y lo seguro que está. Sin probar con muchas luces y fondos:
// si no lo ve claro, dice que no lo ha encontrado y el jugador lo marca con el dedo. Con las manos en el palo, la varilla suele ser
// la línea más marcada que sale de ellas (14 de 14 en los vídeos de Vicente); lejos de un palo, confunde bordes con varillas.

// src: un canvas con la imagen. hands: manos en coordenadas de 0 a 1. torsoPx: largo del tronco en píxeles de esa imagen.
// avoid: direcciones (en radianes, en la imagen) que no pueden ser el palo, como la de los antebrazos.
export function findShaft(src, hands, torsoPx, avoid = []) {
  const W = src.width, H = src.height;
  if (!W || !H || !hands || !(torsoPx > 10)) return { found: false };
  const d = src.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const lum = (x, y) => { const i = ((y | 0) * W + (x | 0)) * 4; return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; };
  const hx = hands.x * W, hy = hands.y * H;
  const r0 = 0.3 * torsoPx, r1 = 2.1 * torsoPx, step = 1.5, off = 2;
  const near = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  // Las muñecas del modelo no caen justo sobre la varilla: se prueba cada dirección también un poco desplazada a los lados.
  const shift = Math.max(6, 0.08 * torsoPx);
  const rays = [];
  for (let deg = 0; deg < 360; deg += 1) {
    const a = (deg * Math.PI) / 180;
    if (avoid.some((b) => near(a, b) < (20 * Math.PI) / 180)) continue;
    const cx = Math.cos(a), cy = Math.sin(a), nx = -cy, ny = cx;
    let bestRay = null;
    for (let o = -shift; o <= shift; o += 1.5) {
      const ox = hx + nx * o, oy = hy + ny * o, prof = [];
      for (let r = r0; r <= r1; r += step) {
        const x = ox + cx * r, y = oy + cy * r;
        if (x < off + 1 || y < off + 1 || x > W - off - 2 || y > H - off - 2) break;
        prof.push(lum(x, y) - (lum(x + nx * off, y + ny * off) + lum(x - nx * off, y - ny * off)) / 2);
      }
      if (prof.length < 12) continue;
      const ray = rayScore(prof, r0, step, torsoPx);
      if (ray && (!bestRay || ray.score > bestRay.score)) bestRay = { ...ray, a, o };
    }
    if (bestRay) rays.push(bestRay);
  }
  if (!rays.length) return { found: false };
  const sorted = [...rays].sort((p, q) => q.score - p.score), best = sorted[0];
  const med = sorted[Math.floor(sorted.length / 2)].score || 0.01;
  const ratio = best.score / med;
  const found = best.mean >= 6 && best.cons >= 0.55 && best.len >= 0.4 * torsoPx && ratio >= 2.5;
  const bx = hx - Math.sin(best.a) * best.o, by = hy + Math.cos(best.a) * best.o;
  const ex = bx + Math.cos(best.a) * best.len, ey = by + Math.sin(best.a) * best.len;
  return { found, end: { x: ex / W, y: ey / H }, angle: best.a, len: best.len / torsoPx, sure: +ratio.toFixed(1) };
}

// Lo bien que una línea parece una varilla: la misma diferencia de luz con sus lados a lo largo de un buen trozo.
function rayScore(prof, r0, step, torsoPx) {
  const sum = prof.reduce((s, v) => s + v, 0), sg = Math.sign(sum) || 1;
  // Puede empezar un poco separada de las muñecas (el guante y la mano tapan la empuñadura).
  let start = -1, end = 0;
  for (let i = 0; i + 8 <= prof.length; i++) {
    let m = 0; for (let j = i; j < i + 8; j++) if (Math.sign(prof[j]) === sg && Math.abs(prof[j]) > 4) m++;
    if (m >= 6) { if (start < 0) start = i; end = i + 8; }
    else if (start < 0 ? i > 24 : i > end + 6) break;
  }
  if (start < 0) return null;
  const part = prof.slice(start, end);
  const mean = (part.reduce((s, v) => s + v, 0) / part.length) * sg;
  const cons = part.filter((v) => Math.sign(v) === sg && Math.abs(v) > 4).length / part.length;
  const len = r0 + end * step;
  return { mean, cons, len, score: Math.max(0, mean) * cons * Math.sqrt(len / torsoPx) };
}

// Grados del palo con la horizontal (0 = paralelo al suelo, 90 = vertical) y si la cabeza queda por debajo de las manos.
export function shaftAngle(hands, end, ar) {
  const dx = (end.x - hands.x) * ar, dy = end.y - hands.y;
  return { deg: Math.round((Math.atan2(Math.abs(dy), Math.abs(dx)) * 180) / Math.PI), below: dy > 0 };
}
