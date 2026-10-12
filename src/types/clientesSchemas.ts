import { z } from "zod";

export const clienteSchema = z.object({
  nombre: z.string().trim().min(1, "El nombre es obligatorio").max(191),
  telefono: z.string().trim().min(1, "El teléfono es obligatorio").max(50),
  email: z.string().trim().email("Email inválido").max(191).optional().or(z.literal("")).transform((v) => v || null),
  limiteCredito: z.number({ invalid_type_error: "El límite tiene que ser un número" }).int().nonnegative("El límite no puede ser negativo"),
});

export const estadoClienteSchema = z.object({ estado: z.enum(["ACTIVO", "SUSPENDIDO"]) });
export const pagoClienteSchema = z.object({ monto: z.number().int(), medioId: z.number().int().positive("Elegí el medio de pago") });
export const ajusteClienteSchema = z.object({ monto: z.number().int(), observacion: z.string().trim().max(255) });

export type ClienteDatos = z.infer<typeof clienteSchema>;
