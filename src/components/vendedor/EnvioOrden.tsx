import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Motorbike, Phone } from "lucide-react";
import { provincias } from "@/data/marketplace";
import { ENVIOS, ESTADO_ENVIO, rpcEnvio, type EstadoEnvio } from "@/lib/envios";

type EnvioTienda = {
  id: string;
  status: EstadoEnvio;
  mensajero: { nombre: string; telefono: string; moto: string; placa: string } | null;
};

/** Bloque del detalle de orden: la tienda pide un mensajero de Envíos Unikos o sigue el envío. */
export function EnvioOrden({
  orden,
}: {
  orden: { id: string; province?: string | null; status: string };
}) {
  const [envio, setEnvio] = useState<EnvioTienda | null | undefined>(undefined);
  const [provincia, setProvincia] = useState(orden.province ?? "");
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setEnvio(await rpcEnvio<EnvioTienda | null>("envio_de_orden", { p_orden: orden.id }));
    } catch (e) {
      console.error(e);
      setEnvio(null);
    }
  }, [orden.id]);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  const ejecutar = async (fn: string, args: Record<string, unknown>, aviso: string) => {
    setOcupado(true);
    try {
      await rpcEnvio(fn, args);
      toast.success(aviso);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo completar.");
    } finally {
      setOcupado(false);
      void cargar();
    }
  };

  if (envio === undefined) return null;

  if (envio && envio.status !== "cancelado") {
    const m = envio.mensajero;
    return (
      <div className="rounded-xl border border-border p-3 text-sm">
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-1.5 font-semibold">
            <Motorbike className="h-4 w-4 text-primary" /> {ENVIOS}
          </p>
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${ESTADO_ENVIO[envio.status].pill}`}
          >
            {envio.status === "solicitado" || envio.status === "ofrecido"
              ? "Buscando mensajero"
              : ESTADO_ENVIO[envio.status].label}
          </span>
        </div>
        {m && (
          <p className="mt-2 text-xs text-muted-foreground">
            {m.nombre} · {m.moto} · placa {m.placa} ·{" "}
            <a
              href={`tel:${m.telefono}`}
              className="inline-flex items-center gap-1 font-semibold text-primary"
            >
              <Phone className="h-3 w-3" /> {m.telefono}
            </a>
          </p>
        )}
        {(envio.status === "solicitado" || envio.status === "ofrecido") && (
          <button
            type="button"
            disabled={ocupado}
            onClick={() =>
              void ejecutar("cancelar_envio", { p_id: envio.id }, "Solicitud de envío cancelada.")
            }
            className="mt-2 text-xs font-semibold text-destructive hover:underline"
          >
            Cancelar solicitud
          </button>
        )}
      </div>
    );
  }
  if (orden.status === "cancelada" || orden.status === "completada") return null;

  return (
    <div className="grid gap-2 rounded-xl border border-border p-3">
      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-primary">
        <Motorbike className="h-3.5 w-3.5" /> {ENVIOS}
      </p>
      <p className="text-xs text-muted-foreground">
        Un mensajero en moto recoge el pedido en tu tienda y lo lleva al cliente.
      </p>
      <div className="flex flex-wrap gap-2">
        <select
          className="select-uniko min-w-0 flex-1"
          value={provincia}
          onChange={(e) => setProvincia(e.target.value)}
          aria-label="Provincia de entrega"
        >
          <option value="">Provincia de entrega…</option>
          {provincias.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <button
          type="button"
          disabled={ocupado || !provincia}
          onClick={() =>
            void ejecutar(
              "solicitar_envio",
              { p_orden: orden.id, p_provincia: provincia },
              "Mensajero solicitado. Te avisamos aquí cuando lo asignemos.",
            )
          }
          className="btn-base btn-primary"
        >
          {ocupado ? "Enviando…" : "Pedir mensajero"}
        </button>
      </div>
    </div>
  );
}
