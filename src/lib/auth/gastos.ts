import type { Prisma } from "@prisma/client";
import { puede } from "./permisos";
import type { UsuarioSesion } from "./crearConPermiso";

export function filtroGastos(u: UsuarioSesion): Prisma.gastosWhereInput {
  if (puede(u.rol, "gastos.verTodos")) return {};
  return { usuarioId: u.id, tipo: { not: "Sueldos" } };
}

export function puedeUsarTipo(u: UsuarioSesion, tipo: string): boolean {
  return tipo !== "Sueldos" || puede(u.rol, "gastos.sueldos");
}

export function puedeModificarGasto(u: UsuarioSesion, gasto: { usuarioId: number | null; tipo: string }): boolean {
  if (puede(u.rol, "gastos.verTodos")) return true;
  return gasto.usuarioId === u.id && gasto.tipo !== "Sueldos";
}
