// El swing de referencia: el golfista dibujado haciendo el swing bien hecho.
// Pantalla propia y archivo propio para no tocar el resto de la app.
const $ = (id) => document.getElementById(id);
const go = (id) => document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === id));

const sec = document.createElement("section");
sec.id = "s-ref"; sec.className = "screen ref";
sec.innerHTML = `
  <div class="top-bar"><button class="back" id="b-ref-back" aria-label="Volver"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><p class="over">El swing bien hecho</p><span class="back"></span></div>
  <div class="ref-speed ref-view" role="group" aria-label="Palo">
    <button data-club="driver" aria-pressed="true">Driver</button>
    <button data-club="hierro" aria-pressed="false">Hierro 7</button>
  </div>
  <div class="ref-speed ref-view" role="group" aria-label="Vista">
    <button data-view="frente" aria-pressed="true">De frente</button>
    <button data-view="atras" aria-pressed="false">Desde atrás</button>
  </div>
  <div class="ref-frame"><video id="ref-video" src="ref/driver-frente.mp4" poster="ref/driver-frente.jpg" playsinline muted loop preload="metadata"></video></div>
  <div class="ref-speed" role="group" aria-label="Velocidad">
    <button data-rate="1" aria-pressed="true">Normal</button>
    <button data-rate="0.5" aria-pressed="false">Lento</button>
    <button data-rate="0.25" aria-pressed="false">Muy lento</button>
  </div>
  <h1 class="ref-title" id="ref-title"></h1>
  <p class="lead ref-lead" id="ref-lead"></p>
`;
document.body.insertBefore(sec, document.querySelector("body > script"));

const v = $("ref-video");
const VIEWS = {
  driver: {
    frente: { src: "ref/driver-frente", title: "Driver, de frente",
      lead: "Fíjate en tres cosas: los hombros giran hasta dar la espalda al objetivo, las manos llegan al golpe por delante de la bola y acaba de pie, en equilibrio, mirando al objetivo." },
    atras: { src: "ref/driver-atras", title: "Driver, desde atrás",
      lead: "Fíjate en tres cosas: sigue inclinado desde la cadera hasta después del golpe, la cadera no se acerca a la bola y la cabeza no sube. Solo se levanta cuando la bola ya ha salido." },
  },
  hierro: {
    frente: { src: "ref/hierro-frente", title: "Hierro 7, de frente",
      lead: "Fíjate en tres cosas: la bola está casi en el centro y los pies más juntos que con el driver, el palo pega primero a la bola y después roza el suelo, y acaba con el peso en el pie izquierdo." },
    atras: { src: "ref/hierro-atras", title: "Hierro 7, desde atrás",
      lead: "Fíjate en tres cosas: está más cerca de la bola que con el driver, sigue inclinado desde la cadera hasta después del golpe y solo se levanta cuando la bola ya ha salido." },
  },
};
let club = "driver", view = "frente";
function setView(c, k) {
  club = VIEWS[c] ? c : "driver"; view = VIEWS[club][k] ? k : "frente";
  const o = VIEWS[club][view];
  $("ref-title").textContent = o.title; $("ref-lead").textContent = o.lead;
  sec.querySelectorAll("[data-view]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.view === view)));
  sec.querySelectorAll("[data-club]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.club === club)));
  if (!v.src.endsWith(o.src + ".mp4")) {
    const rate = v.playbackRate;
    v.poster = o.src + ".jpg"; v.src = o.src + ".mp4"; v.playbackRate = rate;
    if (sec.classList.contains("active")) v.play().catch(() => {});
  }
}
sec.querySelectorAll("[data-club]").forEach((b) => (b.onclick = () => setView(b.dataset.club, view)));
sec.querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => setView(club, b.dataset.view)));
setView("driver", "frente");
let from = "s-intro";
function open() {
  const cur = document.querySelector(".screen.active");
  from = cur && cur.id !== "s-ref" ? cur.id : "s-intro";
  go("s-ref");
  v.currentTime = 0;
  v.play().catch(() => {});
}
$("b-ref-back").onclick = () => { v.pause(); go(from); };
sec.querySelectorAll("[data-rate]").forEach((b) => (b.onclick = () => {
  v.playbackRate = Number(b.dataset.rate);
  sec.querySelectorAll("[data-rate]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  v.play().catch(() => {});
}));
v.onclick = () => (v.paused ? v.play().catch(() => {}) : v.pause());

// Enlace en la portada, debajo de "Pregúntale a Baffy".
const ask = document.querySelector("#s-intro [data-ask]");
if (ask) {
  const link = document.createElement("button");
  link.className = "link-btn ask-link"; link.id = "b-ref"; link.textContent = "Ver el swing bien hecho";
  ask.after(link);
  link.onclick = open;
}
window.BaffyRef = { open };
