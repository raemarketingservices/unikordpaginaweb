import { Fragment, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Motorbike, ChevronDown, ChevronUp, MessageCircle, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { formatearRD, provincias } from "@/data/marketplace";
import {
  BUCKET_MENSAJEROS,
  DOCUMENTOS,
  ENVIOS,
  ESTADO_ENVIO,
  ESTADO_MENSAJERO,
  PANEL_ENVIOS,
  enlaceWhatsApp,
  rpcEnvio,
  rutaDocumento,
  type ContactoEnvio,
  type EstadoMensajero,
  type Envio,
  type Mensajero,
} from "@/lib/envios";

type Tarifa = { provincia: string; tarifa: number; comision: number };
type Vista = "envios" | "mensajeros" | "tarifas";
const nombreDe = (m: Mensajero | undefined) => (m ? `${m.nombre} ${m.apellido}` : "—");
const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString("es-DO", { day: "2-digit", month: "short" });

/** Admin → Envíos: asigna mensajeros, fija la comisión, aprueba registros, tarifas y pagos. */
export function GestionEnvios() {
  const [vista, setVista] = useState<Vista>("envios");
  const [envios, setEnvios] = useState<Envio[] | null>(null);
  const [mensajeros, setMensajeros] = useState<Mensajero[]>([]);
  const [tarifas, setTarifas] = useState<Tarifa[]>([]);

  const cargar = useCallback(async () => {
    const [e, m, t] = await Promise.all([
      // ponytail: últimos 500 envíos; paginar y sumar en SQL cuando se acerque a ese volumen.
      supabase.from("deliveries").select("*").order("created_at", { ascending: false }).limit(500),
      supabase.from("drivers").select("*").order("created_at", { ascending: false }),
      supabase.from("delivery_rates").select("*").order("provincia"),
    ]);
    const error = e.error ?? m.error ?? t.error;
    if (error) toast.error(error.message);
    setEnvios((e.data as Envio[]) ?? []);
    setMensajeros((m.data as Mensajero[]) ?? []);
    setTarifas((t.data as Tarifa[]) ?? []);
  }, []);

  useEffect(() => {
    void cargar();
    const canal = supabase
      .channel("uniko-admin-envios")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "deliveries" },
        () => void cargar(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "drivers" },
        () => void cargar(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(canal);
    };
  }, [cargar]);

  if (!envios)
    return <p className="p-8 text-center text-sm text-muted-foreground">Cargando envíos…</p>;

  const entregados = envios.filter((e) => e.status === "entregado");
  const suma = (l: Envio[], f: (e: Envio) => number) => l.reduce((s, e) => s + f(e), 0);
  const porAsignar = envios.filter((e) => e.status === "solicitado").length;
  const porRevisar = mensajeros.filter((m) => m.status === "pendiente").length;
  const pestanas: [Vista, string][] = [
    ["envios", `Envíos${porAsignar ? ` (${porAsignar})` : ""}`],
    ["mensajeros", `Mensajeros${porRevisar ? ` (${porRevisar})` : ""}`],
    ["tarifas", "Tarifas y comisiones"],
  ];

  return (
    <div className="p-4">
      <h2 className="mb-4 flex items-center gap-2 font-semibold">
        <Motorbike className="h-5 w-5 text-brand" /> {ENVIOS}
      </h2>
      <dl className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {(
          [
            ["Por asignar", porAsignar],
            [
              "En curso",
              envios.filter((e) => ["ofrecido", "aceptado", "recogido"].includes(e.status)).length,
            ],
            ["Entregados", entregados.length],
            [
              "Comisiones por pagar",
              formatearRD(
                suma(
                  entregados.filter((e) => !e.comision_pagada_at),
                  (e) => Number(e.comision),
                ),
              ),
            ],
            [
              "Ganancia de UNIKO",
              formatearRD(suma(entregados, (e) => Number(e.tarifa) - Number(e.comision))),
            ],
          ] as const
        ).map(([t, v]) => (
          <div key={t} className="rounded-xl border border-border p-3">
            <dt className="text-xs text-muted-foreground">{t}</dt>
            <dd className="mt-1 text-lg font-bold">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Secciones de envíos">
        {pestanas.map(([v, etiqueta]) => (
          <button
            key={v}
            type="button"
            aria-pressed={vista === v}
            onClick={() => setVista(v)}
            className={`rounded-full border px-4 py-2 text-xs font-bold ${
              vista === v
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border hover:bg-muted"
            }`}
          >
            {etiqueta}
          </button>
        ))}
      </div>
      {vista === "envios" && (
        <TablaEnvios envios={envios} mensajeros={mensajeros} recargar={cargar} />
      )}
      {vista === "mensajeros" && (
        <TablaMensajeros envios={envios} mensajeros={mensajeros} recargar={cargar} />
      )}
      {vista === "tarifas" && <TablaTarifas tarifas={tarifas} recargar={cargar} />}
    </div>
  );
}

const TH = "px-4 py-3";
const FILA_HEAD = "border-b border-border text-xs uppercase text-muted-foreground";

function TablaEnvios({
  envios,
  mensajeros,
  recargar,
}: {
  envios: Envio[];
  mensajeros: Mensajero[];
  recargar: () => Promise<void>;
}) {
  const [abierto, setAbierto] = useState<string | null>(null);
  const accion = async (fn: string, args: Record<string, unknown>, aviso: string) => {
    try {
      await rpcEnvio(fn, args);
      toast.success(aviso);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo completar.");
    }
    await recargar();
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] text-left text-sm">
        <thead>
          <tr className={FILA_HEAD}>
            {["Envío", "Mensajero", "Precio", "Comisión", "Estado", ""].map((t, i) => (
              <th key={i} className={TH}>
                {t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {!envios.length && (
            <tr>
              <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                Aún no hay envíos. Aparecen aquí cuando una tienda, o tú desde Órdenes, pide un
                mensajero.
              </td>
            </tr>
          )}
          {envios.map((e) => {
            const m = mensajeros.find((x) => x.id === e.driver_id);
            const ver = abierto === e.id;
            return (
              <Fragment key={e.id}>
                <tr className="border-b border-border/60 align-top hover:bg-muted/40">
                  <td className={TH}>
                    <button
                      type="button"
                      aria-expanded={ver}
                      onClick={() => setAbierto(ver ? null : e.id)}
                      className="flex items-center gap-1 text-left font-semibold"
                    >
                      {ver ? (
                        <ChevronUp className="h-4 w-4 shrink-0" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0" />
                      )}
                      {e.recogida ?? "Tienda"} → {e.provincia}
                    </button>
                    <p className="text-xs text-muted-foreground">
                      {fecha(e.created_at)} · orden {e.purchase_request_id.slice(0, 8)}
                    </p>
                  </td>
                  <td className={TH}>{nombreDe(m)}</td>
                  <td className={TH}>{formatearRD(Number(e.tarifa))}</td>
                  <td className={`${TH} font-semibold`}>{formatearRD(Number(e.comision))}</td>
                  <td className={TH}>
                    <span
                      className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${ESTADO_ENVIO[e.status].pill}`}
                    >
                      {ESTADO_ENVIO[e.status].label}
                    </span>
                  </td>
                  <td className={TH}>
                    {e.status === "entregado" &&
                      (e.comision_pagada_at ? (
                        <span className="text-xs text-muted-foreground">
                          Pagada {fecha(e.comision_pagada_at)}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              window.confirm(
                                `¿Ya le pagaste ${formatearRD(Number(e.comision))} a ${nombreDe(m)}?`,
                              )
                            )
                              void accion(
                                "pagar_comision_envio",
                                { p_id: e.id },
                                "Comisión marcada como pagada.",
                              );
                          }}
                          className="font-semibold text-primary hover:underline"
                        >
                          Marcar pagada
                        </button>
                      ))}
                  </td>
                </tr>
                {ver && (
                  <tr className="border-b border-border/60 bg-muted/20">
                    <td colSpan={6} className="px-4 py-4">
                      <DetalleEnvio
                        key={`${e.id}-${e.status}-${e.driver_id}`}
                        envio={e}
                        mensajeros={mensajeros}
                        accion={accion}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DetalleEnvio({
  envio,
  mensajeros,
  accion,
}: {
  envio: Envio;
  mensajeros: Mensajero[];
  accion: (fn: string, args: Record<string, unknown>, aviso: string) => Promise<void>;
}) {
  const [c, setC] = useState<ContactoEnvio | null>(null);
  const [driver, setDriver] = useState(envio.driver_id ?? "");
  const [comision, setComision] = useState(String(envio.comision || ""));
  const [tarifa, setTarifa] = useState(String(envio.tarifa || ""));
  const [cobrar, setCobrar] = useState(String(envio.cobrar));
  const [nota, setNota] = useState(envio.nota ?? "");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    rpcEnvio<ContactoEnvio | null>("contacto_envio", { p_id: envio.id }).then(setC, (e: Error) =>
      toast.error(e.message),
    );
  }, [envio.id]);

  // Primero los disponibles y de la misma provincia; los que ya lo rechazaron, al final.
  const puntos = (m: Mensajero) =>
    (envio.rechazos.includes(m.id) ? -4 : 0) +
    (m.disponible ? 2 : 0) +
    (m.provincia === envio.provincia ? 1 : 0);
  const candidatos = mensajeros
    .filter((m) => m.status === "aprobado")
    .sort((a, b) => puntos(b) - puntos(a));
  const elegido = mensajeros.find((m) => m.id === envio.driver_id);
  const asignable = ["solicitado", "ofrecido", "aceptado"].includes(envio.status);

  const ofrecer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      Number(tarifa || 0) < Number(comision) &&
      !window.confirm(
        "La comisión es mayor que el precio del envío: UNIKO pierde dinero. ¿Continuar?",
      )
    )
      return;
    setOcupado(true);
    await accion(
      "ofrecer_envio",
      {
        p_id: envio.id,
        p_driver: driver,
        p_comision: Number(comision),
        p_tarifa: Number(tarifa || 0),
        p_cobrar: Number(cobrar || 0),
        p_nota: nota,
      },
      "Envío ofrecido. El mensajero verá la comisión y decidirá.",
    );
    setOcupado(false);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="grid content-start gap-3 text-sm">
        <p>
          <span className="block text-xs text-muted-foreground">Paquete</span>
          {envio.contenido ?? "—"}
        </p>
        {c && (
          <>
            {c.tiendas.map((t) => (
              <p key={t.nombre}>
                <span className="block text-xs text-muted-foreground">Recoger</span>
                <strong>{t.nombre}</strong> · {t.ubicacion ?? "sin ubicación"} ·{" "}
                {t.telefono ?? "sin teléfono"}
              </p>
            ))}
            <p>
              <span className="block text-xs text-muted-foreground">Entregar</span>
              <strong>{c.cliente}</strong> · {c.telefono}
              <br />
              {c.direccion}
              {c.nota && (
                <span className="block text-xs text-muted-foreground">Nota: {c.nota}</span>
              )}
            </p>
          </>
        )}
        {envio.rechazos.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Lo rechazaron:{" "}
            {envio.rechazos.map((id) => nombreDe(mensajeros.find((m) => m.id === id))).join(", ")}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {elegido && envio.status === "ofrecido" && (
            <a
              className="btn-base btn-outline"
              target="_blank"
              rel="noreferrer"
              href={enlaceWhatsApp(
                elegido.telefono,
                `Hola ${elegido.nombre}, tienes un envío de ${ENVIOS}.\nRecoger: ${envio.recogida ?? "tienda"}\nEntregar en: ${envio.provincia ?? ""}\nTu comisión: ${formatearRD(Number(envio.comision))}\nAcéptalo o recházalo aquí: ${PANEL_ENVIOS}`,
              )}
            >
              <MessageCircle className="h-4 w-4" /> Avisarle por WhatsApp
            </a>
          )}
          {(envio.status === "aceptado" || envio.status === "recogido") && (
            <button
              type="button"
              className="btn-base btn-outline"
              onClick={() =>
                void accion(
                  "avanzar_envio",
                  { p_id: envio.id },
                  envio.status === "aceptado"
                    ? "Marcado como recogido."
                    : "Marcado como entregado.",
                )
              }
            >
              {envio.status === "aceptado" ? "Marcar recogido" : "Marcar entregado"}
            </button>
          )}
          {envio.status !== "entregado" && envio.status !== "cancelado" && (
            <button
              type="button"
              className="btn-base btn-outline text-destructive"
              onClick={() => {
                if (
                  window.confirm(
                    "¿Cancelar este envío? La orden sigue abierta y se puede volver a pedir.",
                  )
                )
                  void accion("cancelar_envio", { p_id: envio.id }, "Envío cancelado.");
              }}
            >
              Cancelar envío
            </button>
          )}
        </div>
      </div>

      {asignable && (
        <form
          onSubmit={(e) => void ofrecer(e)}
          className="grid content-start gap-3 rounded-xl border border-border bg-background p-4"
        >
          <p className="text-xs font-bold uppercase tracking-wide text-primary">
            {envio.status === "solicitado" ? "Asignar mensajero" : "Cambiar mensajero o comisión"}
          </p>
          <label className="grid gap-1 text-xs font-semibold">
            Mensajero
            <select
              className="select-uniko"
              required
              value={driver}
              onChange={(e) => setDriver(e.target.value)}
            >
              <option value="">
                {candidatos.length ? "Elige…" : "No hay mensajeros aprobados"}
              </option>
              {candidatos.map((m) => (
                <option key={m.id} value={m.id}>
                  {nombreDe(m)} · {m.provincia}
                  {!m.disponible ? " · no disponible" : ""}
                  {envio.rechazos.includes(m.id) ? " · ya lo rechazó" : ""}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-3 gap-2">
            <Monto etiqueta="Comisión" valor={comision} cambiar={setComision} min={1} />
            <Monto etiqueta="Precio del envío" valor={tarifa} cambiar={setTarifa} />
            <Monto etiqueta="Cobrar al cliente" valor={cobrar} cambiar={setCobrar} />
          </div>
          <label className="grid gap-1 text-xs font-semibold">
            Indicaciones para el mensajero
            <textarea
              className="input-uniko min-h-16 font-normal"
              maxLength={500}
              value={nota}
              onChange={(e) => setNota(e.target.value)}
            />
          </label>
          <button type="submit" disabled={ocupado} className="btn-base btn-primary">
            {ocupado ? "Enviando…" : "Ofrecer envío"}
          </button>
          {envio.status === "aceptado" && (
            <p className="text-xs text-muted-foreground">
              Ya lo aceptó {nombreDe(elegido)}. Si lo cambias, habrá que aceptarlo de nuevo.
            </p>
          )}
        </form>
      )}
    </div>
  );
}

function Monto(p: { etiqueta: string; valor: string; cambiar: (v: string) => void; min?: number }) {
  return (
    <label className="grid content-end gap-1 text-xs font-semibold">
      {p.etiqueta} (RD$)
      <input
        type="number"
        inputMode="decimal"
        min={p.min ?? 0}
        step="any"
        required={p.min !== undefined}
        className="input-uniko font-normal"
        value={p.valor}
        onChange={(e) => p.cambiar(e.target.value)}
      />
    </label>
  );
}

function TablaMensajeros({
  envios,
  mensajeros,
  recargar,
}: {
  envios: Envio[];
  mensajeros: Mensajero[];
  recargar: () => Promise<void>;
}) {
  const [abierto, setAbierto] = useState<string | null>(null);
  const cambiar = async (
    m: Mensajero,
    status: EstadoMensajero,
    nota_admin: string | null = null,
  ) => {
    const { error } = await supabase.from("drivers").update({ status, nota_admin }).eq("id", m.id);
    if (error) return void toast.error(error.message);
    toast.success(`${nombreDe(m)}: ${ESTADO_MENSAJERO[status].label.toLowerCase()}.`);
    void recargar();
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead>
          <tr className={FILA_HEAD}>
            {["Mensajero", "Provincia", "Entregas", "Por pagar", "Estado"].map((t) => (
              <th key={t} className={TH}>
                {t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {!mensajeros.length && (
            <tr>
              <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                Aún no hay mensajeros. Comparte uniko-rd.com/envios para que se registren.
              </td>
            </tr>
          )}
          {mensajeros.map((m) => {
            const suyos = envios.filter((e) => e.driver_id === m.id && e.status === "entregado");
            const debe = suyos
              .filter((e) => !e.comision_pagada_at)
              .reduce((s, e) => s + Number(e.comision), 0);
            const ver = abierto === m.id;
            return (
              <Fragment key={m.id}>
                <tr className="border-b border-border/60 align-top hover:bg-muted/40">
                  <td className={TH}>
                    <button
                      type="button"
                      aria-expanded={ver}
                      onClick={() => setAbierto(ver ? null : m.id)}
                      className="flex items-center gap-1 font-semibold"
                    >
                      {ver ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}{" "}
                      {nombreDe(m)}
                    </button>
                    <p className="text-xs text-muted-foreground">{m.telefono}</p>
                  </td>
                  <td className={TH}>
                    {m.provincia}
                    {m.status === "aprobado" && !m.disponible && (
                      <span className="block text-xs text-muted-foreground">No disponible</span>
                    )}
                  </td>
                  <td className={TH}>{suyos.length}</td>
                  <td className={`${TH} font-semibold`}>{formatearRD(debe)}</td>
                  <td className={TH}>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${ESTADO_MENSAJERO[m.status].pill}`}
                    >
                      {ESTADO_MENSAJERO[m.status].label}
                    </span>
                  </td>
                </tr>
                {ver && (
                  <tr className="border-b border-border/60 bg-muted/20">
                    <td colSpan={5} className="px-4 py-4">
                      <DetalleMensajero mensajero={m} cambiar={cambiar} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DetalleMensajero({
  mensajero: m,
  cambiar,
}: {
  mensajero: Mensajero;
  cambiar: (m: Mensajero, s: EstadoMensajero, nota?: string | null) => Promise<void>;
}) {
  const [docs, setDocs] = useState<Record<string, string>>({});
  useEffect(() => {
    // Enlaces temporales (10 min): las fotos son privadas.
    void supabase.storage
      .from(BUCKET_MENSAJEROS)
      .createSignedUrls(
        DOCUMENTOS.map((d) => rutaDocumento(m.id, d)),
        600,
      )
      .then(({ data }) =>
        setDocs(
          Object.fromEntries(
            (data ?? []).flatMap((x, i) =>
              x.signedUrl && !x.error ? [[DOCUMENTOS[i] ?? "", x.signedUrl]] : [],
            ),
          ),
        ),
      );
  }, [m.id]);
  const conMotivo = (s: EstadoMensajero, pregunta: string) => {
    const nota = window.prompt(pregunta, m.nota_admin ?? "");
    if (nota !== null) void cambiar(m, s, nota.trim().slice(0, 300) || null);
  };

  return (
    <div className="grid gap-5 text-sm lg:grid-cols-2">
      <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-1">
        {(
          [
            ["Cédula", m.cedula],
            ["Moto", m.moto],
            ["Placa", m.placa],
            ["Cobra en", m.metodo_pago ?? "no indicado"],
            ["Registrado", new Date(m.created_at).toLocaleDateString("es-DO")],
            ...(m.nota_admin ? [["Nota", m.nota_admin] as const] : []),
          ] as const
        ).map(([t, v]) => (
          <Fragment key={t}>
            <dt className="text-muted-foreground">{t}</dt>
            <dd className="break-words">{v}</dd>
          </Fragment>
        ))}
      </dl>
      <div className="grid content-start gap-3">
        <div className="flex flex-wrap gap-3">
          {DOCUMENTOS.map((d) =>
            docs[d] ? (
              <a
                key={d}
                href={docs[d]}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-semibold capitalize text-primary"
              >
                <img
                  src={docs[d]}
                  alt={`${d} de ${nombreDe(m)}`}
                  className="mb-1 h-24 w-36 rounded-lg border border-border object-cover"
                />
                {d === "cedula" ? "Cédula" : "Licencia"}
              </a>
            ) : (
              <p
                key={d}
                className="grid h-24 w-36 place-items-center rounded-lg border border-dashed border-border text-xs text-muted-foreground"
              >
                Sin foto de {d === "cedula" ? "cédula" : "licencia"}
              </p>
            ),
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {m.status !== "aprobado" && (
            <button
              type="button"
              className="btn-base btn-primary"
              onClick={() => void cambiar(m, "aprobado")}
            >
              {m.status === "pausado" ? "Reactivar" : "Aprobar"}
            </button>
          )}
          {m.status === "pendiente" && (
            <button
              type="button"
              className="btn-base btn-outline text-destructive"
              onClick={() =>
                conMotivo(
                  "rechazado",
                  "¿Por qué lo rechazas? El mensajero verá este motivo y podrá corregir su solicitud.",
                )
              }
            >
              Rechazar
            </button>
          )}
          {m.status === "aprobado" && (
            <button
              type="button"
              className="btn-base btn-outline"
              onClick={() => conMotivo("pausado", "Motivo de la pausa (lo verá el mensajero):")}
            >
              Pausar
            </button>
          )}
          <a
            className="btn-base btn-outline"
            href={enlaceWhatsApp(m.telefono, `Hola ${m.nombre}, te escribimos de ${ENVIOS}.`)}
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle className="h-4 w-4" /> WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}

function TablaTarifas({ tarifas, recargar }: { tarifas: Tarifa[]; recargar: () => Promise<void> }) {
  const [nueva, setNueva] = useState("");
  const base = tarifas.find((t) => t.provincia === "*");
  const guardar = async (t: Tarifa) => {
    const { error } = await supabase.from("delivery_rates").upsert(t);
    if (error) return void toast.error(error.message);
    toast.success("Tarifa guardada.");
    void recargar();
  };
  const quitar = async (provincia: string) => {
    const { error } = await supabase.from("delivery_rates").delete().eq("provincia", provincia);
    if (error) return void toast.error(error.message);
    void recargar();
  };
  const libres = provincias.filter((p) => !tarifas.some((t) => t.provincia === p));

  return (
    <div className="grid max-w-2xl gap-4">
      <p className="text-sm text-muted-foreground">
        Estos montos se ponen solos en cada envío nuevo según la provincia de entrega. Puedes
        cambiarlos envío por envío antes de ofrecerlo.
      </p>
      {base && Number(base.comision) === 0 && (
        <p className="rounded-xl bg-amber-500/15 px-4 py-3 text-sm text-amber-800">
          Aún no has definido la comisión general. Escríbela aquí para no tener que ponerla en cada
          envío.
        </p>
      )}
      <ul className="divide-y divide-border rounded-xl border border-border">
        {[...tarifas]
          .sort(
            (a, b) =>
              Number(b.provincia === "*") - Number(a.provincia === "*") ||
              a.provincia.localeCompare(b.provincia),
          )
          .map((t) => (
            <FilaTarifa
              key={`${t.provincia}-${t.tarifa}-${t.comision}`}
              tarifa={t}
              guardar={guardar}
              quitar={quitar}
            />
          ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <select
          className="select-uniko min-w-0 flex-1"
          value={nueva}
          onChange={(e) => setNueva(e.target.value)}
          aria-label="Provincia con tarifa propia"
        >
          <option value="">Agregar una provincia con tarifa propia…</option>
          {libres.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <button
          type="button"
          disabled={!nueva}
          className="btn-base btn-outline"
          onClick={() => {
            void guardar({
              provincia: nueva,
              tarifa: Number(base?.tarifa ?? 0),
              comision: Number(base?.comision ?? 0),
            });
            setNueva("");
          }}
        >
          Agregar
        </button>
      </div>
    </div>
  );
}

function FilaTarifa({
  tarifa: t,
  guardar,
  quitar,
}: {
  tarifa: Tarifa;
  guardar: (t: Tarifa) => Promise<void>;
  quitar: (p: string) => Promise<void>;
}) {
  const [tarifa, setTarifa] = useState(String(t.tarifa));
  const [comision, setComision] = useState(String(t.comision));
  const general = t.provincia === "*";
  const cambio = Number(tarifa) !== Number(t.tarifa) || Number(comision) !== Number(t.comision);
  return (
    <li>
      <form
        className="grid items-end gap-3 p-4 sm:grid-cols-[1fr_8rem_8rem_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          void guardar({
            provincia: t.provincia,
            tarifa: Number(tarifa || 0),
            comision: Number(comision || 0),
          });
        }}
      >
        <p className="self-center text-sm font-semibold">
          {general ? "General (resto del país)" : t.provincia}
        </p>
        <Monto etiqueta="Precio" valor={tarifa} cambiar={setTarifa} />
        <Monto etiqueta="Comisión" valor={comision} cambiar={setComision} />
        <div className="flex gap-1">
          <button
            type="submit"
            disabled={!cambio}
            className="btn-base btn-primary disabled:opacity-50"
          >
            Guardar
          </button>
          {!general && (
            <button
              type="button"
              onClick={() => void quitar(t.provincia)}
              aria-label={`Quitar tarifa de ${t.provincia}`}
              className="p-2 text-destructive"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </form>
    </li>
  );
}
