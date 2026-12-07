import { StrictMode, startTransition } from "react";
import { hydrateRoot } from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { hydrateStart } from "@tanstack/react-start/client";

// Tras publicar, una pestaña o la app abiertas desde antes piden trozos JS que ya no existen:
// se recarga una vez para traer la versión nueva (el sello evita un bucle de recargas).
window.addEventListener("vite:preloadError", (e) => {
  const ultima = Number(sessionStorage.getItem("uniko-recarga") ?? 0);
  if (Date.now() - ultima < 30_000) return;
  sessionStorage.setItem("uniko-recarga", String(Date.now()));
  e.preventDefault();
  location.reload();
});

async function start() {
  const router = await hydrateStart();
  startTransition(() => {
    hydrateRoot(
      document,
      <StrictMode>
        <RouterProvider router={router} />
      </StrictMode>,
    );
  });
}

void start().catch((error: unknown) => console.error("No se pudo iniciar UNIKO-RD", error));
