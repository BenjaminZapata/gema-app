import { z } from "zod";

export const TipoGastoEnum = z.enum([
  "Servicios",
  "Sueldos",
  "Envíos",
  "Pedidos",
  "Alquiler",
  "Alquiler_impresoras",
  "Cuotas",
  "Seguros",
  "Monotributo",
  "Otros",
  "Expensas",
]);

export const gastoSchema = z.object({
  nombre: z.string().min(1),
  tipo: TipoGastoEnum,
  fecha: z.coerce.date(),
  observaciones: z.string().optional(),
  total: z.coerce.number().int(),
  medioId: z.coerce.number({ invalid_type_error: "Elegí el medio de pago" }).int().positive("Elegí el medio de pago"),
  afectaCaja: z.boolean().default(false),
});

export const gastoUpdateSchema = gastoSchema.partial().extend({ afectaCaja: z.boolean().optional() });

export type GastoInput = z.infer<typeof gastoSchema>;
export type GastoUpdateInput = z.infer<typeof gastoUpdateSchema>;
