// El servidor de "Pregúntale a Baffy": recibe la conversación y la ficha del jugador,
// habla con Claude y devuelve la respuesta poco a poco (SSE).
// Sin dependencias de Deno aquí, para poder probarlo también con Node.
import Anthropic from "@anthropic-ai/sdk";
import { BAFFY, catalogo, fichaJugador, idioma, type Contexto } from "./prompt.ts";

const MODEL = "claude-opus-5-5";
const MAX_MENSAJES = 40, MAX_LETRAS = 2000, MAX_CONTEXTO = 40_000, MAX_VUELTAS = 3;

const ORIGENES = ["https://vibato.github.io", "https://app.baffyapp.com", "https://baffyapp.com", "http://localhost:8080", "http://127.0.0.1:8080"];
function cors(req: Request): Record<string, string> {
  const o = req.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin": ORIGENES.includes(o) ? o : ORIGENES[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

// Lo que Baffy puede dejar guardado en la app. El móvil lo recibe y lo guarda; aquí solo se define la forma.
const TOOLS: Anthropic.Beta.BetaToolUnion[] = [
  {
    name: "guardar_plan",
    description: "Guarda en la app el plan del jugador para que lo vea fuera de la conversación. Úsala cuando el jugador pida su plan de la semana, su objetivo del mes o una proyección, o cuando cambie algo del plan hablando. Manda siempre el plan completo: lo que no incluyas se borra. Si una parte no cambia, repítela tal como está en la ficha; si no existe todavía, manda null.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      required: ["semana", "mes", "proyeccion"],
      properties: {
        semana: {
          anyOf: [{ type: "null" }, {
            type: "object",
            additionalProperties: false,
            required: ["titulo", "porque", "bolas", "minutos", "bloques"],
            properties: {
              titulo: { type: "string", description: "Qué se trabaja esta semana, en pocas palabras." },
              porque: { type: "string", description: "El porqué del plan en una frase." },
              bolas: { type: "integer", description: "Bolas totales de la sesión." },
              minutos: { type: "integer", description: "Duración aproximada." },
              bloques: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  required: ["nombre", "bolas", "piensa", "ejercicio"],
                  properties: {
                    nombre: { type: "string" },
                    bolas: { type: "integer" },
                    piensa: { type: "string", description: "La única cosa en la que pensar en este bloque. Vacío si es calentamiento." },
                    ejercicio: { type: "string", description: "Qué hacer, en una o dos frases." },
                  },
                },
              },
            },
          }],
        },
        mes: {
          anyOf: [{ type: "null" }, {
            type: "object",
            additionalProperties: false,
            required: ["objetivo", "como"],
            properties: {
              objetivo: { type: "string", description: "Un solo objetivo, comprobable por la app." },
              como: { type: "string", description: "Qué tiene que hacer el jugador para conseguirlo." },
            },
          }],
        },
        proyeccion: {
          anyOf: [{ type: "null" }, {
            type: "object",
            additionalProperties: false,
            required: ["frase", "condiciones"],
            properties: {
              frase: { type: "string", description: "La proyección, siempre condicional: 'Si..., podrías...'." },
              condiciones: { type: "array", items: { type: "string" }, description: "Lo que tiene que hacer el jugador." },
            },
          }],
        },
      },
    },
  },
  {
    name: "guardar_dato",
    description: "Guarda un dato estable que el jugador acaba de contar sobre sí mismo, para recordarlo en la próxima conversación. Solo datos de su golf.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      required: ["clave", "valor"],
      properties: {
        clave: { type: "string", enum: ["handicap_oficial", "dia_de_clase", "tiene_profesor", "tiempo_para_practicar", "objetivo_personal", "molestia_fisica", "otro"] },
        valor: { type: "string" },
      },
    },
  },
];

type Entrada = { role: "user" | "assistant"; content: string };
// Imágenes paradas de la sesión de hoy que manda el móvil con la pregunta: JPEG en base64 y una frase que dice qué es cada una.
type Imagen = { que: string; data: string };
const MAX_IMAGENES = 3, MAX_IMAGEN = 400_000;

function imagenes(v: unknown): Imagen[] {
  if (!Array.isArray(v)) return [];
  const out: Imagen[] = [];
  for (const i of v as Imagen[]) {
    if (out.length >= MAX_IMAGENES) break;
    if (!i || typeof i.data !== "string" || typeof i.que !== "string") continue;
    // Solo JPEG de un tamaño razonable; lo demás se ignora sin romper la conversación.
    if (i.data.length > MAX_IMAGEN || !i.data.startsWith("/9j/") || !/^[A-Za-z0-9+/]+={0,2}$/.test(i.data)) continue;
    out.push({ que: i.que.slice(0, 200), data: i.data });
  }
  return out;
}

export function valida(body: unknown): { messages: Entrada[]; context: Contexto; images: Imagen[] } | string {
  if (!body || typeof body !== "object") return "Petición vacía.";
  const b = body as { messages?: unknown; context?: unknown; images?: unknown };
  if (!Array.isArray(b.messages) || !b.messages.length) return "Falta la conversación.";
  if (b.messages.length > MAX_MENSAJES) return "La conversación es demasiado larga. Empieza una nueva.";
  const messages: Entrada[] = [];
  for (const m of b.messages as Entrada[]) {
    if (!m || (m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string" || !m.content.trim()) return "Mensaje con forma incorrecta.";
    if (m.content.length > MAX_LETRAS * (m.role === "assistant" ? 4 : 1)) return "El mensaje es demasiado largo.";
    messages.push({ role: m.role, content: m.content });
  }
  if (messages[0].role !== "user" || messages[messages.length - 1].role !== "user") return "La conversación tiene que empezar y acabar con el jugador.";
  const context = (b.context && typeof b.context === "object" ? b.context : {}) as Contexto;
  if (JSON.stringify(context).length > MAX_CONTEXTO) return "La ficha del jugador es demasiado grande.";
  return { messages, context, images: imagenes(b.images) };
}

export async function handler(req: Request, env: (k: string) => string | undefined): Promise<Response> {
  const H = cors(req);
  const json = (status: number, error: string) => new Response(JSON.stringify({ error }), { status, headers: { ...H, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: H });
  if (req.method !== "POST") return json(405, "Solo POST.");

  const apiKey = env("ANTHROPIC_API_KEY");
  if (!apiKey) return json(503, "Baffy todavía no tiene la clave para contestar.");

  let body: unknown;
  try { body = await req.json(); } catch { return json(400, "No he entendido la petición."); }
  const ok = valida(body);
  if (typeof ok === "string") return json(400, ok);

  const client = new Anthropic({ apiKey, baseURL: env("ANTHROPIC_BASE_URL") || undefined });
  // Lo fijo primero (se guarda en caché); la ficha de este jugador, después.
  const system: Anthropic.Beta.BetaTextBlockParam[] = [
    { type: "text", text: [BAFFY, catalogo(ok.context.fallos)].filter(Boolean).join("\n\n"), cache_control: { type: "ephemeral" } },
    { type: "text", text: [fichaJugador(ok.context), idioma(ok.context)].filter(Boolean).join("\n\n") },
  ];
  const messages: Anthropic.Beta.BetaMessageParam[] = ok.messages.map((m) => ({ role: m.role, content: m.content }));
  // Las imágenes van delante de la última pregunta del jugador, cada una con su frase.
  if (ok.images.length) {
    const ultima = ok.messages[ok.messages.length - 1].content;
    messages[messages.length - 1] = { role: "user", content: [
      { type: "text", text: "Imágenes paradas de la sesión de hoy, sacadas por la app (el jugador no las ha elegido ni las ve aquí):" },
      ...ok.images.flatMap((i, n): Anthropic.Beta.BetaContentBlockParam[] => [
        { type: "text", text: `Imagen ${n + 1}. ${i.que}` },
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: i.data } },
      ]),
      { type: "text", text: ultima },
    ] };
  }

  const enc = new TextEncoder();
  const body$ = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      const send = (o: unknown) => ctrl.enqueue(enc.encode(`data: ${JSON.stringify(o)}\n\n`));
      try {
        for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
          const stream = client.beta.messages.stream({
            model: MODEL,
            max_tokens: 4000,
            // Charla corta: esfuerzo bajo para que conteste rápido.
            output_config: { effort: "low" },
            // Si el modelo principal declina por un filtro, la API lo reintenta sola con otro.
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
            system, tools: TOOLS, messages,
          });
          stream.on("text", (t) => send({ t: "text", v: t }));
          const msg = await stream.finalMessage();
          if (msg.stop_reason === "refusal") { send({ t: "error", v: "De eso no puedo hablar. ¿Volvemos a tu golf?" }); break; }
          if (msg.stop_reason !== "tool_use") break;
          // Baffy quiere guardar algo: se lo pasamos al móvil, le confirmamos y sigue hablando.
          messages.push({ role: "assistant", content: msg.content as Anthropic.Beta.BetaContentBlockParam[] });
          const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
          for (const b of msg.content) {
            if (b.type !== "tool_use") continue;
            const known = b.name === "guardar_plan" || b.name === "guardar_dato";
            if (known) send({ t: b.name === "guardar_plan" ? "plan" : "dato", v: b.input });
            results.push({ type: "tool_result", tool_use_id: b.id, content: known ? "Guardado en la app." : "Esa herramienta no existe.", is_error: !known });
          }
          messages.push({ role: "user", content: results });
          send({ t: "text", v: "\n\n" });
        }
        send({ t: "done" });
      } catch (e) {
        const v = e instanceof Anthropic.RateLimitError ? "Hay mucha gente preguntando ahora mismo. Prueba en un minuto."
          : e instanceof Anthropic.AuthenticationError ? "Baffy no puede contestar: la clave no es válida."
          : e instanceof Anthropic.APIConnectionError ? "No he podido conectar. Prueba otra vez."
          : "Algo ha fallado al contestar. Prueba otra vez.";
        console.error("baffy-chat", e);
        send({ t: "error", v });
      } finally { ctrl.close(); }
    },
  });
  return new Response(body$, { headers: { ...H, "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" } });
}
