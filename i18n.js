// Baffy · idiomas (español e inglés).
// Baffy se escribe en español: todos los textos de app.js, profile.js, baffy.js e index.html siguen en español.
// Este archivo, cargado antes que nada, pasa al inglés lo que se ve cuando el idioma es inglés:
//  · el texto de la página (y los cambios que van llegando), con aria-label, placeholder, title y alt;
//  · lo que se dibuja en un lienzo (hoja del profesor, ficha, antes y después), lo que se comparte y lo que se copia;
//  · las fechas ("es-ES" pasa a inglés).
// El idioma: el que se elija en la app (baffy.lang); si no, el del dispositivo (español si es español, inglés si no).
// ?lang=en o ?lang=es en la dirección lo fija (sirve para mandar el enlace ya en inglés).
// Cómo añadir un texto nuevo: escríbelo en español en el código y añade su traducción en EN, abajo.
//  · {} es cualquier trozo (se traduce también si está en la lista) y {n} un número.
//  · Si un texto no está, se intenta por partes: separado por " · ", por frases y sin el punto final.
//  · Lo que no está en la lista se queda en español. Para encontrarlo: abre la app con ?lang=en y en la consola
//    escribe BaffyMissing(): lista los textos en español que hay ahora en la pantalla (y los dibujados en lienzos).
(() => {
  const KEY = "baffy.lang";
  const q = new URLSearchParams(location.search).get("lang");
  if (q === "es" || q === "en") { try { localStorage.setItem(KEY, q); } catch {} }
  let saved = null; try { saved = localStorage.getItem(KEY); } catch {}
  const device = (navigator.languages && navigator.languages[0]) || navigator.language || "es";
  const LANG = saved === "es" || saved === "en" ? saved : /^es\b/i.test(device) ? "es" : "en";
  // Para las fechas en inglés: el inglés del dispositivo si lo es (en-GB, en-US...), si no inglés de EE. UU.
  const LOCALE = LANG === "en" ? (/^en\b/i.test(device) ? device : "en-US") : "es-ES";
  document.documentElement.lang = LANG;

  const setLang = (l) => { try { localStorage.setItem(KEY, l); } catch {} const u = new URL(location.href); u.searchParams.delete("lang"); location.replace(u.toString()); };
  window.BaffyLang = LANG;
  window.BaffyLocale = LOCALE;
  window.BaffySetLang = setLang;
  // El botón de idioma: cualquier elemento con data-lang-switch cambia al otro idioma y recarga.
  // data-lang-name enseña el idioma actual; data-lang-other, el otro.
  const NAMES = { es: "Español", en: "English" };
  const paintSwitches = (root = document) => {
    const put = (e, t) => { if (e.getAttribute("translate") !== "no") e.setAttribute("translate", "no"); if (e.textContent !== t) e.textContent = t; };
    root.querySelectorAll("[data-lang-name]").forEach((e) => put(e, NAMES[LANG]));
    root.querySelectorAll("[data-lang-other]").forEach((e) => put(e, NAMES[LANG === "es" ? "en" : "es"]));
  };
  document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("[data-lang-switch]"); if (b) setLang(LANG === "es" ? "en" : "es"); }, true);

  // El botón de idioma de la portada (arriba a la derecha).
  const css = document.createElement("style");
  css.textContent = ".lang-btn{position:absolute;top:calc(env(safe-area-inset-top) + 12px);right:16px;z-index:5;background:rgba(28,31,26,.28);border:1px solid rgba(246,243,236,.35);color:#F6F3EC;font:500 13px -apple-system,system-ui,sans-serif;padding:6px 12px;border-radius:999px;cursor:pointer}";
  document.head.appendChild(css);

  const T = (s) => s;
  window.BaffyT = T;
  if (LANG === "es") { document.addEventListener("DOMContentLoaded", () => { paintSwitches(); new MutationObserver(() => paintSwitches()).observe(document.body, { childList: true, subtree: true }); }); return; }

  // ======================================================================================
  // Inglés. Tono: el de Baffy (profesor tranquilo, club elegante), frases cortas, palabras de golfista.
  // ======================================================================================
  const EN = {
    // ---------- el repaso del swing y las medidas desde atrás ----------
    "El repaso": "Swing review", "{n} s": "{0} s", "Ver la imagen en grande": "See the picture larger", "Para trabajar": "To work on", "Dato": "Info", "Dato, sin nota": "Info, no grade",
    "Al colocarte": "At address", "El final": "The finish", "Después del golpe": "After impact",
    "Espalda": "Back", "Brazos": "Arms", "Cabeza": "Head", "Manos": "Hands", "Cadera": "Hips", "Equilibrio": "Balance", "Rodilla de atrás": "Trail knee", "Aguantas arriba": "You hold it", "Subida y bajada": "Up and down", "Brazo de delante": "Lead arm",
    "Muy de pie, {n}°": "Too upright, {0}°", "Muy agachada, {n}°": "Too bent over, {0}°", "Inclinada {n}°": "Tilted {0}°",
    "Muy estirados: manos {n} cm por delante de los hombros": "Reaching: hands {0} cm in front of your shoulders", "Cuelgan bajo los hombros": "They hang under your shoulders", "Doblada {n}°": "Flexed {0}°", "Doblada {n}° al colocarte": "Flexed {0}° at address",
    "Te enderezas {n}° al subir": "You straighten up {0}° going back", "Mantienes la inclinación": "You keep your tilt",
    "Se acerca {n} cm": "Moves {0} cm closer", "Se aleja {n} cm": "Moves {0} cm away", "{n} cm sobre los hombros": "{0} cm above your shoulders", "{n} cm bajo los hombros": "{0} cm below your shoulders",
    "Se estira {n}°": "Straightens {0}°", "Se dobla {n}° más": "Bends {0}° more", "Se mantiene": "Stays the same",
    "Llegan {n} cm más altas que al empezar": "Arrive {0} cm higher than they started", "Llegan {n} cm más bajas que al empezar": "Arrive {0} cm lower than they started", "A la misma altura que al empezar": "Same height as at the start",
    "{n} cm más altas que al empezar": "{0} cm higher than at the start", "{n} cm más bajas que al empezar": "{0} cm lower than at the start",
    "No te he visto bien": "I couldn't see you well", "Tu cadera se mueve {n} cm": "Your hips move {0} cm", "Terminas quieto": "You finish still", "Un segundo o más": "A second or more",
    "Desde atrás te miro la espalda, los brazos y la rodilla.": "From behind I check your back, arms and knee.", "Corto (estimación)": "Short (estimate)", "Suficiente (estimación)": "Enough (estimate)",
    "{n} cm por detrás de donde empezaron (estimación)": "{0} cm behind where they started (estimate)", "{n} cm por delante de donde empezaron (estimación)": "{0} cm ahead of where they started (estimate)",
    "Se encoge, {n}°": "It bends, {0}°", "Sigue estirado": "Stays extended",
    "Te enderezas antes de pegar": "You straighten up before impact", "Además te enderezas antes de pegar: es la misma causa.": "You also straighten up before impact: same cause.",
    "Se nota en que {} ({n}).": "It shows: {0} ({1}).", "Se nota en que {} ({n}), {} ({n}).": "It shows: {0} ({1}), {2} ({3}).", "Se nota en que {} ({n}), {} ({n}), {} ({n}).": "It shows: {0} ({1}), {2} ({3}), {4} ({5}).",
    "La cabeza sube": "Your head rises", "La espalda se pone recta": "Your back straightens", "La cadera va hacia la bola": "Your hips move toward the ball", "Las manos llegan altas": "Your hands arrive high",
    "Aquí te has enderezado {n}°": "Here you've straightened up {0}°", "Aquí te has levantado": "Here you've stood up", "Al colocarte, tus manos quedan lejos de ti": "At address, your hands are far from you", "Al terminar te mueves {n} cm": "You move {0} cm at the finish",
    "En el golpe, tu espalda sigue casi como al empezar": "At impact, your back is almost as it started", "Arriba, tu espalda sigue inclinada": "At the top, your back is still tilted", "Arriba, tu cadera sigue en su sitio": "At the top, your hips are still in place", "Tus brazos siguen estirados": "Your arms are still extended",
    "Llegas al golpe con la espalda casi como al empezar.": "You reach impact with your back almost as it started.", "Subes el palo sin cambiar la inclinación.": "You take the club back without changing your tilt.", "Terminas en equilibrio.": "You finish in balance.",
    "Subes el palo sin perder la inclinación.": "You take the club back without losing your tilt.", "Los brazos te cuelgan sueltos al colocarte.": "Your arms hang loose at address.",
    "Espalda en su sitio": "Back in place", "Sin levantarte al subir": "No standing up going back", "Final en equilibrio": "Balanced finish", "Cadera en su sitio": "Hips in place", "Brazos estirados": "Arms extended", "Sin equilibrio al final ({n} cm)": "Off balance at the finish ({0} cm)",
    "Deja caer los brazos": "Let your arms hang", "Te colocas con los brazos muy estirados": "You reach for the ball at address", "Brazos muy estirados": "Arms reaching",
    "La plomada. Los brazos cuelgan de los hombros como un peso de una cuerda.": "The plumb line. Your arms hang from your shoulders like a weight on a string.", "Lejos de la bola pierdes el equilibrio y le das con la punta.": "Too far from the ball, you lose balance and hit it off the toe.",
    "Inclínate sin palo y deja caer los brazos. Donde queden las manos, coge el palo. Repítelo antes de cada una de las 10 bolas.": "Tilt over without a club and let your arms drop. Take the club where your hands end up. Repeat before each of 10 balls.",
    "Gira sin levantarte": "Turn without standing up", "Te enderezas al subir el palo": "You straighten up in the backswing", "La mesa. Tu pecho gira por encima de una mesa inclinada, sin separarse.": "The table. Your chest turns over a tilted table without lifting off it.",
    "Si cambias la inclinación al subir, tienes que recuperarla al bajar y el contacto cambia cada vez.": "If your tilt changes going back, you have to find it again coming down, and contact changes every time.",
    "Brazos cruzados sobre el pecho. Gira hasta arriba y mira al suelo: el pecho sigue inclinado. 10 veces sin palo y 10 medios swings.": "Arms crossed over your chest. Turn to the top and look at the ground: your chest stays tilted. 10 times without a club, then 10 half swings.",
    "Termina quieto": "Finish still", "Terminas sin equilibrio": "You finish off balance", "La foto. Te hacen una foto al terminar: aguanta hasta que salga.": "The photo. Someone takes your picture at the finish: hold until it's done.",
    "Si no puedes aguantar el final, algo se ha ido durante el swing y el golpe cambia.": "If you can't hold your finish, something drifted during the swing and the strike changes.",
    "10 swings al 70 %. Al terminar, cuenta hasta tres sobre el pie izquierdo sin moverte.": "10 swings at 70%. At the finish, count to three on your left foot without moving.",
    "Con los brazos sueltos": "With your arms hanging loose", "Sin enderezarte al subir": "Without straightening up going back", "Terminando quieto": "Finishing still", "Te has enderezado": "You straightened up", "Te has enderezado al subir": "You straightened up going back", "Aguanta el final": "Hold your finish",
    "Me enderezaba antes de pegar.": "I straightened up before impact.", "Estiraba mucho los brazos.": "I reached for the ball.", "Me enderezaba al subir.": "I straightened up going back.", "Terminaba sin equilibrio.": "I finished off balance.",
    "De un swing a otro": "From swing to swing", "Lo que más cambia: {}. Va de {} a {}.": "What changes most: {0}. It goes from {1} to {2}.", "Lo que menos cambia: {}.": "What changes least: {0}.",
    "Espalda en el golpe": "Back at impact", "Altura de las manos en el golpe": "Hand height at impact", "Altura de las manos arriba": "Hand height at the top", "Tiempo de subida": "Backswing time",
    "{n} cm más alta": "{0} cm higher", "{n} cm más baja": "{0} cm lower", "{n} cm más altas": "{0} cm higher", "{n} cm más bajas": "{0} cm lower", "{n}° más recta": "{0}° straighter", "{n}° más inclinada": "{0}° more tilted", "{n} cm hacia la bola": "{0} cm toward the ball", "{n} cm lejos de la bola": "{0} cm away from the ball",
    "Te enderezas al bajar": "Straightening up coming down", "Brazos al colocarte": "Arms at address", "Espalda al subir el palo": "Back going back", "Equilibrio al final": "Balance at the finish", "Manos arriba": "Hands at the top",
    "Miro tu espalda, los brazos, la rodilla, la cabeza, la cadera, las manos y cómo terminas.": "I check your back, arms, knee, head, hips, hands and how you finish.",
    // ---------- el swing bueno, el palo, la distancia y la voz ----------
    "Palo": "Club", "Sin elegir": "Not set", "Sin palo elegido": "No club set", "sin palo": "no club",
    "Madera 3": "3 wood", "Madera 5": "5 wood", "Híbrido": "Hybrid", "Hierro {n}": "{0} iron",
    "Conversar con Baffy": "Have a conversation with Baffy", "Su voz": "His voice", "Oír": "Listen", "Llamando a Baffy…": "Calling Baffy…", "Hablando con Baffy · Colgar": "Talking to Baffy · Hang up",
    "Con los cascos puestos. Habláis mientras practicas: te comenta cada swing y apunta la bola, los metros y el palo que le digas. Como mucho, veinte minutos seguidos.": "With your headphones on. You talk while you practice: he comments on each swing and notes the ball, distance and club you tell him. Twenty minutes at a time at most. For now he speaks Spanish.",
    "La conversación se ha cerrado. Sigo grabando tus swings.": "The conversation has ended. I'm still recording your swings.",
    "No he podido abrir la conversación.": "I couldn't start the conversation.",
    "Hablarle a Baffy": "Talk to Baffy", "Te escucho": "Listening", "Te he oído: «{}»": "I heard: \"{0}\"",
    "Tras cada swing te escucho unos segundos. Di «buena» si quieres repetirlo. Si quieres, también hacia dónde fue («derecha», «izquierda», «por el suelo», «alta») y los metros. Para cambiar de palo: «palo hierro siete».": "After each swing I listen for a few seconds. Say \"good\" if it's one to repeat. If you like, also where it went (\"right\", \"left\", \"ground\", \"high\") and the distance. To change club: \"seven iron\".",
    "No he podido usar el micrófono en este móvil. Marca tus buenos levantando una mano.": "I couldn't use the microphone on this phone. Mark your good ones by raising a hand.",
    "Buena": "Good", "Quitada": "Removed", "Borrado": "Deleted",
    "Bueno.": "Good one.", "Lo guardo": "Saved", "Marca quitada": "Mark removed",
    "{n} bueno de {n}": "{0} good of {1}", "{n} buenos de {n}": "{0} good of {1}",
    "Swing {n} guardado. Si ha sido buena, levanta una mano.": "Swing {0} saved. If it was a good one, raise a hand.",
    "Marcar como bueno": "Mark as good", "Marcado como bueno": "Marked as good", "bueno": "good",
    "Tu bueno de hoy": "Your good one today", "swing {n}": "swing {0}",
    "Frente a tus buenos": "Against your good ones", "{n} guardados": "{0} saved", "Este swing se parece a tus buenos.": "This swing looks like your good ones.",
    "Arriba, tu cabeza sube {n} cm más que en tus buenos.": "At the top, your head rises {0} cm more than on your good ones.",
    "Arriba, tu cabeza baja {n} cm más que en tus buenos.": "At the top, your head drops {0} cm more than on your good ones.",
    "En el golpe te levantas {n} cm más que en tus buenos.": "At impact you stand up {0} cm more than on your good ones.",
    "Te vas {n} cm más atrás que en tus buenos.": "You drift {0} cm further back than on your good ones.",
    "En el golpe tu cadera llega {n} cm menos hacia el objetivo que en tus buenos.": "At impact your hips get {0} cm less toward the target than on your good ones.",
    "Te acercas {n} cm más a la bola que en tus buenos.": "You move {0} cm closer to the ball than on your good ones.",
    "Te colocas {n}° más de pie que en tus buenos.": "You set up {0}° more upright than on your good ones.",
    "Te colocas {n}° más agachado que en tus buenos.": "You set up {0}° more bent over than on your good ones.",
    "Subes el palo en {} s.": "Your backswing takes {0} s.", "En tus buenos, en {} s.": "On your good ones, {0} s.",
    "{n} de {n} swings de hoy se parecen a tus buenos.": "{0} of {1} swings today look like your good ones.",
    "Si hoy te sale una buena, levanta una mano y la sumo a tus buenos.": "If you hit a good one today, raise a hand and I'll add it to your good ones.",
    "Swing {n} guardado": "Swing {0} saved", "como tus buenos": "like your good ones", "Como tus buenos.": "Like your good ones.",
    "Te grabas": "Filming", "Desde atrás": "From behind", "De frente": "Face on",
    "Miro tu postura, tu cabeza, si te acercas a la bola y el camino de tus manos.": "I check your posture, your head, whether you move toward the ball and your hand path.",
    "Miro tu cabeza, tu cadera, el giro, el brazo tras el golpe y tu ritmo.": "I check your head, your hips, your turn, your arm after impact and your rhythm.",
    "Todo lo medido en este swing": "Everything measured on this swing",
    "Cabeza arriba": "Head at the top", "Sube {n} cm": "Rises {0} cm", "Baja {n} cm": "Drops {0} cm", "En su sitio": "In place", "Donde empezó": "Where it started",
    "{n} cm hacia atrás": "{0} cm back", "{n} cm hacia el objetivo": "{0} cm toward the target",
    "Arriba se ven al {n} % de su ancho (estimación)": "At the top they show {0}% of their width (estimate)",
    "Espalda inclinada {n}°": "Back tilted {0}°", "Inclinación en el golpe": "Tilt at impact", "Te enderezas {n}°": "You straighten up {0}°", "Te inclinas {n}° más": "You bend {0}° more", "La mantienes": "You keep it",
    "Cabeza hacia la bola": "Head toward the ball", "Arriba se acerca {n} cm": "At the top it moves {0} cm closer", "Arriba se aleja {n} cm": "At the top it moves {0} cm away",
    "Se acerca {n} cm en el golpe": "Moves {0} cm closer at impact", "Se aleja {n} cm en el golpe": "Moves {0} cm away at impact",
    "Camino de las manos": "Hand path", "No las he visto bien": "I couldn't see them well", "Bajan por donde subieron": "They come down where they went up",
    "Bajan {n} cm por fuera de por donde subieron": "They come down {0} cm outside the way they went up", "Bajan {n} cm por dentro de por donde subieron": "They come down {0} cm inside the way they went up",
    "Bajan por donde subieron (estimación)": "They come down where they went up (estimate)",
    "Bajan {n} cm por fuera de por donde subieron (estimación)": "They come down {0} cm outside the way they went up (estimate)", "Bajan {n} cm por dentro de por donde subieron (estimación)": "They come down {0} cm inside the way they went up (estimate)",
    "Te colocas a {n}° y llegas al golpe a {n}°: te enderezas {n}°": "You set up at {0}° and reach impact at {1}°: you straighten up {2}°", "La mantienes hasta el golpe": "You keep it through impact",
    "En el golpe te enderezas {n}° más que en tus buenos.": "At impact you straighten up {0}° more than on your good ones.",
    "Tus manos bajan {n} cm más por fuera que en tus buenos.": "Your hands come down {0} cm further outside than on your good ones.",
    "Tus manos bajan {n} cm más por dentro que en tus buenos.": "Your hands come down {0} cm further inside than on your good ones.",
    "Grábate también desde atrás para que mire tu postura, si la mantienes, y el camino de tus manos.": "Film yourself from behind too so I can check your posture, whether you keep it, and your hand path.",
    "Vale. Deja el móvil y colócate.": "OK. Put the phone down and set up.", "Listo. Haz tu swing.": "Ready. Make your swing.",
    "Vale.": "OK.", "Deja el móvil y colócate.": "Put the phone down and set up.", "Listo.": "Ready.", "Haz tu swing.": "Make your swing.",
    "Aléjate un paso.": "Take a step back.", "Acércate un paso.": "Take a step closer.", "Aléjate un poco más.": "Step back a little more.", "No te veo.": "I can't see you.", "Falta luz.": "Not enough light.", "Sube los brazos.": "Raise your arms.",
    "Swing {n} guardado.": "Swing {0} saved.", "Te escucho.": "I'm listening.", "Cambio a": "Switching to", "Sigues con": "Still on", "Buena, guardada": "Good one, saved", "Buena, guardada.": "Good one, saved.", "Quitada.": "Removed.",
    "No te he entendido.": "I didn't catch that.", "No puedo usar el micrófono en este móvil.": "I can't use the microphone on this phone.", "Marca tus buenos levantando una mano.": "Mark your good ones by raising a hand.",
    "Con cascos": "With headphones", "Nada": "Nothing", "Tu ritmo bueno": "Your good rhythm", "Tu cabeza, en directo": "Your head, live", "Qué cambia en cada swing": "What changes on each swing",
    "Al colocarte oyes tres toques con el ritmo de tus buenos: arranca, arriba y golpe.": "At address you hear three beeps with the rhythm of your good ones: start, top and impact.",
    "Al subir el palo, un tono si tu cabeza se mueve: agudo si sube, grave si baja.": "On the backswing, a tone if your head moves: high if it rises, low if it drops.",
    "En sesión seguida, tras cada swing te digo qué cambia frente a tus buenos.": "In continuous session, after each swing I tell you what changed against your good ones.",
    "Tus swings buenos": "Your good swings", "{n} de {n}": "{0} of {1}",
    "Cuando te salga una buena, levanta una mano por encima de la cabeza un segundo y la guardo. Al final te digo qué tienen en común.": "When you hit a good one, raise a hand above your head for a second and I'll save it. At the end I'll tell you what they have in common.",
    "Lo que hiciste": "What you did", "Lo que tienen en común": "What they have in common",
    "En los demás, {} en {n} de {n}.": "On the rest, {0} in {1} of {2}.",
    "En tus buenos subes el palo en {} s.": "On your good ones your backswing takes {0} s.", "En los demás, en {} s.": "On the rest, {0} s.",
    "Tus palos de hoy": "Your clubs today", "{n} swings": "{0} swings", "1 swing": "1 swing", "{n} buenos": "{0} good", "{n} bueno": "{0} good",
    "Media": "Average", "Media de hoy": "Today's average",
    "Si estás en el campo de prácticas, apunta a ojo la distancia media de hoy con cada palo. La verás en tu perfil.": "If you're at the range, jot down your rough average distance with each club today. You'll see it in your profile.",
    "Swings buenos (los marca el jugador): {n} de {n}.": "Good swings (marked by the player): {0} of {1}.",
    "{}: media de hoy {n} {}.": "{0}: today's average {1} {2}.",
    "Su mejor swing de hoy": "Best swing today",
    "Tus palos": "Your clubs", "1 palo": "1 club", "{n} palos": "{0} clubs", "hace un mes, {n} {}": "a month ago, {0} {1}",
    "{n} buenos de cada 10": "{0} good out of 10", "Distancias en {}": "Distances in {0}", "metros": "meters", "yardas": "yards",
    "La distancia es la media que apuntas al terminar cada sesión. Los buenos son los que marcas tú.": "The distance is the average you note at the end of each session. Good swings are the ones you mark.",
    // ---------- tu evolución ----------
    "Tu evolución": "Your progress",
    "Graba tu primera sesión. Ese día queda guardado como tu punto de partida, y a la semana, al mes y a los dos meses te enseño tu swing de entonces junto al de ahora.": "Film your first session. That day is saved as your starting point, and after a week, a month and two months I'll show you your swing from then next to your swing now.",
    "Tu mejor swing del primer día y el de ahora, en el mismo momento.": "Your best swing from day one and your best now, at the same moment.",
    "Este es tu punto de partida. Con tu próxima sesión ya tendrás con qué compararlo.": "This is your starting point. After your next session you'll have something to compare it with.",
    "1 semana": "1 week", "1 mes": "1 month", "2 meses": "2 months",
    "una semana": "one week", "un mes": "one month", "dos meses": "two months",
    "UNA SEMANA": "ONE WEEK", "UN MES": "ONE MONTH", "DOS MESES": "TWO MONTHS", "HOY": "TODAY", "PRIMER DÍA": "DAY ONE", "ANTES": "BEFORE",
    "Una semana con Baffy.": "One week with Baffy.", "Un mes con Baffy.": "One month with Baffy.", "Dos meses con Baffy.": "Two months with Baffy.",
    "Una semana con Baffy": "One week with Baffy", "Un mes con Baffy": "One month with Baffy", "Dos meses con Baffy": "Two months with Baffy",
    "Mi swing, hoy.": "My swing, today.", "Mi swing, hoy": "My swing, today", "Mi primer día.": "My first day.", "Antes.": "Before.",
    "Arriba": "At the top", "En el golpe": "At impact", "Swings": "Swings",
    "De este día no hay imagen": "No image from this day",
    "Mismo momento del swing, las dos fechas.": "Same moment of the swing, both dates.",
    "Cuando grabes las dos veces desde el mismo lado, aquí te digo qué ha cambiado.": "Once you film both times from the same side, I'll tell you here what has changed.",
    "Antes, en {n} de {n} swings. Ahora, en {n} de {n}.": "Before, in {0} of {1} swings. Now, in {2} of {3}.",
    "Es lo que más ha cambiado desde tu primer día.": "It's what has changed most since your first day.",
    "Hoy ha costado más que el primer día.": "Today was harder than day one.",
    "Lo que más se nota: {}. Pasa al cambiar algo; mira la línea de abajo, no un solo día.": "Most noticeable: {0}. It happens when you change something; look at the line below, not a single day.",
    "Todavía se parece al primer día.": "It still looks like day one.",
    "Es normal: un cambio en el swing tarda semanas en quedarse. Sigue con tu ejercicio.": "That's normal: a swing change takes weeks to stick. Keep doing your drill.",
    "Compartir mi antes y después": "Share my before and after",
    "Ya puedes ver tu antes y después de {}: graba una sesión y aparece aquí.": "Your {0} before and after is ready: film a session and it shows up here.",
    "Tu antes y después de {} llega el {}. Falta un día.": "Your {0} before and after arrives on {1}. One day to go.",
    "Tu antes y después de {} llega el {}. Faltan {n} días.": "Your {0} before and after arrives on {1}. {2} days to go.",
    "Problema a problema": "Fault by fault", "Swings bien por sesión": "Good swings per session",
    "Bien {n} de {n} el primer día. Ahora, {n} de {n}.": "Good in {0} of {1} on day one. Now, {2} of {3}.",
    "Bien {n} de {n} el primer día. Ahora, {n} de {n}. Superado el {}.": "Good in {0} of {1} on day one. Now, {2} of {3}. Fixed on {4}.",
    "Bien {n} de {n}. Con otra sesión verás la línea.": "Good in {0} of {1}. One more session and you'll see the line.",
    "Bien {n} de {n}. Con otra sesión verás la línea. Superado el {}.": "Good in {0} of {1}. One more session and you'll see the line. Fixed on {2}.",
    "Tu swing juega como un": "Your swing plays like a", "El primer día": "Day one",
    "Un golpe menos desde que empezaste. Baja cada vez que superas un problema.": "One stroke lower since you started. It drops each time you fix a fault.",
    "{n} golpes menos desde que empezaste. Baja cada vez que superas un problema.": "{0} strokes lower since you started. It drops each time you fix a fault.",
    "Baja cada vez que superas un problema.": "It drops each time you fix a fault.",
    "Las imágenes son de tu mejor swing de cada sesión. Solo las ves tú.": "The images are of your best swing from each session. Only you can see them.",
    "Mira tu antes y después": "See your before and after",
    "Tu antes y después de {}": "Your {0} before and after",
    "Tu primer día junto al de hoy": "Your first day next to today",
    "Tu primer antes y después, el {}": "Your first before and after, on {0}",
    "Falta un día para {}": "One day to {0}", "Faltan {n} días para {}": "{0} days to {1}",
    "Subía la cabeza en {n} de {n}.": "I lifted my head in {0} of {1}.", "Bajaba la cabeza en {n} de {n}.": "I dropped my head in {0} of {1}.",
    "Me colocaba muy de pie en {n} de {n}.": "I set up too upright in {0} of {1}.", "Me colocaba muy agachado en {n} de {n}.": "I set up too bent over in {0} of {1}.",
    "Me iba hacia atrás al subir en {n} de {n}.": "I swayed back going up in {0} of {1}.", "Me acercaba a la bola en {n} de {n}.": "I moved toward the ball in {0} of {1}.",
    "Me quedaba atrás en {n} de {n}.": "I hung back in {0} of {1}.", "Giraba poco los hombros en {n} de {n}.": "I barely turned my shoulders in {0} of {1}.",
    "Ahora, en {n} de {n}.": "Now, in {0} of {1}.",
    // ---------- portada ----------
    "Tu profesor para los días que practicas solo.": "Your coach for the days you practice alone.",
    "Te grabas sin tocar el móvil. Baffy mira tu swing, te enseña qué te frena y qué practicar.": "Film yourself hands-free. Baffy watches your swing, shows you what's holding you back and what to practice.",
    "Analizar mi swing": "Analyze my swing",
    "Pregúntale a Baffy": "Ask Baffy",
    "Practicar": "Practice",
    "Estás trabajando": "You're working on",
    "Tu swing": "Your swing",
    "La última vez no vi nada que se repitiera": "Last time nothing kept repeating",
    "Tu última sesión": "Your last session",
    "Tu clase": "Your lesson",
    "Hoy": "Today", "Ayer": "Yesterday", "Mañana": "Tomorrow",
    "Hace {n} días": "{0} days ago",
    "El lunes": "Monday", "El martes": "Tuesday", "El miércoles": "Wednesday", "El jueves": "Thursday", "El viernes": "Friday", "El sábado": "Saturday", "El domingo": "Sunday",
    "llévale la hoja": "bring your coach the sheet",
    "{n} de {n} {} en el bloque": "{0} of {1} {2} in the block",
    "{n} swings, nada que se repita": "{0} swings, nothing repeating",
    "{} en {n} de {n}": "{0} in {1} of {2}",
    "Hoy grábate desde atrás y miro tu postura.": "Today, film from behind and I'll check your posture.",
    "Hoy grábate de frente y miro tu cadera.": "Today, film face-on and I'll check your hips.",
    "Mi perfil": "My profile",
    "Ver el swing bien hecho": "See a good swing",
    "Inicio": "Home",
    "Secciones de Baffy": "Baffy sections",

    // ---------- antes de empezar ----------
    "Antes de empezar": "Before you start",
    "Deja el móvil apoyado y aléjate.": "Prop up your phone and step back.",
    "En vertical, apoyado en el cesto o la bolsa": "Upright, leaning on the basket or your bag",
    "A un par de pasos, de frente a ti": "A couple of steps away, facing you",
    "A un par de pasos, detrás de ti, mirando al objetivo": "A couple of steps away, behind you, looking at the target",
    "Baffy te avisa en grande y con sonidos": "Baffy guides you with big text and sounds",
    "Cambiar": "Change",
    "Juegas": "You play",
    "Diestro": "Right-handed",
    "Zurdo": "Left-handed",
    "Cámara": "Camera",
    "Delantera": "Front",
    "Trasera": "Back",
    "Tu altura": "Your height",
    "Estoy listo": "I'm ready",
    "Hoy grábate desde atrás: me falta ver tu postura y si te acercas a la bola.": "Today, film from behind: I still need to see your posture and whether you move toward the ball.",
    "Hoy grábate de frente: me falta ver tu cadera y tu ritmo.": "Today, film face-on: I still need to see your hips and your tempo.",
    "Gran angular: abarca más y puedes quedarte más cerca. No verás la pantalla. Un pitido grave largo es «aléjate», dos graves «acércate», tres «no te veo», uno medio «sube los brazos» y dos agudos «listo».": "Wide angle: it sees more, so you can stand closer. You won't see the screen. One long low beep means \"step back\", two low beeps \"come closer\", three \"I can't see you\", one middle beep \"raise your arms\" and two high beeps \"ready\".",
    "Te ves en la pantalla, en rojo o verde.": "You'll see yourself on screen, in red or green.",
    "Tema de hoy, de tu profesor: «{}»": "Today's focus, from your coach: \"{0}\"",
    "{} · {n} cm": "{0} · {1} cm",

    // ---------- cámara ----------
    "Ver puntos": "Show points",
    "Ocultar puntos": "Hide points",
    "Preparando la cámara": "Getting the camera ready",
    "Preparando": "Getting ready",
    "Cabeza a cadera": "Head to hips",
    "Hay luz": "Enough light",
    "Sitio para el palo": "Room for the club",
    "Modo de práctica": "Practice mode",
    "Swing a swing": "Swing by swing",
    "Sesión seguida": "Full session",
    "Aún no hay swings": "No swings yet",
    "Salir": "Exit",
    "No he podido abrir la cámara. Revisa el permiso de cámara para este sitio en Ajustes.": "I couldn't open the camera. Check the camera permission for this site in Settings.",
    "Cargando el análisis, unos segundos": "Loading the analysis, just a few seconds",
    "Algo ha fallado": "Something went wrong",
    "No se ha podido cargar el análisis. Revisa la conexión y vuelve a intentarlo.": "The analysis couldn't load. Check your connection and try again.",
    "girada": "rotated", "bajada para ir más rápido": "lowered to run faster", "recibo {}": "receiving {0}", "vídeo nítido": "sharp video", "vídeo normal": "standard video", "probando el vídeo": "testing video", "APAISADA": "LANDSCAPE", "cámara": "camera", "lente gran angular": "wide-angle lens", "la imagen llega en espejo": "the image is mirrored",
    "zoom {} (de {} a {})": "zoom {0} ({1} to {2})",
    "Colócate": "Get set",
    "Compruebo que te veo bien": "Checking I can see you",
    "Terminar bloque · {n} de {n}": "End block · {0} of {1}",
    "Ver resultados · {n} {}": "See results · {0} {1}",
    "Listo.": "Ready.",
    "Haz tu swing": "Make your swing",
    "No hace falta que toques nada": "No need to touch anything",
    "No te veo": "I can't see you",
    "Ponte delante del móvil, a un par de pasos": "Stand in front of the phone, a couple of steps away",
    "Falta luz": "Not enough light",
    "Ponte de cara a la luz": "Face the light",
    "Acércate": "Come closer",
    "Aléjate": "Step back",
    "un paso": "one step",
    "un poco más": "a little more",
    "Te veo muy pequeño": "You look very small",
    "No te veo ni la cabeza ni la cadera": "I can't see your head or your hips",
    "No te veo la cadera": "I can't see your hips",
    "No te veo la cabeza": "I can't see your head",
    "El palo se saldría por arriba": "The club would go out of frame",
    "Sube los brazos": "Raise your arms",
    "Como en lo alto del swing, un segundo": "As if at the top of your swing, for a second",
    "Quieto un momento": "Hold still a moment",
    "No he visto el final del swing.": "I didn't see the end of the swing.",
    "No te he visto bien la cabeza en el golpe.": "I couldn't see your head clearly at impact.",
    "Eso no parecía un swing: la bajada ha sido muy lenta.": "That didn't look like a swing: the downswing was very slow.",
    "Te has movido del sitio. Colócate y dale otra vez.": "You moved from your spot. Set up and go again.",
    "Eso no parecía un swing.": "That didn't look like a swing.",
    "Swing {n} guardado": "Swing {0} saved",
    "No lo veo desde aquí": "I can't see it from here",
    "Pon el móvil de frente a ti": "Put the phone in front of you",
    "Pon el móvil detrás de ti": "Put the phone behind you",
    "Bien": "Good",
    "{n} de {n} {}": "{0} of {1} {2}",

    // ---------- los fallos (catálogo) ----------
    "Inclínate desde la cadera": "Bend from the hips",
    "Te colocas muy de pie": "You stand too upright at address",
    "La reverencia. Antes de empezar, hazle una pequeña reverencia a la bola.": "The bow. Before you start, give the ball a small bow.",
    "Sin inclinación los brazos no tienen sitio y el palo pasa por encima de la bola.": "Without that tilt your arms have no room and the club passes over the ball.",
    "Un palo pegado a la espalda: toca cabeza, espalda y trasero. Inclínate sin que se despegue y dobla un poco las rodillas.": "A club along your spine, touching head, back and backside. Tilt forward without it coming away and flex your knees a little.",
    "Empieza más alto": "Start taller",
    "Te colocas muy agachado": "You bend over too much at address",
    "El taburete alto. Colócate como apoyado en un taburete de bar.": "The tall stool. Set up as if perched on a bar stool.",
    "Te obliga a levantarte para llegar y el contacto cambia cada vez.": "It forces you to stand up to reach the ball, so your contact changes every time.",
    "Quédate abajo": "Stay down",
    "Subes la cabeza": "Your head comes up",
    "El techo bajo. Hay un techo justo encima de tu gorra. Golpea sin tocarlo.": "The low ceiling. There's a ceiling just above your cap. Hit without touching it.",
    "Tocas la bola por arriba y sale rasa.": "You catch the top of the ball and it runs along the ground.",
    "Una silla detrás, rozándote. Haz el swing sin separarte de ella. 10 veces sin bola, luego 10 con bola.": "A chair behind you, just touching. Swing without coming away from it. 10 times without a ball, then 10 with one.",
    "Mantente alto": "Stay tall",
    "Bajas la cabeza": "Your head drops",
    "El hilo. Un hilo tira de tu gorra hacia arriba mientras subes el palo.": "The string. A string pulls your cap up as you take the club back.",
    "Das al suelo antes que a la bola.": "You hit the ground before the ball.",
    "De espaldas al sol, mira tu sombra: la cabeza no baja mientras subes el palo. 10 medios swings.": "With the sun behind you, watch your shadow: your head doesn't drop on the way back. 10 half swings.",
    "Gira, no te vayas": "Turn, don't slide",
    "Te vas hacia atrás al subir": "You sway back on the backswing",
    "El barril. Giras dentro de un barril sin tocar las paredes.": "The barrel. You turn inside a barrel without touching the sides.",
    "Un golpe bueno y uno malo, sin saber por qué.": "One good shot, one bad one, and you don't know why.",
    "El cesto de bolas pegado por fuera del pie derecho. Sube sin que la rodilla lo toque.": "Put the ball basket just outside your right foot. Swing back without your knee touching it.",
    "Deja sitio a las manos": "Give your hands room",
    "Te acercas a la bola": "You move toward the ball",
    "La silla. Hay una silla detrás, tocándote el trasero hasta después del golpe.": "The chair. A chair behind you touches your backside until after impact.",
    "Sin sitio para los brazos le das con la punta o por arriba, y a veces sale muy a la derecha.": "With no room for your arms you hit it off the toe or thin, and sometimes it goes way right.",
    "De espaldas a una pared o una silla, con el trasero tocándola. Medios swings lentos sin despegarte hasta después del golpe.": "Back up to a wall or a chair so your backside touches it. Slow half swings, staying in contact until after impact.",
    "Acaba en el pie izquierdo": "Finish on your left foot",
    "Te quedas atrás": "You hang back",
    "La lata. Al bajar, aplasta una lata con el pie izquierdo.": "The can. On the way down, crush a can with your left foot.",
    "Golpes al suelo y bolas flojas.": "Fat shots and weak ball flight.",
    "Pies juntos; al bajar, da un paso hacia el objetivo y golpea. Termina con el talón derecho arriba, tres segundos.": "Feet together; on the way down, step toward the target and hit. Finish with your right heel up for three seconds.",
    "Enseña la espalda": "Show the target your back",
    "Giras poco los hombros": "Your shoulder turn is short",
    "La espalda al objetivo. Arriba, alguien que esté en el objetivo te ve la espalda.": "Back to the target. At the top, someone standing at the target sees your back.",
    "Te falta distancia.": "You're losing distance.",
    "Palo cruzado sobre el pecho. Gira hasta que apunte a la bola. 10 veces.": "A club across your chest. Turn until it points at the ball. 10 times.",
    "Sube sin prisa": "Take it back slowly",
    "Subes con prisa": "You rush the backswing",
    "Uno, dos, tres... ya. Cuentas tres al subir y «ya» al pegar.": "One, two, three... hit. Count three on the way back and \"hit\" as you strike it.",
    "Si cada swing lleva un ritmo distinto, el contacto también cambia: un golpe bueno y otro malo.": "If every swing has a different rhythm, your contact changes too: one good shot, one bad.",
    "Cinco medios swings contando en voz alta «uno, dos, tres» al subir y «ya» al bajar. Después, cinco enteros con la misma cuenta.": "Five half swings counting out loud \"one, two, three\" on the way back and \"hit\" on the way down. Then five full swings with the same count.",
    "Tu ritmo cambia de un swing a otro": "Your tempo changes from swing to swing",

    // ---------- un swing ----------
    "Giras sin irte hacia atrás.": "You turn without swaying back.",
    "Pasas el peso al pie izquierdo.": "You shift your weight to your left foot.",
    "Mantienes la altura y no te levantas antes del golpe.": "You keep your height and don't stand up before impact.",
    "Te colocas bien, con la espalda a {n}°.": "Good setup, with your back at {0}°.",
    "Dejas sitio a las manos en el golpe.": "You give your hands room at impact.",
    "Bien hecho.": "Well done.",
    "Subes {n} cm": "Up {0} cm",
    "Bajas {n} cm": "Down {0} cm",
    "Te vas atrás {n} cm": "Sway back {0} cm",
    "Giro corto": "Short turn",
    "Cabeza quieta": "Steady head",
    "Muy de pie al colocarte": "Too upright at address",
    "Muy agachado al colocarte": "Too bent over at address",
    "Te acercas {n} cm a la bola": "{0} cm toward the ball",
    "Tu móvil está analizando unas {n} imágenes por segundo, así que la imagen del golpe puede ir un pelín adelantada o atrasada.": "Your phone is analyzing about {0} frames per second, so the impact image may be a touch early or late.",
    "Aquí has subido {n} cm": "Here you've come up {0} cm",
    "Aquí has bajado {n} cm": "Here you've dropped {0} cm",
    "Aquí te has ido {n} cm atrás": "Here you've swayed back {0} cm",
    "Aquí tu cadera sigue donde empezó": "Here your hips are still where they started",
    "Aquí te has acercado {n} cm a la bola": "Here you've moved {0} cm toward the ball",
    "Al colocarte, tu espalda está casi recta": "At address, your back is almost upright",
    "Al colocarte, estás muy echado hacia delante": "At address, you're bent too far forward",
    "Aquí tus hombros han girado poco": "Here your shoulders haven't turned much",
    "Arriba, tu cabeza sigue a su altura": "At the top, your head stays at its height",
    "Swing": "Swing",
    "Swing {n}": "Swing {0}",
    "Swing {n} · {}": "Swing {0} · {1}",
    "Este swing": "This swing",
    "Tu mejor swing": "Your best swing",
    "Este es tu mejor swing hasta ahora. Lo guardo para compararlo con los siguientes.": "This is your best swing so far. I'll keep it to compare with the next ones.",
    "Aquí empiezas": "This is where you start",
    "Tu swing, paso a paso": "Your swing, step by step",
    "Ver otra vez": "Watch again",
    "Cómo practicarlo": "How to practice it",
    "Otro swing": "Another swing",
    "Ver resumen": "See summary",
    "Tu swing, con la línea de lo que hay que mirar": "Your swing, with a line on what to watch",
    "El que más te mueves": "The one where you move most",

    // ---------- la bola ----------
    "Tus bolas": "Your shots", "Me has dicho hacia dónde fue la bola en {n} de {n}.": "You told me where the ball went on {0} of {1}.",
    "{} en {n} de las {n} que salieron por el suelo.": "{0} on {1} of the {2} that ran along the ground.",
    "{} en {n} de las {n} que salieron a la derecha.": "{0} on {1} of the {2} that went right.",
    "No ha dicho hacia dónde fueron.": "No shot directions given.",
    "Recta": "Straight", "A la derecha": "Right", "A la izquierda": "Left", "Por el suelo": "Along the ground", "Al cielo": "Sky-high",
    "bola recta": "straight ball", "bola a la derecha": "ball going right", "bola a la izquierda": "ball going left", "bola por el suelo": "ball along the ground", "bola al cielo": "ball ballooning",

    // ---------- el resumen ----------
    "Tu sesión": "Your session",
    "Tu sesión · {n} {}": "Your session · {0} {1}",
    "swing": "swing", "swings": "swings",
    "Qué trabajar · toca para elegir": "What to work on · tap to choose",
    "Seguir practicando": "Keep practicing",
    "Practicar esto ahora": "Practice this now",
    "Ver todo el análisis": "See the full analysis",
    "Volver al resumen": "Back to summary",
    "Todo el análisis": "Full analysis",
    "Todos los swings": "All swings",
    "Todavía no hay swings.": "No swings yet.",
    "{} en {n} de {n}. Haz {n} más y te lo confirmo.": "{0} in {1} of {2}. Hit {3} more and I'll confirm it.",
    "Aún es pronto para decirte algo.": "It's too early to tell you anything.",
    "Con {n} {} no sé qué se repite. Haz al menos {n} y te digo una sola cosa.": "With {0} {1} I can't tell what's repeating. Hit at least {2} and I'll give you one thing to work on.",
    "{} en {n} de {n} swings.": "{0} in {1} of {2} swings.",
    "Hoy no veo nada que se repita.": "Nothing is repeating today.",
    "La próxima vez grábate desde atrás y miro tu postura.": "Next time, film from behind and I'll check your posture.",
    "La próxima vez grábate de frente y miro tu cadera.": "Next time, film face-on and I'll check your hips.",
    "En los {n} swings no he visto ningún fallo.": "I saw no faults in your {0} swings.",
    "Lo que más ha salido: {}, en {n} de {n}.": "What came up most: {0}, in {1} of {2}.",
    "Lo que haces bien": "What you do well",
    "Encaja con la {}.": "It matches the {0}.",
    "Encaja con la bola recta.": "It matches your straight ball.",
    "Encaja con la bola a la derecha.": "That explains the ball going right.",
    "Encaja con la bola a la izquierda.": "That explains the ball going left.",
    "Encaja con la bola por el suelo.": "That explains the ball running along the ground.",
    "Encaja con la bola al cielo.": "That explains the ballooning ball.",
    "Empieza por aquí.": "Start here.",
    "En {n} de {n}.": "In {0} of {1}.",
    "En {n} de {n} swings.": "In {0} of {1} swings.",
    "Qué practicar": "What to practice",
    "Subes en {} s y bajas en {} s.": "{0} s back, {1} s down.",
    "Subes en {} s y bajas en {} s": "{0} s back, {1} s down",
    "Subes en {} s y bajas en {} s: subes con prisa": "{0} s back, {1} s down: you rush the backswing",
    "Subes en {} s y bajas en {} s: cambia de un swing a otro": "{0} s back, {1} s down: it changes from swing to swing",
    "Los buenos jugadores tardan en subir unas tres veces lo que tardan en bajar.": "Good players take about three times as long going back as coming down.",
    "Unas veces subes rápido y otras despacio.": "Sometimes you go back fast, sometimes slowly.",
    "Además te acercas a la bola: es la misma causa, te enderezas antes de pegar.": "You also move toward the ball: same cause, you straighten up before impact.",
    "Además subes la cabeza: es la misma causa, te enderezas antes de pegar.": "Your head also comes up: same cause, you straighten up before impact.",
    "Tu ritmo es constante: subes en {} s y bajas en {} s.": "Your tempo is steady: {0} s back, {1} s down.",
    "Mantienes la altura mientras subes el palo.": "You keep your height on the backswing.",
    "No te levantas antes del golpe.": "You don't stand up before impact.",
    "Hoy {} en {n} de {n}. La próxima vez lo compararé con hoy.": "Today {0} in {1} of {2}. Next time I'll compare it with today.",
    "La vez anterior {} en {n} de {n}. Hoy, en {n} de {n}.": "Last time {0} in {1} of {2}. Today, in {3} of {4}.",
    "La vez anterior esto no se repetía. Hoy {} en {n} de {n}.": "Last time this wasn't repeating. Today {0} in {1} of {2}.",
    "había algo que se repetía": "something was repeating",
    "La vez anterior {}. Hoy no se repite nada.": "Last time {0}. Today nothing is repeating.",
    "De media tu cabeza se sale de su altura unos {n} cm.": "On average your head moves about {0} cm from its height.",
    "Frente a la vez anterior": "Compared with last time",
    "Hace falta grabarte de frente": "Needs a face-on video",
    "Hace falta grabarte desde atrás": "Needs a video from behind",
    "Bien en los {n}": "Good in all {0}",
    "Giro de hombros": "Shoulder turn",
    "Corto en {n} de {n}": "Short in {0} of {1}",
    "Suficiente en los {n}": "Enough in all {0}",
    "{} (estimación)": "{0} (estimate)",
    "Postura al colocarte": "Posture at address",
    "Bien: espalda inclinada {n}°": "Good: back tilted {0}°",
    "Ritmo": "Tempo",
    "Lo que he mirado": "What I looked at",
    "Cabeza al subir el palo": "Head on the backswing",
    "Cabeza en el golpe": "Head at impact",
    "Cadera hacia la bola": "Hips toward the ball",
    "Cadera al subir el palo": "Hips on the backswing",
    "Cadera en el golpe": "Hips at impact",
    "Grábate también desde atrás para que mire tu postura y si te acercas a la bola.": "Film from behind too, so I can check your posture and whether you move toward the ball.",
    "Grábate también de frente para que mire la cadera a los lados y el giro.": "Film face-on too, so I can check your hip sway and your turn.",
    "Todavía no sé mirar cómo coges el palo ni el palo.": "I can't read your grip or the club yet.",
    "Hoja para tu profesor": "Sheet for your coach",
    "Todo lo de hoy en una pantalla, para enseñársela o enviársela.": "All of today on one screen, to show or send to your coach.",
    "¿Tienes profesor?": "Do you have a coach?",
    "Si tienes, te preparo una hoja con lo de hoy para enseñársela en clase.": "If you do, I'll put together a sheet of today's work to show them at your lesson.",
    "Sí": "Yes", "No": "No",
    "El ejercicio": "The drill",
    "Cómo va": "How it's going",
    "Empezar": "Start",
    "Ahora no": "Not now",
    "Volver": "Back",
    "Cerrar": "Close",
    "Hecho": "Done",

    // ---------- bloque guiado ----------
    "sin levantarte": "without standing up",
    "sin bajar la cabeza": "without dropping your head",
    "sin irte atrás": "without swaying back",
    "pasando el peso al pie izquierdo": "with your weight onto your left foot",
    "dejando sitio a las manos": "giving your hands room",
    "con buena postura": "with good posture",
    "subiendo sin prisa": "with an unhurried backswing",
    "Te has levantado": "You stood up",
    "Has bajado": "You dropped",
    "Te has ido atrás": "You swayed back",
    "Te has quedado atrás": "You hung back",
    "Te has acercado": "You moved toward it",
    "Revisa la postura": "Check your posture",
    "Con prisa": "Rushed",
    "{} · {n} de {n}": "{0} · {1} of {2}",
    "Bloque guiado · {n} bolas": "Guided block · {0} balls",
    "quedan {n}": "{0} to go",
    "Deja el móvil donde estaba. En cada swing miro solo esto: dos pitidos agudos si sale bien, uno grave si no. Al final te digo cuántos de {n}.": "Leave the phone where it was. On every swing I only watch this: two high beeps if it's good, one low beep if not. At the end I'll tell you how many out of {0}.",
    "Para esto, pon el móvil de frente a ti.": "For this one, put the phone in front of you.",
    "Para esto, pon el móvil detrás de ti, mirando hacia el objetivo.": "For this one, put the phone behind you, looking at the target.",
    "Empezar · {n} bolas": "Start · {0} balls",
    "Bloque": "Block",
    "Bloque · {}": "Block · {0}",
    "Es la primera vez que lo mido.": "This is the first time I've measured it.",
    "Antes del bloque, {n} de {n}.": "Before the block, {0} of {1}.",
    "Lo estás consiguiendo.": "You're getting it.",
    "Hoy ha costado más: es normal al pensar en algo nuevo.": "It was harder today: that's normal when you're thinking about something new.",
    "Sigue igual: dale otra tanda.": "About the same: give it another round.",
    "Siguiente: {}": "Next: {0}",
    "Otras {n}": "{0} more",
    "Terminar": "Finish",
    "Tu mejor swing del bloque": "Your best swing of the block",
    // ---------- el palo: brazo, manos y ejercicios ----------
    "Estira los brazos después de la bola": "Extend your arms after the ball",
    "Encoges el brazo de delante tras el golpe": "Your lead arm folds after impact",
    "Siente que los dos brazos se estiran hacia el objetivo después de la bola.": "Feel both arms stretch toward the target after the ball.",
    "Por eso pierdes metros y la bola se te abre.": "That's why you lose distance and the ball drifts right.",
    "Medios swings, de cadera a cadera. Después de la bola, para con los dos brazos estirados apuntando al objetivo, un segundo. 10 sin bola y 10 con bola.": "Hip-high to hip-high half swings. After the ball, hold both arms extended toward the target for a second. 10 without a ball, then 10 with one.",
    "Las manos primero": "Hands first",
    "La cabeza del palo adelanta a tus manos": "The clubhead passes your hands",
    "Siente que la empuñadura llega a la bola antes que la cabeza del palo.": "Feel the grip reach the ball before the clubhead.",
    "Por eso la bola sale floja o tocas tierra antes.": "That's why the ball comes off weak or you hit the ground first.",
    "Medios swings con un hierro. En el golpe, las manos por delante de la bola y la empuñadura apuntando a tu cadera izquierda. Para ahí un segundo. 10 veces.": "Half swings with an iron. At impact, hands ahead of the ball and the grip pointing at your left hip. Hold it for a second. 10 times.",
    "Después del golpe tus brazos siguen estirados hacia el objetivo.": "After impact your arms stay extended toward the target.",
    "Brazo encogido tras el golpe ({n}°)": "Lead arm folds after impact ({0}°)",
    "El palo adelanta a tus manos": "The club passes your hands",
    "Aquí tu brazo de delante se encoge": "Here your lead arm folds",
    "Aquí tus manos van por detrás de donde empezaron": "Here your hands are behind where they started",
    "con los brazos estirados": "with your arms extended",
    "con las manos primero": "hands first",
    "Has encogido el brazo": "Your arm folded",
    "El palo ha adelantado a las manos": "The club passed your hands",
    "Brazo después del golpe": "Arm after impact",
    "No te he visto bien el brazo": "I couldn't see your arm clearly",
    "Manos en el golpe": "Hands at impact",
    "Con el driver deja que el palo pase. Aquí no hace falta adelantar las manos.": "With the driver, let the club release. No need to get your hands ahead here.",
    "Elige el palo antes de empezar y lo miro con los hierros": "Pick your club before you start and I'll check this with irons",
    "Tu móvil me da {n} imágenes por segundo: con menos de {n} no sé dónde estaban justo al golpear": "Your phone gives me {0} frames per second: below {1} I can't tell where they were at impact",
    "Tu móvil me da pocas imágenes por segundo: con menos de {n} no sé dónde estaban justo al golpear": "Your phone gives me too few frames per second: below {0} I can't tell where they were at impact",
    "{n} cm por detrás de donde empezaron, con el hierro (estimación)": "{0} cm behind where they started, with the iron (estimate)",
    "{n} cm por delante de donde empezaron, con el hierro (estimación)": "{0} cm ahead of where they started, with the iron (estimate)",
    "Grábate también de frente para que mire la cadera a los lados, el giro y el brazo.": "Film face-on too, so I can check your hip sway, your turn and your arm.",
    "Todavía no sé mirar cómo coges el palo.": "I can't read your grip yet.",
    "El palo lo miro en los ejercicios de la pausa y el checkpoint.": "I check the club in the pause and checkpoint drills.",
    "Codo del brazo de delante tras el golpe: {n}° de media (estirado, 180°)": "Lead elbow after impact: {0}° on average (straight is 180°)",
    "Media: las manos llegan {n} cm por detrás de donde empezaron": "Average: hands arrive {0} cm behind where they started",
    "{n} repeticiones, {n} bien.": "{0} reps, {1} good.",
    "Ejercicios con el palo": "Club drills",
    "Con el palo parado sí lo veo: te digo si lo haces bien y dónde queda el palo.": "When the club stops I can see it: I'll tell you if you're doing it right and where the club is.",
    "La pausa": "The pause",
    "El checkpoint": "The checkpoint",
    "Subes, paras un segundo arriba del todo y luego bajas y golpeas.": "Take it back, hold for a second at the very top, then come down and hit.",
    "Ordena la bajada: primero las piernas, luego los brazos.": "It sorts out your downswing: legs first, then arms.",
    "Cuenta «uno» arriba antes de bajar. Primero sin bola y después con bola.": "Count \"one\" at the top before you come down. First without a ball, then with one.",
    "Subes hasta que las manos llegan a la altura de la cadera y paras ahí, con el palo tumbado.": "Take it back until your hands reach hip height and stop there, with the club horizontal.",
    "Controla por dónde sube el palo.": "It controls the path the club takes back.",
    "Para un segundo con el palo paralelo al suelo, vuelve a colocarte y repite. No hace falta bola.": "Hold for a second with the club parallel to the ground, set up again and repeat. No ball needed.",
    "Ejercicio con el palo · {n} repeticiones": "Club drill · {0} reps",
    "Para un segundo con el palo paralelo al suelo, vuelve a colocarte y repite.": "Hold for a second with the club parallel to the ground, set up again and repeat.",
    "No hace falta bola.": "No ball needed.",
    "Cuenta «uno» arriba antes de bajar.": "Count \"one\" at the top before you come down.",
    "Primero sin bola y después con bola.": "First without a ball, then with one.",
    "En cada swing miro si paras arriba y, si te grabas de frente, dónde queda el palo: dos pitidos agudos si está bien, uno grave si no.": "On every swing I check that you pause at the top and, if you film face-on, where the club is: two high beeps if it's right, one low beep if not.",
    "Cada vez que pares con las manos a la altura de la cadera miro dónde queda el palo: dos pitidos agudos si está bien, uno grave si no.": "Each time you stop with your hands at hip height I check where the club is: two high beeps if it's right, one low beep if not.",
    "Desde atrás miro la pausa. Para ver el palo, grábate de frente.": "From behind I check the pause. To see the club, film face-on.",
    "Empezar · {n} repeticiones": "Start · {0} reps",
    "parando arriba": "pausing at the top",
    "en el sitio": "in position",
    "No has parado": "You didn't pause",
    "Cuenta «uno» arriba antes de bajar": "Count \"one\" at the top before coming down",
    "El palo se pasa": "The club goes past parallel",
    "Arriba el palo se te cae por detrás. Para un poco antes": "At the top the club drops behind you. Stop a little earlier",
    "Has parado arriba. No veo bien el palo": "You paused at the top. I can't see the club clearly",
    "Has parado arriba. Ahora baja sin prisa": "You paused at the top. Now come down without rushing",
    "Sube hasta la cadera": "Take it back to hip height",
    "y para": "and stop",
    "Con el palo tumbado, un segundo": "With the club horizontal, for a second",
    "Has parado muy arriba": "You stopped too high",
    "Has parado antes": "You stopped too early",
    "Para cuando las manos lleguen a la cadera, con el palo tumbado": "Stop when your hands reach your hip, with the club horizontal",
    "El palo no va tumbado": "The club isn't horizontal",
    "La cabeza del palo apunta al suelo": "The clubhead points at the ground",
    "La cabeza del palo apunta hacia arriba": "The clubhead points up",
    "Palo tumbado y a la altura de la cadera. Ese es el sitio": "Club horizontal and at hip height. That's the spot",
    "Manos a la altura de la cadera. No veo bien el palo": "Hands at hip height. I can't see the club clearly",
    "No he visto el palo": "I didn't see the club",
    "Desde atrás solo miro la pausa": "From behind I only check the pause",
    "Arriba el palo se pasa de la horizontal ({n}° por debajo)": "At the top the club goes past parallel ({0}° below)",
    "Arriba el palo no se pasa de la horizontal ({n}° por debajo)": "At the top the club doesn't go past parallel ({0}° below)",
    "Arriba el palo no se pasa de la horizontal ({n}° por encima)": "At the top the club doesn't go past parallel ({0}° above)",
    "El palo va {n}° separado del suelo": "The club is {0}° off horizontal",
    "Palo tumbado: {n}° con el suelo": "Club horizontal: {0}° to the ground",
    "El palo se pasa de la horizontal en {n} de {n}.": "The club goes past parallel in {0} of {1}.",
    "El palo no se pasa de la horizontal en ninguna de {n}.": "The club doesn't go past parallel in any of {0}.",
    "El palo va tumbado en {n} de {n}.": "The club is horizontal in {0} of {1}.",
    "En alguna no he visto bien el palo: márcalo tú con el dedo.": "In some I couldn't see the club clearly: mark it with your finger.",
    "Ejercicio · {}": "Drill · {0}",
    "Marcar el palo con el dedo": "Mark the club with your finger",
    "Toca la cabeza del palo": "Tap the clubhead",
    "Toca la cabeza del palo en la imagen": "Tap the clubhead in the picture",
    "No veo bien el palo": "I can't see the club clearly",
    "Encogía el brazo tras el golpe.": "My arm folded after impact.",
    "El palo adelantaba a mis manos.": "The club passed my hands.",
    "{n} medidas": "{0} measurements",
    "El swing clave de esa sesión": "The key swing of that session",

    // ---------- hoja del profesor ----------
    "Lo que dice tu profesor": "What your coach says",
    "Apunta aquí lo que te diga. Será el tema de tu próxima sesión.": "Note down what they tell you. It'll be the focus of your next session.",
    "Enviar a mi profesor": "Send to my coach",
    "Guardar y volver": "Save and go back",
    "Hoja para la clase": "Lesson sheet",
    "Sesión del {}": "Session on {0}",
    "{n} {} · vista {}": "{0} {1} · {2} view",
    "de frente": "face-on", "desde atrás": "from behind", "de lado": "down-the-line",
    "Qué vio Baffy": "What Baffy saw",
    "Baffy mide la altura de la cabeza y el ritmo; de frente, la cadera a los lados y el giro de hombros; desde atrás, la postura al colocarse y si la cadera se acerca a la bola. Las medidas son aproximadas.": "Baffy measures head height and tempo; face-on, hip sway and shoulder turn; from behind, posture at address and whether the hips move toward the ball. Measurements are approximate.",
    "Cómo salió la bola": "How the ball flew",
    "Qué se practicó": "What was practiced",
    "Media: sube {n} cm": "Average: up {0} cm",
    "Media: baja {n} cm": "Average: down {0} cm",
    "Media: {n} cm hacia atrás": "Average: {0} cm back",
    "La cadera no pasa de donde empezó": "The hips don't get past where they started",
    "Media: la cadera se acerca {n} cm a la bola en el golpe": "Average: the hips move {0} cm toward the ball at impact",
    "Inclinación media del tronco: {n}° (referencia 35-45°)": "Average spine tilt: {0}° (reference 35-45°)",
    "Arriba los hombros miden el {n} % de su ancho inicial (medida aproximada)": "At the top the shoulders measure {0}% of their starting width (approximate)",
    "Subida {} s, bajada {} s, relación {} a 1. La subida varía un {n} % entre swings.": "Backswing {0} s, downswing {1} s, ratio {2} to 1. The backswing varies {3}% between swings.",
    "También se acerca a la bola (early extension).": "Also moves toward the ball (early extension).",
    "En {n} de {n} swings. {}.": "In {0} of {1} swings. {2}.",
    "En {n} de {n} swings. {}. {}": "In {0} of {1} swings. {2}. {3}",
    "Imagen: swing {n}.": "Image: swing {0}.",
    "{} bolas, {n} bien (antes del bloque, {n} de {n}).": "{0} balls, {1} good (before the block, {2} of {3}).",
    "{n} bolas, {n} bien (antes del bloque, {n} de {n}). {}": "{0} balls, {1} good (before the block, {2} of {3}). {4}",
    "Nada que se repita.": "Nothing repeats.",
    "Con menos de {n} swings Baffy no afirma nada.": "With fewer than {0} swings Baffy doesn't conclude anything.",
    "Ningún ejercicio elegido.": "No drill chosen.",
    "Primera sesión guardada.": "First session saved.",
    "Mi sesión de Baffy": "My Baffy session",
    "BAFFY · HOJA PARA LA CLASE": "BAFFY · LESSON SHEET",
    "LO QUE DICE MI PROFESOR": "WHAT MY COACH SAYS",
    "Medidas aproximadas tomadas con la cámara del móvil.": "Approximate measurements taken with a phone camera.",
    "upright posture at address": "upright posture at address",

    // ---------- conversación ----------
    "Menú": "Menu",
    "Nueva conversación": "New conversation",
    "Dictar": "Dictate",
    "Enviar": "Send",
    "Menú de Baffy": "Baffy menu",
    "Tu plan": "Your plan",
    "Tu semana": "Your week",
    "Tu mes": "Your month",
    "A dónde puedes llegar": "How far you can go",
    "Ajustes": "Settings",
    "Leer las respuestas en voz alta": "Read replies out loud",
    "Volver al inicio": "Back to home",
    "Volver a la conversación": "Back to the conversation",
    "Mensaje": "Message",
    "¿Cómo ves mi swing?": "How's my swing looking?",
    "¿Qué trabajo esta semana?": "What should I work on this week?",
    "¿A qué hándicap puedo llegar?": "What handicap could I get to?",
    "Prepárame la semana": "Plan my week",
    "Prepárame el mes": "Plan my month",
    "{}, en tu plan": "{0}, in your plan",
    ", en tu plan": ", in your plan",
    "Ver": "View",
    "Pídeselo a Baffy": "Ask Baffy for it",
    "{} · {n} bolas": "{0} · {1} balls",
    "{n} bolas · {n} min": "{0} balls · {1} min",
    "Piensa en: {}": "Think about: {0}",
    "Es una estimación, no una promesa. La revisamos cada mes.": "It's an estimate, not a promise. We'll review it every month.",
    "Cambiarlo hablando con Baffy": "Change it by talking to Baffy",
    "¿Qué trabajamos hoy, {}?": "What are we working on today, {0}?",
    "¿Qué trabajamos hoy?": "What are we working on today?",
    "hándicap {}": "handicap {0}",
    "{n} de 14 palos": "{0} of 14 clubs",
    "Algo ha fallado. Prueba otra vez.": "Something went wrong. Try again.",
    "Todavía no estoy conectado para contestar. Falta muy poco.": "I'm not connected to reply yet. Almost there.",
    "No he podido conectar. Mira si tienes cobertura y prueba otra vez.": "I couldn't connect. Check your signal and try again.",
    "De eso no puedo hablar. ¿Volvemos a tu golf?": "I can't talk about that. Shall we get back to your golf?",
    "Hay mucha gente preguntando ahora mismo. Prueba en un minuto.": "Lots of people are asking right now. Try again in a minute.",
    "Baffy no puede contestar: la clave no es válida.": "Baffy can't reply right now. Please try again later.",
    "No he podido conectar. Prueba otra vez.": "I couldn't connect. Try again.",
    "Algo ha fallado al contestar. Prueba otra vez.": "Something went wrong with the reply. Try again.",
    "Baffy todavía no tiene la clave para contestar.": "Baffy can't reply yet. Almost there.",
    "La conversación es demasiado larga. Empieza una nueva.": "This conversation is too long. Start a new one.",
    "El mensaje es demasiado largo.": "That message is too long.",

    // ---------- el swing bien hecho ----------
    "El swing bien hecho": "A good swing",
    "Velocidad": "Speed",
    "Normal": "Normal", "Lento": "Slow", "Muy lento": "Very slow",
    "Driver, de frente": "Driver, face-on",
    "Fíjate en tres cosas: los hombros giran hasta dar la espalda al objetivo, las manos llegan al golpe por delante de la bola y acaba de pie, en equilibrio, mirando al objetivo.": "Watch three things: the shoulders turn until the back faces the target, the hands arrive at impact ahead of the ball, and the finish is tall and balanced, facing the target.",
    "Pronto: desde atrás y con hierro.": "Coming soon: from behind and with an iron.",
    "Pronto: con hierro.": "Coming soon: with an iron.",
    "Vista": "View", "De frente": "Face-on", "Desde atrás": "From behind",
    "Driver, desde atrás": "Driver, from behind",
    "Antes de golpear": "Before you swing",
    "Dónde va la bola": "Where the ball goes",
    "Cuanto más largo es el palo, más adelantada va la bola. Elige un palo y mira dónde queda.": "The longer the club, the further forward the ball. Pick a club and see where it sits.",
    "Los dos pies vistos desde arriba y la bola": "Both feet seen from above, and the ball",
    "Objetivo": "Target",
    "Palo": "Club",
    "Madera": "Wood",
    "Híbrido": "Hybrid",
    "Hierro 5": "5-iron",
    "Hierro 7": "7-iron",
    "A la altura de la cara interior del talón izquierdo. Es lo más adelantada que va la bola: el driver le pega subiendo.": "Level with the inside of your left heel. This is as far forward as the ball goes: the driver hits it on the way up.",
    "Un dedo por detrás del talón izquierdo. Casi como el driver, un poco más atrás.": "One finger's width behind your left heel. Almost like the driver, just a little further back.",
    "Dos dedos por detrás del talón izquierdo. Aún adelantada, pero ya no tanto.": "Two fingers' width behind your left heel. Still forward, but not as much.",
    "Unos cinco centímetros por dentro del talón izquierdo. Los hierros largos van algo adelantados.": "About two inches inside your left heel. Long irons sit slightly forward.",
    "Un poco por delante del centro. Los hierros medios bajan a la bola y luego tocan el suelo.": "Just ahead of centre. Mid irons come down into the ball and then touch the ground.",
    "En el centro, entre los dos pies. Los palos cortos van en medio para pegar primero a la bola.": "In the middle, between your feet. Short clubs go in the centre so you hit the ball first.",
    "Visto desde arriba, para un jugador diestro. La línea continua es el talón izquierdo; la de puntos, el centro entre los pies. Si eres zurdo, es lo mismo con el pie derecho.": "Seen from above, for a right-handed player. The solid line is your left heel; the dotted one, the middle between your feet. If you're left-handed, it's the same with your right foot.",
    "Dónde va la bola según el palo": "Where the ball goes for each club",
    "La bola y el agarre": "Ball position and grip",
    "Hierro 7, de frente": "7-iron, face on",
    "Hierro 7, desde atrás": "7-iron, from behind",
    "Fíjate en tres cosas: la bola está casi en el centro y los pies más juntos que con el driver, el palo pega primero a la bola y después roza el suelo, y acaba con el peso en el pie izquierdo.": "Watch three things: the ball is near the middle and the feet are closer together than with the driver, the club hits the ball first and then brushes the ground, and he finishes with his weight on his left foot.",
    "Fíjate en tres cosas: está más cerca de la bola que con el driver, sigue inclinado desde la cadera hasta después del golpe y solo se levanta cuando la bola ya ha salido.": "Watch three things: he stands closer to the ball than with the driver, he stays bent from the hips until after the strike, and he only stands up once the ball has gone.",
    "Cómo se coge el palo": "How to hold the club",
    "Las manos son lo único que toca el palo. Primero la izquierda, luego la derecha encima.": "Your hands are the only thing touching the club. Left hand first, then the right hand over it.",
    "La mano izquierda: el palo cruza los dedos y la mano se cierra": "The left hand: the club runs across the fingers and the hand closes",
    "Las dos manos juntas en el palo, la derecha debajo de la izquierda": "Both hands together on the club, the right below the left",
    "1. La mano izquierda.": "1. The left hand.",
    "El palo cruza la base de los dedos, no la palma. Al cerrar la mano, desde arriba te ves dos nudillos y el pulgar queda sobre el palo.": "The club runs across the base of your fingers, not the palm. When you close your hand you can see two knuckles from above, and your thumb rests on top of the club.",
    "2. La mano derecha.": "2. The right hand.",
    "Va justo debajo y tapa el pulgar izquierdo. Las dos manos quedan pegadas, como una sola.": "It goes right below and covers your left thumb. Both hands sit snug together, like one.",
    "3. La fuerza.": "3. Pressure.",
    "Aprieta lo justo para que el palo no se escape, como si sujetaras un pájaro sin hacerle daño.": "Squeeze just enough that the club won't slip, as if you were holding a bird without hurting it.",
    "Para un jugador diestro. Si eres zurdo, cambia las manos.": "For a right-handed player. If you're left-handed, swap hands.",
    "Fíjate en tres cosas: sigue inclinado desde la cadera hasta después del golpe, la cadera no se acerca a la bola y la cabeza no sube. Solo se levanta cuando la bola ya ha salido.": "Watch three things: he stays bent from the hips until after impact, the hips don't move toward the ball and the head doesn't rise. He only stands up once the ball has gone.",

    // ---------- perfil ----------
    "Perfil": "Profile",
    "Editar": "Edit",
    "Tu ficha de socio": "Your member card",
    "Tus datos": "Your details",
    "Nombre": "First name",
    "Apellidos": "Last name",
    "Correo": "Email",
    "Teléfono": "Phone",
    "Quiero recibir por correo novedades y consejos de Baffy.": "Send me Baffy news and tips by email.",
    "Tu golf. Todo esto es opcional y puedes rellenarlo cuando quieras.": "Your golf. All of this is optional and you can fill it in whenever you like.",
    "Tu club": "Your club",
    "Hándicap de tu licencia": "Your official handicap",
    "Por ejemplo, 36": "For example, 36",
    "Por ejemplo, 28": "For example, 28",
    "Si no lo sabes,": "If you don't know it,",
    "míralo en la federación": "look it up with your federation",
    "con tu nombre.": "using your name.",
    "Si tienes profesor, ¿qué hándicap dice que juegas?": "If you have a coach, what handicap do they say you play to?",
    "Día de clase": "Lesson day",
    "No tengo clase fija": "No regular lesson",
    "Lunes": "Monday", "Martes": "Tuesday", "Miércoles": "Wednesday", "Jueves": "Thursday", "Viernes": "Friday", "Sábado": "Saturday", "Domingo": "Sunday",
    "Guardar": "Save",
    "¿Tienes hándicap?": "Do you have a handicap?",
    "Es el número de tu licencia de golf. Si acabas de empezar, puede que aún no lo tengas.": "It's your official handicap. If you've just started, you may not have one yet.",
    "Sí, lo sé": "Yes, I know it",
    "Sí, pero no sé cuál es": "Yes, but I don't know it",
    "Todavía no": "Not yet",
    "Tu hándicap": "Your handicap",
    "Mirarlo en la federación": "Look it up with my federation",
    "La federación te lo dice con tu nombre y tus apellidos. Míralo y escríbelo aquí.": "Your golf federation can tell you with your full name. Look it up and enter it here.",
    "El que pone en tu licencia.": "The one on your official record.",
    "Escribe un número, por ejemplo 36 o 28,4.": "Enter a number, for example 36 or 28.4.",
    "Socio": "Member",
    "Socio fundador": "Founding member",
    "Socio n.º {}": "Member No. {0}",
    "Socio fundador n.º {}": "Founding member No. {0}",
    "SOCIO N.º {}": "MEMBER NO. {0}",
    "SOCIO FUNDADOR N.º {}": "FOUNDING MEMBER NO. {0}",
    "Ficha de socio": "Member card",
    "FICHA DE SOCIO": "MEMBER CARD",
    "Tu nombre": "Your name",
    "Desde {}": "Since {0}",
    "{} · Desde {}": "{0} · Since {1}",
    "Tu licencia dice": "Your handicap says",
    "Tu swing juega como un": "Your swing plays like a",
    "Tienes {n} golpes esperándote en el campo.": "You have {0} shots waiting for you on the course.",
    "Aún no tienes hándicap.": "You don't have a handicap yet.",
    "Cuando lo tengas, añádelo aquí.": "When you get one, add it here.",
    "Añade el hándicap de tu licencia": "Add your official handicap",
    "para ver tus dos números.": "to see your two numbers.",
    "El segundo número aparece cuando superes tu primer problema.": "The second number appears once you've fixed your first problem.",
    "Llevas {n} semanas sin practicar y tu swing empieza a notarlo.": "You haven't practiced in {0} weeks and your swing is starting to feel it.",
    "Llevas tres semanas sin practicar. Tu {} empieza a peligrar.": "Three weeks without practice. Your {0} is starting to slip.",
    "Compartir mi ficha": "Share my card",
    "Sesión": "Session", "Sesiones": "Sessions",
    "Localizados": "Found", "Superados": "Fixed",
    "Tu bolsa": "Your bag",
    "{n} de 14": "{0} of 14",
    "{n} puntos.": "{0} points.",
    "+{n} puntos": "+{0} points",
    "Te faltan {n} puntos para el {}.": "{0} points to go for the {1}.",
    "Para el {} te falta superar un problema.": "To earn the {0}, fix one more problem.",
    "Para el {} te falta superar {n} problemas.": "To earn the {0}, fix {1} more problems.",
    "{n} problemas": "{0} problems",
    "Tienes la bolsa completa.": "Your bag is full.",
    "Se ganan practicando y mejorando, y nunca se pierden.": "You earn them by practicing and improving, and you never lose them.",
    "Tus problemas": "Your problems",
    "Visto": "Spotted",
    "Trabajándolo": "Working on it",
    "Mejorando": "Improving",
    "Superado. Lo sigo vigilando": "Fixed. I'm still keeping an eye on it",
    "Ha vuelto": "It's back",
    "Todavía no he visto nada que se repita. Con cinco swings o más en una sesión te lo digo.": "I haven't seen anything repeat yet. With five or more swings in a session I'll tell you.",
    "Graba tu primera sesión y aquí aparecerá lo que vea.": "Record your first session and what I see will show up here.",
    "Tus invitaciones": "Your invitations",
    "{n} por repartir": "{0} to give",
    "Sin límite": "Unlimited",
    "Crear invitación": "Create invitation",
    "Creando…": "Creating…",
    "Muchas en poco rato. Prueba en un rato": "Too many at once. Try again later",
    "No he podido. Prueba otra vez": "Couldn't do it. Try again",
    "Ya han entrado {n} con las tuyas.": "{0} have joined with yours.",
    "Te invito a Baffy, mi profesor de golf para los días que practico solo. Se entra con invitación de un socio. Te invita el socio n.º {}, y este es tu código: {}": "I'm inviting you to Baffy, my golf coach for the days I practice alone. It's invitation only. You're invited by member No. {0}, and this is your code: {1}",
    "Usada": "Used",
    "Copiada": "Copied",
    "Cada una sirve para una persona, que entra como invitada por el socio n.º {}.": "Each one is for one person, who joins as a guest of member No. {0}.",
    "Tus sesiones": "Your sessions",
    "{} · {n} swings ›": "{0} · {1} swings ›",
    "Tus hitos": "Your milestones",
    "Aquí se quedan, con su fecha, los días que recordarás.": "The days you'll remember stay here, with their dates.",
    "Tu cuenta": "Your account",
    "Entrar en otro dispositivo": "Sign in on another device",
    "Idioma": "Language",
    "Tu swing, en 8 medidas": "Your swing, in 8 measurements",
    "8 medidas": "8 measurements",
    "Estimación": "Estimate",
    "Grábate de frente": "Film yourself face-on",
    "Grábate desde atrás": "Film yourself from behind",
    "Ha salido en {n} sesión · visto por primera vez el {}": "Showed up in {0} session · first seen on {1}",
    "Ha salido en {n} sesiones · visto por primera vez el {}": "Showed up in {0} sessions · first seen on {1}",
    "Tu primer swing grabado": "Your first recorded swing",
    "Tu primera sesión completa": "Your first full session",
    "Primer problema localizado": "First problem found",
    "Primer problema superado: {}": "First problem fixed: {0}",
    "Cuatro semanas seguidas practicando": "Four weeks in a row practicing",
    "{} en la bolsa": "{0} in the bag",
    "Palo nuevo: {}": "New club: {0}",
    "Palo {n} de 14": "Club {0} of 14",
    "Palo nuevo · {n} de 14": "New club · {0} of 14",
    "A la bolsa": "Into the bag",
    ", por ganar": ", still to earn",
    "{}, por ganar": "{0}, still to earn",
    "frente y atrás": "face-on and from behind",
    "sesión": "session",

    // ---------- los palos ----------
    "El palo con el que se termina cada hoyo. Por eso es el primero: todo empieza sabiendo acabar.": "The club that finishes every hole. That's why it comes first: it all starts with knowing how to finish.",
    "El hierro más abierto de la bolsa antigua. Era el de los apuros: arena, hierba alta y malos sitios.": "The most lofted iron in the old bag. The one for trouble: sand, long grass and bad lies.",
    "A medio camino entre el mashie y el niblick. Para los golpes altos cerca del green.": "Halfway between the mashie and the niblick. For high shots near the green.",
    "El hierro de aproximación de hace un siglo. Con él se buscaba la bandera.": "The approach iron of a century ago. The one you went flag-hunting with.",
    "Un mashie de cara más honda, pensado para sacar la bola de sitios cerrados.": "A mashie with a deeper face, made for getting the ball out of tight spots.",
    "Un mashie más largo y con menos apertura, para llegar al green desde lejos.": "A longer mashie with less loft, for reaching the green from far out.",
    "El hierro medio, para los golpes largos desde la calle.": "The middle iron, for long shots from the fairway.",
    "Mango corto y poca apertura. Servía para golpes bajos que ruedan hasta la bandera.": "Short shaft, little loft. Made for low shots that run up to the flag.",
    "Hoja larga y estrecha, casi sin apertura. Uno de los hierros más difíciles de pegar bien.": "A long, narrow blade with almost no loft. One of the hardest irons to strike well.",
    "Un hierro largo y recto para salir desde el tee.": "A long, straight-faced iron for hitting off the tee.",
    "Una madera de cara abierta. La llamaban cuchara por la forma curva de su cara.": "A lofted wood. They called it a spoon for the curved shape of its face.",
    "Una madera con una placa de latón en la suela para pegar desde suelo duro. De ahí su nombre.": "A wood with a brass plate on the sole for hitting off hard ground. Hence the name.",
    "Antes se llamaba play club. El palo más largo, el del primer golpe.": "It used to be called the play club. The longest club, the one for the first shot.",
    "Una madera corta y abierta para acercarse al green. Su nombre viene de «baff», rozar el suelo al pegar. Es el palo que da nombre a todo esto.": "A short, lofted wood for approaching the green. Its name comes from \"baff\", brushing the ground as you strike. It's the club that gave all this its name.",

    // ---------- antes y después ----------
    "Subía la cabeza.": "My head came up.",
    "Bajaba la cabeza.": "My head dropped.",
    "Me colocaba muy de pie.": "I stood too upright.",
    "Me colocaba muy agachado.": "I bent over too much.",
    "Me iba hacia atrás al subir.": "I swayed back on the backswing.",
    "Me acercaba a la bola.": "I moved toward the ball.",
    "Me quedaba atrás.": "I hung back.",
    "Giraba poco los hombros.": "My shoulder turn was short.",
    "Ya no.": "Not anymore.",
    "ANTES · {}": "BEFORE · {0}",
    "HOY · {}": "TODAY · {0}",
    "Antes y después": "Before and after",
    "Has superado un problema. Ver tu antes y después": "You've fixed a problem. See your before and after",
    "Compartir vídeo": "Share video",

    // ---------- la ficha para compartir ----------
    "Desliza para elegir el diseño": "Swipe to choose a design",
    "Guardar imagen": "Save image",
    "Compartir": "Share",
    "Clásica": "Classic", "Dos números": "Two numbers", "La bolsa": "The bag", "Carné de socio": "Member card",
    "Socio de Baffy": "Baffy member",
    "Con Baffy desde {}": "With Baffy since {0}",
    "MI LICENCIA DICE": "MY HANDICAP SAYS",
    "MI SWING DICE": "MY SWING SAYS",
    "SESIÓN CON BAFFY": "SESSION WITH BAFFY",
    "SESIONES CON BAFFY": "SESSIONS WITH BAFFY",
    "PROBLEMA SUPERADO": "PROBLEM FIXED",
    "PROBLEMAS SUPERADOS": "PROBLEMS FIXED",
    "PALOS EN MI BOLSA": "CLUBS IN MY BAG",
    "{n} PUNTOS": "{0} POINTS",
    "DESDE {}": "SINCE {0}",
    "LICENCIA": "HANDICAP", "SWING": "SWING", "PALOS": "CLUBS", "SESIÓN": "SESSION", "SESIONES": "SESSIONS", "SUPERADOS": "FIXED",
    "Baffy · mi profesor de golf": "Baffy · my golf coach",
    "Mi licencia": "My handicap",
    "dice {}.": "says {0}.",
    "Mi swing": "My swing",
    "{n} sesión.": "{0} session.",
    "{n} sesiones.": "{0} sessions.",
    "{n} problema": "{0} problem",
    "localizado.": "found.", "localizados.": "found.",
    "{n} superado.": "{0} fixed.", "{n} superados.": "{0} fixed.",
    "{n} DE 14 PALOS EN LA BOLSA": "{0} OF 14 CLUBS IN THE BAG",

    // ---------- entrada, invitación y cuenta ----------
    "Se entra por invitación de un socio.": "Membership is by invitation from a member.",
    "Tengo una invitación": "I have an invitation",
    "Ya soy socio": "I'm already a member",
    "¿No tienes invitación? Pídesela a un socio de Baffy.": "No invitation? Ask a Baffy member for one.",
    "Tu invitación": "Your invitation",
    "Escribe el código que te ha enviado un socio.": "Enter the code a member sent you.",
    "Código": "Code",
    "Pegar": "Paste",
    "Continuar": "Continue",
    "Entra en tu ficha": "Sign in to your card",
    "Escribe el correo con el que te hiciste socio y te mando un código.": "Enter the email you joined with and I'll send you a code.",
    "Enviarme el código": "Send me the code",
    "Tengo un código de otro dispositivo": "I have a code from another device",
    "Mira tu correo": "Check your email",
    "Entrar": "Sign in",
    "Enviar otro código": "Send another code",
    "Crea tu ficha": "Create your card",
    "Cuatro datos y estás dentro.": "Four details and you're in.",
    "Te invita el socio n.º {}. Cuatro datos y estás dentro.": "Member No. {0} is inviting you. Four details and you're in.",
    "Baffy guarda estos datos para tu ficha de socio y para que puedas entrar con tu correo. Puedes pedir que se borren cuando quieras.": "Baffy keeps these details for your member card and so you can sign in with your email. You can ask for them to be deleted at any time.",
    "Si {} es el correo de un socio, acabo de enviarle un código de seis cifras. Caduca en diez minutos.": "If {0} belongs to a member, I've just sent a six-digit code to it. It expires in ten minutes.",
    "Código de otro dispositivo": "Code from another device",
    "En el móvil donde ya tienes Baffy, abre Perfil y toca «Entrar en otro dispositivo». Escribe aquí el código que te da.": "On the phone where you already have Baffy, open Profile and tap \"Sign in on another device\". Enter the code it gives you here.",
    "Revisa el correo.": "Check the email address.",
    "Revisa el teléfono.": "Check the phone number.",
    "Escribe tu nombre y tus apellidos.": "Enter your first and last name.",
    "La entrada por correo estará lista muy pronto. Mientras, usa un código de otro dispositivo.": "Email sign-in will be ready very soon. In the meantime, use a code from another device.",
    "Acabo de enviarte uno. Espera un minuto antes de pedir otro.": "I've just sent you one. Wait a minute before asking for another.",
    "No he podido enviar el correo. Prueba otra vez en un momento.": "I couldn't send the email. Try again in a moment.",
    "No he podido conectar. Comprueba que tienes internet y prueba otra vez.": "I couldn't connect. Check your internet connection and try again.",
    "Ese código no vale o ha caducado. Revisa el correo o pide otro.": "That code isn't valid or has expired. Check your email or ask for another.",
    "Ese código no vale o ha caducado. Pide uno nuevo en tu otro dispositivo.": "That code isn't valid or has expired. Get a new one on your other device.",
    "Esa invitación ya la ha usado otra persona. Pide otra a quien te invitó.": "Someone else has already used that invitation. Ask the person who invited you for another.",
    "No encuentro esa invitación. Revisa el código.": "I can't find that invitation. Check the code.",
    "Bienvenido a Baffy": "Welcome to Baffy",
    "Ese número ya es tuyo y no cambia. Tienes diez invitaciones para repartir: están en tu perfil.": "That number is yours now and it won't change. You have ten invitations to give out: they're in your profile.",
    "Preparando tu código…": "Preparing your code…",
    "En el otro dispositivo abre Baffy, toca «Ya soy socio» y escribe este código. Vale una vez y caduca en diez minutos.": "On the other device, open Baffy, tap \"I'm already a member\" and enter this code. It works once and expires in ten minutes.",
    "Te invito a Baffy, mi profesor de golf para los días que practico solo. Se entra con invitación de un socio. Soy el n.º {} y esta es una de mis diez: {}": "I'm inviting you to Baffy, my golf coach for the days I practice alone. It's invitation only. I'm member No. {0} and this is one of my ten: {1}",
  };

  // ---------- el motor ----------
  const norm = (s) => String(s).replace(/\s+/g, " ").trim();
  const EXACT = new Map(), PATS = [];
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  for (const [k, v] of Object.entries(EN)) {
    if (!/\{n?\}/.test(k)) { EXACT.set(norm(k), v); continue; }
    const types = [];
    const re = new RegExp("^" + norm(k).split(/(\{n?\})/).map((p) => (p === "{}" ? (types.push("s"), "(.+?)") : p === "{n}" ? (types.push("n"), "([-+]?\\d+(?:[.,]\\d+)?)") : esc(p))).join("") + "$");
    PATS.push({ re, out: v, types, weight: k.replace(/\{n?\}/g, "").length });
  }
  PATS.sort((a, b) => b.weight - a.weight);
  const UPPER = new Map(); for (const [k, v] of EXACT) if (k !== k.toUpperCase()) UPPER.set(k.toUpperCase(), v.toUpperCase());
  const dec = (s) => s.replace(/(\d),(\d)/g, "$1.$2");
  const lowerFirst = (s) => (/^(I\b|I'|[A-Z]{2})/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
  // Los textos de un zurdo vienen con derecho e izquierdo cambiados (app.js, lr()): se traducen como los de un diestro y se vuelven a cambiar.
  const swapES = (s) => s.replace(/derech([oa])|izquierd([oa])/g, (w, a, b) => (a ? "izquierd" + a : "derech" + b));
  const swapEN = (s) => s.replace(/\b(left|right)\b/g, (w) => (w === "left" ? "right" : "left"));
  const memo = new Map();
  function tr(raw, d = 0, noSwap = false) {
    if (raw == null) return null;
    const s = norm(raw);
    if (!s || !/[a-zA-ZÀ-ÿ]/.test(s) || d > 8) return null;
    const key = noSwap ? "\u0001" + s : s;
    if (memo.has(key)) return memo.get(key);
    memo.set(key, null); // evita bucles
    const r = core(s, d, noSwap);
    memo.set(key, r);
    if (memo.size > 5000) memo.clear();
    return r;
  }
  function piece(p, type, d) {
    if (type === "n") return dec(p);
    const t = tr(p, d + 1);
    return t != null ? t : dec(p);
  }
  function core(s, d, noSwap) {
    if (EXACT.has(s)) return EXACT.get(s);
    for (const p of PATS) {
      const m = p.re.exec(s);
      if (m) return p.out.replace(/\{(\d)\}/g, (_, i) => piece(m[+i + 1], p.types[+i], d));
    }
    let m;
    // Separadores delante (" · zoom", ": subes...") y puntuación detrás ("Quédate abajo.").
    if ((m = /^([·:,;(\s]+)(.+)$/.exec(s))) { const t = tr(m[2], d + 1, noSwap); if (t != null) return m[1] + t; }
    if ((m = /^(.+?)([.:,;…)]+)$/.exec(s))) { const t = tr(m[1], d + 1, noSwap); if (t != null) return t + m[2]; }
    // En minúscula dentro de una frase ("he visto que subes la cabeza").
    if (/^[a-zñáéíóú]/.test(s)) { const t = tr(s.charAt(0).toUpperCase() + s.slice(1), d + 1, noSwap); if (t != null) return lowerFirst(t); }
    // En mayúsculas (lienzos).
    if (s === s.toUpperCase() && /[A-ZÁÉÍÓÚÑ]{3}/.test(s)) {
      if (UPPER.has(s)) return UPPER.get(s);
      const low = s.toLowerCase(), t = tr(low.charAt(0).toUpperCase() + low.slice(1), d + 1, noSwap);
      if (t != null) return t.toUpperCase();
    }
    // Por partes: " · " y luego frases.
    for (const split of [/ · /, /(?<=[.!?»])\s+(?=[A-ZÁÉÍÓÚÑ¿¡«])/]) {
      const parts = s.split(split);
      if (parts.length < 2) continue;
      const out = parts.map((p) => tr(p, d + 1, noSwap));
      if (out.some((x) => x != null)) return parts.map((p, i) => (out[i] != null ? out[i] : p)).join(split.source === " · " ? " · " : " ");
    }
    // Después de partir en frases: si no, a una frase de diestro ya traducida se le cambiaba el lado.
    if (!noSwap && /derech|izquierd/.test(s)) { const t = tr(swapES(s), d + 1, true); if (t != null) return swapEN(t); }
    return null;
  }
  const tx = (s) => { if (typeof s !== "string") return s; const t = tr(s); if (t == null) return s; const lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0]; return lead + t + trail; };
  window.BaffyT = tx;
  window.BaffyTr = tr; // para las pruebas: null si no hay traducción
  // Textos que se han quedado en español (en la página y en los lienzos dibujados hasta ahora).
  const SPANISH = /[áéíóúñ¿¡]|\b(el|la|los|las|de|del|tu|tus|en|que|con|por|para|sin|una?|te|se|has|hay|muy|más|aquí|hoy|swings? de)\b/i;
  const canvasMiss = new Set();
  const looksES = (s) => SPANISH.test(s) && tr(s) == null && !/^[\d\s.,:+\-·%°/()]*$/.test(s);
  window.BaffyMissing = () => {
    const out = new Set(canvasMiss);
    const it = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = it.nextNode(); n; n = it.nextNode()) {
      if (n.nodeType === 3) { const v = norm(n.nodeValue); if (v && !off(n.parentElement) && looksES(v)) out.add(v); }
      else if (!n.closest('[translate="no"]')) for (const a of ATTRS) { const v = n.getAttribute(a); if (v && looksES(v)) out.add("[" + a + "] " + v); }
    }
    return [...out];
  };

  // ---------- la página ----------
  const ATTRS = ["aria-label", "placeholder", "title", "alt"];
  const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "CODE", "NOSCRIPT"]);
  const off = (el) => !el || SKIP.has(el.tagName) || (el.closest && el.closest('[translate="no"]'));
  function doText(n) {
    const v = n.nodeValue; if (!v || !v.trim() || off(n.parentElement)) return;
    const t = tx(v); if (t !== v) n.nodeValue = t;
  }
  function doEl(el) {
    if (el.closest && el.closest('[translate="no"]')) return; // los atributos de un textarea o un input sí se traducen (placeholder)
    for (const a of ATTRS) { const v = el.getAttribute(a); if (v) { const t = tx(v); if (t !== v) el.setAttribute(a, t); } }
    if (el.tagName === "INPUT" && (el.type === "button" || el.type === "submit") && el.value) { const t = tx(el.value); if (t !== el.value) el.value = t; }
  }
  function walk(root) {
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1) return;
    doEl(root);
    const it = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = it.nextNode(); n; n = it.nextNode()) n.nodeType === 3 ? doText(n) : doEl(n);
  }
  const mo = new MutationObserver((recs) => {
    for (const r of recs) {
      if (r.type === "childList") r.addedNodes.forEach(walk);
      else if (r.type === "characterData") doText(r.target);
      else if (r.type === "attributes") doEl(r.target);
    }
  });
  // La página se esconde hasta que está traducida, para que no se vea el español un instante.
  const hide = document.createElement("style"); hide.textContent = "body{visibility:hidden}"; document.head.appendChild(hide);
  mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  document.addEventListener("DOMContentLoaded", () => { walk(document.body); paintSwitches(); hide.remove(); });
  new MutationObserver(() => paintSwitches()).observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(() => hide.remove(), 3000); // por si acaso

  // ---------- fuera de la página ----------
  // Fechas: "es-ES" pasa al inglés.
  const fixLoc = (l) => (l == null || /^es\b/i.test(String(l)) ? LOCALE : l);
  for (const f of ["toLocaleDateString", "toLocaleString", "toLocaleTimeString"]) {
    const orig = Date.prototype[f];
    Date.prototype[f] = function (l, o) { return orig.call(this, fixLoc(l), o); };
  }
  // Lienzos: hoja del profesor, ficha, antes y después, etiquetas sobre las imágenes.
  const C2D = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
  if (C2D) for (const f of ["fillText", "strokeText", "measureText"]) {
    const orig = C2D[f];
    C2D[f] = function (t, ...rest) {
      if (typeof t !== "string") return orig.call(this, t, ...rest);
      const o = tx(t); if (o === t && f === "fillText" && looksES(norm(t)) && canvasMiss.size < 200) canvasMiss.add("[lienzo] " + norm(t));
      return orig.call(this, o, ...rest);
    };
  }
  // Compartir y copiar (la invitación por WhatsApp, la hoja, la ficha).
  if (navigator.share) {
    const orig = navigator.share.bind(navigator);
    navigator.share = (d) => orig(d ? { ...d, ...(d.text ? { text: tx(d.text) } : {}), ...(d.title ? { title: tx(d.title) } : {}) } : d);
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    const orig = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = (t) => orig(tx(t));
  }
  for (const f of ["alert", "confirm"]) { const orig = window[f]; if (orig) window[f] = (m) => orig.call(window, tx(m)); }
})();
