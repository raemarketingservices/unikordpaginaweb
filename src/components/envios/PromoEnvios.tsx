import { Link } from "@tanstack/react-router";
import { Motorbike, Clock3, Wallet } from "lucide-react";
import { ENVIOS } from "@/lib/envios";

/** Banner de la home que invita a repartir con Envíos Unikos. */
export function PromoEnvios() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-6">
      <div className="grid items-center gap-6 overflow-hidden rounded-3xl bg-brand p-6 text-brand-foreground sm:p-8 lg:grid-cols-[auto_1fr_auto]">
        <span className="hidden h-24 w-24 place-items-center rounded-full bg-white/15 lg:grid">
          <Motorbike className="h-12 w-12" />
        </span>
        <div>
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest">
            <Motorbike className="h-4 w-4 lg:hidden" /> Nuevo · {ENVIOS}
          </p>
          <h2 className="mt-2 text-2xl text-white sm:text-3xl">
            ¿Tienes una moto? Gana dinero haciendo envíos
          </h2>
          <p className="mt-2 max-w-2xl text-sm">
            Regístrate gratis como mensajero y lleva los pedidos de las tiendas de UNIKO-RD. Ves tu
            comisión antes de aceptar cada envío.
          </p>
          <ul className="mt-4 flex flex-wrap gap-3 text-xs font-semibold">
            <li className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1">
              <Wallet className="h-3.5 w-3.5" /> Comisión por cada envío
            </li>
            <li className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1">
              <Clock3 className="h-3.5 w-3.5" /> Tú decides cuándo
            </li>
          </ul>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/envios/panel"
            className="btn-base bg-white font-bold text-brand hover:bg-white/90"
          >
            Quiero ser mensajero
          </Link>
          <Link to="/envios" className="btn-base btn-ghost-light">
            Cómo funciona
          </Link>
        </div>
      </div>
    </section>
  );
}
