// Escrituras y lecturas de ventas. Toda la lógica que toca varias tablas vive acá, dentro de transacciones.
import type { NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import { responderErrorInterno } from "@/lib/errores";
import type { CrearVentaDatos } from "@/types/ventasSchemas";
import type { VentaLectura } from "@/types/ventas";
import { calcularVenta, MENSAJE_DEBAJO_COSTO, validarDescuento, validarPagos } from "./calculos";
import { aVentaLectura, SELECT_VENTA } from "./consultas";

export class ErrorDeVenta extends Error {
  constructor(public status: 400 | 404 | 409, mensaje: string) {
    super(mensaje);
    this.name = "ErrorDeVenta";
  }
}

export function responderErrorDeVenta(res: NextApiResponse, error: unknown) {
  if (error instanceof ErrorDeVenta) return res.status(error.status).json({ error: error.message });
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
      select: { id: true, nombre: true, precioventa: true, preciocompra: true },
    });
    const porId = new Map(productos.map((p) => [p.id, p]));
    const faltante = ids.find((id) => !porId.has(id));
    if (faltante) throw new ErrorDeVenta(400, `Producto no encontrado [${faltante}]`);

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

    // Descuento atómico: si dos ventas compiten por la última unidad, la segunda no encuentra stock suficiente.
    for (const l of datos.lineas) {
      const actualizado = await tx.productos.updateMany({
        where: { id: l.productoId, stock: { gte: l.cantidad } },
        data: { stock: { decrement: l.cantidad }, fechamodificacion: new Date() },
      });
      if (actualizado.count === 0) throw new ErrorDeVenta(400, `Stock insuficiente para ${porId.get(l.productoId)!.nombre}`);
    }

    const venta = await tx.ventas.create({
      data: {
        fecha: new Date(),
        total: calculo.total,
        usuarioId,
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
        pagos: { create: datos.pagos.map((p) => ({ medioId: p.medioId, monto: p.monto })) },
      },
      select: { id: true },
    });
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
