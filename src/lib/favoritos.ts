// Favoritos guardados en este dispositivo (localStorage), sincronizados entre pestañas.
// ponytail: por dispositivo, sin cuenta; si hace falta que sigan al usuario, pasar a una tabla.
import { useSyncExternalStore } from "react";

const CLAVE = "uniko.favoritos";
const oyentes = new Set<() => void>();
let cache: string[] | null = null;

function leer(): string[] {
  if (cache) return cache;
  try {
    cache = JSON.parse(localStorage.getItem(CLAVE) ?? "[]") as string[];
  } catch {
    cache = [];
  }
  return cache;
}

function suscribir(f: () => void) {
  oyentes.add(f);
  const otraPestana = (e: StorageEvent) => {
    if (e.key === CLAVE) {
      cache = null;
      f();
    }
  };
  window.addEventListener("storage", otraPestana);
  return () => {
    oyentes.delete(f);
    window.removeEventListener("storage", otraPestana);
  };
}

const VACIO: string[] = [];
export const useFavoritos = () => useSyncExternalStore(suscribir, leer, () => VACIO);

export function alternarFavorito(id: string): boolean {
  const actual = leer();
  const esta = actual.includes(id);
  cache = esta ? actual.filter((x) => x !== id) : [id, ...actual];
  try {
    localStorage.setItem(CLAVE, JSON.stringify(cache));
  } catch {
    // Sin almacenamiento: queda solo en memoria esta sesión.
  }
  oyentes.forEach((f) => f());
  return !esta;
}
