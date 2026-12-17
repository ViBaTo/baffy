# baffy-chat

El servidor de "Pregúntale a Baffy". Recibe la conversación y la ficha del jugador, habla con Claude y devuelve la respuesta poco a poco.

- `prompt.ts`: quién es Baffy, cómo habla, qué sabe y qué no, y cómo se escribe la ficha del jugador.
- `handler.ts`: validación, llamada a Claude (`claude-opus-5-5`, esfuerzo bajo) y las dos cosas que Baffy puede guardar en la app (`guardar_plan`, `guardar_dato`).
- `index.ts`: entrada para Supabase Edge Functions.

Secreto necesario: `ANTHROPIC_API_KEY`.

Petición: `POST { messages: [{ role, content }], context, images? }`. `images` es opcional: hasta tres `{ que, data }` (JPEG en base64 y una frase que dice qué es), que Baffy ve junto a la última pregunta. Respuesta: `text/event-stream` con líneas `data: {"t": "text" | "plan" | "dato" | "error" | "done", "v": ...}`.

En el móvil, `baffy.js` guarda: `baffy.chat` (conversación), `baffy.plan` (semana, mes y proyección) y `baffy.notes` (datos que cuenta el jugador). Lee `baffy.profile`, `baffy.progress`, `baffy.sessions`, `baffy.focus`, `baffy.coach`, `baffy.coachNote` y `baffy.hand`.
