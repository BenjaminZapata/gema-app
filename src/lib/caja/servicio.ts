// Sesiones de caja: apertura, movimientos, cierre a ciegas e historial.
import type { NextApiResponse } from "next";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { esConflictoDeTransaccion, responderErrorInterno } from "@/lib/errores";
import { diaArgentina } from "@/lib/ventas/facturacion";
import type { CajaResumen, DetalleCaja, EstadoCaja, ResultadoCierre, Configuracion } from "@/types/caja";
import { desglosePorDia, esperadoDeCaja, validarCierre, validarHora } from "./calculos";

export class ErrorDeCaja extends Error {
  constructor(public status: 400 | 404 | 409, mensaje: string) {
    super(mensaje);
    this.name = "ErrorDeCaja";
  }
}

export function responderErrorDeCaja(res: NextApiResponse, error: unknown) {
  if (error instanceof ErrorDeCaja) return res.status(error.status).json({ error: error.message });
  if (esConflictoDeTransaccion(error)) return res.status(409).json({ error: "Otra operación se hizo al mismo tiempo, volvé a intentar" });
  return responderErrorInterno(res, error);
}

type Tx = Prisma.TransactionClient;

const PAGOS_PENDIENTES = { cajaId: null, medio: { esEfectivo: true }, venta: { estado: "ACTIVA" as const } };
const GASTOS_PENDIENTES = { cajaId: null, afectaCaja: true, medio: { esEfectivo: true } };
// Cobros de cuenta corriente en efectivo sin caja: los absorbe la próxima apertura.
const COBROS_PENDIENTES = { tipo: "PAGO" as const, cajaId: null, medio: { esEfectivo: true } };
const HORA_CIERRE_POR_DEFECTO = "20:30";
const HORA_APERTURA_POR_DEFECTO = "07:00";
const UMBRAL_BAJAS_POR_DEFECTO = 3;

async function sumasDeCaja(tx: Tx, cajaId: number) {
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

async function pendientes(tx: Tx) {
  const [pagos, gastos, devoluciones, cobros] = await Promise.all([
    tx.pagosventa.aggregate({ _sum: { monto: true }, _count: true, where: PAGOS_PENDIENTES }),
    tx.gastos.aggregate({ _sum: { total: true }, where: GASTOS_PENDIENTES }),
    tx.movimientoscaja.aggregate({ _sum: { monto: true }, where: { cajaId: null } }),
    tx.movimientoscliente.aggregate({ _sum: { monto: true }, _count: true, where: COBROS_PENDIENTES }),
  ]);
  return {
    cantidad: pagos._count + cobros._count,
    monto: (pagos._sum.monto ?? 0) - (gastos._sum.total ?? 0) - (devoluciones._sum.monto ?? 0) - (cobros._sum.monto ?? 0),
  };
}

export async function leerHoraCierre(tx: Tx | typeof prisma = prisma): Promise<string> {
  const fila = await tx.configuracion.findUnique({ where: { clave: "horaCierre" } });
  return fila?.valor ?? HORA_CIERRE_POR_DEFECTO;
}

export async function leerConfiguracion(tx: Tx | typeof prisma = prisma): Promise<Configuracion> {
  const filas = await tx.configuracion.findMany({ where: { clave: { in: ["horaCierre", "horaApertura", "umbralBajasMes"] } } });
  const valor = (clave: string) => filas.find((f) => f.clave === clave)?.valor;
  const umbral = Number(valor("umbralBajasMes"));
  return {
    horaCierre: valor("horaCierre") ?? HORA_CIERRE_POR_DEFECTO,
    horaApertura: valor("horaApertura") ?? HORA_APERTURA_POR_DEFECTO,
    umbralBajasMes: Number.isInteger(umbral) && umbral > 0 ? umbral : UMBRAL_BAJAS_POR_DEFECTO,
  };
}

// Guarda solo los campos recibidos; valida el resultado completo (la apertura se compara con el cierre vigente).
export async function guardarConfiguracion(cambios: Partial<Configuracion>): Promise<Configuracion> {
  const definidos = Object.entries(cambios).filter(([, v]) => v !== undefined);
  const nueva: Configuracion = { ...(await leerConfiguracion()), ...Object.fromEntries(definidos) };
  if (!validarHora(nueva.horaCierre) || !validarHora(nueva.horaApertura)) throw new ErrorDeCaja(400, "Hora inválida (HH:MM)");
  if (nueva.horaApertura >= nueva.horaCierre) throw new ErrorDeCaja(400, "La apertura tiene que ser anterior al cierre");
  if (!Number.isInteger(nueva.umbralBajasMes) || nueva.umbralBajasMes < 1 || nueva.umbralBajasMes > 999) {
    throw new ErrorDeCaja(400, "El umbral tiene que ser un entero entre 1 y 999");
  }
  await prisma.$transaction(
    definidos.map(([clave, v]) => prisma.configuracion.upsert({ where: { clave }, update: { valor: String(v) }, create: { clave, valor: String(v) } }))
  );
  return nueva;
}

// Gastos de hoy (hora Argentina) que afectan caja, por medio. La fecha de un gasto es un día (medianoche UTC).
async function gastosHoyPorMedio(tx: Tx) {
  const hoy = diaArgentina(new Date());
  const desde = new Date(`${hoy}T00:00:00.000Z`);
  const hasta = new Date(desde.getTime() + 24 * 60 * 60 * 1000);
  const filas = await tx.gastos.groupBy({
    by: ["medioId"],
    _sum: { total: true },
    where: { afectaCaja: true, medioId: { not: null }, fecha: { gte: desde, lt: hasta } },
  });
  return filas.map((f) => ({ medioId: f.medioId as number, total: f._sum.total ?? 0 }));
}

// Cobros de cuenta corriente de hoy (hora Argentina), por medio: suman al desglose del día.
async function cobrosHoyPorMedio(tx: Tx) {
  const hoy = diaArgentina(new Date());
  const filas = await tx.movimientoscliente.groupBy({
    by: ["medioId"],
    _sum: { monto: true },
    where: { tipo: "PAGO", medioId: { not: null }, fecha: { gte: new Date(`${hoy}T00:00:00.000-03:00`) } },
  });
  return filas.map((f) => ({ medioId: f.medioId as number, total: -(f._sum.monto ?? 0) }));
}

export async function estadoActual(): Promise<EstadoCaja> {
  return prisma.$transaction(async (tx) => {
    const caja = await tx.cajas.findUnique({ where: { abiertaUnica: 1 }, include: { abiertaPor: { select: { nombre: true } } } });
    const ultimaCerrada = await tx.cajas.findFirst({ where: { cerradaEn: { not: null } }, orderBy: { cerradaEn: "desc" } });
    return {
      caja: caja
        ? { id: caja.id, abiertaEn: caja.abiertaEn.toISOString(), abiertaPor: caja.abiertaPor?.nombre ?? "Sistema", fondoInicial: caja.fondoInicial }
        : null,
      pendientes: await pendientes(tx),
      esperado: caja ? esperadoDeCaja({ fondoInicial: caja.fondoInicial, ...(await sumasDeCaja(tx, caja.id)) }) : null,
      horaCierre: await leerHoraCierre(tx),
      fondoPropuesto: ultimaCerrada?.quedaParaManana ?? 0,
      gastosHoyPorMedio: await gastosHoyPorMedio(tx),
      cobrosHoyPorMedio: await cobrosHoyPorMedio(tx),
    };
  });
}

export async function abrirCaja(fondoInicial: number, usuarioId: number) {
  try {
    return await prisma.$transaction(async (tx) => {
      const anterior = await tx.cajas.findFirst({ where: { cerradaEn: { not: null } }, orderBy: { cerradaEn: "desc" } });
      const asignados = await pendientes(tx);
      const caja = await tx.cajas.create({
        data: {
          abiertaEn: new Date(),
          abiertaPorId: usuarioId,
          fondoInicial,
          ajusteApertura: anterior ? fondoInicial - (anterior.quedaParaManana ?? 0) : 0,
          abiertaUnica: 1,
        },
      });
      // Todo lo que quedó fuera de caja (antes de abrir o después del último cierre) pasa a esta.
      await tx.pagosventa.updateMany({ where: PAGOS_PENDIENTES, data: { cajaId: caja.id } });
      await tx.gastos.updateMany({ where: GASTOS_PENDIENTES, data: { cajaId: caja.id } });
      await tx.movimientoscaja.updateMany({ where: { cajaId: null }, data: { cajaId: caja.id } });
      await tx.movimientoscliente.updateMany({ where: COBROS_PENDIENTES, data: { cajaId: caja.id } });
      return { caja, pendientesAsignados: asignados };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ErrorDeCaja(409, "Ya hay una caja abierta");
    }
    throw error;
  }
}

export async function registrarMovimientoCaja(m: { tipo: "INGRESO" | "RETIRO"; monto: number; motivo: string }, usuarioId: number) {
  return prisma.$transaction(async (tx) => {
    const caja = await tx.cajas.findUnique({ where: { abiertaUnica: 1 }, select: { id: true } });
    if (!caja) throw new ErrorDeCaja(409, "No hay una caja abierta");
    return tx.movimientoscaja.create({ data: { cajaId: caja.id, tipo: m.tipo, monto: m.monto, motivo: m.motivo, usuarioId, fecha: new Date() } });
  });
}

async function pagosEfectivoDe(tx: Tx, cajaId: number) {
  return tx.pagosventa.findMany({ where: { cajaId }, include: { venta: { select: { id: true, fecha: true, estado: true } } }, orderBy: { id: "asc" } });
}

export async function cerrarCaja(d: { contado: number; motivo?: string; quedaParaManana: number }, usuarioId: number): Promise<ResultadoCierre> {
  return prisma.$transaction(async (tx) => {
    // Bloquea la caja abierta: dos cierres simultáneos no pueden pasar los dos.
    const filas = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM cajas WHERE abiertaUnica = 1 FOR UPDATE`;
    if (filas.length === 0) throw new ErrorDeCaja(409, "No hay una caja abierta");
    const caja = await tx.cajas.findUniqueOrThrow({ where: { id: Number(filas[0].id) } });
    const esperado = esperadoDeCaja({ fondoInicial: caja.fondoInicial, ...(await sumasDeCaja(tx, caja.id)) });
    const v = validarCierre({ esperado, contado: d.contado, motivo: d.motivo, quedaParaManana: d.quedaParaManana });
    if ("error" in v) throw new ErrorDeCaja(400, v.error);
    if (v.retiro > 0) {
      await tx.movimientoscaja.create({
        data: { cajaId: caja.id, tipo: "RETIRO_CIERRE", monto: v.retiro, motivo: "Retiro al cerrar la caja", usuarioId, fecha: new Date() },
      });
    }
    await tx.cajas.update({
      where: { id: caja.id },
      data: {
        cerradaEn: new Date(),
        cerradaPorId: usuarioId,
        esperado,
        contado: d.contado,
        diferencia: v.diferencia,
        motivoDiferencia: d.motivo?.trim() || null,
        quedaParaManana: d.quedaParaManana,
        abiertaUnica: null,
      },
    });
    const pagos = await pagosEfectivoDe(tx, caja.id);
    return {
      esperado,
      contado: d.contado,
      diferencia: v.diferencia,
      retiro: v.retiro,
      desglosePorDia: desglosePorDia(pagos.filter((p) => p.venta.estado === "ACTIVA").map((p) => ({ fecha: p.venta.fecha, monto: p.monto }))),
    };
  });
}

type CajaConUsuarios = Prisma.cajasGetPayload<{ include: { abiertaPor: { select: { nombre: true } }; cerradaPor: { select: { nombre: true } } } }>;

function aResumen(c: CajaConUsuarios, esperadoActual: number | null): CajaResumen {
  return {
    id: c.id,
    abiertaEn: c.abiertaEn.toISOString(),
    abiertaPor: c.abiertaPor?.nombre ?? null,
    fondoInicial: c.fondoInicial,
    ajusteApertura: c.ajusteApertura,
    cerradaEn: c.cerradaEn ? c.cerradaEn.toISOString() : null,
    cerradaPor: c.cerradaPor?.nombre ?? null,
    esperado: c.cerradaEn ? c.esperado : esperadoActual,
    contado: c.contado,
    diferencia: c.diferencia,
    motivoDiferencia: c.motivoDiferencia,
    quedaParaManana: c.quedaParaManana,
  };
}

const CON_USUARIOS = { abiertaPor: { select: { nombre: true } }, cerradaPor: { select: { nombre: true } } } as const;

export async function listarCajas(): Promise<CajaResumen[]> {
  return prisma.$transaction(async (tx) => {
    const cajas = await tx.cajas.findMany({ include: CON_USUARIOS, orderBy: { abiertaEn: "desc" } });
    const lista: CajaResumen[] = [];
    for (const c of cajas) {
      const esperado = c.cerradaEn ? null : esperadoDeCaja({ fondoInicial: c.fondoInicial, ...(await sumasDeCaja(tx, c.id)) });
      lista.push(aResumen(c, esperado));
    }
    return lista;
  });
}

export async function detalleCaja(id: number): Promise<DetalleCaja> {
  return prisma.$transaction(async (tx) => {
    const caja = await tx.cajas.findUnique({ where: { id }, include: CON_USUARIOS });
    if (!caja) throw new ErrorDeCaja(404, "Caja no encontrada");
    const [movimientos, pagos, gastos, cobros] = await Promise.all([
      tx.movimientoscaja.findMany({ where: { cajaId: id }, include: { usuario: { select: { nombre: true } } }, orderBy: { fecha: "asc" } }),
      pagosEfectivoDe(tx, id),
      tx.gastos.findMany({ where: { cajaId: id }, select: { id: true, nombre: true, total: true, fecha: true }, orderBy: { fecha: "asc" } }),
      tx.movimientoscliente.findMany({ where: { cajaId: id, tipo: "PAGO" }, include: { cliente: { select: { nombre: true } } }, orderBy: { fecha: "asc" } }),
    ]);
    const esperado = caja.cerradaEn ? null : esperadoDeCaja({ fondoInicial: caja.fondoInicial, ...(await sumasDeCaja(tx, id)) });
    return {
      ...aResumen(caja, esperado),
      movimientos: movimientos.map((m) => ({ id: m.id, tipo: m.tipo, monto: m.monto, motivo: m.motivo, usuario: m.usuario.nombre, fecha: m.fecha.toISOString(), ventaId: m.ventaId })),
      ventas: pagos.map((p) => ({ ventaId: p.venta.id, fecha: p.venta.fecha.toISOString(), monto: p.monto, anulada: p.venta.estado === "ANULADA" })),
      gastos: gastos.map((g) => ({ ...g, fecha: g.fecha.toISOString() })),
      cobros: cobros.map((c) => ({ id: c.id, cliente: c.cliente.nombre, monto: -c.monto, fecha: c.fecha.toISOString() })),
      desglosePorDia: desglosePorDia(pagos.filter((p) => p.venta.estado === "ACTIVA").map((p) => ({ fecha: p.venta.fecha, monto: p.monto }))),
    };
  });
}
