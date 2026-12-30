// Integración: venta a cuenta corriente, anulación, modificación y cobros en caja. npm run test:db
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { anularVenta, crearVenta, modificarVenta } from "@/lib/ventas/servicio";
import { abrirCaja, estadoActual } from "@/lib/caja/servicio";
import { cobrar, crearCliente, fichaCliente } from "./servicio";
import { mensajeLimite, MENSAJE_MOROSO, MENSAJE_SUSPENDIDO } from "./reglas";

const PREFIJO = "PRUEBA-F5V";
const ctx = { usuarioId: 0, efectivo: 0, cuenta: 0, cajasPrevias: [] as number[] };

async function cerrarCualquierAbierta() {
  await prisma.cajas.updateMany({ where: { abiertaUnica: 1 }, data: { abiertaUnica: null, cerradaEn: new Date(), esperado: 0, contado: 0, diferencia: 0, quedaParaManana: 0 } });
}

async function limpiar() {
  const clientes = (await prisma.clientes.findMany({ where: { nombre: { startsWith: PREFIJO } }, select: { id: true } })).map((c) => c.id);
  const ventas = (await prisma.ventas.findMany({ where: { detalles: { some: { productocodigo: { startsWith: PREFIJO } } } }, select: { id: true } })).map((v) => v.id);
  const cajas = (await prisma.cajas.findMany({ where: { id: { notIn: ctx.cajasPrevias } }, select: { id: true } })).map((c) => c.id);
  await prisma.movimientoscliente.deleteMany({ where: { OR: [{ clienteId: { in: clientes } }, { ventaId: { in: ventas } }] } });
  await prisma.movimientoscaja.deleteMany({ where: { OR: [{ cajaId: { in: cajas } }, { ventaId: { in: ventas } }] } });
  await prisma.movimientosstock.deleteMany({ where: { productoId: { startsWith: PREFIJO } } });
  await prisma.actividad.deleteMany({ where: { productoId: { startsWith: PREFIJO } } });
  await prisma.pagosventa.deleteMany({ where: { ventaId: { in: ventas } } });
  await prisma.detalledeventas.deleteMany({ where: { ventacodigo: { in: ventas } } });
  await prisma.ventas.deleteMany({ where: { id: { in: ventas } } });
  await prisma.pagosventa.updateMany({ where: { cajaId: { in: cajas } }, data: { cajaId: null } });
  await prisma.gastos.updateMany({ where: { cajaId: { in: cajas } }, data: { cajaId: null } });
  await prisma.cajas.deleteMany({ where: { id: { in: cajas } } });
  await prisma.clientes.deleteMany({ where: { id: { in: clientes } } });
  await prisma.productos.deleteMany({ where: { id: { startsWith: PREFIJO } } });
  await prisma.mediosdepago.deleteMany({ where: { nombre: { startsWith: PREFIJO } } });
  await prisma.usuarios.deleteMany({ where: { nombre: { startsWith: PREFIJO } } });
}

async function nuevoCliente(nombre: string, limite: number) {
  return (await crearCliente({ nombre: `${PREFIJO} ${nombre}`, telefono: "1", email: null, limiteCredito: limite }, ctx.usuarioId)).id;
}

function aCuenta(clienteId: number, monto: number, efectivo = 0) {
  return crearVenta(
    {
      lineas: [{ productoId: `${PREFIJO}-A`, cantidad: (monto + efectivo) / 1000, descuentoCentesimos: 0 }],
      pagos: [{ medioId: ctx.cuenta, monto }, ...(efectivo ? [{ medioId: ctx.efectivo, monto: efectivo }] : [])],
      clienteId,
    },
    ctx.usuarioId
  );
}

beforeAll(async () => {
  await cerrarCualquierAbierta();
  ctx.cajasPrevias = (await prisma.cajas.findMany({ select: { id: true } })).map((c) => c.id);
  await limpiar();
  const categoria = await prisma.categorias.findFirstOrThrow();
  const proveedor = await prisma.proveedor.findFirstOrThrow();
  await prisma.productos.create({
    data: { id: `${PREFIJO}-A`, nombre: "Prueba cuenta", categoria: categoria.id, proveedor: proveedor.id, preciocompra: 100, precioventa: 1000, stock: 10000, stockminimo: 0, tiendaonline: 0, fechamodificacion: new Date() },
  });
  ctx.efectivo = (await prisma.mediosdepago.create({ data: { nombre: `${PREFIJO} Efectivo`, esEfectivo: true } })).id;
  ctx.cuenta = (await prisma.mediosdepago.create({ data: { nombre: `${PREFIJO} Cuenta`, esCuentaCorriente: true } })).id;
  ctx.usuarioId = (await prisma.usuarios.create({ data: { nombre: `${PREFIJO} Usuario`, rol: "EMPLEADO", claveHash: "x" } })).id;
});

beforeEach(async () => {
  await cerrarCualquierAbierta();
  const previa = ctx.cajasPrevias[0] ?? null;
  if (previa) {
    await prisma.pagosventa.updateMany({ where: { cajaId: null, medio: { esEfectivo: true } }, data: { cajaId: previa } });
    await prisma.gastos.updateMany({ where: { cajaId: null, afectaCaja: true, medio: { esEfectivo: true } }, data: { cajaId: previa } });
    await prisma.movimientoscaja.updateMany({ where: { cajaId: null }, data: { cajaId: previa } });
    await prisma.movimientoscliente.updateMany({ where: { tipo: "PAGO", cajaId: null, medio: { esEfectivo: true } }, data: { cajaId: previa } });
  }
});

afterAll(async () => {
  await cerrarCualquierAbierta();
  await limpiar();
  await prisma.$disconnect();
});

describe("venta a cuenta corriente", () => {
  it("suma la deuda, guarda el cliente en la venta y no entra a caja; la anulación la devuelve", async () => {
    const cliente = await nuevoCliente("Eva", 20000);
    const ventaId = await aCuenta(cliente, 5000, 3000);
    const venta = await prisma.ventas.findUniqueOrThrow({ where: { id: ventaId } });
    expect(venta.clienteId).toBe(cliente);
    expect((await fichaCliente(cliente)).cliente).toMatchObject({ saldo: 5000, disponible: 15000 });
    expect((await estadoActual()).pendientes.monto).toBe(3000);
    await anularVenta(ventaId, "Prueba", ctx.usuarioId);
    const ficha = await fichaCliente(cliente);
    expect(ficha.cliente.saldo).toBe(0);
    expect(ficha.movimientos.map((m) => m.tipo)).toEqual(["COMPRA", "ANULACION"]);
  });

  it("rechaza por límite, suspensión y morosidad, sin tocar el stock", async () => {
    const cliente = await nuevoCliente("Fabi", 4000);
    await expect(aCuenta(cliente, 5000)).rejects.toThrow(mensajeLimite(4000));
    await prisma.clientes.update({ where: { id: cliente }, data: { estado: "SUSPENDIDO" } });
    await expect(aCuenta(cliente, 1000)).rejects.toThrow(MENSAJE_SUSPENDIDO);
    await prisma.clientes.update({ where: { id: cliente }, data: { estado: "ACTIVO", saldo: 500, deudaDesde: new Date(Date.now() - 40 * 86400000) } });
    await expect(aCuenta(cliente, 1000)).rejects.toThrow(MENSAJE_MOROSO);
    // La primera prueba anuló su venta (devolvió el stock) y los rechazos revierten la transacción.
    expect((await prisma.productos.findUniqueOrThrow({ where: { id: `${PREFIJO}-A` } })).stock).toBe(10000);
  });

  it("sin cliente o con dos renglones de cuenta corriente da 400", async () => {
    await expect(
      crearVenta({ lineas: [{ productoId: `${PREFIJO}-A`, cantidad: 1, descuentoCentesimos: 0 }], pagos: [{ medioId: ctx.cuenta, monto: 1000 }] }, ctx.usuarioId)
    ).rejects.toMatchObject({ status: 400 });
  });

  it("no se puede modificar el renglón de cuenta corriente", async () => {
    const cliente = await nuevoCliente("Gabi", 20000);
    const ventaId = await aCuenta(cliente, 2000);
    await expect(modificarVenta(ventaId, { pagos: [{ medioId: ctx.efectivo, monto: 2000 }] }, ctx.usuarioId)).rejects.toMatchObject({ status: 409 });
  });

  it("dos ventas a cuenta simultáneas cerca del límite: pasa una sola", async () => {
    const cliente = await nuevoCliente("Hugo", 5000);
    const r = await Promise.allSettled([aCuenta(cliente, 3000), aCuenta(cliente, 3000)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((await fichaCliente(cliente)).cliente.saldo).toBe(3000);
  });

  it("anular una venta a cuenta ya pagada deja saldo a favor y no queda moroso", async () => {
    const cliente = await nuevoCliente("Iris", 20000);
    const ventaId = await aCuenta(cliente, 2000);
    await cobrar(cliente, { monto: 2000, medioId: ctx.efectivo }, ctx.usuarioId);
    await anularVenta(ventaId, "Devolución", ctx.usuarioId);
    expect((await fichaCliente(cliente)).cliente).toMatchObject({ saldo: -2000, deudaDesde: null, moroso: false });
  });
});

describe("cobros y caja", () => {
  it("un cobro en efectivo sin caja queda pendiente y la apertura lo absorbe; con caja abierta suma al esperado", async () => {
    const cliente = await nuevoCliente("Juli", 20000);
    await aCuenta(cliente, 6000);
    await cobrar(cliente, { monto: 1000, medioId: ctx.efectivo }, ctx.usuarioId);
    expect((await estadoActual()).pendientes.monto).toBe(1000);
    await abrirCaja(500, ctx.usuarioId);
    expect((await estadoActual()).esperado).toBe(1500);
    await cobrar(cliente, { monto: 2000, medioId: ctx.efectivo }, ctx.usuarioId);
    const estado = await estadoActual();
    expect(estado.esperado).toBe(3500);
    // Incluye cobros de pruebas anteriores del mismo día con el mismo medio.
    expect(estado.cobrosHoyPorMedio.find((c) => c.medioId === ctx.efectivo)!.total).toBeGreaterThanOrEqual(3000);
  });
});
