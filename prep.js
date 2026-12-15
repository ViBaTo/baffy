// Antes de golpear: lo básico de la colocación, dibujado a tinta como el swing de referencia.
// Dónde va la bola según el palo (la bola se mueve al elegir palo) y cómo se coge el palo.
// Pantalla propia y archivo propio para no tocar el resto de la app.
const $ = (id) => document.getElementById(id);
const go = (id) => document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === id));

// Medidas sobre el dibujo ref/pies.jpg (1456 x 819): golfista diestro mirando hacia arriba, objetivo a la izquierda.
// Pie izquierdo (el de delante): cara interior del talón en x = 552. Centro entre los pies: x = 728.
// Una pulgada (2,5 cm) son unos 29 px a esta escala.
const HEEL = 552, MID = 728, BALL_Y = 205;
const CLUBS = [
  { k: "driver", name: "Driver", x: 556,
    text: "A la altura de la cara interior del talón izquierdo. Es lo más adelantada que va la bola: el driver le pega subiendo." },
  { k: "madera", name: "Madera", x: 584,
    text: "Un dedo por detrás del talón izquierdo. Casi como el driver, un poco más atrás." },
  { k: "hibrido", name: "Híbrido", x: 606,
    text: "Dos dedos por detrás del talón izquierdo. Aún adelantada, pero ya no tanto." },
  { k: "hierro5", name: "Hierro 5", x: 634,
    text: "Unos cinco centímetros por dentro del talón izquierdo. Los hierros largos van algo adelantados." },
  { k: "hierro7", name: "Hierro 7", x: 704,
    text: "Un poco por delante del centro. Los hierros medios bajan a la bola y luego tocan el suelo." },
  { k: "wedge", name: "Wedge", x: MID,
    text: "En el centro, entre los dos pies. Los palos cortos van en medio para pegar primero a la bola." },
];

const sec = document.createElement("section");
sec.id = "s-prep"; sec.className = "screen ref prep";
sec.innerHTML = `
  <div class="top-bar"><button class="back" id="b-prep-back" aria-label="Volver"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><p class="over">Antes de golpear</p><span class="back"></span></div>
  <h1 class="ref-title">Dónde va la bola</h1>
  <p class="lead ref-lead">Cuanto más largo es el palo, más adelantada va la bola. Elige un palo y mira dónde queda.</p>
  <div class="ref-frame prep-frame">
    <svg viewBox="290 120 880 680" role="img" aria-label="Los dos pies vistos desde arriba y la bola">
      <image href="ref/pies.jpg" width="1456" height="819"/>
      <g class="prep-target" transform="translate(330 180)">
        <path d="M150 0H8M30 -16L8 0l22 16" fill="none" stroke="#1C1F1A" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="0" y="54" class="prep-svg-label">Objetivo</text>
      </g>
      <line x1="${MID}" y1="250" x2="${MID}" y2="790" class="prep-mid"/>
      <line x1="${HEEL}" y1="250" x2="${HEEL}" y2="790" class="prep-heel"/>
      <g id="prep-ball" style="transform:translateX(${MID}px)">
        <line x1="0" y1="${BALL_Y + 34}" x2="0" y2="790" class="prep-guide"/>
        <circle cx="0" cy="${BALL_Y}" r="30" fill="#FBF9F3" stroke="#1C1F1A" stroke-width="3.5"/>
        <path d="M-15 ${BALL_Y + 18}a30 30 0 0 0 38 -10" fill="none" stroke="#1C1F1A" stroke-width="2" opacity=".55"/>
        <g fill="#1C1F1A" opacity=".45"><circle cx="-8" cy="${BALL_Y - 8}" r="2.4"/><circle cx="4" cy="${BALL_Y - 11}" r="2.4"/><circle cx="12" cy="${BALL_Y - 1}" r="2.4"/><circle cx="-2" cy="${BALL_Y + 2}" r="2.4"/><circle cx="-13" cy="${BALL_Y + 3}" r="2.4"/><circle cx="7" cy="${BALL_Y + 10}" r="2.4"/></g>
      </g>
    </svg>
  </div>
  <div class="prep-clubs" role="group" aria-label="Palo">
    ${CLUBS.map((c) => `<button data-club="${c.k}" aria-pressed="false">${c.name}</button>`).join("")}
  </div>
  <p class="prep-club-text" id="prep-club-text" aria-live="polite"></p>
  <p class="note ref-note">Visto desde arriba, para un jugador diestro. La línea continua es el talón izquierdo; la de puntos, el centro entre los pies. Si eres zurdo, es lo mismo con el pie derecho.</p>
  <h1 class="ref-title prep-h2">Cómo se coge el palo</h1>
  <p class="lead ref-lead">Las manos son lo único que toca el palo. Primero la izquierda, luego la derecha encima.</p>
  <div class="ref-frame"><img src="ref/agarre-izquierda.jpg" alt="La mano izquierda: el palo cruza los dedos y la mano se cierra" loading="lazy"></div>
  <p class="prep-club-text"><b>1. La mano izquierda.</b> El palo cruza la base de los dedos, no la palma. Al cerrar la mano, desde arriba te ves dos nudillos y el pulgar queda sobre el palo.</p>
  <div class="ref-frame"><img src="ref/agarre-manos.jpg" alt="Las dos manos juntas en el palo, la derecha debajo de la izquierda" loading="lazy"></div>
  <p class="prep-club-text"><b>2. La mano derecha.</b> Va justo debajo y tapa el pulgar izquierdo. Las dos manos quedan pegadas, como una sola.</p>
  <p class="prep-club-text"><b>3. La fuerza.</b> Aprieta lo justo para que el palo no se escape, como si sujetaras un pájaro sin hacerle daño.</p>
  <p class="note ref-note">Para un jugador diestro. Si eres zurdo, cambia las manos.</p>`;
document.body.insertBefore(sec, document.querySelector("body > script"));

const ball = $("prep-ball");
function setClub(k) {
  const c = CLUBS.find((x) => x.k === k) || CLUBS[5];
  ball.style.transform = `translateX(${c.x}px)`;
  $("prep-club-text").textContent = c.text;
  sec.querySelectorAll("[data-club]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.club === c.k)));
}
sec.querySelectorAll("[data-club]").forEach((b) => (b.onclick = () => setClub(b.dataset.club)));
setClub("hierro7");

let from = "s-intro";
function open() {
  const cur = document.querySelector(".screen.active");
  from = cur && cur.id !== "s-prep" ? cur.id : "s-intro";
  go("s-prep");
  sec.scrollTop = 0;
}
$("b-prep-back").onclick = () => go(from);

// Enlace en la portada, debajo de "Ver el swing bien hecho" (o de "Pregúntale a Baffy" si no está).
function addLink() {
  const after = document.getElementById("b-ref") || document.querySelector("#s-intro [data-ask]");
  if (!after || document.getElementById("b-prep")) return;
  const link = document.createElement("button");
  link.className = "link-btn ask-link"; link.id = "b-prep"; link.textContent = "La bola y el agarre";
  after.after(link);
  link.onclick = open;
}
addLink();
setTimeout(addLink, 0);
window.BaffyPrep = { open };
