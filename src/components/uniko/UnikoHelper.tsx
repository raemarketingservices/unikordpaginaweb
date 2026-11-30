import { useEffect, useRef, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { Camera, Send, Sparkles, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { subirImagen } from "@/lib/queries";
import { useAuth } from "@/lib/auth";

// Uniko Helper: asistente con IA para crear tiendas y productos. Habla con /api/helper.
// El historial (formato de la API de Claude) vive en el navegador y se reenvía en cada turno.
type Bloque =
  | { type: "text"; text: string }
  | { type: "image"; source: { type: "url"; url: string } }
  | { type: string; [k: string]: unknown };
type Mensaje = { role: "user" | "assistant"; content: string | Bloque[] };

const ATAJOS = ["Quiero crear mi tienda", "Quiero publicar un producto", "Ver mis productos"];
const clave = (uid: string) => `uniko-helper-${uid}`;

function textoDe(m: Mensaje): string {
  if (typeof m.content === "string") return m.content;
  return m.content
    .filter((b) => b.type === "text")
    .map((b) => (b as { text: string }).text)
    .join("\n");
}
function fotoDe(m: Mensaje): string | null {
  if (typeof m.content === "string") return null;
  const img = m.content.find((b) => b.type === "image") as
    { source?: { url?: string } } | undefined;
  return img?.source?.url ?? null;
}
// Mensajes que solo traen resultados de herramientas no se pintan.
const visible = (m: Mensaje) => Boolean(textoDe(m).trim() || fotoDe(m));

function ConEnlaces({ texto }: { texto: string }) {
  const partes = texto.split(/((?:https?:\/\/)?uniko-rd\.com\/[^\s)]+)/g);
  return (
    <>
      {partes.map((p, i) =>
        /uniko-rd\.com\//.test(p) ? (
          <a
            key={i}
            href={p.startsWith("http") ? p : `https://${p}`}
            className="font-semibold text-primary underline"
          >
            {p.replace(/^https?:\/\//, "")}
          </a>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

export function UnikoHelper() {
  const { session, profile } = useAuth();
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [historial, setHistorial] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState("");
  const [pensando, setPensando] = useState(false);
  const fin = useRef<HTMLDivElement>(null);
  const uid = session?.user.id;

  // Se presenta solo la primera vez que la persona entra con su cuenta.
  useEffect(() => {
    if (!uid) return;
    try {
      if (!localStorage.getItem(clave(uid))) {
        setAbierto(true);
        localStorage.setItem(clave(uid), "1");
      }
    } catch {
      /* sin almacenamiento: no se abre solo */
    }
  }, [uid]);

  useEffect(() => fin.current?.scrollIntoView({ behavior: "smooth" }), [historial, pensando]);

  if (!session) return null;
  const nombre = profile?.first_name || profile?.full_name?.split(" ")[0] || "";

  const enviar = async (contenido: string | Bloque[]) => {
    if (pensando) return;
    const siguiente: Mensaje[] = [...historial, { role: "user", content: contenido }];
    setHistorial(siguiente);
    setPensando(true);
    try {
      const { data } = await supabase.auth.getSession();
      const r = await fetch("/api/helper", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session?.access_token ?? ""}`,
        },
        body: JSON.stringify({ messages: siguiente }),
      });
      const res = (await r.json().catch(() => ({}))) as { messages?: Mensaje[]; error?: string };
      if (!r.ok || !res.messages) throw new Error(res.error ?? "Uniko Helper no pudo responder.");
      setHistorial([...siguiente, ...res.messages]);
      void router.invalidate();
    } catch (e) {
      setHistorial(historial);
      toast.error(e instanceof Error ? e.message : "Uniko Helper no pudo responder.");
    } finally {
      setPensando(false);
    }
  };

  const enviarTexto = () => {
    const t = texto.trim();
    if (!t) return;
    setTexto("");
    void enviar(t);
  };

  const enviarFoto = async (file: File) => {
    if (!uid) return;
    try {
      setPensando(true);
      const url = await subirImagen(file, uid);
      setPensando(false);
      const nota = texto.trim();
      setTexto("");
      await enviar([
        { type: "image", source: { type: "url", url } },
        {
          type: "text",
          text: `${nota || "Esta es la foto de mi producto."}\n(imagen_url: ${url})`,
        },
      ]);
    } catch (e) {
      setPensando(false);
      toast.error(e instanceof Error ? e.message : "No se pudo subir la foto.");
    }
  };

  return (
    <>
      {!abierto && (
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className="fixed bottom-20 right-4 z-50 flex items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-bold text-primary-foreground shadow-lg md:bottom-6"
          aria-label="Abrir Uniko Helper"
        >
          <Sparkles className="h-4 w-4" /> Uniko Helper
        </button>
      )}

      {abierto && (
        <section
          className="fixed inset-x-2 bottom-2 z-50 flex max-h-[80vh] flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-2xl sm:inset-x-auto sm:right-4 sm:w-[380px] md:bottom-6"
          aria-label="Uniko Helper"
        >
          <header className="flex items-center justify-between bg-primary px-4 py-3 text-primary-foreground">
            <span className="flex items-center gap-2 font-bold">
              <Sparkles className="h-4 w-4" /> Uniko Helper
            </span>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              aria-label="Cerrar Uniko Helper"
            >
              <X className="h-5 w-5" />
            </button>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
            <p className="rounded-2xl rounded-tl-sm bg-muted px-3 py-2">
              ¡Hola{nombre ? `, ${nombre}` : ""}! 👋 Soy <strong>Uniko Helper</strong>. Te ayudo a
              abrir tu tienda y a publicar tus productos: mándame una foto y yo te escribo la
              descripción. ¿Por dónde empezamos?
            </p>
            {historial.filter(visible).map((m, i) => {
              const foto = fotoDe(m);
              const t = textoDe(m).replace(/\n?\(imagen_url: [^)]+\)/, "");
              return (
                <div key={i} className={m.role === "user" ? "flex justify-end" : "flex"}>
                  <div
                    className={
                      m.role === "user"
                        ? "max-w-[85%] rounded-2xl rounded-tr-sm bg-primary px-3 py-2 text-primary-foreground"
                        : "max-w-[85%] rounded-2xl rounded-tl-sm bg-muted px-3 py-2"
                    }
                  >
                    {foto && (
                      <img
                        src={foto}
                        alt="Foto enviada"
                        className="mb-2 max-h-40 rounded-lg object-cover"
                      />
                    )}
                    {t && (
                      <p className="whitespace-pre-wrap">
                        <ConEnlaces texto={t} />
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
            {!historial.length && (
              <div className="flex flex-wrap gap-2">
                {ATAJOS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => void enviar(a)}
                    className="btn-base btn-outline text-xs"
                  >
                    {a}
                  </button>
                ))}
              </div>
            )}
            {pensando && (
              <p className="animate-pulse text-xs text-muted-foreground">
                Uniko Helper está escribiendo…
              </p>
            )}
            <div ref={fin} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              enviarTexto();
            }}
            className="flex items-center gap-2 border-t border-border p-3"
          >
            <label
              className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full border border-border text-muted-foreground hover:text-primary"
              aria-label="Enviar foto del producto"
            >
              <Camera className="h-5 w-5" />
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={pensando}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void enviarFoto(f);
                }}
              />
            </label>
            <input
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Escribe tu mensaje…"
              className="input-uniko flex-1"
              aria-label="Mensaje para Uniko Helper"
            />
            <button
              type="submit"
              disabled={pensando || !texto.trim()}
              className="btn-base btn-brand px-3"
              aria-label="Enviar"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
