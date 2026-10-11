// Solo servidor: usa bcryptjs.
import bcrypt from "bcryptjs";
import { tipoDeClave, type Rol } from "./permisos";

export const MAX_INTENTOS = 5;
export const MINUTOS_BLOQUEO = 5;

export function validarClave(rol: Rol, clave: unknown): string | null {
  if (typeof clave !== "string") return "La clave es obligatoria";
  if (tipoDeClave(rol) === "pin") {
    return /^\d{4,6}$/.test(clave) ? null : "El PIN debe tener entre 4 y 6 números";
  }
  return clave.length >= 8 ? null : "La contraseña debe tener al menos 8 caracteres";
}

export const hashearClave = (clave: string) => bcrypt.hash(clave, 10);

export const compararClave = (clave: string, hash: string) => bcrypt.compare(clave, hash);

export function estaBloqueado(bloqueadoHasta: Date | null, ahora: Date): boolean {
  return bloqueadoHasta !== null && bloqueadoHasta.getTime() > ahora.getTime();
}

export function minutosRestantes(bloqueadoHasta: Date, ahora: Date): number {
  return Math.max(1, Math.ceil((bloqueadoHasta.getTime() - ahora.getTime()) / 60_000));
}

export function registrarFallo(
  intentosFallidos: number,
  ahora: Date
): { intentosFallidos: number; bloqueadoHasta: Date | null } {
  const intentos = intentosFallidos + 1;
  if (intentos >= MAX_INTENTOS) {
    return {
      intentosFallidos: 0,
      bloqueadoHasta: new Date(ahora.getTime() + MINUTOS_BLOQUEO * 60_000),
    };
  }
  return { intentosFallidos: intentos, bloqueadoHasta: null };
}

export function requiereClaveNueva(rolAnterior: Rol, rolNuevo: Rol): boolean {
  return tipoDeClave(rolAnterior) !== tipoDeClave(rolNuevo);
}
