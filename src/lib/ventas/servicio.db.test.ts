// Prueba de integración contra la base de desarrollo (usa DATABASE_URL de .env.local).
// Se corre con: npm run test:db. Crea y borra sus propios productos, medios y usuario.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { MENSAJE_DEBAJO_COSTO } from "./calculos";
import { crearVenta, ErrorDeVenta, obtenerVenta } from "./servicio";

const PREFIJO = "PRUEBA-F2";
const ctx = { usuarioId: 0, efectivo: 0, tarjeta: 0 };

async function limpiar() {
  const ventas = await prisma.ventas.findMany({ where: { detalles: { some: { productocodigo: { startsWith: PREFIJO } } } }, select: { id: true } });
  const ids = ventas.map((v) => v.id);
  await prisma.pagosventa.deleteMany({ where: { ventaId: { in: ids } } });
  await prisma.detalledeventas.deleteMany({ where: { ventacodigo: { in: ids } } });
  await prisma.ventas.deleteMany({ where: { id: { in: ids } } });
  await prisma.productos.deleteMany({ where: { id: { startsWith: PREFIJO } } });
  await prisma.mediosdepago.deleteMany({ where: { nombre: { startsWith: PREFIJO } } });
  await prisma.usuarios.deleteMany({ where: { nombre: { startsWith: PREFIJO } } });
}

async function stockDe(id: string) {
  return (await prisma.productos.findUniqueOrThrow({ where: { id } })).stock;
}

beforeAll(async () => {
  await limpiar();
  const categoria = await prisma.categorias.findFirstOrThrow();
  const proveedor = await prisma.proveedor.findFirstOrThrow();
  const base = { categoria: categoria.id, proveedor: proveedor.id, stockminimo: 0, tiendaonline: 0, fechamodificacion: new Date() };
  await prisma.productos.createMany({
    data: [
      { ...base, id: `${PREFIJO}-A`, nombre: "Libro prueba A", precioventa: 10000, preciocompra: 4000, stock: 5 },
      { ...base, id: `${PREFIJO}-B`, nombre: "Lápiz prueba B", precioventa: 1000, preciocompra: 500, stock: 1 },
    ],
  });
  ctx.efectivo = (await prisma.mediosdepago.create({ data: { nombre: `${PREFIJO} Efectivo` } })).id;
  ctx.tarjeta = (await prisma.mediosdepago.create({ data: { nombre: `${PREFIJO} Tarjeta` } })).id;
  ctx.usuarioId = (await prisma.usuarios.create({ data: { nombre: `${PREFIJO} Usuario`, rol: "EMPLEADO", claveHash: "x" } })).id;
});

beforeEach(async () => {
  await prisma.productos.update({ where: { id: `${PREFIJO}-A` }, data: { stock: 5 } });
  await prisma.productos.update({ where: { id: `${PREFIJO}-B` }, data: { stock: 1 } });
});

afterAll(async () => {
  await limpiar();
  await prisma.$disconnect();
});

describe("crearVenta", () => {
  it("graba dos pagos, descuenta stock, guarda costo histórico y calcula el total en el servidor", async () => {
    const id = await crearVenta(
      {
        lineas: [{ productoId: `${PREFIJO}-A`, cantidad: 1, descuentoCentesimos: 1500 }],
        pagos: [
          { medioId: ctx.efectivo, monto: 5000 },
          { medioId: ctx.tarjeta, monto: 3500 },
        ],
      },
      ctx.usuarioId
    );
    const venta = await obtenerVenta(id);
    expect(venta?.total).toBe(8500);
    expect(venta?.detalles[0]).toMatchObject({ preciounitario: 10000, descuentoCentesimos: 1500, subtotal: 8500 });
    expect(venta?.pagos.map((p) => p.monto)).toEqual([5000, 3500]);
    expect(venta?.estadoFacturacion).toBe("PENDIENTE");
    expect(await stockDe(`${PREFIJO}-A`)).toBe(4);
    const detalle = await prisma.detalledeventas.findFirstOrThrow({ where: { ventacodigo: id } });
    expect(detalle.costounitario).toBe(4000);
  });

  it("rechaza un descuento debajo del costo sin tocar el stock", async () => {
    const intento = crearVenta(
      { lineas: [{ productoId: `${PREFIJO}-A`, cantidad: 1, descuentoCentesimos: 7000 }], pagos: [{ medioId: ctx.efectivo, monto: 3000 }] },
      ctx.usuarioId
    );
    await expect(intento).rejects.toThrow(MENSAJE_DEBAJO_COSTO);
    await expect(intento).rejects.toBeInstanceOf(ErrorDeVenta);
    expect(await stockDe(`${PREFIJO}-A`)).toBe(5);
  });

  it("rechaza pagos que no cuadran", async () => {
    await expect(
      crearVenta({ lineas: [{ productoId: `${PREFIJO}-B`, cantidad: 1, descuentoCentesimos: 0 }], pagos: [{ medioId: ctx.efectivo, monto: 900 }] }, ctx.usuarioId)
    ).rejects.toThrow("Los pagos suman $ 900 y el total es $ 1.000");
  });

  it("rechaza productos inexistentes y repetidos", async () => {
    await expect(
      crearVenta({ lineas: [{ productoId: `${PREFIJO}-NO`, cantidad: 1, descuentoCentesimos: 0 }], pagos: [] }, ctx.usuarioId)
    ).rejects.toThrow(`Producto no encontrado [${PREFIJO}-NO]`);
    const linea = { productoId: `${PREFIJO}-B`, cantidad: 1, descuentoCentesimos: 0 };
    await expect(crearVenta({ lineas: [linea, linea], pagos: [{ medioId: ctx.efectivo, monto: 2000 }] }, ctx.usuarioId)).rejects.toThrow(
      "Hay productos repetidos en la venta"
    );
  });

  it("dos ventas simultáneas por la última unidad: pasa una sola", async () => {
    const vender = () =>
      crearVenta({ lineas: [{ productoId: `${PREFIJO}-B`, cantidad: 1, descuentoCentesimos: 0 }], pagos: [{ medioId: ctx.efectivo, monto: 1000 }] }, ctx.usuarioId);
    const resultados = await Promise.allSettled([vender(), vender()]);
    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rechazo = resultados.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(String(rechazo.reason.message)).toContain("Stock insuficiente");
    expect(await stockDe(`${PREFIJO}-B`)).toBe(0);
  });
});
