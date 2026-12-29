import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { BUCKET_MENSAJEROS, DOCUMENTOS, rutaDocumento } from "@/lib/envios";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const PALABRA = "ELIMINAR";

/** «Eliminar mi cuenta»: exigido por App Store y Google Play para apps con registro. */
export function EliminarCuenta() {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const [borrando, setBorrando] = useState(false);

  const eliminar = async () => {
    setBorrando(true);
    // Las fotos de cédula y licencia no caen en cascada: se borran antes, con la sesión aún viva.
    const uid = (await supabase.auth.getSession()).data.session?.user.id;
    if (uid) {
      const { error: errorFotos } = await supabase.storage
        .from(BUCKET_MENSAJEROS)
        .remove(DOCUMENTOS.map((d) => rutaDocumento(uid, d)));
      if (errorFotos) {
        setBorrando(false);
        toast.error("No se pudieron borrar tus documentos. Intenta de nuevo.");
        return;
      }
    }
    const { error } = await supabase.rpc("eliminar_mi_cuenta");
    if (error) {
      setBorrando(false);
      toast.error(
        error.message.includes("admin_no_se_elimina")
          ? "La cuenta de administrador no se puede eliminar desde aquí."
          : `No se pudo eliminar la cuenta: ${error.message}`,
      );
      return;
    }
    await supabase.auth.signOut().catch(() => undefined);
    toast.success("Tu cuenta y tus datos fueron eliminados.");
    router.history.push("/");
  };

  return (
    <section id="eliminar" className="mt-8 rounded-xl border border-destructive/30 p-4">
      <h2 className="text-base text-destructive">Eliminar mi cuenta</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Borra tu cuenta y tus datos: perfil, tiendas y productos, propiedades, vehículos, mensajes y
        tu perfil de afiliado y de mensajero. Los pedidos ya hechos se conservan sin tus datos personales. No se puede deshacer.
      </p>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="btn-base mt-3 border border-destructive/40 text-destructive hover:bg-destructive/10"
      >
        <Trash2 className="h-4 w-4" /> Eliminar mi cuenta
      </button>

      <AlertDialog open={abierto} onOpenChange={(v) => !borrando && setAbierto(v)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar tu cuenta para siempre?</AlertDialogTitle>
            <AlertDialogDescription>
              Se borrarán tu cuenta y todos tus datos en UNIKO-RD. Escribe <strong>{PALABRA}</strong> para confirmar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <input
            className="input-uniko"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder={PALABRA}
            aria-label={`Escribe ${PALABRA} para confirmar`}
            autoCapitalize="characters"
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={borrando}>Cancelar</AlertDialogCancel>
            <button
              type="button"
              disabled={texto.trim().toUpperCase() !== PALABRA || borrando}
              onClick={() => void eliminar()}
              className="btn-base bg-destructive text-white hover:bg-destructive/90 disabled:opacity-50"
            >
              {borrando ? "Eliminando…" : "Eliminar definitivamente"}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
