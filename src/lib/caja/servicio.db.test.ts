// Integración contra gema_dev (npm run test:db). Cierra la caja abierta que hubiera antes de empezar y la deja cerrada al final.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { anularVenta, crearVenta, modificarVenta } from "@/lib/ventas/servicio";
import { abrirCaja, cerrarCaja, detalleCaja, estadoActual, registrarMovimientoCaja } from "./servicio";

const PREFIJO = "PRUEBA-F4";
const ctx = { usuarioId: 0, efectivo: 0, tarjeta: 0, cajasPrevias: [] as number[] };

async function cerrarCualquierAbierta() {
  await prisma.cajas.updateMany({ where: { abiertaUnica: 1 }, data: { abiertaUnica: null, cerradaEn: new Date(), esperado: 0, contado: 0, diferencia: 0, quedaParaManana: 0 } });
}

async function limpiar() {
  const cajas = (await prisma.cajas.findMany({ where: { id: { notIn: ctx.cajasPrevias } }, select: { id: true } })).map((c) => c.id);
  const ventas = (await prisma.ventas.findMany({ where: { detalles: { some: { productocodigo: { startsWith: PREFIJO } } } }, select: { id: true } })).map((v) => v.id);
  await prisma.movimientoscaja.deleteMany({ where: { OR: [{ cajaId: { in: cajas } }, { ventaId: { in: ventas } }, { usuarioId: ctx.usuarioId }] } });
  await prisma.movimientosstock.deleteMany({ where: { productoId: { startsWith: PREFIJO } } });
  await prisma.actividad.deleteMany({ where: { productoId: { startsWith: PREFIJO } } });
  await prisma.pagosventa.deleteMany({ where: { ventaId: { in: ventas } } });
  await prisma.detalledeventas.deleteMany({ where: { ventacodigo: { in: ventas } } });
  await prisma.ventas.deleteMany({ where: { id: { in: ventas } } });
  await prisma.gastos.deleteMany({ where: { nombre: { startsWith: PREFIJO } } });
  await prisma.pagosventa.updateMany({ where: { cajaId: { in: cajas } }, data: { cajaId: null } });
  await prisma.cajas.deleteMany({ where: { id: { in: cajas } } });
  await prisma.productos.deleteMany({ where: { id: { startsWith: PREFIJO } } });
  await prisma.mediosdepago.deleteMany({ where: { nombre: { startsWith: PREFIJO } } });
  await prisma.usuarios.deleteMany({ where: { nombre: { startsWith: PREFIJO } } });
}

async function vender(monto: number, medioId = ctx.efectivo) {
  return crearVenta({ lineas: [{ productoId: `${PREFIJO}-A`, cantidad: monto / 1000, descuentoCentesimos: 0 }], pagos: [{ medioId, monto }] }, ctx.usuarioId);
}

beforeAll(async () => {
  await cerrarCualquierAbierta();
  ctx.cajasPrevias = (await prisma.cajas.findMany({ select: { id: true } })).map((c) => c.id);
  await limpiar();
  // Pagos en efectivo pendientes de otras pruebas o datos de desarrollo: se marcan en una caja previa para no mezclarlos.
  const categoria = await prisma.categorias.findFirstOrThrow();
  const proveedor = await prisma.proveedor.findFirstOrThrow();
  await prisma.productos.create({
    data: { id: `${PREFIJO}-A`, nombre: "Prueba caja", categoria: categoria.id, proveedor: proveedor.id, preciocompra: 100, precioventa: 1000, stock: 1000, stockminimo: 0, tiendaonline: 0, fechamodificacion: new Date() },
  });
  ctx.efectivo = (await prisma.mediosdepago.create({ data: { nombre: `${PREFIJO} Efectivo`, esEfectivo: true } })).id;
  ctx.tarjeta = (await prisma.mediosdepago.create({ data: { nombre: `${PREFIJO} Tarjeta` } })).id;
  ctx.usuarioId = (await prisma.usuarios.create({ data: { nombre: `${PREFIJO} Usuario`, rol: "EMPLEADO", claveHash: "x" } })).id;
});

beforeEach(async () => {
  await cerrarCualquierAbierta();
  // Cualquier pendiente ajeno a la prueba se asigna a una caja previa (o se ignora si no hay).
  const previa = ctx.cajasPrevias[0] ?? null;
  if (previa) {
    await prisma.pagosventa.updateMany({ where: { cajaId: null, medio: { esEfectivo: true } }, data: { cajaId: previa } });
    await prisma.gastos.updateMany({ where: { cajaId: null, afectaCaja: true, medio: { esEfectivo: true } }, data: { cajaId: previa } });
    await prisma.movimientoscaja.updateMany({ where: { cajaId: null }, data: { cajaId: previa } });
  }
});

afterAll(async () => {
  await cerrarCualquierAbierta();
  await limpiar();
  await prisma.$disconnect();
});

describe("caja", () => {
  it("caso del PDF: venta de 2.000 sin caja queda pendiente y al abrir con 10.000 el esperado es 12.000", async () => {
    await vender(2000);
    const antes = await estadoActual();
    expect(antes.caja).toBeNull();
    expect(antes.pendientes).toMatchObject({ cantidad: 1, monto: 2000 });
    const r = await abrirCaja(10000, ctx.usuarioId);
    expect(r.pendientesAsignados).toEqual({ cantidad: 1, monto: 2000 });
    const despues = await estadoActual();
    expect(despues.esperado).toBe(12000);
    expect(despues.pendientes).toEqual({ cantidad: 0, monto: 0 });
  });

  it("dos aperturas simultáneas: una sola pasa", async () => {
    const r = await Promise.allSettled([abrirCaja(0, ctx.usuarioId), abrirCaja(0, ctx.usuarioId)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((r.find((x) => x.status === "rejected") as PromiseRejectedResult).reason).toMatchObject({ status: 409 });
  });

  it("retiros e ingresos ajustan el esperado; sin caja abierta dan 409", async () => {
    await expect(registrarMovimientoCaja({ tipo: "RETIRO", monto: 100, motivo: "x" }, ctx.usuarioId)).rejects.toMatchObject({ status: 409 });
    await abrirCaja(5000, ctx.usuarioId);
    await registrarMovimientoCaja({ tipo: "RETIRO", monto: 3000, motivo: "Retiro del dueño" }, ctx.usuarioId);
    await registrarMovimientoCaja({ tipo: "INGRESO", monto: 500, motivo: "Cambio" }, ctx.usuarioId);
    await vender(1000, ctx.tarjeta);
    expect((await estadoActual()).esperado).toBe(2500);
  });

  it("un retiro mayor al efectivo disponible da 400 y no cambia la caja; por el total justo pasa", async () => {
    await abrirCaja(5000, ctx.usuarioId);
    await vender(1000, ctx.tarjeta);
    await expect(registrarMovimientoCaja({ tipo: "RETIRO", monto: 5001, motivo: "x" }, ctx.usuarioId)).rejects.toMatchObject({ status: 400 });
    expect((await estadoActual()).esperado).toBe(5000);
    await registrarMovimientoCaja({ tipo: "RETIRO", monto: 5000, motivo: "x" }, ctx.usuarioId);
    expect((await estadoActual()).esperado).toBe(0);
  });

  it("dos retiros simultáneos no dejan la caja en negativo", async () => {
    await abrirCaja(5000, ctx.usuarioId);
    const retiro = () => registrarMovimientoCaja({ tipo: "RETIRO", monto: 3000, motivo: "x" }, ctx.usuarioId);
    const r = await Promise.allSettled([retiro(), retiro()]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((await estadoActual()).esperado).toBe(2000);
  });

  it("cierre a ciegas: diferencia sin motivo da 400; con motivo guarda la foto y el retiro, y la siguiente propone lo que quedó", async () => {
    // La venta se hace antes de abrir: queda pendiente y la apertura la absorbe (no depende de la Tarea 5).
    await vender(2000);
    const { caja } = await abrirCaja(1000, ctx.usuarioId);
    await expect(cerrarCaja({ contado: 2900, quedaParaManana: 500 }, ctx.usuarioId)).rejects.toMatchObject({ status: 400 });
    const r = await cerrarCaja({ contado: 2900, motivo: "Faltan 100", quedaParaManana: 500 }, ctx.usuarioId);
    expect(r).toMatchObject({ esperado: 3000, contado: 2900, diferencia: -100, retiro: 2400 });
    const detalle = await detalleCaja(caja.id);
    expect(detalle.movimientos.map((m) => [m.tipo, m.monto])).toContainEqual(["RETIRO_CIERRE", 2400]);
    expect(detalle.cerradaEn).not.toBeNull();
    const estado = await estadoActual();
    expect(estado.caja).toBeNull();
    expect(estado.fondoPropuesto).toBe(500);
    const siguiente = await abrirCaja(700, ctx.usuarioId);
    expect(siguiente.caja.ajusteApertura).toBe(200);
  });

  it("una venta en efectivo después del cierre pasa a la caja siguiente", async () => {
    await abrirCaja(0, ctx.usuarioId);
    await cerrarCaja({ contado: 0, quedaParaManana: 0 }, ctx.usuarioId);
    await vender(3000);
    expect((await estadoActual()).pendientes.monto).toBe(3000);
    await abrirCaja(0, ctx.usuarioId);
    expect((await estadoActual()).esperado).toBe(3000);
  });
});

describe("enganches", () => {
  it("anular una venta de una caja cerrada genera una devolución en la caja abierta; de la abierta solo baja el esperado", async () => {
    await abrirCaja(0, ctx.usuarioId);
    const vieja = await vender(2000);
    await cerrarCaja({ contado: 2000, quedaParaManana: 0 }, ctx.usuarioId);
    const { caja } = await abrirCaja(0, ctx.usuarioId);
    const nueva = await vender(1000);
    expect((await estadoActual()).esperado).toBe(1000);
    await anularVenta(nueva, "x", ctx.usuarioId);
    expect((await estadoActual()).esperado).toBe(0);
    // Sin efectivo no se puede devolver: no cambia ni la venta, ni el stock, ni la caja.
    const stock = async () => (await prisma.productos.findUniqueOrThrow({ where: { id: `${PREFIJO}-A` } })).stock;
    const antes = await stock();
    await expect(anularVenta(vieja, "x", ctx.usuarioId)).rejects.toMatchObject({ status: 409 });
    expect((await prisma.ventas.findUniqueOrThrow({ where: { id: vieja } })).estado).toBe("ACTIVA");
    expect(await stock()).toBe(antes);
    expect((await estadoActual()).esperado).toBe(0);
    await registrarMovimientoCaja({ tipo: "INGRESO", monto: 2000, motivo: "Para devolver" }, ctx.usuarioId);
    await anularVenta(vieja, "x", ctx.usuarioId);
    expect((await estadoActual()).esperado).toBe(0);
    const detalle = await detalleCaja(caja.id);
    expect(detalle.movimientos.map((m) => [m.tipo, m.monto, m.ventaId])).toContainEqual(["DEVOLUCION", 2000, vieja]);
  });

  it("sin caja abierta no se puede devolver el efectivo de una caja cerrada; una venta pendiente sí se anula", async () => {
    await abrirCaja(0, ctx.usuarioId);
    const id = await vender(1000);
    await cerrarCaja({ contado: 1000, quedaParaManana: 0 }, ctx.usuarioId);
    await expect(anularVenta(id, "x", ctx.usuarioId)).rejects.toMatchObject({ status: 409 });
    const pendiente = await vender(1000);
    await anularVenta(pendiente, "x", ctx.usuarioId);
    expect((await estadoActual()).pendientes.monto).toBe(0);
  });

  it("si el efectivo de la venta ya se retiró, no se puede anular ni pasar a tarjeta", async () => {
    await abrirCaja(0, ctx.usuarioId);
    const id = await vender(2000);
    await registrarMovimientoCaja({ tipo: "RETIRO", monto: 2000, motivo: "x" }, ctx.usuarioId);
    await expect(anularVenta(id, "x", ctx.usuarioId)).rejects.toMatchObject({ status: 409 });
    await expect(modificarVenta(id, { pagos: [{ medioId: ctx.tarjeta, monto: 2000 }] }, ctx.usuarioId)).rejects.toMatchObject({ status: 409 });
    await modificarVenta(id, { pagos: [{ medioId: ctx.efectivo, monto: 2000 }], factura: { email: "a@b.com" } }, ctx.usuarioId);
    expect((await estadoActual()).esperado).toBe(0);
  });

  it("anulación y retiro simultáneos no dejan la caja en negativo", async () => {
    for (let i = 0; i < 8; i++) {
      await cerrarCualquierAbierta();
      await abrirCaja(0, ctx.usuarioId);
      const id = await vender(2000);
      await Promise.allSettled([anularVenta(id, "x", ctx.usuarioId), registrarMovimientoCaja({ tipo: "RETIRO", monto: 2000, motivo: "x" }, ctx.usuarioId)]);
      expect((await estadoActual()).esperado).toBe(0);
    }
  });

  it("no se pueden cambiar los pagos de una venta cuyo efectivo está en una caja cerrada", async () => {
    await abrirCaja(0, ctx.usuarioId);
    const id = await vender(1000);
    await cerrarCaja({ contado: 1000, quedaParaManana: 0 }, ctx.usuarioId);
    await expect(modificarVenta(id, { pagos: [{ medioId: ctx.tarjeta, monto: 1000 }] }, ctx.usuarioId)).rejects.toMatchObject({ status: 409 });
  });

  it("gasto en efectivo que descuenta resta del esperado; si no descuenta, no", async () => {
    await abrirCaja(5000, ctx.usuarioId);
    const fecha = new Date();
    await prisma.gastos.create({ data: { nombre: `${PREFIJO} gasto 1`, tipo: "Otros", fecha, total: 700, medioId: ctx.efectivo, afectaCaja: true, cajaId: (await estadoActual()).caja!.id } });
    await prisma.gastos.create({ data: { nombre: `${PREFIJO} gasto 2`, tipo: "Otros", fecha, total: 300, medioId: ctx.efectivo, afectaCaja: false } });
    expect((await estadoActual()).esperado).toBe(4300);
  });
});

describe("ventas simultáneas con el cierre", () => {
  it("cada venta en efectivo queda en la foto del cierre o pendiente, nunca en una caja ya cerrada sin contar", async () => {
    for (let i = 0; i < 12; i++) {
      const { caja } = await abrirCaja(0, ctx.usuarioId);
      const [cierre] = await Promise.allSettled([cerrarCaja({ contado: 0, motivo: "carrera", quedaParaManana: 0 }, ctx.usuarioId), vender(1000)]);
      // Si MySQL abortó el cierre por un bloqueo cruzado, se cierra ahora: la regla a verificar es la misma.
      if (cierre.status === "rejected") await cerrarCaja({ contado: 0, motivo: "carrera", quedaParaManana: 0 }, ctx.usuarioId);
      const cerrada = await prisma.cajas.findUniqueOrThrow({ where: { id: caja.id } });
      const enCaja = await prisma.pagosventa.aggregate({ _sum: { monto: true }, where: { cajaId: caja.id, venta: { estado: "ACTIVA" } } });
      // Lo que quedó asignado a la caja tiene que coincidir con lo que su cierre contó como esperado.
      expect(enCaja._sum.monto ?? 0).toBe(cerrada.esperado ?? 0);
      await prisma.pagosventa.updateMany({ where: { cajaId: null, medio: { esEfectivo: true } }, data: { cajaId: ctx.cajasPrevias[0] } });
    }
  });
});

describe("ventas simultáneas con la apertura", () => {
  it("una venta en efectivo que coincide con la apertura no queda pendiente con la caja ya abierta", async () => {
    for (let i = 0; i < 12; i++) {
      const [apertura] = await Promise.allSettled([abrirCaja(0, ctx.usuarioId), vender(1000)]);
      if (apertura.status === "rejected") await abrirCaja(0, ctx.usuarioId);
      const estado = await estadoActual();
      expect(estado.caja).not.toBeNull();
      expect(estado.pendientes.cantidad).toBe(0);
      await cerrarCaja({ contado: 0, motivo: "prueba", quedaParaManana: 0 }, ctx.usuarioId);
    }
  });
});
