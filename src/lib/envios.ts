// «Envíos Unikos»: tipos, textos y llamadas compartidas (landing, panel del mensajero, tienda y admin).
import { supabase } from "./supabase";

export const ENVIOS = "Envíos Unikos";
export const PANEL_ENVIOS = "https://uniko-rd.com/envios/panel";

export type EstadoMensajero = "pendiente" | "aprobado" | "pausado" | "rechazado";
export type Mensajero = {
  id: string;
  nombre: string;
  apellido: string;
  telefono: string;
  cedula: string;
  provincia: string;
  moto: string;
  placa: string;
  metodo_pago: string | null;
  status: EstadoMensajero;
  nota_admin: string | null;
  disponible: boolean;
  created_at: string;
};

export type EstadoEnvio =
  "solicitado" | "ofrecido" | "aceptado" | "recogido" | "entregado" | "cancelado";
export type Envio = {
  id: string;
  purchase_request_id: string;
  driver_id: string | null;
  status: EstadoEnvio;
  provincia: string | null;
  recogida: string | null;
  contenido: string | null;
  cobrar: number;
  tarifa: number;
  comision: number;
  nota: string | null;
  rechazos: string[];
  created_at: string;
  delivered_at: string | null;
  comision_pagada_at: string | null;
};

export type ContactoEnvio = {
  cliente: string;
  telefono: string;
  direccion: string;
  nota: string | null;
  tiendas: {
    nombre: string;
    ubicacion: string | null;
    lat: number | null;
    lng: number | null;
    telefono: string | null;
  }[];
};

export const ESTADO_ENVIO: Record<EstadoEnvio, { label: string; pill: string }> = {
  solicitado: { label: "Por asignar", pill: "bg-amber-500/15 text-amber-700" },
  ofrecido: { label: "Esperando respuesta", pill: "bg-violet-500/15 text-violet-700" },
  aceptado: { label: "Aceptado", pill: "bg-primary/10 text-primary" },
  recogido: { label: "En camino", pill: "bg-primary/10 text-primary" },
  entregado: { label: "Entregado", pill: "bg-emerald-500/15 text-emerald-700" },
  cancelado: { label: "Cancelado", pill: "bg-muted text-muted-foreground" },
};

export const ESTADO_MENSAJERO: Record<EstadoMensajero, { label: string; pill: string }> = {
  pendiente: { label: "En revisión", pill: "bg-amber-500/15 text-amber-700" },
  aprobado: { label: "Aprobado", pill: "bg-emerald-500/15 text-emerald-700" },
  pausado: { label: "Pausado", pill: "bg-muted text-muted-foreground" },
  rechazado: { label: "Rechazado", pill: "bg-destructive/10 text-destructive" },
};

const ERRORES: Record<string, string> = {
  sin_permiso: "No tienes permiso para hacer esto.",
  orden_cerrada: "Esta orden ya está cerrada.",
  falta_provincia: "Elige la provincia de entrega.",
  ya_solicitado: "Esta orden ya tiene un envío en curso.",
  falta_comision: "Pon la comisión del mensajero (mayor que 0).",
  mensajero_no_aprobado: "Ese mensajero no está aprobado.",
  estado_invalido: "El envío cambió de estado. Actualizamos la lista.",
  oferta_no_disponible: "Esta oferta ya no está disponible.",
  comision_cambio: "La comisión cambió mientras la mirabas. Revísala y vuelve a responder.",
  drivers_cedula_idx: "Ya hay un mensajero registrado con esa cédula.",
  drivers_telefono_check: "Escribe un teléfono válido de 10 dígitos.",
  drivers_cedula_check: "La cédula debe tener 11 dígitos.",
  drivers_placa_check: "Escribe la placa de la moto.",
};
export const errorEnvio = (m: string) =>
  Object.entries(ERRORES).find(([k]) => m.includes(k))?.[1] ?? m;

/** Llama una RPC de envíos; lanza un Error con mensaje legible. */
export async function rpcEnvio<T = void>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(errorEnvio(error.message));
  return data as T;
}

/** Fotos privadas del mensajero: nombres fijos para poder reemplazarlas y borrarlas con la cuenta. */
export const DOCUMENTOS = ["cedula", "licencia"] as const;
export const BUCKET_MENSAJEROS = "mensajeros";
export const rutaDocumento = (uid: string, doc: string) => `${uid}/${doc}`;

export async function subirDocumento(uid: string, doc: string, file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("Usa una foto JPG, PNG o WebP.");
  if (file.size > 10 * 1024 * 1024) throw new Error("La foto supera 10 MB.");
  const { error } = await supabase.storage
    .from(BUCKET_MENSAJEROS)
    .upload(rutaDocumento(uid, doc), file, { upsert: true, contentType: file.type });
  if (error) throw new Error(`No se pudo subir la foto de la ${doc}: ${error.message}`);
}

export function enlaceWhatsApp(telefono: string, texto: string) {
  const d = telefono.replace(/\D/g, "");
  return `https://wa.me/${d.length === 10 ? `1${d}` : d}?text=${encodeURIComponent(texto)}`;
}

export const enlaceMapa = (consulta: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(consulta)}`;
