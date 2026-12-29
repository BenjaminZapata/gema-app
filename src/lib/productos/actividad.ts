// Qué cambió en un producto, ya en texto legible para el registro de actividad.
import { formatearPesos } from "@/lib/ventas/calculos";

export const CAMPOS_AUDITADOS = [
  "nombre",
  "categoria",
  "proveedor",
  "preciocompra",
  "precioventa",
  "stockminimo",
  "fechavencimiento",
  "tiendaonline",
  "observaciones",
] as const;

export type CampoAuditado = (typeof CAMPOS_AUDITADOS)[number];

export const ETIQUETA_CAMPO: Record<CampoAuditado, string> = {
  nombre: "Nombre",
  categoria: "Categoría",
  proveedor: "Proveedor",
  preciocompra: "Costo",
  precioventa: "Precio de venta",
  stockminimo: "Stock mínimo",
  fechavencimiento: "Vencimiento",
  tiendaonline: "Tienda online",
  observaciones: "Observaciones",
};

export interface ProductoAuditable {
  nombre: string;
  categoria: number;
  proveedor: number;
  preciocompra: number;
  precioventa: number;
  stockminimo: number;
  fechavencimiento: Date | null;
  tiendaonline: number;
  observaciones: string | null;
}

export interface NombresRelacionados {
  categorias: Map<number, string>;
  proveedores: Map<number, string>;
}

const FORMATO_FECHA = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

function texto(campo: CampoAuditado, p: ProductoAuditable, nombres: NombresRelacionados): string {
  switch (campo) {
    case "preciocompra":
    case "precioventa":
      return formatearPesos(p[campo]);
    case "categoria":
      return nombres.categorias.get(p.categoria) ?? `#${p.categoria}`;
    case "proveedor":
      return nombres.proveedores.get(p.proveedor) ?? `#${p.proveedor}`;
    case "fechavencimiento":
      return p.fechavencimiento ? FORMATO_FECHA.format(p.fechavencimiento) : "Sin vencimiento";
    case "tiendaonline":
      return p.tiendaonline ? "Sí" : "No";
    case "observaciones":
      return p.observaciones ? p.observaciones : "(vacío)";
    case "nombre":
      return p.nombre;
    case "stockminimo":
      return String(p.stockminimo);
  }
}

export function diferenciasDeProducto(antes: ProductoAuditable, despues: ProductoAuditable, nombres: NombresRelacionados) {
  return CAMPOS_AUDITADOS.flatMap((campo) => {
    const valorAnterior = texto(campo, antes, nombres).slice(0, 255);
    const valorNuevo = texto(campo, despues, nombres).slice(0, 255);
    return valorAnterior === valorNuevo ? [] : [{ campo, valorAnterior, valorNuevo }];
  });
}
