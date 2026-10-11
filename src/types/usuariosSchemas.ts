import { z } from "zod";

export const RolEnum = z.enum(["DUENO", "GERENTE", "EMPLEADO"]);

const nombre = z.string().trim().min(1, "El nombre es obligatorio").max(50);

export const crearUsuarioSchema = z.object({
  nombre,
  rol: RolEnum,
  clave: z.string(),
});

export const editarUsuarioSchema = z.object({
  nombre: nombre.optional(),
  rol: RolEnum.optional(),
  clave: z.string().optional(),
  activo: z.boolean().optional(),
});

export const loginSchema = z.object({
  usuarioId: z.number().int().positive(),
  clave: z.string().min(1),
});

export const setupSchema = z.object({
  nombre,
  clave: z.string(),
});

export const cambiarClaveSchema = z.object({
  claveActual: z.string().min(1),
  claveNueva: z.string(),
});
