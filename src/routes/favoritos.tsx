import { createFileRoute, Link } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import { TarjetaProducto } from "@/components/uniko/Tarjetas";
import { fetchProductos } from "@/lib/queries";
import { useFavoritos } from "@/lib/favoritos";

export const Route = createFileRoute("/favoritos")({
  loader: async () => ({ productos: await fetchProductos() }),
  head: () => ({
    meta: [{ title: "Favoritos · UNIKO-RD" }, { name: "robots", content: "noindex" }],
  }),
  component: Favoritos,
});

function Favoritos() {
  const { productos } = Route.useLoaderData();
  const ids = useFavoritos();
  // Se respeta el orden en que se guardaron (el último arriba).
  const lista = ids.map((id) => productos.find((p) => p.id === id)).filter((p) => p !== undefined);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="flex items-center gap-2 text-2xl sm:text-3xl">
        <Heart className="h-6 w-6 text-brand" /> Mis favoritos
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Toca el corazón de cualquier producto para guardarlo aquí. Se guardan en este dispositivo.
      </p>
      {lista.length ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {lista.map((p) => (
            <TarjetaProducto key={p.id} producto={p} />
          ))}
        </div>
      ) : (
        <div className="card-uniko mt-6 grid place-items-center gap-3 p-10 text-center">
          <Heart className="h-10 w-10 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Todavía no has guardado productos.</p>
          <Link to="/productos" className="btn-base btn-brand">
            Explorar productos
          </Link>
        </div>
      )}
    </div>
  );
}
