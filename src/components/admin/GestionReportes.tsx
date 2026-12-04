import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ExternalLink, Flag } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { MOTIVOS_REPORTE, type Reporte, type TipoReporte } from "@/lib/moderacion";

const RUTA: Partial<Record<TipoReporte, string>> = {
  producto: "/productos/",
  tienda: "/tiendas/",
  servicio: "/servicios/",
  propiedad: "/propiedades/",
  vehiculo: "/vehiculos/",
};

const ESTADO: Record<Reporte["estado"], string> = {
  pendiente: "bg-brand/10 text-brand",
  retirado: "bg-success/10 text-success",
  descartado: "bg-muted text-muted-foreground",
};

/**
 * Admin → Reportes. Apple (Guideline 1.2) exige revisar los reportes en 24 h y retirar el
 * contenido que incumpla las normas: el contenido se retira desde su propio panel
 * (Productos, Tiendas…) y aquí se deja constancia.
 */
export function GestionReportes() {
  const [reportes, setReportes] = useState<Reporte[] | null>(null);

  const cargar = useCallback(async () => {
    const { data, error } = await supabase
      .from("content_reports")
      .select("*")
      .order("estado", { ascending: false }) // «pendiente» antes que «descartado» y «retirado»
      .order("created_at", { ascending: false })
      .limit(300);
    if (error) toast.error(error.message);
    setReportes((data as Reporte[]) ?? []);
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const marcar = async (r: Reporte, estado: Reporte["estado"]) => {
    const { error } = await supabase
      .from("content_reports")
      .update({ estado, revisado_at: new Date().toISOString() })
      .eq("id", r.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(estado === "retirado" ? "Marcado como retirado." : "Reporte descartado.");
    void cargar();
  };

  if (!reportes) return <p className="text-sm text-muted-foreground">Cargando reportes…</p>;

  const pendientes = reportes.filter((r) => r.estado === "pendiente").length;

  return (
    <div className="card-uniko p-5">
      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-primary">
        <Flag className="h-4 w-4" /> Reportes de usuarios
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        {pendientes} pendiente{pendientes === 1 ? "" : "s"}. Revísalos en menos de 24 horas: si el
        contenido incumple las normas, retíralo desde su panel y márcalo aquí como retirado.
      </p>

      {reportes.length === 0 ? (
        <p className="mt-4 text-sm">No hay reportes.</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="table w-full min-w-[760px] text-left text-sm">
            <thead className="border-b text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Contenido</th>
                <th className="px-4 py-3">Motivo</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {reportes.map((r) => {
                const ruta = RUTA[r.tipo];
                return (
                  <tr key={r.id} className="border-b border-border/60 align-top hover:bg-muted/40">
                    <td className="px-4 py-3 whitespace-nowrap">
                      {new Date(r.created_at).toLocaleString("es-DO")}
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-xs font-bold uppercase text-muted-foreground">
                        {r.tipo}
                      </span>
                      <div className="font-semibold">{r.objetivo_nombre ?? r.objetivo_id}</div>
                      {ruta && (
                        <a
                          href={ruta + r.objetivo_id}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-primary underline"
                        >
                          Ver <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {MOTIVOS_REPORTE.find((m) => m.id === r.motivo)?.etiqueta ?? r.motivo}
                      {r.detalle && (
                        <p className="mt-1 text-xs text-muted-foreground">{r.detalle}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${ESTADO[r.estado]}`}
                      >
                        {r.estado}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {r.estado === "pendiente" && (
                        <div className="flex flex-col gap-2">
                          <button
                            type="button"
                            className="btn-base btn-brand"
                            onClick={() => void marcar(r, "retirado")}
                          >
                            Retirado
                          </button>
                          <button
                            type="button"
                            className="btn-base btn-outline"
                            onClick={() => void marcar(r, "descartado")}
                          >
                            Descartar
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
