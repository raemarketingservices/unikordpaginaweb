import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Motorbike, Camera, CheckCircle2, MapPin, Phone, Wallet } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { formatearRD, provincias } from "@/data/marketplace";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  DOCUMENTOS,
  ENVIOS,
  ESTADO_ENVIO,
  enlaceMapa,
  errorEnvio,
  rpcEnvio,
  subirDocumento,
  type ContactoEnvio,
  type Envio,
  type Mensajero,
} from "@/lib/envios";

export const Route = createFileRoute("/envios/panel")({
  head: () => ({
    meta: [
      { title: `Panel del mensajero · ${ENVIOS} · UNIKO-RD` },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PanelMensajero,
});

function PanelMensajero() {
  const { session, loading } = useAuth();
  const userId = session?.user.id ?? null;
  const [yo, setYo] = useState<Mensajero | null | undefined>(undefined);
  const [corregir, setCorregir] = useState(false);

  const cargar = useCallback(async () => {
    if (!userId) return;
    const { data, error } = await supabase
      .from("drivers")
      .select("*")
      .eq("id", userId)
      .maybeSingle();
    if (error)
      return void toast.error("No pudimos cargar tu perfil de mensajero. Recarga la página.");
    setYo(data as Mensajero | null);
    setCorregir(false);
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    void cargar();
    // Cuando el admin aprueba, el panel cambia solo.
    const canal = supabase
      .channel(`uniko-mensajero-${userId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "drivers", filter: `id=eq.${userId}` },
        () => void cargar(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(canal);
    };
  }, [userId, cargar]);

  if (loading) return <p className="p-8 text-center text-sm text-muted-foreground">Cargando…</p>;
  if (!session)
    return (
      <Aviso
        titulo={ENVIOS}
        texto="Inicia sesión o crea tu cuenta de UNIKO-RD para registrarte como mensajero."
      >
        <Link
          to="/auth"
          search={{ redirect: "/envios/panel" }}
          className="btn-base btn-brand mt-6 w-full"
        >
          Iniciar sesión o crear cuenta
        </Link>
      </Aviso>
    );
  if (yo === undefined)
    return <p className="p-8 text-center text-sm text-muted-foreground">Cargando tu perfil…</p>;
  if (!yo || corregir) return <Registro userId={session.user.id} previo={yo} onListo={cargar} />;
  if (yo.status === "pendiente")
    return (
      <Aviso
        titulo="Tu solicitud está en revisión"
        texto="Estamos revisando tus datos y documentos. Cuando te aprobemos, esta página se convierte en tu panel de envíos."
      >
        <Link to="/envios" hash="reglas" className="btn-base btn-outline mt-6 w-full">
          Repasar las reglas
        </Link>
      </Aviso>
    );
  if (yo.status === "rechazado")
    return (
      <Aviso
        titulo="No pudimos aprobar tu solicitud"
        texto={yo.nota_admin || "Revisa que tus datos y fotos sean correctos y vuelve a enviarla."}
      >
        <button
          type="button"
          onClick={() => setCorregir(true)}
          className="btn-base btn-brand mt-6 w-full"
        >
          Corregir y volver a enviar
        </button>
      </Aviso>
    );
  return <Dashboard yo={yo} onCambio={cargar} />;
}

function Aviso({
  titulo,
  texto,
  children,
}: {
  titulo: string;
  texto: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <div className="card-uniko p-8">
        <Motorbike className="mx-auto h-10 w-10 text-brand" />
        <h1 className="mt-4 text-xl">{titulo}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{texto}</p>
        {children}
      </div>
    </div>
  );
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid min-w-0 gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      {children}
    </label>
  );
}

function Registro({
  userId,
  previo,
  onListo,
}: {
  userId: string;
  previo: Mensajero | null;
  onListo: () => void;
}) {
  const { profile } = useAuth();
  const [f, setF] = useState({
    nombre: previo?.nombre ?? profile?.first_name ?? "",
    apellido: previo?.apellido ?? profile?.last_name ?? "",
    telefono: previo?.telefono ?? profile?.phone ?? "",
    cedula: previo?.cedula ?? profile?.cedula ?? "",
    provincia: previo?.provincia ?? "",
    moto: previo?.moto ?? "",
    placa: previo?.placa ?? "",
    metodo_pago: previo?.metodo_pago ?? "",
  });
  const [fotos, setFotos] = useState<Partial<Record<(typeof DOCUMENTOS)[number], File>>>({});
  const [acepta, setAcepta] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const campo = (k: keyof typeof f) => ({
    value: f[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setF({ ...f, [k]: e.target.value }),
  });

  const registrar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (f.telefono.replace(/\D/g, "").length < 10)
      return void toast.error("Escribe un teléfono válido de 10 dígitos.");
    if (f.cedula.replace(/\D/g, "").length !== 11)
      return void toast.error("La cédula debe tener 11 dígitos.");
    if (!previo && DOCUMENTOS.some((d) => !fotos[d]))
      return void toast.error("Sube la foto de tu cédula y la de tu licencia.");
    if (!acepta) return void toast.error("Debes aceptar las reglas del mensajero.");
    setEnviando(true);
    try {
      for (const d of DOCUMENTOS) if (fotos[d]) await subirDocumento(userId, d, fotos[d]);
      const fila = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()]));
      const datos = {
        ...fila,
        placa: f.placa.trim().toUpperCase(),
        metodo_pago: f.metodo_pago.trim() || null,
      };
      const { error } = previo
        ? await supabase.from("drivers").update(datos).eq("id", userId)
        : await supabase.from("drivers").insert({ id: userId, ...datos });
      if (error) throw new Error(errorEnvio(error.message));
      toast.success("¡Solicitud enviada! La revisaremos pronto.");
      onListo();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo enviar la solicitud.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <h1 className="text-2xl sm:text-3xl">Regístrate como mensajero</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Revisamos cada solicitud antes de asignar envíos.{" "}
        <Link to="/envios" className="font-semibold text-primary underline">
          Cómo funciona
        </Link>
      </p>
      <form onSubmit={registrar} className="card-uniko mt-6 grid gap-4 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo label="Nombre *">
            <input
              className="input-uniko"
              required
              minLength={2}
              maxLength={80}
              autoComplete="given-name"
              {...campo("nombre")}
            />
          </Campo>
          <Campo label="Apellido *">
            <input
              className="input-uniko"
              required
              minLength={2}
              maxLength={80}
              autoComplete="family-name"
              {...campo("apellido")}
            />
          </Campo>
          <Campo label="Teléfono con WhatsApp *">
            <input
              className="input-uniko"
              required
              type="tel"
              autoComplete="tel"
              placeholder="809-000-0000"
              {...campo("telefono")}
            />
          </Campo>
          <Campo label="Cédula *">
            <input
              className="input-uniko"
              required
              inputMode="numeric"
              placeholder="000-0000000-0"
              {...campo("cedula")}
            />
          </Campo>
        </div>
        <Campo label="Provincia donde repartes *">
          <select className="select-uniko" required {...campo("provincia")}>
            <option value="">Selecciona…</option>
            {provincias.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo label="Marca, modelo y color de la moto *">
            <input
              className="input-uniko"
              required
              minLength={2}
              maxLength={80}
              placeholder="Honda CG 150 negra"
              {...campo("moto")}
            />
          </Campo>
          <Campo label="Placa *">
            <input
              className="input-uniko uppercase"
              required
              minLength={4}
              maxLength={12}
              placeholder="K0000000"
              {...campo("placa")}
            />
          </Campo>
        </div>
        <Campo label="¿Cómo quieres cobrar? (banco y cuenta, o tPago)">
          <input className="input-uniko" maxLength={200} {...campo("metodo_pago")} />
        </Campo>
        <div className="grid gap-3 sm:grid-cols-2">
          {DOCUMENTOS.map((d) => (
            <label
              key={d}
              className="flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-border p-4 text-sm focus-within:ring-2 focus-within:ring-ring"
            >
              {fotos[d] ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-success" />
              ) : (
                <Camera className="h-5 w-5 shrink-0 text-primary" />
              )}
              <span className="min-w-0">
                <span className="block font-semibold">
                  Foto de tu {d === "cedula" ? "cédula" : "licencia"} {previo ? "" : "*"}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {fotos[d]?.name ??
                    (previo ? "Ya enviada. Toca para cambiarla" : "Toca para subirla")}
                </span>
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) setFotos((x) => ({ ...x, [d]: file }));
                }}
              />
            </label>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Solo tú y la administración de UNIKO-RD pueden ver estas fotos.
        </p>
        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border p-4">
          <Checkbox
            checked={acepta}
            onCheckedChange={(v) => setAcepta(v === true)}
            className="mt-0.5 shrink-0"
          />
          <span className="text-xs leading-relaxed text-muted-foreground">
            Soy mayor de 18 años, mis datos son verdaderos y acepto las{" "}
            <Link
              to="/envios"
              hash="reglas"
              target="_blank"
              className="font-semibold text-brand underline"
            >
              reglas del mensajero
            </Link>{" "}
            y la{" "}
            <Link
              to="/legal/$doc"
              params={{ doc: "privacidad" }}
              target="_blank"
              className="font-semibold text-brand underline"
            >
              Política de Privacidad
            </Link>
            .
          </span>
        </label>
        <button type="submit" disabled={enviando} className="btn-base btn-brand">
          {enviando ? "Enviando…" : "Enviar mi solicitud"}
        </button>
      </form>
    </div>
  );
}

function Dashboard({ yo, onCambio }: { yo: Mensajero; onCambio: () => void }) {
  const [envios, setEnvios] = useState<Envio[] | null>(null);

  const cargar = useCallback(async () => {
    const { data, error } = await supabase
      .from("deliveries")
      .select("*")
      .eq("driver_id", yo.id)
      .order("created_at", { ascending: false });
    if (error) return void toast.error("No pudimos cargar tus envíos.");
    setEnvios(data as Envio[]);
  }, [yo.id]);

  useEffect(() => {
    void cargar();
    const canal = supabase
      .channel(`uniko-envios-${yo.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "deliveries", filter: `driver_id=eq.${yo.id}` },
        () => void cargar(),
      )
      .subscribe();
    const alVolver = () => document.visibilityState === "visible" && void cargar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      void supabase.removeChannel(canal);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [yo.id, cargar]);

  const cambiarDisponible = async (disponible: boolean) => {
    const { error } = await supabase.from("drivers").update({ disponible }).eq("id", yo.id);
    if (error) return void toast.error(error.message);
    onCambio();
  };

  const lista = envios ?? [];
  const ofertas = lista.filter((e) => e.status === "ofrecido");
  const activos = lista.filter((e) => e.status === "aceptado" || e.status === "recogido");
  const entregados = lista.filter((e) => e.status === "entregado");
  const suma = (l: Envio[]) => l.reduce((s, e) => s + Number(e.comision), 0);

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-primary">
            <Motorbike className="h-4 w-4" /> {ENVIOS}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl">Hola, {yo.nombre}</h1>
          <p className="text-sm text-muted-foreground">
            {yo.moto} · placa {yo.placa} · {yo.provincia}
          </p>
        </div>
        {yo.status === "aprobado" ? (
          <label className="flex cursor-pointer items-center gap-3 rounded-full border border-border px-4 py-2 text-sm font-semibold">
            {yo.disponible ? "Disponible" : "No disponible"}
            <Switch checked={yo.disponible} onCheckedChange={(v) => void cambiarDisponible(v)} />
          </label>
        ) : (
          <p className="rounded-xl bg-muted px-4 py-2 text-sm">
            Tu cuenta está en pausa y no recibe envíos nuevos.
            {yo.nota_admin ? ` ${yo.nota_admin}` : ""}
          </p>
        )}
      </header>

      <div className="grid grid-cols-3 gap-3">
        {(
          [
            ["Por cobrar", formatearRD(suma(entregados.filter((e) => !e.comision_pagada_at)))],
            ["Ya cobrado", formatearRD(suma(entregados.filter((e) => e.comision_pagada_at)))],
            ["Entregas", String(entregados.length)],
          ] as const
        ).map(([t, v]) => (
          <div key={t} className="card-uniko min-w-0 p-4">
            <p className="text-xs text-muted-foreground">{t}</p>
            <p className="mt-1 break-words text-lg font-bold sm:text-2xl">{v}</p>
          </div>
        ))}
      </div>

      <section>
        <h2 className="text-xl">Envíos para ti</h2>
        {envios === null && <p className="mt-3 text-sm text-muted-foreground">Cargando…</p>}
        {envios && !ofertas.length && !activos.length && (
          <p className="card-uniko mt-3 p-6 text-sm text-muted-foreground">
            {yo.disponible
              ? "Ahora mismo no tienes envíos. Cuando te ofrezcamos uno aparecerá aquí con su comisión."
              : "Activa «Disponible» para que te tengamos en cuenta en los próximos envíos."}
          </p>
        )}
        <div className="mt-3 grid gap-4">
          {ofertas.map((e) => (
            <Oferta key={`${e.id}-${e.comision}`} envio={e} onCambio={cargar} />
          ))}
          {activos.map((e) => (
            <Activo key={e.id} envio={e} onCambio={cargar} />
          ))}
        </div>
      </section>

      <section>
        <h2 className="flex items-center gap-2 text-xl">
          <Wallet className="h-5 w-5 text-primary" /> Mis comisiones
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Cobras en: {yo.metodo_pago || "no indicado"}
        </p>
        <ul className="card-uniko mt-3 divide-y divide-border">
          {entregados.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 p-4 text-sm">
              <span className="min-w-0">
                <span className="block truncate font-medium">
                  {e.recogida ?? "Tienda"} → {e.provincia}
                </span>
                <span className="text-xs text-muted-foreground">
                  {e.delivered_at && new Date(e.delivered_at).toLocaleDateString("es-DO")}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-bold">{formatearRD(Number(e.comision))}</span>
                <span
                  className={`text-xs font-semibold ${e.comision_pagada_at ? "text-emerald-700" : "text-amber-700"}`}
                >
                  {e.comision_pagada_at ? "Pagada" : "Por cobrar"}
                </span>
              </span>
            </li>
          ))}
          {envios && !entregados.length && (
            <li className="p-6 text-sm text-muted-foreground">
              Aquí verás cada entrega y su comisión.
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}

function Datos({ envio }: { envio: Envio }) {
  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-2">
      <div>
        <dt className="text-xs text-muted-foreground">Recoger en</dt>
        <dd className="font-semibold">{envio.recogida ?? "Tienda de UNIKO-RD"}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Entregar en</dt>
        <dd className="font-semibold">{envio.provincia}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Paquete</dt>
        <dd>{envio.contenido ?? "—"}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Cobrar al cliente</dt>
        <dd>
          {Number(envio.cobrar) > 0 ? formatearRD(Number(envio.cobrar)) : "Nada, ya está pagado"}
        </dd>
      </div>
      {envio.nota && (
        <div className="sm:col-span-2">
          <dt className="text-xs text-muted-foreground">Indicaciones</dt>
          <dd className="whitespace-pre-wrap">{envio.nota}</dd>
        </div>
      )}
    </dl>
  );
}

/** Ejecuta una RPC, avisa y recarga pase lo que pase (el estado real manda). */
function useAccion(onCambio: () => Promise<void>) {
  const [ocupado, setOcupado] = useState(false);
  const accion = async (fn: string, args: Record<string, unknown>, aviso: string) => {
    setOcupado(true);
    try {
      await rpcEnvio(fn, args);
      toast.success(aviso);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo completar.");
    }
    await onCambio();
    setOcupado(false);
  };
  return { ocupado, accion };
}

function Oferta({ envio, onCambio }: { envio: Envio; onCambio: () => Promise<void> }) {
  const { ocupado, accion } = useAccion(onCambio);
  const responder = (acepta: boolean) =>
    void accion(
      "responder_envio",
      { p_id: envio.id, p_acepta: acepta, p_comision: envio.comision },
      acepta ? "¡Envío aceptado! Ya puedes ver los datos de entrega." : "Envío rechazado.",
    );
  return (
    <article className="card-uniko grid gap-4 border-2 border-primary p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="text-lg">Nuevo envío</h3>
        <p className="rounded-2xl bg-emerald-500/15 px-4 py-2 text-emerald-800">
          <span className="text-xs">Ganas </span>
          <strong className="text-xl">{formatearRD(Number(envio.comision))}</strong>
        </p>
      </div>
      <Datos envio={envio} />
      <p className="text-xs text-muted-foreground">
        Verás la dirección y el teléfono del cliente cuando aceptes.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={ocupado}
          onClick={() => responder(false)}
          className="btn-base btn-outline"
        >
          Rechazar
        </button>
        <button
          type="button"
          disabled={ocupado}
          onClick={() => responder(true)}
          className="btn-base btn-primary"
        >
          Aceptar envío
        </button>
      </div>
    </article>
  );
}

function Activo({ envio, onCambio }: { envio: Envio; onCambio: () => Promise<void> }) {
  const { ocupado, accion } = useAccion(onCambio);
  const [c, setC] = useState<ContactoEnvio | null>(null);
  const [fallo, setFallo] = useState(false);
  const cargarContacto = useCallback(async () => {
    setFallo(false);
    try {
      setC(await rpcEnvio<ContactoEnvio | null>("contacto_envio", { p_id: envio.id }));
    } catch {
      setFallo(true);
    }
  }, [envio.id]);
  useEffect(() => {
    void cargarContacto();
  }, [cargarContacto]);
  const recogido = envio.status === "recogido";

  return (
    <article className="card-uniko grid gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span
          className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${ESTADO_ENVIO[envio.status].pill}`}
        >
          {recogido ? "En camino al cliente" : "Pasa a recogerlo"}
        </span>
        <p className="text-sm">
          Ganas <strong>{formatearRD(Number(envio.comision))}</strong>
        </p>
      </div>
      <Datos envio={envio} />
      {fallo && (
        <button
          type="button"
          onClick={() => void cargarContacto()}
          className="btn-base btn-outline"
        >
          No cargaron los datos de contacto. Reintentar
        </button>
      )}
      {c && (
        <div className="grid gap-3 rounded-2xl bg-muted p-4 text-sm sm:grid-cols-2">
          {c.tiendas.map((t) => (
            <Contacto
              key={t.nombre}
              titulo="Recoger"
              nombre={t.nombre}
              telefono={t.telefono}
              direccion={t.ubicacion}
              mapa={t.lat != null && t.lng != null ? `${t.lat},${t.lng}` : null}
            />
          ))}
          <Contacto
            titulo="Entregar"
            nombre={c.cliente}
            telefono={c.telefono}
            direccion={`${c.direccion}, ${envio.provincia ?? ""}`}
            mapa={`${c.direccion}, ${envio.provincia ?? ""}, República Dominicana`}
            nota={c.nota}
          />
        </div>
      )}
      <button
        type="button"
        disabled={ocupado}
        onClick={() => {
          if (recogido && !window.confirm("¿Confirmas que entregaste el pedido al cliente?"))
            return;
          void accion(
            "avanzar_envio",
            { p_id: envio.id },
            recogido ? "¡Entregado! Sumamos tu comisión." : "Marcado como recogido.",
          );
        }}
        className="btn-base btn-brand"
      >
        {recogido ? "Ya lo entregué" : "Ya lo recogí"}
      </button>
    </article>
  );
}

function Contacto(p: {
  titulo: string;
  nombre: string;
  telefono: string | null;
  direccion: string | null;
  mapa: string | null;
  nota?: string | null;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-bold uppercase tracking-wide text-primary">{p.titulo}</p>
      <p className="font-semibold">{p.nombre}</p>
      {p.direccion && <p className="break-words">{p.direccion}</p>}
      {p.nota && <p className="text-xs text-muted-foreground">Nota: {p.nota}</p>}
      <p className="mt-1 flex flex-wrap gap-4 font-semibold text-primary">
        {p.telefono && (
          <a href={`tel:${p.telefono}`} className="inline-flex items-center gap-1 py-1">
            <Phone className="h-4 w-4" /> Llamar
          </a>
        )}
        {p.mapa && (
          <a
            href={enlaceMapa(p.mapa)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 py-1"
          >
            <MapPin className="h-4 w-4" /> Cómo llegar
          </a>
        )}
      </p>
    </div>
  );
}
