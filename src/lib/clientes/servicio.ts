// Clientes y cuenta corriente: cada cambio de saldo bloquea la fila del cliente y deja un movimiento con el saldo resultante.
import type { NextApiResponse } from "next";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { esConflictoDeTransaccion, responderErrorInterno } from "@/lib/errores";
import ExcelJS from "exceljs";
import { cajaAbiertaId } from "@/lib/caja/enganches";
import type { ClienteDatos } from "@/types/clientesSchemas";
import type { ClienteLectura, FichaCliente } from "@/types/clientes";
import { disponible, esMoroso, nuevaDeudaDesde, validarAjuste, validarCobro, validarVentaACuenta } from "./reglas";

export class ErrorDeCliente extends Error {
  constructor(public status: 400 | 404 | 409, mensaje: string) {
    super(mensaje);
    this.name = "ErrorDeCliente";
  }
}

export function responderErrorDeCliente(res: NextApiResponse, error: unknown) {
  if (error instanceof ErrorDeCliente) return res.status(error.status).json({ error: error.message });
  if (esConflictoDeTransaccion(error)) return res.status(409).json({ error: "Otra operación se hizo al mismo tiempo, volvé a intentar" });
  return responderErrorInterno(res, error);
}

type Tx = Prisma.TransactionClient;
type ClienteFila = Prisma.clientesGetPayload<object>;

export function aLectura(c: ClienteFila, ahora = new Date()): ClienteLectura {
  return {
    id: c.id,
    nombre: c.nombre,
    telefono: c.telefono,
    email: c.email,
    limiteCredito: c.limiteCredito,
    saldo: c.saldo,
    estado: c.estado,
    deudaDesde: c.deudaDesde?.toISOString() ?? null,
    ultimoPagoEn: c.ultimoPagoEn?.toISOString() ?? null,
    ultimoMovimientoEn: c.ultimoMovimientoEn?.toISOString() ?? null,
    moroso: esMoroso(c, ahora),
    disponible: disponible(c),
  };
}

export async function listarClientes(q?: string): Promise<ClienteLectura[]> {
  const filtro = q?.trim();
  const clientes = await prisma.clientes.findMany({
    where: filtro ? { OR: [{ nombre: { contains: filtro } }, { telefono: { contains: filtro } }] } : {},
    orderBy: { nombre: "asc" },
    take: 300,
  });
  const ahora = new Date();
  return clientes.map((c) => aLectura(c, ahora));
}

export async function crearCliente(d: ClienteDatos, usuarioId: number): Promise<ClienteLectura> {
  const c = await prisma.clientes.create({ data: { ...d, creadoEn: new Date(), creadoPorId: usuarioId } });
  return aLectura(c);
}

export async function editarCliente(id: number, d: ClienteDatos): Promise<ClienteLectura> {
  const existe = await prisma.clientes.findUnique({ where: { id }, select: { id: true } });
  if (!existe) throw new ErrorDeCliente(404, "Cliente no encontrado");
  return aLectura(await prisma.clientes.update({ where: { id }, data: d }));
}

export async function cambiarEstado(id: number, estado: "ACTIVO" | "SUSPENDIDO"): Promise<ClienteLectura> {
  const existe = await prisma.clientes.findUnique({ where: { id }, select: { id: true } });
  if (!existe) throw new ErrorDeCliente(404, "Cliente no encontrado");
  return aLectura(await prisma.clientes.update({ where: { id }, data: { estado } }));
}

// La fila se lee con la misma consulta que la bloquea: una lectura común dentro de la transacción usaría la foto
// tomada al principio (por ejemplo, en crearVenta) y no vería la venta a cuenta que otra transacción acaba de confirmar.
async function bloquear(tx: Tx, id: number): Promise<ClienteFila> {
  const filas = await tx.$queryRaw<ClienteFila[]>`SELECT * FROM clientes WHERE id = ${id} FOR UPDATE`;
  if (filas.length === 0) throw new ErrorDeCliente(404, "Cliente no encontrado");
  const f = filas[0];
  return { ...f, id: Number(f.id), saldo: Number(f.saldo), limiteCredito: Number(f.limiteCredito), creadoPorId: f.creadoPorId === null ? null : Number(f.creadoPorId) };
}

async function aplicarMovimiento(
  tx: Tx,
  c: ClienteFila,
  m: { tipo: "COMPRA" | "PAGO" | "AJUSTE" | "ANULACION"; efecto: number; usuarioId: number; ventaId?: number; medioId?: number; cajaId?: number | null; observacion?: string }
) {
  const ahora = new Date();
  const saldoNuevo = c.saldo + m.efecto;
  await tx.clientes.update({
    where: { id: c.id },
    data: {
      saldo: saldoNuevo,
      deudaDesde: nuevaDeudaDesde(c.saldo, saldoNuevo, c.deudaDesde, ahora),
      ultimoMovimientoEn: ahora,
      ...(m.tipo === "PAGO" ? { ultimoPagoEn: ahora } : {}),
    },
  });
  await tx.movimientoscliente.create({
    data: {
      clienteId: c.id,
      tipo: m.tipo,
      monto: m.efecto,
      saldoNuevo,
      ventaId: m.ventaId ?? null,
      medioId: m.medioId ?? null,
      cajaId: m.cajaId ?? null,
      observacion: m.observacion ?? null,
      usuarioId: m.usuarioId,
      fecha: ahora,
    },
  });
}

// La usa crearVenta dentro de su transacción.
export async function registrarCompra(tx: Tx, d: { clienteId: number; ventaId: number; monto: number; usuarioId: number }) {
  const c = await bloquear(tx, d.clienteId);
  const rechazo = validarVentaACuenta(c, d.monto, new Date());
  if (rechazo) throw new ErrorDeCliente(400, rechazo);
  await aplicarMovimiento(tx, c, { tipo: "COMPRA", efecto: d.monto, usuarioId: d.usuarioId, ventaId: d.ventaId });
}

// La usa anularVenta: devuelve a la cuenta lo que se había fiado con esa venta.
export async function registrarAnulacion(tx: Tx, d: { ventaId: number; usuarioId: number }) {
  const compra = await tx.movimientoscliente.findFirst({ where: { ventaId: d.ventaId, tipo: "COMPRA" } });
  if (!compra) return;
  const c = await bloquear(tx, compra.clienteId);
  await aplicarMovimiento(tx, c, { tipo: "ANULACION", efecto: -compra.monto, usuarioId: d.usuarioId, ventaId: d.ventaId });
}

export async function cobrar(id: number, d: { monto: number; medioId: number }, usuarioId: number) {
  return prisma.$transaction(async (tx) => {
    const c = await bloquear(tx, id);
    const error = validarCobro(c.saldo, d.monto);
    if (error) throw new ErrorDeCliente(400, error);
    const medio = await tx.mediosdepago.findUnique({ where: { id: d.medioId } });
    if (!medio) throw new ErrorDeCliente(400, "Medio de pago inexistente");
    if (medio.esCuentaCorriente) throw new ErrorDeCliente(400, "La deuda no se puede pagar con cuenta corriente");
    // En efectivo entra a la caja abierta; si no hay, queda pendiente y la absorbe la próxima apertura.
    const cajaId = medio.esEfectivo ? await cajaAbiertaId(tx) : null;
    await aplicarMovimiento(tx, c, { tipo: "PAGO", efecto: -d.monto, usuarioId, medioId: medio.id, cajaId });
    return aLectura(await tx.clientes.findUniqueOrThrow({ where: { id } }));
  });
}

export async function ajustar(id: number, d: { monto: number; observacion: string }, usuarioId: number) {
  return prisma.$transaction(async (tx) => {
    const c = await bloquear(tx, id);
    const error = validarAjuste(c.saldo, d.monto, d.observacion);
    if (error) throw new ErrorDeCliente(400, error);
    await aplicarMovimiento(tx, c, { tipo: "AJUSTE", efecto: d.monto, usuarioId, observacion: d.observacion.trim() });
    return aLectura(await tx.clientes.findUniqueOrThrow({ where: { id } }));
  });
}

export async function fichaCliente(id: number, desde?: Date, hasta?: Date): Promise<FichaCliente> {
  const c = await prisma.clientes.findUnique({ where: { id } });
  if (!c) throw new ErrorDeCliente(404, "Cliente no encontrado");
  const movimientos = await prisma.movimientoscliente.findMany({
    where: { clienteId: id, ...(desde || hasta ? { fecha: { ...(desde ? { gte: desde } : {}), ...(hasta ? { lte: hasta } : {}) } } : {}) },
    include: {
      medio: { select: { nombre: true } },
      usuario: { select: { nombre: true } },
      venta: { select: { detalles: { select: { cantidad: true, producto: { select: { nombre: true } } } } } },
    },
    orderBy: [{ fecha: "asc" }, { id: "asc" }],
  });
  return {
    cliente: aLectura(c),
    movimientos: movimientos.map((m) => ({
      id: m.id,
      fecha: m.fecha.toISOString(),
      tipo: m.tipo,
      monto: m.monto,
      saldoNuevo: m.saldoNuevo,
      ventaId: m.ventaId,
      medio: m.medio?.nombre ?? null,
      observacion: m.observacion,
      usuario: m.usuario.nombre,
      productos: m.venta ? m.venta.detalles.map((d) => `${d.cantidad} × ${d.producto.nombre}`).join(", ") : null,
    })),
  };
}

const TIPO_TEXTO = { COMPRA: "Compra", PAGO: "Pago", AJUSTE: "Ajuste", ANULACION: "Anulación" } as const;

export async function historialXlsx(id: number, desde?: Date, hasta?: Date): Promise<Buffer> {
  const ficha = await fichaCliente(id, desde, hasta);
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet("Historial");
  hoja.columns = [
    { header: "Fecha", key: "fecha", width: 20 },
    { header: "Tipo", key: "tipo", width: 12 },
    { header: "Detalle", key: "detalle", width: 60 },
    { header: "Monto", key: "monto", width: 14, style: { numFmt: '"$" #,##0;[Red]-"$" #,##0' } },
    { header: "Saldo", key: "saldo", width: 14, style: { numFmt: '"$" #,##0;[Red]-"$" #,##0' } },
  ];
  hoja.getRow(1).font = { bold: true };
  for (const m of ficha.movimientos) {
    const detalle =
      m.tipo === "COMPRA" || m.tipo === "ANULACION"
        ? `Venta N° ${m.ventaId}${m.productos ? `: ${m.productos}` : ""}`
        : m.tipo === "PAGO"
          ? `Pago con ${m.medio ?? "—"}`
          : (m.observacion ?? "");
    hoja.addRow({
      fecha: new Date(m.fecha).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23" }),
      tipo: TIPO_TEXTO[m.tipo],
      detalle,
      monto: m.monto,
      saldo: m.saldoNuevo,
    });
  }
  return Buffer.from(await libro.xlsx.writeBuffer());
}
