import { supabase } from "./supabase";
import { CHAT_ACTIVO } from "./chat";

/** Reportes y bloqueos (migration_v25). Apple Guideline 1.2: contenido de usuarios. */

export type TipoReporte =
  "producto" | "tienda" | "servicio" | "propiedad" | "vehiculo" | "conversacion";

export const MOTIVOS_REPORTE = [
  { id: "fraude", etiqueta: "Estafa o fraude" },
  { id: "ofensivo", etiqueta: "Contenido ofensivo o inapropiado" },
  { id: "prohibido", etiqueta: "Producto prohibido o ilegal" },
  { id: "acoso", etiqueta: "Acoso o amenazas" },
  { id: "spam", etiqueta: "Spam o publicidad engañosa" },
  { id: "otro", etiqueta: "Otro motivo" },
] as const;

export type MotivoReporte = (typeof MOTIVOS_REPORTE)[number]["id"];

export type Reporte = {
  id: string;
  reporter_id: string | null;
  tipo: TipoReporte;
  objetivo_id: string;
  objetivo_nombre: string | null;
  motivo: MotivoReporte;
  detalle: string | null;
  estado: "pendiente" | "retirado" | "descartado";
  created_at: string;
  revisado_at: string | null;
};

export async function enviarReporte(r: {
  tipo: TipoReporte;
  objetivoId: string;
  objetivoNombre?: string | undefined;
  motivo: MotivoReporte;
  detalle?: string | undefined;
}): Promise<void> {
  const { error } = await supabase.from("content_reports").insert({
    tipo: r.tipo,
    objetivo_id: r.objetivoId,
    objetivo_nombre: r.objetivoNombre?.slice(0, 300) ?? null,
    motivo: r.motivo,
    detalle: r.detalle?.trim().slice(0, 1000) || null,
  });
  if (error) throw new Error(error.message);
}

/** Ids de las conversaciones que yo bloqueé. */
export async function fetchMisBloqueos(): Promise<Set<string>> {
  if (!CHAT_ACTIVO) return new Set();
  const { data, error } = await supabase.from("conversation_blocks").select("conversation_id");
  if (error) throw new Error(error.message);
  return new Set(((data ?? []) as { conversation_id: string }[]).map((b) => b.conversation_id));
}

export async function bloquearConversacion(conversationId: string): Promise<void> {
  const { error } = await supabase
    .from("conversation_blocks")
    .insert({ conversation_id: conversationId });
  // 23505 = ya estaba bloqueada: el resultado que se pedía ya existe.
  if (error && error.code !== "23505") throw new Error(error.message);
}

export async function desbloquearConversacion(conversationId: string): Promise<void> {
  const { error } = await supabase
    .from("conversation_blocks")
    .delete()
    .eq("conversation_id", conversationId);
  if (error) throw new Error(error.message);
}
