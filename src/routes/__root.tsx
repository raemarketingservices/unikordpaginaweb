import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  useRouterState,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { AuthProvider, useAuth } from "@/lib/auth";
import { LOCAL_CATALOG } from "@/lib/local-catalog";
import { CartProvider } from "@/lib/cart";
import { Toaster } from "@/components/ui/sonner";
import { Header } from "@/components/uniko/Header";
import { Footer } from "@/components/uniko/Footer";
import { NavMovil } from "@/components/uniko/NavMovil";
import { Chatbot } from "@/components/uniko/Chatbot";
import { UnikoHelper } from "@/components/uniko/UnikoHelper";
import { api } from "@/lib/cloudflare";
import { DATA_SOURCE } from "@/lib/data-source";
import { supabase } from "@/lib/supabase";
import { aplicarApariencia, fetchApariencia } from "@/lib/apariencia";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          No pudimos cargar esta página
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Revisa tu conexión e inténtalo de nuevo.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Reintentar
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  ssr: false,
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "UNIKO-RD · Marketplace Dominicano" },
      {
        name: "description",
        content:
          "Compra productos, descubre negocios dominicanos y encuentra profesionales. Todo lo que buscas. En un solo lugar.",
      },
      { property: "og:title", content: "UNIKO-RD · Marketplace Dominicano" },
      {
        property: "og:description",
        content: "Todo lo que buscas. En un solo lugar.",
      },
      { property: "og:type", content: "website" },
      { property: "og:image", content: "/og-image.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: "/og-image.png" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/favicon.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  useEffect(() => {
    if (!import.meta.env["VITE_LOCAL_ADMIN"]) return;
    const update = () => {
      void api<Record<string, string>>("/api/app-settings")
        .then((settings) => {
          for (const key of ["primary", "brand"])
            if (settings[key])
              document.documentElement.style.setProperty(`--${key}`, settings[key]);
        })
        .catch(() => {});
    };
    update();
    window.addEventListener("unikord:appearance", update);
    return () => window.removeEventListener("unikord:appearance", update);
  }, []);
  const entrance = useRouterState({ select: (s) => s.location.pathname === "/auth" });
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const router = useRouter();
  useEffect(() => {
    if (LOCAL_CATALOG) void router.invalidate();
  }, [router]);
  // Apariencia (letra, tamaños, reemplazos de texto) editable desde /admin, aplicada en vivo.
  useEffect(() => {
    if (DATA_SOURCE !== "supabase") return;
    const cargar = () =>
      void fetchApariencia()
        .then(aplicarApariencia)
        .catch(() => {});
    cargar();
    const canal = supabase
      .channel("uniko-apariencia")
      .on("postgres_changes", { event: "*", schema: "public", table: "site_appearance" }, cargar)
      .subscribe();
    return () => {
      void supabase.removeChannel(canal);
    };
  }, []);
  // Catálogo en vivo: lo publicado en la web, la app o la APK se ve en las demás sin recargar.
  useEffect(() => {
    if (DATA_SOURCE !== "supabase") return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refrescar = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void router.invalidate(), 800);
    };
    let canal = supabase.channel("uniko-catalogo");
    for (const table of [
      "products",
      "stores",
      "services",
      "categories",
      "properties",
      "property_agents",
      "vehicles",
      "vehicle_providers",
    ])
      canal = canal.on("postgres_changes", { event: "*", schema: "public", table }, refrescar);
    canal.subscribe();
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(canal);
    };
  }, [router]);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <CartProvider>
          <div className="flex min-h-screen flex-col bg-background">
            {!entrance && <Header />}
            {LOCAL_CATALOG && (
              <p
                role="status"
                className="border-b border-border bg-muted px-4 py-2 text-center text-sm"
              >
                Modo local de prueba · Sin conexión a Supabase. Cuentas y publicaciones se guardan
                solo en este navegador; los datos de ejemplo pueden estar desactualizados.
              </p>
            )}
            <main className="flex-1">
              {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
              <div key={pathname} className="uniko-enter">
                <Outlet />
              </div>
            </main>
            {!entrance && <Footer />}
            {!entrance && <NavMovil />}
            {!entrance && <AsistenteFlotante />}
          </div>
          <Toaster position="top-center" richColors closeButton />
        </CartProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

// Con sesión: Uniko Helper (IA). Sin sesión: el chatbot de búsqueda de siempre.
function AsistenteFlotante() {
  const { session } = useAuth();
  return session ? <UnikoHelper /> : <Chatbot />;
}
