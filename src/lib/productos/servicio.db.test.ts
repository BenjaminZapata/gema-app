// Prueba de integración contra la base de desarrollo (DATABASE_URL de .env.local). Se corre con: npm run test:db.
// Crea y borra sus propios productos y usuario (código con prefijo PRUEBA-F3).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { cambiarActivo, crearProducto, modificarProducto } from "./servicio";
import { crearProductoSchema } from "@/types/productosSchemas";

const PREFIJO = "PRUEBA-F3";
const ctx = { usuarioId: 0, categoria: 0, proveedor: 0 };

async function limpiar() {
  await prisma.movimientosstock.deleteMany({ where: { productoId: { startsWith: PREFIJO } } });
  await prisma.actividad.deleteMany({ where: { productoId: { startsWith: PREFIJO } } });
  const ventas = await prisma.ventas.findMany({ where: { detalles: { some: { productocodigo: { startsWith: PREFIJO } } } }, select: { id: true } });
  const ids = ventas.map((v) => v.id);
  await prisma.pagosventa.deleteMany({ where: { ventaId: { in: ids } } });
  await prisma.detalledeventas.deleteMany({ where: { ventacodigo: { in: ids } } });
  await prisma.ventas.deleteMany({ where: { id: { in: ids } } });
  await prisma.productos.deleteMany({ where: { id: { startsWith: PREFIJO } } });
  await prisma.mediosdepago.deleteMany({ where: { nombre: { startsWith: PREFIJO } } });
  await prisma.usuarios.deleteMany({ where: { nombre: { startsWith: PREFIJO } } });
}

function datosAlta(id: string, stock = 5) {
  return crearProductoSchema.parse({
    id,
    nombre: `Producto ${id}`,
    categoria: ctx.categoria,
    proveedor: ctx.proveedor,
    preciocompra: 3000,
    precioventa: 5000,
    stock,
    stockminimo: 1,
    tiendaonline: false,
  });
}

beforeAll(async () => {
  await limpiar();
  ctx.categoria = (await prisma.categorias.findFirstOrThrow()).id;
  ctx.proveedor = (await prisma.proveedor.findFirstOrThrow()).id;
  ctx.usuarioId = (await prisma.usuarios.create({ data: { nombre: `${PREFIJO} Usuario`, rol: "EMPLEADO", claveHash: "x" } })).id;
});

afterAll(async () => {
  await limpiar();
  await prisma.$disconnect();
});

describe("crearProducto", () => {
  it("con stock inicial registra movimiento ALTA y actividad ALTA", async () => {
    await crearProducto(datosAlta(`${PREFIJO}-1`, 5), ctx.usuarioId);
    const mov = await prisma.movimientosstock.findMany({ where: { productoId: `${PREFIJO}-1` } });
    expect(mov).toMatchObject([{ tipo: "ALTA", cantidad: 5, stockAnterior: 0, stockNuevo: 5, usuarioId: ctx.usuarioId }]);
    const act = await prisma.actividad.findMany({ where: { productoId: `${PREFIJO}-1` } });
    expect(act).toMatchObject([{ accion: "ALTA", campo: null }]);
  });

  it("sin stock inicial no registra movimiento", async () => {
    await crearProducto(datosAlta(`${PREFIJO}-2`, 0), ctx.usuarioId);
    expect(await prisma.movimientosstock.count({ where: { productoId: `${PREFIJO}-2` } })).toBe(0);
  });

  it("un código repetido da 409", async () => {
    await expect(crearProducto(datosAlta(`${PREFIJO}-1`), ctx.usuarioId)).rejects.toMatchObject({
      status: 409,
      message: "Ya existe un producto con ese código",
    });
  });
});

describe("modificarProducto", () => {
  it("registra una fila de actividad por campo cambiado y no toca el stock", async () => {
    const { stock, id, ...resto } = datosAlta(`${PREFIJO}-1`);
    void stock;
    void id;
    const p = await modificarProducto(`${PREFIJO}-1`, { ...resto, precioventa: 6000, preciocompra: 3500 }, ctx.usuarioId);
    expect(p.stock).toBe(5);
    const act = await prisma.actividad.findMany({ where: { productoId: `${PREFIJO}-1`, accion: "MODIFICACION" }, orderBy: { id: "asc" } });
    expect(act.map((a) => [a.campo, a.valorAnterior, a.valorNuevo])).toEqual([
      ["preciocompra", "$ 3.000", "$ 3.500"],
      ["precioventa", "$ 5.000", "$ 6.000"],
    ]);
  });

  it("guardar sin cambios no genera actividad", async () => {
    const antes = await prisma.actividad.count({ where: { productoId: `${PREFIJO}-1` } });
    const { stock, id, ...resto } = datosAlta(`${PREFIJO}-1`);
    void stock;
    void id;
    await modificarProducto(`${PREFIJO}-1`, { ...resto, precioventa: 6000, preciocompra: 3500 }, ctx.usuarioId);
    expect(await prisma.actividad.count({ where: { productoId: `${PREFIJO}-1` } })).toBe(antes);
  });

  it("un producto inexistente da 404", async () => {
    const { stock, id, ...resto } = datosAlta(`${PREFIJO}-1`);
    void stock;
    void id;
    await expect(modificarProducto(`${PREFIJO}-NO`, resto, ctx.usuarioId)).rejects.toMatchObject({ status: 404 });
  });
});

describe("cambiarActivo", () => {
  it("da de baja, no repite, reactiva y registra la actividad", async () => {
    expect((await cambiarActivo(`${PREFIJO}-2`, false, ctx.usuarioId)).activo).toBe(false);
    await expect(cambiarActivo(`${PREFIJO}-2`, false, ctx.usuarioId)).rejects.toMatchObject({ status: 409 });
    await expect(crearProducto(datosAlta(`${PREFIJO}-2`), ctx.usuarioId)).rejects.toMatchObject({
      message: "Ya existe un producto dado de baja con ese código: reactivalo",
    });
    expect((await cambiarActivo(`${PREFIJO}-2`, true, ctx.usuarioId)).activo).toBe(true);
    const acciones = (await prisma.actividad.findMany({ where: { productoId: `${PREFIJO}-2` }, orderBy: { id: "asc" } })).map((a) => a.accion);
    expect(acciones).toEqual(["ALTA", "BAJA", "REACTIVACION"]);
  });
});
