// Lo que ventas y gastos necesitan saber de la caja, sin depender del resto del servicio.
import type { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

export async function cajaAbiertaId(tx: Tx): Promise<number | null> {
  const caja = await tx.cajas.findUnique({ where: { abiertaUnica: 1 }, select: { id: true } });
  return caja?.id ?? null;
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
