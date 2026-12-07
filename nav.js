// Barra de pestañas de abajo: Inicio, Swing, Baffy y Perfil.
// Va en su propio archivo para no tocar las pantallas: mira qué pantalla está activa y se enciende solo en las cuatro de arriba del todo.
const $ = (id) => document.getElementById(id);
const TABS = [
  { k: "home", label: "Inicio", screen: "s-intro",
    icon: `<path class="fill" d="M4 10.5L12 4l8 6.5V19a1 1 0 01-1 1h-4.5v-6h-5v6H5a1 1 0 01-1-1z"/>` },
  { k: "swing", label: "Swing", screen: "s-setup",
    icon: `<rect class="fill" x="3" y="6.5" width="13" height="11" rx="2.5"/><path d="M16 10.5l5-3v9l-5-3"/>` },
  { k: "baffy", label: "Baffy", screen: "s-ask",
    icon: `<path class="fill" d="M5 5.5h14a1.5 1.5 0 011.5 1.5v8.5A1.5 1.5 0 0119 17h-8l-4.5 3.5V17H5a1.5 1.5 0 01-1.5-1.5V7A1.5 1.5 0 015 5.5z"/>` },
  { k: "profile", label: "Perfil", screen: "s-profile",
    icon: `<circle class="fill" cx="12" cy="8.5" r="3.8"/><path class="fill" d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6z"/>` },
];
const SCREENS = Object.fromEntries(TABS.map((t) => [t.screen, t.k]));

const nav = document.createElement("nav");
nav.className = "tabs"; nav.setAttribute("aria-label", "Secciones de Baffy");
nav.innerHTML = TABS.map((t) => `<button data-tab="${t.k}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${t.icon}</svg><span>${t.label}</span></button>`).join("");
document.body.appendChild(nav);

const active = () => document.querySelector(".screen.active");
const go = (id) => document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === id));
const GO = {
  home: () => go("s-intro"),
  swing: () => $("b-start").click(), // mismo arranque que el botón de la portada (desbloquea el sonido en iPhone)
  baffy: () => { const b = document.querySelector("#s-intro [data-ask]"); if (b) b.click(); },
  profile: () => (window.BaffyProfile && window.BaffyProfile.open ? window.BaffyProfile.open("s-intro") : null),
};
nav.querySelectorAll("button").forEach((b) => (b.onclick = () => {
  const k = b.dataset.tab, s = active();
  if (s && SCREENS[s.id] === k) { s.scrollTo({ top: 0, behavior: "smooth" }); return; } // tocar la pestaña en la que estás sube arriba, como en iOS
  GO[k]();
}));

function sync() {
  const s = active(), k = s && SCREENS[s.id];
  const locked = !!document.querySelector("#s-intro.locked"); // sin invitación no se ve la barra
  document.body.classList.toggle("tabs-on", !!k && !locked);
  nav.classList.toggle("on-dark", !!(s && s.classList.contains("dark")));
  const drawer = $("ask-drawer"), sheet = $("ask-sheet");
  document.body.classList.toggle("tabs-cover", k === "baffy" && ((drawer && drawer.classList.contains("open")) || (sheet && !sheet.hidden)));
  nav.querySelectorAll("button").forEach((b) => (b.dataset.tab === k ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
}
new MutationObserver(sync).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class", "hidden"], childList: true });
sync();
