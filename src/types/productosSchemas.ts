import { z } from "zod";

// El formulario manda "true"/"false" o booleanos; la base guarda 0/1.
const unoOCero = z
  .union([z.boolean(), z.string(), z.number()])
  .transform((v) => (v === true || v === "true" || v === 1 || v === "1" ? 1 : 0));

const fecha = z
  .union([z.string(), z.date(), z.null()])
  .optional()
  .transform((v) => {
    if (v === null || v === undefined || v === "") return null;
    const d = new Date(v);
    return isNaN(d.getTime()) ? null : d;
  });

const entero = (mensaje: string) => z.coerce.number({ invalid_type_error: mensaje }).int(mensaje).nonnegative(mensaje);

const camposProducto = {
  nombre: z.string().trim().min(1, "El nombre es obligatorio").max(191),
  categoria: z.coerce.number().int().positive("Categoría inválida"),
  proveedor: z.coerce.number().int().positive("Proveedor inválido"),
  preciocompra: entero("El costo tiene que ser un entero mayor o igual a 0"),
  precioventa: entero("El precio tiene que ser un entero mayor o igual a 0"),
  stockminimo: entero("El stock mínimo tiene que ser un entero mayor o igual a 0"),
  tiendaonline: unoOCero.default(0),
  fechavencimiento: fecha,
  observaciones: z.string().max(191).nullable().optional().transform((v) => v ?? ""),
};

export const crearProductoSchema = z.object({
  id: z.string().trim().min(1, "El código es obligatorio").max(191),
  stock: entero("El stock tiene que ser un entero mayor o igual a 0"),
  ...camposProducto,
});

// Sin id ni stock: el stock solo cambia con ajustes, ingresos y ventas.
export const modificarProductoSchema = z.object(camposProducto);

export const ajusteStockSchema = z.object({
  tipo: z.enum(["RECUENTO", "ROTURA_PERDIDA", "CORRECCION"]),
  valor: z.number().int().nonnegative(),
  observacion: z.string().trim().max(255).optional(),
});

export const ingresoStockSchema = z.object({
  cantidad: z.number().int().positive("La cantidad tiene que ser mayor a 0").max(9999, "La cantidad máxima por ingreso es 9.999"),
  preciocompra: z.number().int().nonnegative().optional(),
  precioventa: z.number().int().nonnegative().optional(),
});

export const filtroActividadSchema = z.object({
  usuarioId: z.coerce.number().int().positive().optional(),
  producto: z.string().trim().optional(),
  desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  hasta: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export type CrearProductoDatos = z.infer<typeof crearProductoSchema>;
export type ModificarProductoDatos = z.infer<typeof modificarProductoSchema>;
export type AjusteStockDatos = z.infer<typeof ajusteStockSchema>;
export type IngresoStockDatos = z.infer<typeof ingresoStockSchema>;
export type FiltroActividad = z.infer<typeof filtroActividadSchema>;
