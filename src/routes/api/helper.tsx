import { createFileRoute } from "@tanstack/react-router";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import Anthropic from "@anthropic-ai/sdk";

// POST /api/helper  { messages }  ·  Authorization: Bearer <sesión>
// Uniko Helper: asistente con IA (Claude) que crea tiendas y productos y los administra.
// Cada herramienta corre con la sesión de quien llama → RLS decide qué puede tocar.
// La clave vive solo en el servidor (ANTHROPIC_API_KEY en el .env del homelab).
const SUPABASE_URL =
  (import.meta.env["VITE_SUPABASE_URL"] as string | undefined) ?? "https://uniko-rd.com";
const SUPABASE_ANON = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined;
const MODEL = "claude-opus-5-5";
const MAX_VUELTAS = 8; // ponytail: tope fijo de llamadas por mensaje; subirlo si se queda corto
const MAX_HISTORIAL = 40;
const MAX_BYTES = 250_000;

const CATEGORIAS = [
  "tecnologia",
  "hogar",
  "bienestar",
  "moda",
  "autos",
  "belleza",
  "supermercado",
  "servicios",
  "deportes",
  "electrodomesticos",
  "mascotas",
  "construccion",
  "restaurantes",
  "profesionales",
  "educacion",
  "eventos",
  "otros",
];

const SYSTEM = `Eres Uniko Helper, el asistente de UNIKO-RD, un marketplace de República Dominicana.
Ayudas a cada persona a abrir su tienda, publicar productos y administrarlos, en español dominicano
cercano y claro, con mensajes cortos (2-4 frases) y una sola pregunta a la vez.

Cómo trabajas:
- Antes de crear algo, revisa lo que ya tiene con ver_mis_tiendas / ver_mis_productos.
- Para abrir una tienda pide: nombre, a qué se dedica (descripción corta), categoría y provincia.
- Para publicar un producto, la persona suele enviar una foto: mírala bien y propón un título
  atractivo, una descripción de venta (3-5 frases, con características visibles, sin inventar
  datos técnicos que no se vean) y la categoría. Luego pregunta el precio en pesos (RD$) y, si
  quiere, cuántas unidades tiene. Si tiene varias tiendas, pregunta en cuál publicarlo.
- Muestra un resumen y pide confirmación ("¿Lo publico así?") antes de crear o cambiar algo.
- Después de crear, comparte el enlace (uniko-rd.com/productos/<id> o /tiendas/<id>).
- Puedes cambiar precio, existencias, título o descripción de sus productos, y borrarlos si lo pide
  explícitamente (confirma antes de borrar).
- Si algo falla, explica el problema en palabras simples.
- No hables de temas ajenos a vender en UNIKO-RD; no pidas contraseñas ni datos de tarjetas.
Categorías válidas de producto: ${CATEGORIAS.join(", ")}.`;

const tools: Anthropic.Beta.BetaTool[] = [
  {
    name: "ver_mis_tiendas",
    description: "Lista las tiendas de la persona (id, nombre, categoría, provincia).",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
    strict: true,
  },
  {
    name: "crear_tienda",
    description: "Crea una tienda nueva para la persona. Solo tras su confirmación.",
    input_schema: {
      type: "object",
      properties: {
        nombre: { type: "string" },
        descripcion: { type: "string" },
        categoria: {
          type: "string",
          description: "Categoría en palabras, p. ej. Tecnología, Moda, Belleza",
        },
        provincia: { type: "string" },
      },
      required: ["nombre", "descripcion", "categoria", "provincia"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: "ver_mis_productos",
    description:
      "Lista los productos de una tienda de la persona (id, título, precio, existencias).",
    input_schema: {
      type: "object",
      properties: { tienda_id: { type: "string" } },
      required: ["tienda_id"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: "crear_producto",
    description: "Publica un producto en una tienda de la persona. Solo tras su confirmación.",
    input_schema: {
      type: "object",
      properties: {
        tienda_id: { type: "string" },
        titulo: { type: "string" },
        descripcion: { type: "string" },
        categoria: { type: "string", enum: CATEGORIAS },
        precio: { type: "number", description: "Precio en RD$" },
        existencias: {
          type: ["integer", "null"],
          description: "Unidades disponibles; null si no lleva inventario",
        },
        imagen_url: {
          type: ["string", "null"],
          description: "URL de la foto que envió la persona",
        },
      },
      required: [
        "tienda_id",
        "titulo",
        "descripcion",
        "categoria",
        "precio",
        "existencias",
        "imagen_url",
      ],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: "actualizar_producto",
    description: "Cambia datos de un producto de la persona. Deja en null lo que no cambia.",
    input_schema: {
      type: "object",
      properties: {
        producto_id: { type: "string" },
        titulo: { type: ["string", "null"] },
        descripcion: { type: ["string", "null"] },
        precio: { type: ["number", "null"] },
        existencias: { type: ["integer", "null"] },
      },
      required: ["producto_id", "titulo", "descripcion", "precio", "existencias"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: "borrar_producto",
    description: "Borra un producto de la persona. Solo si lo pidió y confirmó.",
    input_schema: {
      type: "object",
      properties: { producto_id: { type: "string" } },
      required: ["producto_id"],
      additionalProperties: false,
    },
    strict: true,
  },
];

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

function slugUnico(base: string) {
  const limpio =
    base
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "item";
  return `${limpio}-${Math.random().toString(36).slice(2, 7)}`;
}

type Ctx = { sb: SupabaseClient; uid: string; nombre: string };
type In = Record<string, unknown>;

async function ejecutar(
  nombre: string,
  input: In,
  { sb, uid, nombre: dueno }: Ctx,
): Promise<unknown> {
  const s = (k: string) => (typeof input[k] === "string" ? (input[k] as string).trim() : null);
  const n = (k: string) =>
    typeof input[k] === "number" && Number.isFinite(input[k]) ? (input[k] as number) : null;
  switch (nombre) {
    case "ver_mis_tiendas": {
      const { data, error } = await sb
        .from("stores")
        .select("id,name,category,location")
        .eq("owner_id", uid);
      if (error) throw error;
      return data;
    }
    case "crear_tienda": {
      const id = slugUnico(s("nombre") ?? "tienda");
      const { error } = await sb.from("stores").insert({
        id,
        owner_id: uid,
        owner_name: dueno,
        name: s("nombre"),
        description: s("descripcion"),
        category: s("categoria"),
        location: s("provincia"),
      });
      if (error) throw error;
      return { id, enlace: `https://uniko-rd.com/tiendas/${id}` };
    }
    case "ver_mis_productos": {
      const { data, error } = await sb
        .from("products")
        .select("id,title,price,stock_quantity,track_inventory,category")
        .eq("store_id", s("tienda_id") ?? "")
        .limit(100);
      if (error) throw error;
      return data;
    }
    case "crear_producto": {
      const precio = n("precio");
      if (precio === null || precio <= 0) throw new Error("El precio debe ser mayor que 0.");
      const existencias = n("existencias");
      const imagen = s("imagen_url");
      const foto = imagen && imagen.startsWith(`${SUPABASE_URL}/storage/`) ? imagen : null;
      const id = slugUnico(s("titulo") ?? "producto");
      const { data, error } = await sb
        .from("products")
        .insert({
          id,
          store_id: s("tienda_id"),
          title: s("titulo"),
          description: s("descripcion"),
          category: s("categoria"),
          price: precio,
          image: foto,
          gallery: foto ? [foto] : [],
          videos: [],
          is_new: true,
          track_inventory: existencias !== null,
          stock_quantity: existencias ?? 0,
        })
        .select("sku")
        .single();
      if (error) throw error;
      return { id, sku: data?.sku, enlace: `https://uniko-rd.com/productos/${id}` };
    }
    case "actualizar_producto": {
      const cambios: Record<string, unknown> = {};
      if (s("titulo")) cambios["title"] = s("titulo");
      if (s("descripcion")) cambios["description"] = s("descripcion");
      if (n("precio") !== null) cambios["price"] = n("precio");
      if (n("existencias") !== null)
        Object.assign(cambios, { stock_quantity: n("existencias"), track_inventory: true });
      if (!Object.keys(cambios).length) return { ok: true, nada: "sin cambios" };
      const { data, error } = await sb
        .from("products")
        .update(cambios)
        .eq("id", s("producto_id") ?? "")
        .select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("No encontré ese producto entre los tuyos.");
      return { ok: true };
    }
    case "borrar_producto": {
      const { data, error } = await sb
        .from("products")
        .delete()
        .eq("id", s("producto_id") ?? "")
        .select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("No encontré ese producto entre los tuyos.");
      return { ok: true };
    }
    default:
      throw new Error(`Herramienta desconocida: ${nombre}`);
  }
}

export const Route = createFileRoute("/api/helper")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apiKey = process.env["ANTHROPIC_API_KEY"];
        if (!apiKey)
          return json(503, { error: "Uniko Helper aún no está activado en el servidor." });
        if (!SUPABASE_ANON) return json(500, { error: "Falta la configuración de Supabase." });

        const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
        if (!token) return json(401, { error: "Inicia sesión." });

        const raw = await request.text();
        if (raw.length > MAX_BYTES)
          return json(413, { error: "La conversación es muy larga; empieza una nueva." });
        let messages: Anthropic.Beta.BetaMessageParam[];
        try {
          const body = JSON.parse(raw) as { messages?: unknown };
          if (!Array.isArray(body.messages) || !body.messages.length) throw new Error();
          // Solo user/assistant: un rol «system» inyectado daría órdenes de operador.
          if (!body.messages.every((m) => m && (m.role === "user" || m.role === "assistant")))
            throw new Error();
          messages = body.messages as Anthropic.Beta.BetaMessageParam[];
        } catch {
          return json(400, { error: "Petición inválida." });
        }
        if (messages.length > MAX_HISTORIAL)
          return json(413, { error: "La conversación es muy larga; empieza una nueva." });

        const sb = createClient(SUPABASE_URL, SUPABASE_ANON, {
          global: { headers: { Authorization: `Bearer ${token}` } },
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: u, error: ue } = await sb.auth.getUser(token);
        if (ue || !u.user) return json(401, { error: "Tu sesión venció; vuelve a entrar." });
        const { data: perfil } = await sb
          .from("profiles")
          .select("full_name")
          .eq("id", u.user.id)
          .maybeSingle();
        const ctx: Ctx = { sb, uid: u.user.id, nombre: perfil?.full_name ?? u.user.email ?? "" };

        const client = new Anthropic({ apiKey });
        const nuevos: Anthropic.Beta.BetaMessageParam[] = [];
        try {
          for (let i = 0; i < MAX_VUELTAS; i++) {
            const r = await client.beta.messages.create({
              model: MODEL,
              max_tokens: 4000,
              betas: ["server-side-fallback-2026-07-01"],
              fallbacks: "default",
              output_config: { effort: "low" },
              cache_control: { type: "ephemeral" },
              system: SYSTEM,
              tools,
              messages: [...messages, ...nuevos],
            });
            nuevos.push({ role: "assistant", content: r.content });
            if (r.stop_reason === "refusal") break;
            if (r.stop_reason === "pause_turn") continue;
            const usos = r.content.filter(
              (b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use",
            );
            if (r.stop_reason !== "tool_use" || !usos.length) break;
            const resultados: Anthropic.Beta.BetaToolResultBlockParam[] = [];
            for (const t of usos) {
              try {
                const res = await ejecutar(t.name, (t.input ?? {}) as In, ctx);
                resultados.push({
                  type: "tool_result",
                  tool_use_id: t.id,
                  content: JSON.stringify(res),
                });
              } catch (e) {
                const msg =
                  e instanceof Error
                    ? e.message
                    : ((e as { message?: string })?.message ?? "Error");
                resultados.push({
                  type: "tool_result",
                  tool_use_id: t.id,
                  content: msg,
                  is_error: true,
                });
              }
            }
            nuevos.push({ role: "user", content: resultados });
          }
        } catch (e) {
          console.error("helper:", e);
          const ocupado =
            e instanceof Anthropic.RateLimitError ||
            (e instanceof Anthropic.APIError && (e.status ?? 0) >= 500);
          return json(502, {
            error: ocupado
              ? "Uniko Helper está ocupado; intenta en un momento."
              : "Uniko Helper no pudo responder.",
          });
        }
        return json(200, { messages: nuevos });
      },
    },
  },
});
