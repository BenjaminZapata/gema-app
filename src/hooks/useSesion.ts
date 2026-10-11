import { useAppSelector } from "./reduxHooks";
import { puede, type Accion } from "@/lib/auth/permisos";

export function useSesion() {
  return useAppSelector((state) => state.sesion.usuario);
}

export function usePermiso(accion: Accion): boolean {
  const usuario = useSesion();
  return puede(usuario?.rol, accion);
}

export async function cerrarSesion() {
  await fetch("/api/auth/logout", { method: "POST" });
  window.location.href = "/login";
}
