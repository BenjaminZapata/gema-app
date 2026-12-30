// Prueba de integración contra la base de desarrollo (usa DATABASE_URL de .env.local).
// Se corre con: npm run test:db. Crea y borra sus propios productos, medios y usuario.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { MENSAJE_DEBAJO_COSTO } from "./calculos";
import { anularVenta, crearVenta, ErrorDeVenta, listarFacturacion, marcarFacturado, MENSAJE_PAGOS_FACTURADOS, modificarVenta, obtenerVenta } from "./servicio";
import type { NextApiRequest, NextApiResponse } from "next";
import { firmarSesion, secretoSesion } from "@/lib/auth/sesion";
import borrarMedio from "@/pages/api/paymentmethods/[id]";

const PREFIJO = "PRUEBA-F2";
const ctx = { usuarioId: 0, efectivo: 0, tarjeta: 0 };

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

async function ventaDeA(descuentoCentesimos = 0) {
  return crearVenta(
    { lineas: [{ productoId: `${PREFIJO}-A`, cantidad: 2, descuentoCentesimos }], pagos: [{ medioId: ctx.efectivo, monto: 20000 }] },
    ctx.usuarioId
  );
}

describe("anularVenta", () => {
  it("devuelve el stock, guarda motivo y usuario, y no permite anular dos veces", async () => {
    const id = await ventaDeA();
    expect(await stockDe(`${PREFIJO}-A`)).toBe(3);
    expect(await anularVenta(id, "Error de carga", ctx.usuarioId)).toEqual({ requiereNotaCredito: false });
    expect(await stockDe(`${PREFIJO}-A`)).toBe(5);
    const venta = await obtenerVenta(id);
    expect(venta).toMatchObject({ estado: "ANULADA", motivoAnulacion: "Error de carga", anuladaPor: { id: ctx.usuarioId } });
    await expect(anularVenta(id, "otra vez", ctx.usuarioId)).rejects.toMatchObject({ status: 409 });
    expect(await stockDe(`${PREFIJO}-A`)).toBe(5);
  });

  it("si algún pago estaba facturado marca que requiere nota de crédito", async () => {
    const id = await ventaDeA();
    await prisma.pagosventa.updateMany({ where: { ventaId: id }, data: { facturado: true } });
    expect(await anularVenta(id, "Devolución", ctx.usuarioId)).toEqual({ requiereNotaCredito: true });
    expect((await obtenerVenta(id))?.requiereNotaCredito).toBe(true);
  });

  it("una venta inexistente da 404", async () => {
    await expect(anularVenta(999999999, "x", ctx.usuarioId)).rejects.toMatchObject({ status: 404 });
  });
});

describe("modificarVenta", () => {
  it("cambia el reparto de pagos y los datos de factura, y registra quién", async () => {
    const id = await ventaDeA();
    await modificarVenta(
      id,
      { pagos: [{ medioId: ctx.efectivo, monto: 15000 }, { medioId: ctx.tarjeta, monto: 5000 }], factura: { email: "cliente@mail.com" } },
      ctx.usuarioId
    );
    const venta = await obtenerVenta(id);
    expect(venta?.pagos.map((p) => [p.medio.id, p.monto])).toEqual([[ctx.efectivo, 15000], [ctx.tarjeta, 5000]]);
    expect(venta).toMatchObject({ solicitaFactura: true, facturaEmail: "cliente@mail.com" });
    const fila = await prisma.ventas.findUniqueOrThrow({ where: { id } });
    expect(fila.modificadaPorId).toBe(ctx.usuarioId);
  });

  it("rechaza pagos que no suman el total", async () => {
    const id = await ventaDeA();
    await expect(modificarVenta(id, { pagos: [{ medioId: ctx.efectivo, monto: 100 }] }, ctx.usuarioId)).rejects.toMatchObject({ status: 400 });
  });

  it("no permite tocar pagos ni factura si hay renglones facturados", async () => {
    const id = await ventaDeA();
    await prisma.pagosventa.updateMany({ where: { ventaId: id }, data: { facturado: true } });
    await expect(modificarVenta(id, { pagos: [{ medioId: ctx.tarjeta, monto: 20000 }] }, ctx.usuarioId)).rejects.toThrow(MENSAJE_PAGOS_FACTURADOS);
    await expect(modificarVenta(id, { factura: null }, ctx.usuarioId)).rejects.toMatchObject({ status: 409 });
  });

  it("no permite modificar una venta anulada", async () => {
    const id = await ventaDeA();
    await anularVenta(id, "x", ctx.usuarioId);
    await expect(modificarVenta(id, { factura: null }, ctx.usuarioId)).rejects.toMatchObject({ status: 409 });
  });
});

describe("facturación", () => {
  it("lista pendientes por grupo, excluye anuladas y manda las que piden factura a su lista", async () => {
    const comun = await ventaDeA();
    const anulada = await ventaDeA();
    await anularVenta(anulada, "x", ctx.usuarioId);
    const conFactura = await crearVenta(
      {
        lineas: [{ productoId: `${PREFIJO}-B`, cantidad: 1, descuentoCentesimos: 0 }],
        pagos: [{ medioId: ctx.tarjeta, monto: 1000 }],
        factura: { email: "a@b.com" },
      },
      ctx.usuarioId
    );
    const datos = await listarFacturacion();
    const ventasEnGrupos = datos.grupos.flatMap((g) => g.ventaIds);
    expect(ventasEnGrupos).toContain(comun);
    expect(ventasEnGrupos).not.toContain(anulada);
    expect(ventasEnGrupos).not.toContain(conFactura);
    expect(datos.solicitadas.map((v) => v.id)).toContain(conFactura);
  });

  it("marcar y desmarcar cambia solo esos renglones", async () => {
    const a = await ventaDeA();
    const b = await ventaDeA();
    const pagoA = await prisma.pagosventa.findFirstOrThrow({ where: { ventaId: a } });
    expect(await marcarFacturado([pagoA.id], true, ctx.usuarioId)).toBe(1);
    expect((await obtenerVenta(a))?.estadoFacturacion).toBe("FACTURADA");
    expect((await obtenerVenta(b))?.estadoFacturacion).toBe("PENDIENTE");
    const marcado = await prisma.pagosventa.findUniqueOrThrow({ where: { id: pagoA.id } });
    expect(marcado.facturadoPorId).toBe(ctx.usuarioId);
    expect((await listarFacturacion()).facturados.flatMap((g) => g.pagoIds)).toContain(pagoA.id);

    expect(await marcarFacturado([pagoA.id], false, ctx.usuarioId)).toBe(1);
    expect((await obtenerVenta(a))?.estadoFacturacion).toBe("PENDIENTE");
  });

  it("no marca como facturados pagos de ventas anuladas", async () => {
    const id = await ventaDeA();
    await anularVenta(id, "x", ctx.usuarioId);
    const pago = await prisma.pagosventa.findFirstOrThrow({ where: { ventaId: id } });
    await expect(marcarFacturado([pago.id], true, ctx.usuarioId)).rejects.toMatchObject({ status: 409 });
  });

  it("si algún renglón ya no existe (pestaña desactualizada) no marca ninguno y avisa", async () => {
    const id = await ventaDeA();
    const pago = await prisma.pagosventa.findFirstOrThrow({ where: { ventaId: id } });
    await expect(marcarFacturado([pago.id, 999999999], true, ctx.usuarioId)).rejects.toMatchObject({ status: 409 });
    expect((await prisma.pagosventa.findUniqueOrThrow({ where: { id: pago.id } })).facturado).toBe(false);
  });
});

describe("borrar un medio de pago", () => {
  it("si tiene ventas responde 409 con un mensaje claro", async () => {
    await ventaDeA();
    const u = await prisma.usuarios.findFirstOrThrow({ where: { rol: "DUENO", activo: true } });
    const token = await firmarSesion({ id: u.id, rol: u.rol, version: u.sesionVersion }, secretoSesion());
    const res = {
      statusCode: 200,
      body: undefined as unknown,
      status(c: number) { res.statusCode = c; return res; },
      json(b: unknown) { res.body = b; return res; },
      setHeader() { return res; },
    };
    const req = { method: "DELETE", query: { id: String(ctx.efectivo) }, cookies: { gema_sesion: token } } as unknown as NextApiRequest;
    await borrarMedio(req, res as unknown as NextApiResponse);
    expect(res.statusCode).toBe(409);
    expect(res.body).toEqual({ error: "Ese medio de pago tiene ventas registradas" });
  });
});
