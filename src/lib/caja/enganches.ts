// Lo que ventas y gastos necesitan saber de la caja, sin depender del resto del servicio.
import type { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

// Lectura con bloqueo compartido: si justo se está cerrando la caja, espera al cierre y ve que ya no hay caja
// abierta (el pago queda pendiente); si se está abriendo, la apertura espera a que esta operación termine y
// después la toma como pendiente. Sin el bloqueo, un pago podía quedar en una caja ya cerrada sin contarse.
export async function cajaAbiertaId(tx: Tx): Promise<number | null> {
  const filas = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM cajas WHERE abiertaUnica = 1 FOR SHARE`;
  return filas.length ? Number(filas[0].id) : null;
}

export async function mediosEfectivo(tx: Tx, medioIds: number[]): Promise<Set<number>> {
  if (medioIds.length === 0) return new Set();
  const medios = await tx.mediosdepago.findMany({ where: { id: { in: medioIds }, esEfectivo: true }, select: { id: true } });
  return new Set(medios.map((m) => m.id));
}

export async function cajaEstaCerrada(tx: Tx, cajaId: number | null): Promise<boolean> {
  if (cajaId === null) return false;
  const caja = await tx.cajas.findUnique({ where: { id: cajaId }, select: { cerradaEn: true } });
  return !!caja?.cerradaEn;
}
