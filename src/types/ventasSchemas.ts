import { z } from "zod";

const linea = z.object({
  productoId: z.string().trim().min(1, "Falta el código del producto"),
  cantidad: z.number().int().positive("La cantidad tiene que ser mayor a 0"),
  descuentoCentesimos: z.number().int().min(0).max(10000, "El descuento debe estar entre 0,01 % y 100 %"),
});

const pago = z.object({
  medioId: z.number().int().positive("Elegí el medio de pago"),
  monto: z.number().int().positive("Cada pago tiene que ser un monto entero mayor a 0"),
});

const factura = z.object({
  email: z.string().trim().email("Email inválido"),
  cuitRazon: z.string().trim().max(191).optional(),
});

export const crearVentaSchema = z.object({
  lineas: z.array(linea).min(1, "La venta no tiene productos"),
  pagos: z.array(pago),
  factura: factura.optional(),
  clienteId: z.number().int().positive().optional(),
});

export const modificarVentaSchema = z
  .object({ pagos: z.array(pago).optional(), factura: factura.nullable().optional() })
  .refine((d) => d.pagos !== undefined || d.factura !== undefined, "No hay cambios para guardar");

export const anularVentaSchema = z.object({
  motivo: z.string().trim().min(1, "El motivo es obligatorio").max(255, "El motivo es demasiado largo"),
});

export const facturarSchema = z.object({
  pagoIds: z.array(z.number().int().positive()).min(1, "No hay pagos seleccionados"),
  facturado: z.boolean(),
});

export type CrearVentaDatos = z.infer<typeof crearVentaSchema>;
export type ModificarVentaDatos = z.infer<typeof modificarVentaSchema>;

export function primerError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Datos inválidos";
}
