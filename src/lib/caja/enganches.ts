// Lo que ventas y gastos necesitan saber de la caja, sin depender del resto del servicio.
import type { Prisma } from "@prisma/client";
import { esperadoDeCaja } from "./calculos";

type Tx = Prisma.TransactionClient;

// Lectura con bloqueo compartido: si justo se está cerrando la caja, espera al cierre y ve que ya no hay caja
// abierta (el pago queda pendiente); si se está abriendo, la apertura espera a que esta operación termine y
// después la toma como pendiente. Sin el bloqueo, un pago podía quedar en una caja ya cerrada sin contarse.
export async function cajaAbiertaId(tx: Tx): Promise<number | null> {
  const filas = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM cajas WHERE abiertaUnica = 1 FOR SHARE`;
  return filas.length ? Number(filas[0].id) : null;
}

// Bloqueo exclusivo: para lo que saca efectivo (retiro, gasto, devolución, cierre). Dos salidas simultáneas se
// ejecutan en fila, así no pueden sacar entre las dos más de lo que hay. Si no es lo primero de la transacción,
// esta tiene que ser READ COMMITTED: si no, las sumas saldrían de una foto anterior al bloqueo.
export async function bloquearCajaAbierta(tx: Tx): Promise<number | null> {
  const filas = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM cajas WHERE abiertaUnica = 1 FOR UPDATE`;
  return filas.length ? Number(filas[0].id) : null;
}

export async function sumasDeCaja(tx: Tx, cajaId: number) {
  const [pagos, movimientos, gastos, cobros] = await Promise.all([
    tx.pagosventa.aggregate({ _sum: { monto: true }, where: { cajaId, venta: { estado: "ACTIVA" } } }),
    tx.movimientoscaja.groupBy({ by: ["tipo"], _sum: { monto: true }, where: { cajaId } }),
    tx.gastos.aggregate({ _sum: { total: true }, where: { cajaId } }),
    // Los pagos de cuenta corriente se guardan con monto negativo (bajan la deuda): en caja suman.
    tx.movimientoscliente.aggregate({ _sum: { monto: true }, where: { cajaId, tipo: "PAGO" } }),
  ]);
  const de = (tipo: string) => movimientos.find((m) => m.tipo === tipo)?._sum.monto ?? 0;
  return {
    pagosEfectivo: pagos._sum.monto ?? 0,
    ingresos: de("INGRESO") - (cobros._sum.monto ?? 0),
    retiros: de("RETIRO") + de("RETIRO_CIERRE") + de("DEVOLUCION"),
    gastosEfectivo: gastos._sum.total ?? 0,
  };
}

// Efectivo que tendría que haber ahora en la caja.
export async function disponibleEnCaja(tx: Tx, cajaId: number): Promise<number> {
  const { fondoInicial } = await tx.cajas.findUniqueOrThrow({ where: { id: cajaId }, select: { fondoInicial: true } });
  return esperadoDeCaja({ fondoInicial, ...(await sumasDeCaja(tx, cajaId)) });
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
