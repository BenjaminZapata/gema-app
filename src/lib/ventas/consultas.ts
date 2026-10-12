// Lectura de ventas: un único select para toda la API, sin costo ni precio de compra.
import type { Prisma } from "@prisma/client";
import type { VentaLectura } from "@/types/ventas";
import { estadoFacturacion } from "./facturacion";

export const SELECT_VENTA = {
  id: true,
  fecha: true,
  total: true,
  estado: true,
  anuladaEn: true,
  motivoAnulacion: true,
  requiereNotaCredito: true,
  solicitaFactura: true,
  facturaEmail: true,
  facturaCuitRazon: true,
  usuario: { select: { id: true, nombre: true } },
  cliente: { select: { id: true, nombre: true } },
  anuladaPor: { select: { id: true, nombre: true } },
  detalles: {
    select: {
      productocodigo: true,
      cantidad: true,
      preciounitario: true,
      descuentoCentesimos: true,
      subtotal: true,
      producto: { select: { nombre: true, categoria: true } },
    },
    orderBy: { id: "asc" },
  },
  pagos: {
    select: { id: true, monto: true, facturado: true, medio: { select: { id: true, nombre: true } } },
    orderBy: { id: "asc" },
  },
} satisfies Prisma.ventasSelect;

export type VentaConsultada = Prisma.ventasGetPayload<{ select: typeof SELECT_VENTA }>;

export function aVentaLectura(v: VentaConsultada): VentaLectura {
  return {
    id: v.id,
    fecha: v.fecha.toISOString(),
    total: v.total,
    estado: v.estado,
    anuladaEn: v.anuladaEn ? v.anuladaEn.toISOString() : null,
    motivoAnulacion: v.motivoAnulacion,
    anuladaPor: v.anuladaPor,
    requiereNotaCredito: v.requiereNotaCredito,
    solicitaFactura: v.solicitaFactura,
    facturaEmail: v.facturaEmail,
    facturaCuitRazon: v.facturaCuitRazon,
    usuario: v.usuario,
    cliente: v.cliente,
    estadoFacturacion: estadoFacturacion(v.pagos),
    detalles: v.detalles.map((d) => ({
      productocodigo: d.productocodigo,
      nombre: d.producto.nombre,
      categoria: d.producto.categoria,
      cantidad: d.cantidad,
      preciounitario: d.preciounitario,
      descuentoCentesimos: d.descuentoCentesimos,
      subtotal: d.subtotal,
    })),
    pagos: v.pagos.map((p) => ({ id: p.id, monto: p.monto, facturado: p.facturado, medio: p.medio })),
  };
}
