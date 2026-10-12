// Escrituras de productos y stock, cada una con su registro (movimiento o actividad) en la misma transacción.
import type { NextApiResponse } from "next";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { responderErrorInterno } from "@/lib/errores";
import type { AjusteStockDatos, CrearProductoDatos, IngresoStockDatos, ModificarProductoDatos } from "@/types/productosSchemas";
import type { MovimientoLectura } from "@/types/productos";
import { diferenciasDeProducto, type NombresRelacionados } from "./actividad";
import { registrarMovimiento } from "./movimientos";
import { calcularAjuste } from "./stock";

export class ErrorDeProducto extends Error {
  constructor(public status: 400 | 404 | 409, mensaje: string) {
    super(mensaje);
    this.name = "ErrorDeProducto";
  }
}

export function responderErrorDeProducto(res: NextApiResponse, error: unknown) {
  if (error instanceof ErrorDeProducto) return res.status(error.status).json({ error: error.message });
  return responderErrorInterno(res, error);
}

type Tx = Prisma.TransactionClient;

async function nombresRelacionados(tx: Tx): Promise<NombresRelacionados> {
  const [categorias, proveedores] = await Promise.all([
    tx.categorias.findMany({ select: { id: true, nombre: true } }),
    tx.proveedor.findMany({ select: { id: true, nombre: true } }),
  ]);
  return {
    categorias: new Map(categorias.map((c) => [c.id, c.nombre])),
    proveedores: new Map(proveedores.map((p) => [p.id, p.nombre])),
  };
}

export async function registrarCambios(
  tx: Tx,
  antes: Parameters<typeof diferenciasDeProducto>[0],
  despues: Parameters<typeof diferenciasDeProducto>[1],
  productoId: string,
  usuarioId: number
) {
  const cambios = diferenciasDeProducto(antes, despues, await nombresRelacionados(tx));
  if (cambios.length === 0) return;
  const fecha = new Date();
  await tx.actividad.createMany({
    data: cambios.map((c) => ({ fecha, usuarioId, productoId, accion: "MODIFICACION" as const, ...c })),
  });
}

export async function crearProducto(datos: CrearProductoDatos, usuarioId: number) {
  try {
    return await prisma.$transaction(async (tx) => {
      const existente = await tx.productos.findUnique({ where: { id: datos.id }, select: { activo: true } });
      if (existente) {
        throw new ErrorDeProducto(
          409,
          existente.activo ? "Ya existe un producto con ese código" : "Ya existe un producto dado de baja con ese código: reactivalo"
        );
      }
      const producto = await tx.productos.create({ data: { ...datos, fechamodificacion: new Date() } });
      if (producto.stock > 0) {
        await registrarMovimiento(tx, { productoId: producto.id, tipo: "ALTA", cantidad: producto.stock, stockNuevo: producto.stock, usuarioId });
      }
      await tx.actividad.create({ data: { fecha: new Date(), usuarioId, productoId: producto.id, accion: "ALTA" } });
      return producto;
    });
  } catch (error) {
    // Dos altas simultáneas del mismo código: la segunda choca con la clave primaria.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ErrorDeProducto(409, "Ya existe un producto con ese código");
    }
    throw error;
  }
}

export async function modificarProducto(id: string, datos: ModificarProductoDatos, usuarioId: number) {
  return prisma.$transaction(async (tx) => {
    const antes = await tx.productos.findUnique({ where: { id } });
    if (!antes) throw new ErrorDeProducto(404, "Producto no encontrado");
    const despues = await tx.productos.update({ where: { id }, data: { ...datos, fechamodificacion: new Date() } });
    await registrarCambios(tx, antes, despues, id, usuarioId);
    return despues;
  });
}

export async function cambiarActivo(id: string, activo: boolean, usuarioId: number) {
  return prisma.$transaction(async (tx) => {
    const r = await tx.productos.updateMany({ where: { id, activo: !activo }, data: { activo, fechamodificacion: new Date() } });
    if (r.count === 0) {
      const existe = await tx.productos.findUnique({ where: { id }, select: { id: true } });
      if (!existe) throw new ErrorDeProducto(404, "Producto no encontrado");
      throw new ErrorDeProducto(409, activo ? "El producto ya está activo" : "El producto ya está dado de baja");
    }
    await tx.actividad.create({ data: { fecha: new Date(), usuarioId, productoId: id, accion: activo ? "REACTIVACION" : "BAJA" } });
    return tx.productos.findUniqueOrThrow({ where: { id } });
  });
}

// Bloquea la fila del producto hasta el fin de la transacción: dos ajustes simultáneos se ejecutan en fila.
async function bloquearProducto(tx: Tx, id: string) {
  const filas = await tx.$queryRaw<{ stock: number; activo: number | boolean }[]>`
    SELECT stock, activo FROM productos WHERE id = ${id} FOR UPDATE`;
  if (filas.length === 0) throw new ErrorDeProducto(404, "Producto no encontrado");
  return { stock: Number(filas[0].stock), activo: Boolean(Number(filas[0].activo)) };
}

export async function ajustarStock(id: string, datos: AjusteStockDatos, usuarioId: number) {
  return prisma.$transaction(async (tx) => {
    const actual = await bloquearProducto(tx, id);
    if (!actual.activo) throw new ErrorDeProducto(409, "El producto está dado de baja");
    const ajuste = calcularAjuste(datos.tipo, actual.stock, datos.valor);
    if ("error" in ajuste) throw new ErrorDeProducto(400, ajuste.error);
    const producto = await tx.productos.update({ where: { id }, data: { stock: ajuste.stockNuevo, fechamodificacion: new Date() } });
    await registrarMovimiento(tx, {
      productoId: id,
      tipo: datos.tipo,
      cantidad: ajuste.cantidad,
      stockNuevo: ajuste.stockNuevo,
      usuarioId,
      observacion: datos.observacion,
    });
    return producto;
  });
}

export async function ingresarStock(id: string, datos: IngresoStockDatos, usuarioId: number) {
  return prisma.$transaction(async (tx) => {
    const actual = await bloquearProducto(tx, id);
    if (!actual.activo) throw new ErrorDeProducto(409, "El producto está dado de baja: reactivalo primero");
    const antes = await tx.productos.findUniqueOrThrow({ where: { id } });
    // El costo nuevo reemplaza al anterior (sin promedio ponderado).
    const despues = await tx.productos.update({
      where: { id },
      data: {
        stock: { increment: datos.cantidad },
        ...(datos.preciocompra !== undefined ? { preciocompra: datos.preciocompra } : {}),
        ...(datos.precioventa !== undefined ? { precioventa: datos.precioventa } : {}),
        fechamodificacion: new Date(),
      },
    });
    await registrarMovimiento(tx, { productoId: id, tipo: "INGRESO", cantidad: datos.cantidad, stockNuevo: despues.stock, usuarioId });
    await registrarCambios(tx, antes, despues, id, usuarioId);
    return despues;
  });
}

export async function listarMovimientos(productoId: string): Promise<MovimientoLectura[]> {
  const movimientos = await prisma.movimientosstock.findMany({
    where: { productoId },
    include: { usuario: { select: { id: true, nombre: true } } },
    orderBy: [{ fecha: "desc" }, { id: "desc" }],
  });
  return movimientos.map((m) => ({
    id: m.id,
    fecha: m.fecha.toISOString(),
    tipo: m.tipo,
    cantidad: m.cantidad,
    stockAnterior: m.stockAnterior,
    stockNuevo: m.stockNuevo,
    usuario: m.usuario,
    ventaId: m.ventaId,
    observacion: m.observacion,
  }));
}
