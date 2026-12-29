// Prueba de integración contra la base de desarrollo (DATABASE_URL de .env.local). Se corre con: npm run test:db.
// Crea y borra sus propios productos y usuario (código con prefijo PRUEBA-F3).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { ajustarStock, aumentarPrecios, cambiarActivo, crearProducto, ingresarStock, LIMITE_ACTIVIDAD, listarActividad, listarMovimientos, modificarProducto } from "./servicio";
import { crearProductoSchema } from "@/types/productosSchemas";
import { anularVenta, crearVenta } from "@/lib/ventas/servicio";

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

describe("ajustarStock", () => {
  it("recuento: contado 3 sobre 5 deja 3 y registra −2 con la observación", async () => {
    await crearProducto(datosAlta(`${PREFIJO}-3`, 5), ctx.usuarioId);
    const p = await ajustarStock(`${PREFIJO}-3`, { tipo: "RECUENTO", valor: 3, observacion: "Conteo de fin de mes" }, ctx.usuarioId);
    expect(p.stock).toBe(3);
    const ultimo = (await listarMovimientos(`${PREFIJO}-3`))[0];
    expect(ultimo).toMatchObject({ tipo: "RECUENTO", cantidad: -2, stockAnterior: 5, stockNuevo: 3, observacion: "Conteo de fin de mes" });
    expect(ultimo.usuario.id).toBe(ctx.usuarioId);
  });

  it("rotura mayor al stock da 400 y no cambia nada", async () => {
    await expect(ajustarStock(`${PREFIJO}-3`, { tipo: "ROTURA_PERDIDA", valor: 10 }, ctx.usuarioId)).rejects.toMatchObject({ status: 400 });
    expect((await prisma.productos.findUniqueOrThrow({ where: { id: `${PREFIJO}-3` } })).stock).toBe(3);
  });

  it("dos ajustes simultáneos quedan encadenados", async () => {
    await Promise.all([
      ajustarStock(`${PREFIJO}-3`, { tipo: "ROTURA_PERDIDA", valor: 1 }, ctx.usuarioId),
      ajustarStock(`${PREFIJO}-3`, { tipo: "ROTURA_PERDIDA", valor: 1 }, ctx.usuarioId),
    ]);
    const [segundo, primero] = await listarMovimientos(`${PREFIJO}-3`);
    expect(primero.stockNuevo).toBe(segundo.stockAnterior);
    expect(segundo.stockNuevo).toBe(1);
  });
});

describe("ingresarStock", () => {
  it("suma, registra INGRESO y la actividad solo del costo que cambió", async () => {
    await crearProducto(datosAlta(`${PREFIJO}-4`, 2), ctx.usuarioId);
    const p = await ingresarStock(`${PREFIJO}-4`, { cantidad: 4, preciocompra: 3500, precioventa: 5000 }, ctx.usuarioId);
    expect(p).toMatchObject({ stock: 6, preciocompra: 3500, precioventa: 5000 });
    expect((await listarMovimientos(`${PREFIJO}-4`))[0]).toMatchObject({ tipo: "INGRESO", cantidad: 4, stockAnterior: 2, stockNuevo: 6 });
    const act = await prisma.actividad.findMany({ where: { productoId: `${PREFIJO}-4`, accion: "MODIFICACION" } });
    expect(act.map((a) => a.campo)).toEqual(["preciocompra"]);
  });

  it("sin tocar precios no genera actividad", async () => {
    const antes = await prisma.actividad.count({ where: { productoId: `${PREFIJO}-4` } });
    await ingresarStock(`${PREFIJO}-4`, { cantidad: 1 }, ctx.usuarioId);
    expect(await prisma.actividad.count({ where: { productoId: `${PREFIJO}-4` } })).toBe(antes);
  });

  it("un producto dado de baja no recibe ingresos ni ajustes", async () => {
    await cambiarActivo(`${PREFIJO}-4`, false, ctx.usuarioId);
    await expect(ingresarStock(`${PREFIJO}-4`, { cantidad: 1 }, ctx.usuarioId)).rejects.toMatchObject({
      status: 409,
      message: "El producto está dado de baja: reactivalo primero",
    });
    await expect(ajustarStock(`${PREFIJO}-4`, { tipo: "CORRECCION", valor: 0 }, ctx.usuarioId)).rejects.toMatchObject({ status: 409 });
    await cambiarActivo(`${PREFIJO}-4`, true, ctx.usuarioId);
  });
});

// Usa una categoría propia: el aumento a todos los productos cambiaría los precios de la base de desarrollo.
describe("aumentarPrecios", () => {
  it("aumenta solo los activos de la categoría, redondea y registra la actividad", async () => {
    const categoria = (await prisma.categorias.create({ data: { nombre: `${PREFIJO} Categoría` } })).id;
    try {
      await crearProducto({ ...datosAlta(`${PREFIJO}-7`), categoria, precioventa: 1234 }, ctx.usuarioId);
      await crearProducto({ ...datosAlta(`${PREFIJO}-8`), categoria }, ctx.usuarioId);
      await crearProducto(datosAlta(`${PREFIJO}-9`), ctx.usuarioId);
      await cambiarActivo(`${PREFIJO}-8`, false, ctx.usuarioId);
      expect(await aumentarPrecios({ alcance: { tipo: "CATEGORIA", categoriaId: categoria }, porcentajeCentesimos: 1000 }, ctx.usuarioId)).toBe(1);
      const precio = async (n: number) => (await prisma.productos.findUniqueOrThrow({ where: { id: `${PREFIJO}-${n}` } })).precioventa;
      expect([await precio(7), await precio(8), await precio(9)]).toEqual([1355, 5000, 5000]);
      const act = await prisma.actividad.findMany({ where: { productoId: `${PREFIJO}-7`, accion: "MODIFICACION" } });
      expect(act).toMatchObject([{ campo: "precioventa", valorAnterior: "$ 1.234", valorNuevo: "$ 1.355", usuarioId: ctx.usuarioId }]);
    } finally {
      await prisma.productos.updateMany({ where: { categoria }, data: { categoria: ctx.categoria } });
      await prisma.categorias.delete({ where: { id: categoria } });
    }
  });

  it("aumenta únicamente los productos seleccionados, sobre su precio vigente", async () => {
    await crearProducto(datosAlta(`${PREFIJO}-10`), ctx.usuarioId);
    await crearProducto(datosAlta(`${PREFIJO}-11`), ctx.usuarioId);
    const aumentar = (...n: number[]) =>
      aumentarPrecios({ alcance: { tipo: "PRODUCTOS", productoIds: n.map((x) => `${PREFIJO}-${x}`) }, porcentajeCentesimos: 1000 }, ctx.usuarioId);
    const precio = async (n: number) => (await prisma.productos.findUniqueOrThrow({ where: { id: `${PREFIJO}-${n}` } })).precioventa;
    expect(await aumentar(10, 10)).toBe(1);
    expect(await aumentar(10)).toBe(1);
    expect([await precio(10), await precio(11)]).toEqual([6050, 5000]);
    // Uno dado de baja frena todo el aumento.
    await cambiarActivo(`${PREFIJO}-11`, false, ctx.usuarioId);
    await expect(aumentar(10, 11)).rejects.toMatchObject({ status: 409 });
    expect(await precio(10)).toBe(6050);
  });

  it("una categoría inexistente da 404", async () => {
    await expect(aumentarPrecios({ alcance: { tipo: "CATEGORIA", categoriaId: 99999999 }, porcentajeCentesimos: 1000 }, ctx.usuarioId)).rejects.toMatchObject({ status: 404 });
  });
});

describe("ventas y stock", () => {
  async function medio() {
    return (await prisma.mediosdepago.create({ data: { nombre: `${PREFIJO} Efectivo ${Date.now()}` } })).id;
  }

  it("una venta registra VENTA con la venta asociada y su anulación registra ANULACION", async () => {
    await crearProducto(datosAlta(`${PREFIJO}-5`, 5), ctx.usuarioId);
    const ventaId = await crearVenta(
      { lineas: [{ productoId: `${PREFIJO}-5`, cantidad: 2, descuentoCentesimos: 0 }], pagos: [{ medioId: await medio(), monto: 10000 }] },
      ctx.usuarioId
    );
    expect((await listarMovimientos(`${PREFIJO}-5`))[0]).toMatchObject({ tipo: "VENTA", cantidad: -2, stockAnterior: 5, stockNuevo: 3, ventaId });
    await anularVenta(ventaId, "Prueba", ctx.usuarioId);
    expect((await listarMovimientos(`${PREFIJO}-5`))[0]).toMatchObject({ tipo: "ANULACION", cantidad: 2, stockAnterior: 3, stockNuevo: 5, ventaId });
  });

  it("ajuste y venta simultáneos dejan los movimientos encadenados", async () => {
    const medioId = await medio();
    await Promise.all([
      ajustarStock(`${PREFIJO}-5`, { tipo: "ROTURA_PERDIDA", valor: 1 }, ctx.usuarioId),
      crearVenta({ lineas: [{ productoId: `${PREFIJO}-5`, cantidad: 1, descuentoCentesimos: 0 }], pagos: [{ medioId, monto: 5000 }] }, ctx.usuarioId),
    ]);
    const [ultimo, anterior] = await listarMovimientos(`${PREFIJO}-5`);
    expect(anterior.stockNuevo).toBe(ultimo.stockAnterior);
    const { stock } = await prisma.productos.findUniqueOrThrow({ where: { id: `${PREFIJO}-5` } });
    expect(stock).toBe(ultimo.stockNuevo);
    expect(stock).toBe(3);
  });

  it("no se puede vender un producto dado de baja", async () => {
    await cambiarActivo(`${PREFIJO}-5`, false, ctx.usuarioId);
    await expect(
      crearVenta({ lineas: [{ productoId: `${PREFIJO}-5`, cantidad: 1, descuentoCentesimos: 0 }], pagos: [{ medioId: await medio(), monto: 5000 }] }, ctx.usuarioId)
    ).rejects.toThrow(`Producto dado de baja [${PREFIJO}-5]`);
    await cambiarActivo(`${PREFIJO}-5`, true, ctx.usuarioId);
  });
});

describe("listarActividad", () => {
  it("mezcla cambios de producto y ajustes, del más nuevo al más viejo, y filtra por producto", async () => {
    await crearProducto(datosAlta(`${PREFIJO}-6`, 3), ctx.usuarioId);
    await ajustarStock(`${PREFIJO}-6`, { tipo: "CORRECCION", valor: 4 }, ctx.usuarioId);
    const r = await listarActividad({ producto: `${PREFIJO}-6` });
    expect(r.hayMas).toBe(false);
    expect(r.filas.map((f) => (f.tipo === "producto" ? f.accion : f.movimiento))).toEqual(["CORRECCION", "ALTA"]);
    expect(r.filas[0]).toMatchObject({ tipo: "stock", cantidad: 1, stockAnterior: 3, stockNuevo: 4, producto: { id: `${PREFIJO}-6` } });
  });

  it("no incluye ventas ni el movimiento ALTA (ya está la actividad ALTA)", async () => {
    const r = await listarActividad({ producto: `${PREFIJO}-5` });
    expect(r.filas.some((f) => f.tipo === "stock" && (f.movimiento === "VENTA" || f.movimiento === "ANULACION" || f.movimiento === "ALTA"))).toBe(false);
  });

  it("el tope es 200", () => {
    expect(LIMITE_ACTIVIDAD).toBe(200);
  });
});
