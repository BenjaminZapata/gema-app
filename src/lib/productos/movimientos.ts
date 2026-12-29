// Registro de cada cambio de stock. Lo usan productos (alta, ajuste, ingreso) y ventas (venta, anulación).
import type { Prisma } from "@prisma/client";
import type { TipoMovimiento } from "./stock";

export async function registrarMovimiento(
  tx: Prisma.TransactionClient,
  m: {
    productoId: string;
    tipo: TipoMovimiento;
    cantidad: number;
    stockNuevo: number;
    usuarioId: number;
    ventaId?: number | null;
    observacion?: string | null;
  }
) {
  await tx.movimientosstock.create({
    data: {
      productoId: m.productoId,
      tipo: m.tipo,
      cantidad: m.cantidad,
      stockAnterior: m.stockNuevo - m.cantidad,
      stockNuevo: m.stockNuevo,
      usuarioId: m.usuarioId,
      fecha: new Date(),
      ventaId: m.ventaId ?? null,
      observacion: m.observacion || null,
    },
  });
}
