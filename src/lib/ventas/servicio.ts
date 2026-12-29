// Escrituras y lecturas de ventas. Toda la lógica que toca varias tablas vive acá, dentro de transacciones.
import type { NextApiResponse } from "next";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { esConflictoDeTransaccion, responderErrorInterno } from "@/lib/errores";
import type { CrearVentaDatos, ModificarVentaDatos } from "@/types/ventasSchemas";
import type { VentaLectura } from "@/types/ventas";
import { calcularVenta, MENSAJE_DEBAJO_COSTO, validarDescuento, validarPagos } from "./calculos";
import { registrarMovimiento } from "@/lib/productos/movimientos";
import { MENSAJE_CAMBIO_SUPERA_CAJA, MENSAJE_DEVOLUCION_SIN_CAJA, MENSAJE_DEVOLUCION_SUPERA_CAJA } from "@/lib/caja/calculos";
import { bloquearCajaAbierta, cajaAbiertaId, cajaEstaCerrada, disponibleEnCaja, mediosEfectivo } from "@/lib/caja/enganches";
import { ErrorDeCliente, registrarAnulacion, registrarCompra } from "@/lib/clientes/servicio";
import { aVentaLectura, SELECT_VENTA } from "./consultas";
import { agruparPorDiaYMedio, type GrupoFacturacion } from "./facturacion";

export class ErrorDeVenta extends Error {
  constructor(public status: 400 | 404 | 409, mensaje: string) {
    super(mensaje);
    this.name = "ErrorDeVenta";
  }
}

export function responderErrorDeVenta(res: NextApiResponse, error: unknown) {
  if (error instanceof ErrorDeVenta) return res.status(error.status).json({ error: error.message });
  if (esConflictoDeTransaccion(error)) return res.status(409).json({ error: "Otra operación se hizo al mismo tiempo, volvé a intentar" });
  return responderErrorInterno(res, error);
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

async function validarMedios(tx: Tx, medioIds: number[]) {
  if (medioIds.length === 0) return;
  const existentes = await tx.mediosdepago.count({ where: { id: { in: medioIds } } });
  if (existentes !== new Set(medioIds).size) throw new ErrorDeVenta(400, "Medio de pago inexistente");
}

export async function crearVenta(datos: CrearVentaDatos, usuarioId: number): Promise<number> {
  const ids = datos.lineas.map((l) => l.productoId);
  if (new Set(ids).size !== ids.length) throw new ErrorDeVenta(400, "Hay productos repetidos en la venta");

  return prisma.$transaction(async (tx) => {
    const productos = await tx.productos.findMany({
      where: { id: { in: ids } },
      select: { id: true, nombre: true, precioventa: true, preciocompra: true, activo: true },
    });
    const porId = new Map(productos.map((p) => [p.id, p]));
    const faltante = ids.find((id) => !porId.has(id));
    if (faltante) throw new ErrorDeVenta(400, `Producto no encontrado [${faltante}]`);
    const deBaja = ids.find((id) => !porId.get(id)!.activo);
    if (deBaja) throw new ErrorDeVenta(400, `Producto dado de baja [${deBaja}]`);

    for (const l of datos.lineas) {
      const error = validarDescuento(l.descuentoCentesimos);
      if (error) throw new ErrorDeVenta(400, error);
    }

    // Precio y costo salen de la base, nunca del navegador.
    const calculo = calcularVenta(
      datos.lineas.map((l) => {
        const p = porId.get(l.productoId)!;
        return { precioLista: p.precioventa, costo: p.preciocompra, cantidad: l.cantidad, descuentoCentesimos: l.descuentoCentesimos };
      })
    );
    const debajo = calculo.lineas.findIndex((l) => l.debajoDelCosto);
    if (debajo >= 0) throw new ErrorDeVenta(400, `${MENSAJE_DEBAJO_COSTO} [${datos.lineas[debajo].productoId}]`);

    const errorPagos = validarPagos(calculo.total, datos.pagos);
    if (errorPagos) throw new ErrorDeVenta(400, errorPagos);
    await validarMedios(tx, datos.pagos.map((p) => p.medioId));
    // Cuenta corriente: un solo renglón por venta y con cliente elegido.
    const cuentas = await tx.mediosdepago.findMany({ where: { id: { in: datos.pagos.map((p) => p.medioId) }, esCuentaCorriente: true }, select: { id: true } });
    const pagosACuenta = datos.pagos.filter((p) => cuentas.some((c) => c.id === p.medioId));
    if (pagosACuenta.length > 1) throw new ErrorDeVenta(400, "Solo puede haber un pago a cuenta corriente por venta");
    if (pagosACuenta.length === 1 && !datos.clienteId) throw new ErrorDeVenta(400, "Elegí el cliente para la cuenta corriente");

    // Descuento atómico: si dos ventas compiten por la última unidad, la segunda no encuentra stock suficiente.
    const stockFinal = new Map<string, number>();
    for (const l of datos.lineas) {
      const actualizado = await tx.productos.updateMany({
        where: { id: l.productoId, stock: { gte: l.cantidad } },
        data: { stock: { decrement: l.cantidad }, fechamodificacion: new Date() },
      });
      if (actualizado.count === 0) throw new ErrorDeVenta(400, `Stock insuficiente para ${porId.get(l.productoId)!.nombre}`);
      // La fila quedó bloqueada por el update: este stock es el resultado de esta venta.
      const { stock } = await tx.productos.findUniqueOrThrow({ where: { id: l.productoId }, select: { stock: true } });
      stockFinal.set(l.productoId, stock);
    }

    // Pagos en efectivo: a la caja abierta; si no hay, quedan pendientes de conciliación (cajaId NULL).
    const efectivo = await mediosEfectivo(tx, datos.pagos.map((p) => p.medioId));
    const cajaId = efectivo.size > 0 ? await cajaAbiertaId(tx) : null;
    const venta = await tx.ventas.create({
      data: {
        fecha: new Date(),
        total: calculo.total,
        usuarioId,
        clienteId: pagosACuenta.length === 1 ? datos.clienteId : null,
        solicitaFactura: datos.factura !== undefined,
        facturaEmail: datos.factura?.email ?? null,
        facturaCuitRazon: datos.factura?.cuitRazon || null,
        detalles: {
          create: datos.lineas.map((l, i) => {
            const p = porId.get(l.productoId)!;
            return {
              productocodigo: l.productoId,
              cantidad: l.cantidad,
              preciounitario: p.precioventa,
              costounitario: p.preciocompra,
              descuentoCentesimos: l.descuentoCentesimos,
              subtotal: calculo.lineas[i].subtotal,
            };
          }),
        },
        pagos: { create: datos.pagos.map((p) => ({ medioId: p.medioId, monto: p.monto, cajaId: efectivo.has(p.medioId) ? cajaId : null })) },
      },
      select: { id: true },
    });
    for (const l of datos.lineas) {
      await registrarMovimiento(tx, {
        productoId: l.productoId,
        tipo: "VENTA",
        cantidad: -l.cantidad,
        stockNuevo: stockFinal.get(l.productoId)!,
        usuarioId,
        ventaId: venta.id,
      });
    }
    if (pagosACuenta.length === 1) {
      try {
        await registrarCompra(tx, { clienteId: datos.clienteId!, ventaId: venta.id, monto: pagosACuenta[0].monto, usuarioId });
      } catch (error) {
        if (error instanceof ErrorDeCliente) throw new ErrorDeVenta(error.status, error.message);
        throw error;
      }
    }
    return venta.id;
  });
}

export async function obtenerVenta(id: number): Promise<VentaLectura | null> {
  const venta = await prisma.ventas.findUnique({ where: { id }, select: SELECT_VENTA });
  return venta ? aVentaLectura(venta) : null;
}

export async function listarVentas(): Promise<VentaLectura[]> {
  const ventas = await prisma.ventas.findMany({ select: SELECT_VENTA, orderBy: { fecha: "desc" } });
  return ventas.map(aVentaLectura);
}

// Estas operaciones bloquean la caja a mitad de camino: ver bloquearCajaAbierta.
const LEER_CONFIRMADO = { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted };

export const MENSAJE_PAGOS_FACTURADOS = "Hay pagos ya facturados: desmarcalos en Facturación antes de cambiarlos.";

export async function anularVenta(id: number, motivo: string, usuarioId: number) {
  return prisma.$transaction(async (tx) => {
    // updateMany con estado ACTIVA: dos anulaciones simultáneas no devuelven el stock dos veces.
    const anulada = await tx.ventas.updateMany({
      where: { id, estado: "ACTIVA" },
      data: { estado: "ANULADA", anuladaEn: new Date(), anuladaPorId: usuarioId, motivoAnulacion: motivo },
    });
    if (anulada.count === 0) {
      const existe = await tx.ventas.findUnique({ where: { id }, select: { id: true } });
      throw existe ? new ErrorDeVenta(409, "La venta ya está anulada") : new ErrorDeVenta(404, "Venta no encontrada");
    }
    const detalles = await tx.detalledeventas.findMany({ where: { ventacodigo: id } });
    for (const d of detalles) {
      const producto = await tx.productos.update({
        where: { id: d.productocodigo },
        data: { stock: { increment: d.cantidad }, fechamodificacion: new Date() },
      });
      await registrarMovimiento(tx, {
        productoId: d.productocodigo,
        tipo: "ANULACION",
        cantidad: d.cantidad,
        stockNuevo: producto.stock,
        usuarioId,
        ventaId: id,
      });
    }
    // El efectivo se devuelve desde la caja abierta. Si la venta es de esa misma caja, al anularla ya dejó de sumar;
    // si es de una caja cerrada, sale como devolución. En ningún caso la caja puede quedar en negativo.
    const pagosEnCaja = await tx.pagosventa.findMany({ where: { ventaId: id, cajaId: { not: null } } });
    if (pagosEnCaja.length > 0) {
      const abierta = await bloquearCajaAbierta(tx);
      if (abierta === null) throw new ErrorDeVenta(409, MENSAJE_DEVOLUCION_SIN_CAJA);
      for (const p of pagosEnCaja.filter((p) => p.cajaId !== abierta)) {
        await tx.movimientoscaja.create({
          data: { cajaId: abierta, tipo: "DEVOLUCION", monto: p.monto, motivo: `Anulación de venta N° ${id}`, usuarioId, fecha: new Date(), ventaId: id },
        });
      }
      if ((await disponibleEnCaja(tx, abierta)) < 0) throw new ErrorDeVenta(409, MENSAJE_DEVOLUCION_SUPERA_CAJA);
    }
    await registrarAnulacion(tx, { ventaId: id, usuarioId });
    const requiereNotaCredito = (await tx.pagosventa.count({ where: { ventaId: id, facturado: true } })) > 0;
    if (requiereNotaCredito) await tx.ventas.update({ where: { id }, data: { requiereNotaCredito: true } });
    return { requiereNotaCredito };
  }, LEER_CONFIRMADO);
}

export async function modificarVenta(id: number, datos: ModificarVentaDatos, usuarioId: number) {
  await prisma.$transaction(async (tx) => {
    const venta = await tx.ventas.findUnique({ where: { id }, include: { pagos: true } });
    if (!venta) throw new ErrorDeVenta(404, "Venta no encontrada");
    if (venta.estado === "ANULADA") throw new ErrorDeVenta(409, "No se puede modificar una venta anulada");
    if (venta.pagos.some((p) => p.facturado)) throw new ErrorDeVenta(409, MENSAJE_PAGOS_FACTURADOS);

    if (datos.pagos) {
      const cuentaIds = new Set(
        (await tx.mediosdepago.findMany({ where: { esCuentaCorriente: true }, select: { id: true } })).map((m) => m.id)
      );
      const renglonCuenta = (pagos: { medioId: number; monto: number }[]) =>
        JSON.stringify(pagos.filter((p) => cuentaIds.has(p.medioId)).map((p) => [p.medioId, p.monto]));
      if (renglonCuenta(venta.pagos) !== renglonCuenta(datos.pagos)) {
        throw new ErrorDeVenta(409, "Los pagos a cuenta corriente no se pueden modificar: anulá la venta y cargala de nuevo.");
      }
      const efectivoNuevo = await mediosEfectivo(tx, datos.pagos.map((p) => p.medioId));
      const tocaCaja = efectivoNuevo.size > 0 || venta.pagos.some((p) => p.cajaId !== null);
      const cajaNueva = tocaCaja ? await bloquearCajaAbierta(tx) : null;
      for (const p of venta.pagos) {
        if (await cajaEstaCerrada(tx, p.cajaId)) {
          throw new ErrorDeVenta(409, "El efectivo de esta venta ya está en una caja cerrada: no se pueden cambiar los pagos.");
        }
      }
      const error = validarPagos(venta.total, datos.pagos);
      if (error) throw new ErrorDeVenta(400, error);
      await validarMedios(tx, datos.pagos.map((p) => p.medioId));
      // Solo se borran renglones sin facturar; si alguien facturó en el medio, la cuenta no coincide y se aborta.
      const borrados = await tx.pagosventa.deleteMany({ where: { ventaId: id, facturado: false } });
      if (borrados.count !== venta.pagos.length) throw new ErrorDeVenta(409, MENSAJE_PAGOS_FACTURADOS);
      await tx.pagosventa.createMany({
        data: datos.pagos.map((p) => ({ ventaId: id, medioId: p.medioId, monto: p.monto, cajaId: efectivoNuevo.has(p.medioId) ? cajaNueva : null })),
      });
      const sumar = (pagos: { monto: number }[]) => pagos.reduce((s, p) => s + p.monto, 0);
      const bajaElEfectivo = sumar(datos.pagos.filter((p) => efectivoNuevo.has(p.medioId))) < sumar(venta.pagos.filter((p) => p.cajaId !== null));
      if (cajaNueva !== null && bajaElEfectivo && (await disponibleEnCaja(tx, cajaNueva)) < 0) {
        throw new ErrorDeVenta(409, MENSAJE_CAMBIO_SUPERA_CAJA);
      }
    }

    await tx.ventas.update({
      where: { id },
      data: {
        modificadaEn: new Date(),
        modificadaPorId: usuarioId,
        ...(datos.factura === undefined
          ? {}
          : datos.factura === null
            ? { solicitaFactura: false, facturaEmail: null, facturaCuitRazon: null }
            : { solicitaFactura: true, facturaEmail: datos.factura.email, facturaCuitRazon: datos.factura.cuitRazon || null }),
      },
    });
  }, LEER_CONFIRMADO);
}

export interface DatosFacturacion {
  grupos: GrupoFacturacion[];
  solicitadas: VentaLectura[];
  facturados: GrupoFacturacion[];
}

const INCLUIR_PARA_AGRUPAR = { medio: { select: { nombre: true } }, venta: { select: { fecha: true } } } as const;

function paraAgrupar(p: { id: number; ventaId: number; medioId: number; monto: number; medio: { nombre: string }; venta: { fecha: Date } }) {
  return { pagoId: p.id, ventaId: p.ventaId, fecha: p.venta.fecha, medioId: p.medioId, medioNombre: p.medio.nombre, monto: p.monto };
}

export async function listarFacturacion(ahora = new Date()): Promise<DatosFacturacion> {
  const pendientes = await prisma.pagosventa.findMany({
    where: { facturado: false, venta: { estado: "ACTIVA", solicitaFactura: false } },
    include: INCLUIR_PARA_AGRUPAR,
  });
  const solicitadas = await prisma.ventas.findMany({
    where: { estado: "ACTIVA", solicitaFactura: true, pagos: { some: { facturado: false } } },
    select: SELECT_VENTA,
    orderBy: { fecha: "asc" },
  });
  const desde = new Date(ahora.getTime() - 30 * 24 * 60 * 60 * 1000);
  const facturados = await prisma.pagosventa.findMany({
    where: { facturado: true, facturadoEn: { gte: desde } },
    include: INCLUIR_PARA_AGRUPAR,
  });
  return {
    grupos: agruparPorDiaYMedio(pendientes.map(paraAgrupar)),
    solicitadas: solicitadas.map(aVentaLectura),
    facturados: agruparPorDiaYMedio(facturados.map(paraAgrupar)),
  };
}

// Todo o nada: si algún renglón ya no existe (se modificó la venta) o se anuló, no se marca ninguno
// y se avisa, para que la pantalla no muestre como facturado algo que no lo está.
export async function marcarFacturado(pagoIds: number[], facturado: boolean, usuarioId: number): Promise<number> {
  return prisma.$transaction(async (tx) => {
    const resultado = await tx.pagosventa.updateMany({
      where: { id: { in: pagoIds }, ...(facturado ? { venta: { estado: "ACTIVA" } } : {}) },
      data: facturado
        ? { facturado: true, facturadoEn: new Date(), facturadoPorId: usuarioId }
        : { facturado: false, facturadoEn: null, facturadoPorId: null },
    });
    if (resultado.count !== new Set(pagoIds).size) {
      throw new ErrorDeVenta(409, "Algunas ventas cambiaron mientras tanto. Recargá la página y volvé a intentar.");
    }
    return resultado.count;
  });
}
