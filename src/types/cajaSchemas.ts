import { z } from "zod";

const monto = (m: string) => z.number({ invalid_type_error: m }).int(m).nonnegative(m);

export const abrirCajaSchema = z.object({ fondoInicial: monto("El fondo tiene que ser un entero mayor o igual a 0") });

export const movimientoCajaSchema = z.object({
  tipo: z.enum(["INGRESO", "RETIRO"]),
  monto: z.number().int().positive("El monto tiene que ser mayor a 0"),
  motivo: z.string().trim().min(1, "El motivo es obligatorio").max(255),
});

export const cerrarCajaSchema = z.object({
  contado: z.number().int(),
  motivo: z.string().trim().max(255).optional(),
  quedaParaManana: z.number().int(),
});

export const horaCierreSchema = z.object({ horaCierre: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida (HH:MM)") });

const MENSAJE_UMBRAL = "El umbral tiene que ser un entero entre 1 y 999";
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida (HH:MM)");

// PUT parcial de /api/configuracion: cada campo es opcional.
export const configuracionSchema = z.object({
  horaCierre: hora.optional(),
  horaApertura: hora.optional(),
  umbralBajasMes: z.number({ invalid_type_error: MENSAJE_UMBRAL }).int(MENSAJE_UMBRAL).min(1, MENSAJE_UMBRAL).max(999, MENSAJE_UMBRAL).optional(),
});
