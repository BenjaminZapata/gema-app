import { SignJWT, jwtVerify } from "jose";
import { ROLES, type Rol } from "./permisos";

export const COOKIE_SESION = "gema_sesion";
export const DURACION_SESION_SEG = 12 * 60 * 60;

export interface DatosSesion {
  id: number;
  rol: Rol;
  // Copia de usuarios.sesionVersion al emitir el token; si en la base cambió, la sesión deja de valer.
  version?: number;
}

export function secretoSesion(): string {
  return process.env.SESION_SECRETO ?? "";
}

function claveDeFirma(secreto: string): Uint8Array {
  if (!secreto || secreto.length < 32) {
    throw new Error("SESION_SECRETO falta o tiene menos de 32 caracteres");
  }
  return new TextEncoder().encode(secreto);
}

export async function firmarSesion(datos: DatosSesion, secreto: string, ahora = new Date()): Promise<string> {
  const iat = Math.floor(ahora.getTime() / 1000);
  return new SignJWT({ rol: datos.rol, v: datos.version ?? 0 })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(datos.id))
    .setIssuedAt(iat)
    .setExpirationTime(iat + DURACION_SESION_SEG)
    .sign(claveDeFirma(secreto));
}

export async function verificarSesion(
  token: string | undefined,
  secreto: string,
  ahora = new Date()
): Promise<Required<DatosSesion> | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, claveDeFirma(secreto), {
      algorithms: ["HS256"],
      currentDate: ahora,
    });
    const id = Number(payload.sub);
    const rol = payload.rol as Rol;
    // Los tokens emitidos antes de existir la versión no traen "v": cuentan como 0.
    const version = payload.v ?? 0;
    if (!Number.isInteger(id) || !ROLES.includes(rol) || !Number.isInteger(version)) return null;
    return { id, rol, version: version as number };
  } catch {
    return null;
  }
}

export function cookieSesion(token: string): string {
  return `${COOKIE_SESION}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DURACION_SESION_SEG}`;
}

export function cookieBorrada(): string {
  return `${COOKIE_SESION}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}
