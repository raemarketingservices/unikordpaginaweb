import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Motorbike,
  ClipboardCheck,
  Clock3,
  HandCoins,
  MapPin,
  PackageCheck,
  ShieldCheck,
  Smartphone,
  Store,
  Wallet,
} from "lucide-react";
import { ENVIOS } from "@/lib/envios";

export const Route = createFileRoute("/envios/")({
  head: () => ({
    meta: [
      { title: `${ENVIOS} · Gana dinero con tu moto · UNIKO-RD` },
      {
        name: "description",
        content:
          "Regístrate gratis como mensajero de Envíos Unikos: lleva en tu moto los pedidos de tiendas dominicanas y gana una comisión por cada envío.",
      },
      { property: "og:title", content: `${ENVIOS} · Gana dinero con tu moto` },
    ],
  }),
  component: LandingEnvios,
});

const PASOS = [
  {
    icono: ClipboardCheck,
    titulo: "Regístrate",
    texto:
      "Llena tus datos y los de tu moto, y sube la foto de tu cédula y tu licencia. Revisamos tu solicitud.",
  },
  {
    icono: Smartphone,
    titulo: "Recibe la oferta",
    texto:
      "Te decimos dónde recoger, a qué provincia va y cuánto ganas. Lo ves todo antes de decidir.",
  },
  {
    icono: PackageCheck,
    titulo: "Recoge y entrega",
    texto:
      "Si aceptas, te damos la dirección y el teléfono del cliente. Marca el envío como entregado al terminar.",
  },
  {
    icono: Wallet,
    titulo: "Cobra tu comisión",
    texto:
      "Cada entrega suma a tu saldo. En tu panel ves lo que tienes por cobrar y lo que ya te pagamos.",
  },
];

const VENTAJAS = [
  {
    icono: HandCoins,
    titulo: "Sabes cuánto ganas antes de salir",
    texto: "La comisión aparece en cada oferta. Si no te conviene, la rechazas.",
  },
  {
    icono: Clock3,
    titulo: "Tú pones el horario",
    texto: "Activa o apaga «Disponible» cuando quieras. No hay turnos obligatorios.",
  },
  {
    icono: MapPin,
    titulo: "Envíos en tu provincia",
    texto: "Te registras en tu zona y priorizamos los pedidos que te quedan cerca.",
  },
];

const REQUISITOS = [
  "Ser mayor de 18 años.",
  "Tener una motocicleta con placa.",
  "Cédula de identidad y licencia de conducir vigentes.",
  "Casco y un teléfono con internet.",
];

const REGLAS = [
  "Trata el pedido con cuidado y entrégalo solo a la persona o dirección indicada.",
  "Usa los datos del cliente únicamente para hacer la entrega. No los guardes ni los compartas.",
  "Si cobras el pedido al entregarlo, ese dinero es de la tienda: entrégalo según las indicaciones del envío.",
  "Respeta la ley de tránsito y usa siempre el casco.",
  "Si hay un problema con la entrega, avísanos antes de devolver o dejar el paquete.",
];

const PREGUNTAS = [
  ["¿Cuesta algo registrarse?", "No. El registro es gratis."],
  [
    "¿Cuánto gano por envío?",
    "La comisión depende del envío y de la provincia. La ves en la oferta antes de aceptarla y no cambia después de que aceptas.",
  ],
  ["¿Puedo rechazar un envío?", "Sí. Se lo ofrecemos a otro mensajero."],
  [
    "¿Cómo me pagan?",
    "Al registrarte indicas tu cuenta de banco o tPago. Tu panel muestra qué envíos están por cobrar y cuáles ya se pagaron.",
  ],
  [
    "¿Quién ve mi cédula y mi licencia?",
    "Solo tú y la administración de UNIKO-RD. Se guardan en un espacio privado y se borran si eliminas tu cuenta.",
  ],
] as const;

function LandingEnvios() {
  return (
    <div>
      <section className="bg-gradient-to-br from-brand to-primary text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 lg:grid-cols-[1fr_auto] lg:py-20">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest">
              <Motorbike className="h-4 w-4" /> {ENVIOS}
            </p>
            <h1 className="mt-3 max-w-2xl text-3xl leading-tight text-white sm:text-5xl">
              Pon tu moto a producir
            </h1>
            <p className="mt-4 max-w-xl text-white/90">
              Lleva los pedidos de las tiendas de UNIKO-RD y gana una comisión por cada entrega. Tú
              eliges cuándo trabajar y qué envíos aceptar.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/envios/panel"
                className="btn-base bg-white font-bold text-brand hover:bg-white/90"
              >
                Registrarme como mensajero
              </Link>
              <a href="#como-funciona" className="btn-base btn-ghost-light">
                Cómo funciona
              </a>
            </div>
            <p className="mt-4 text-sm text-white/90">
              ¿Ya estás registrado?{" "}
              <Link to="/envios/panel" className="font-bold text-white underline">
                Entra a tu panel
              </Link>
            </p>
          </div>
          <EjemploOferta />
        </div>
      </section>

      <section id="como-funciona" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-12">
        <h2 className="text-2xl">Cómo funciona</h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PASOS.map(({ icono: Icono, titulo, texto }, i) => (
            <li key={titulo} className="card-uniko p-6">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-primary/10 text-primary">
                <Icono className="h-5 w-5" />
              </span>
              <h3 className="mt-3 text-lg">
                {i + 1}. {titulo}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">{texto}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="section-muted border-y border-border">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <h2 className="text-2xl">Por qué repartir con nosotros</h2>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {VENTAJAS.map(({ icono: Icono, titulo, texto }) => (
              <div key={titulo}>
                <Icono className="h-6 w-6 text-brand" />
                <h3 className="mt-2 text-lg">{titulo}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{texto}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-2">
        <div>
          <h2 className="flex items-center gap-2 text-2xl">
            <ShieldCheck className="h-6 w-6 text-primary" /> Lo que necesitas
          </h2>
          <ul className="mt-4 grid list-disc gap-2 pl-5 text-sm">
            {REQUISITOS.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
        <div id="reglas" className="scroll-mt-24">
          <h2 className="text-2xl">Reglas del mensajero</h2>
          <ul className="mt-4 grid list-disc gap-2 pl-5 text-sm">
            {REGLAS.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-12">
        <h2 className="text-2xl">Preguntas frecuentes</h2>
        <div className="mt-4 divide-y divide-border rounded-2xl border border-border">
          {PREGUNTAS.map(([p, r]) => (
            <details key={p} className="group p-4">
              <summary className="cursor-pointer font-semibold">{p}</summary>
              <p className="mt-2 text-sm text-muted-foreground">{r}</p>
            </details>
          ))}
        </div>
        <div className="card-uniko mt-8 flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <h3 className="text-lg">¿Listo para tu primer envío?</h3>
            <p className="text-sm text-muted-foreground">
              Ten a mano tu cédula, tu licencia y la placa de la moto.
            </p>
          </div>
          <Link to="/envios/panel" className="btn-base btn-brand">
            Registrarme como mensajero
          </Link>
        </div>
        <p className="mt-6 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Store className="h-4 w-4" /> ¿Tienes una tienda? Pide un mensajero desde el detalle de
          cada pedido en{" "}
          <Link to="/ordenes" className="font-semibold text-primary underline">
            Órdenes
          </Link>
          .
        </p>
      </section>
    </div>
  );
}

/** Muestra de cómo se ve una oferta en el panel. Sin montos reales: la comisión la fija cada envío. */
function EjemploOferta() {
  return (
    <div
      className="w-full max-w-xs rounded-3xl bg-white p-5 text-foreground shadow-2xl"
      aria-label="Ejemplo de una oferta de envío"
    >
      <p className="text-xs font-bold uppercase tracking-wide text-primary">
        Así te llega un envío
      </p>
      <dl className="mt-3 grid gap-3 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Recoger en</dt>
          <dd className="font-semibold">La tienda y su zona</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Entregar en</dt>
          <dd className="font-semibold">La provincia del cliente</dd>
        </div>
        <div className="rounded-2xl bg-emerald-500/15 p-3">
          <dt className="text-xs text-emerald-800">Tu comisión</dt>
          <dd className="text-lg font-bold text-emerald-800">La ves antes de aceptar</dd>
        </div>
      </dl>
      <div className="mt-4 grid grid-cols-2 gap-2 text-center text-sm font-bold" aria-hidden="true">
        <span className="rounded-full border border-border py-2">Rechazar</span>
        <span className="rounded-full bg-primary py-2 text-primary-foreground">Aceptar</span>
      </div>
    </div>
  );
}
