import { createFileRoute, Link } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";

// Página pública para Google Play («URL para solicitar la eliminación de la cuenta»).
export const Route = createFileRoute("/eliminar-cuenta")({
  head: () => ({ meta: [{ title: "Eliminar tu cuenta · UNIKO-RD" }] }),
  component: () => (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="flex items-center gap-2 text-2xl sm:text-3xl">
        <Trash2 className="h-6 w-6 text-brand" /> Eliminar tu cuenta de UNIKO-RD
      </h1>
      <ol className="mt-4 grid list-decimal gap-2 pl-5 text-sm leading-relaxed text-muted-foreground">
        <li>Inicia sesión en la app o en uniko-rd.com.</li>
        <li>Entra en «Mi cuenta» y baja hasta «Eliminar mi cuenta».</li>
        <li>Escribe ELIMINAR para confirmar.</li>
      </ol>
      <p className="mt-4 text-sm text-muted-foreground">
        Se borran al instante tu cuenta y tus datos: perfil, tiendas y productos, servicios, propiedades,
        vehículos, mensajes y perfil de afiliado y de mensajero. Los pedidos ya realizados se conservan sin tus datos
        personales para la contabilidad de las tiendas. Si no puedes entrar a tu cuenta, escríbenos desde
        «Mensajes» o a nuestro WhatsApp y la eliminamos por ti.
      </p>
      <Link to="/cuenta" hash="eliminar" className="btn-base btn-brand mt-6">
        Ir a Mi cuenta
      </Link>
    </div>
  ),
});
