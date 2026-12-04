import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Flag } from "lucide-react";
import { useAuth } from "@/lib/auth";
import {
  MOTIVOS_REPORTE,
  enviarReporte,
  type MotivoReporte,
  type TipoReporte,
} from "@/lib/moderacion";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/** Botón «Reportar» + diálogo con motivo. Exigido por App Store (Guideline 1.2). */
export function Reportar({
  tipo,
  objetivoId,
  objetivoNombre,
  className = "",
}: {
  tipo: TipoReporte;
  objetivoId: string;
  objetivoNombre?: string;
  className?: string;
}) {
  const { profile } = useAuth();
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState<MotivoReporte | "">("");
  const [detalle, setDetalle] = useState("");
  const [enviando, setEnviando] = useState(false);

  const enviar = async () => {
    if (!motivo) return;
    setEnviando(true);
    try {
      await enviarReporte({ tipo, objetivoId, objetivoNombre, motivo, detalle });
      toast.success("Gracias. Revisaremos tu reporte en menos de 24 horas.");
      setAbierto(false);
      setMotivo("");
      setDetalle("");
    } catch (e) {
      toast.error(`No se pudo enviar el reporte: ${e instanceof Error ? e.message : "error"}`);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className={`inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-destructive ${className}`}
      >
        <Flag className="h-3.5 w-3.5" /> Reportar
      </button>

      <Dialog open={abierto} onOpenChange={(v) => !enviando && setAbierto(v)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reportar contenido</DialogTitle>
            <DialogDescription>
              {objetivoNombre ? <strong>{objetivoNombre}</strong> : "Este contenido"} será revisado
              por el equipo de UNIKO-RD en menos de 24 horas. Si incumple las normas, lo retiramos.
            </DialogDescription>
          </DialogHeader>

          {profile ? (
            <div className="space-y-3">
              <fieldset className="space-y-2">
                <legend className="text-sm font-semibold">Motivo</legend>
                {MOTIVOS_REPORTE.map((m) => (
                  <label key={m.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name="motivo-reporte"
                      value={m.id}
                      checked={motivo === m.id}
                      onChange={() => setMotivo(m.id)}
                    />
                    {m.etiqueta}
                  </label>
                ))}
              </fieldset>
              <textarea
                className="input-uniko min-h-[80px]"
                value={detalle}
                onChange={(e) => setDetalle(e.target.value)}
                maxLength={1000}
                placeholder="Cuéntanos qué pasó (opcional)"
                aria-label="Detalle del reporte"
              />
            </div>
          ) : (
            <p className="text-sm">
              Para reportar necesitas iniciar sesión.{" "}
              <Link to="/auth" className="font-semibold text-primary underline">
                Iniciar sesión
              </Link>
            </p>
          )}

          <DialogFooter>
            <button
              type="button"
              className="btn-base btn-outline"
              onClick={() => setAbierto(false)}
              disabled={enviando}
            >
              Cancelar
            </button>
            {profile && (
              <button
                type="button"
                className="btn-base btn-brand disabled:opacity-50"
                disabled={!motivo || enviando}
                onClick={() => void enviar()}
              >
                {enviando ? "Enviando…" : "Enviar reporte"}
              </button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
