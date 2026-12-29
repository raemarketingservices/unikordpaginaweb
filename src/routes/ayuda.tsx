import { createFileRoute, Link } from "@tanstack/react-router";
import { LifeBuoy, MessageCircle } from "lucide-react";

export const Route = createFileRoute("/ayuda")({
  head: () => ({
    meta: [
      { title: "Centro de ayuda · UNIKO-RD" },
      { name: "description", content: "Preguntas frecuentes sobre compras, entregas, ventas, afiliados, propiedades y vehículos en UNIKO-RD." },
    ],
  }),
  component: Ayuda,
});

const TEMAS: { titulo: string; preguntas: [string, string][] }[] = [
  {
    titulo: "Comprar",
    preguntas: [
      ["¿Cómo compro?", "Agrega productos al carrito, pulsa «Finalizar compra», completa tus datos y la provincia de entrega. La tienda te contacta para confirmar."],
      ["¿Cómo pago?", "El pago es contra entrega: pagas al recibir tu pedido. La tienda puede acordar otros métodos contigo."],
      ["¿Cuánto tarda la entrega?", "Los envíos los hacen los mensajeros de Envíos Unikos. El plazo depende de la provincia y la tienda te lo confirma al procesar tu pedido."],
      ["¿Puedo guardar productos?", "Sí: toca el corazón de cualquier producto y lo verás en «Favoritos» en este dispositivo."],
    ],
  },
  {
    titulo: "Vender",
    preguntas: [
      ["¿Cómo abro mi tienda?", "Entra en «Vender en UNIKO-RD», crea tu cuenta y completa los datos de tu tienda, incluida su ubicación en el mapa. Sale publicada al instante."],
      ["¿Cómo veo mis pedidos?", "En «Órdenes». Cuando entra un pedido nuevo te sale un aviso en la web y la app, y desde el pedido puedes pedir un mensajero de Envíos Unikos."],
    ],
  },
  {
    titulo: "Uniko Afiliados",
    preguntas: [
      ["¿Cómo gano comisiones?", "Únete en «Afiliados», elige productos, comparte tu enlace único y gana el 10 % de cada venta que llegue por tu enlace."],
      ["¿Cuándo cobro?", "La comisión se aprueba cuando el pedido se completa y UNIKO-RD te paga al método que indiques en tu panel."],
    ],
  },
  {
    titulo: "Propiedades y vehículos",
    preguntas: [
      ["¿Cómo publico una propiedad?", "En «Propiedades → Publica tu propiedad» te registras una vez como inmobiliaria o agente y publicas con fotos, precio y ubicación."],
      ["¿Cómo rento un vehículo?", "En «Vehículos» eliges el vehículo, marcas tus fechas en el calendario y reservas por WhatsApp con el Rent-A-Car o el dueño."],
    ],
  },
];

function Ayuda() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-primary">
        <LifeBuoy className="h-4 w-4" /> Centro de ayuda
      </p>
      <h1 className="mt-2 text-2xl sm:text-3xl">¿En qué te ayudamos?</h1>
      <div className="mt-6 grid gap-6">
        {TEMAS.map((t) => (
          <section key={t.titulo}>
            <h2 className="text-lg">{t.titulo}</h2>
            <div className="mt-2 grid gap-2">
              {t.preguntas.map(([p, r]) => (
                <details key={p} className="card-uniko group p-4">
                  <summary className="cursor-pointer list-none font-semibold marker:hidden">{p}</summary>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{r}</p>
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>
      <div className="card-uniko mt-8 flex flex-wrap items-center justify-between gap-3 p-5">
        <p className="text-sm text-muted-foreground">¿No encuentras tu respuesta? Escríbele a la tienda o a nuestro asistente.</p>
        <Link to="/mensajes" className="btn-base btn-brand">
          <MessageCircle className="h-4 w-4" /> Mensajes
        </Link>
      </div>
    </div>
  );
}
