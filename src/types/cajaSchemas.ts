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
