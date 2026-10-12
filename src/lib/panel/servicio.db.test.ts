// Integración contra gema_dev (npm run test:db). Usa fechas de 2001 y el prefijo PRUEBA-F6; limpia todo al terminar.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { validarRango, type Rango } from "./calculos";
import { armarPanel } from "./servicio";

const P = "PRUEBA-F6";
const CFG = { horaCierre: "20:30", horaApertura: "07:00", umbralBajasMes: 3 };
const ctx = { usuarioId: 0, efectivo: 0, mp: 0, cuenta: 0, clienteId: 0 };
const rango = (desde: string, hasta: string) => validarRango(desde, hasta) as Rango;

async function limpiar() {
  const ventas = (await prisma.ventas.findMany({ where: { detalles: { some: { productocodigo: { startsWith: P } } } }, select: { id: true } })).map((v) => v.id);
  const clientes = (await prisma.clientes.findMany({ where: { nombre: { startsWith: P } }, select: { id: true } })).map((c) => c.id);
  await prisma.movimientoscliente.deleteMany({ where: { clienteId: { in: clientes } } });
  await prisma.pagosventa.deleteMany({ where: { ventaId: { in: ventas } } });
  await prisma.detalledeventas.deleteMany({ where: { ventacodigo: { in: ventas } } });
  await prisma.ventas.deleteMany({ where: { id: { in: ventas } } });
  await prisma.clientes.deleteMany({ where: { id: { in: clientes } } });
  await prisma.movimientosstock.deleteMany({ where: { productoId: { startsWith: P } } });
  await prisma.gastos.deleteMany({ where: { nombre: { startsWith: P } } });
  await prisma.productos.deleteMany({ where: { id: { startsWith: P } } });
  await prisma.mediosdepago.deleteMany({ where: { nombre: { startsWith: P } } });
  await prisma.usuarios.deleteMany({ where: { nombre: { startsWith: P } } });
}

type Linea = { p: "A" | "B"; cant: number; precio: number; costo: number };
async function venta(fecha: string, lineas: Linea[], pagos: { medioId: number; monto: number }[], extra: { anulada?: boolean; clienteId?: number } = {}) {
  return prisma.ventas.create({
    data: {
      total: lineas.reduce((s, l) => s + l.cant * l.precio, 0),
      fecha: new Date(fecha),
      usuarioId: ctx.usuarioId,
      estado: extra.anulada ? "ANULADA" : "ACTIVA",
      clienteId: extra.clienteId ?? null,
      detalles: { create: lineas.map((l) => ({ productocodigo: `${P}-${l.p}`, cantidad: l.cant, preciounitario: l.precio, subtotal: l.cant * l.precio, costounitario: l.costo })) },
      pagos: { create: pagos },
    },
  });
}

async function baja(fecha: string, p: "A" | "B", cantidad: number, tipo: "RECUENTO" | "ROTURA_PERDIDA" | "CORRECCION") {
  await prisma.movimientosstock.create({ data: { productoId: `${P}-${p}`, tipo, cantidad, stockAnterior: 100, stockNuevo: 100 + cantidad, usuarioId: ctx.usuarioId, fecha: new Date(fecha) } });
}

const A = (cant: number): Linea => ({ p: "A", cant, precio: 1000, costo: 100 });
const B = (cant: number): Linea => ({ p: "B", cant, precio: 600, costo: 500 });

beforeAll(async () => {
  await limpiar();
  const categoria = await prisma.categorias.findFirstOrThrow();
  const proveedor = await prisma.proveedor.findFirstOrThrow();
  for (const [id, nombre, costo, precio] of [["A", "Libro A", 100, 1000], ["B", "Libro B", 500, 600]] as const) {
    await prisma.productos.create({
      data: { id: `${P}-${id}`, nombre: `${P} ${nombre}`, categoria: categoria.id, proveedor: proveedor.id, preciocompra: costo, precioventa: precio, stock: 100, stockminimo: 0, tiendaonline: 0, fechamodificacion: new Date() },
    });
  }
  ctx.usuarioId = (await prisma.usuarios.create({ data: { nombre: `${P} Empleado`, rol: "EMPLEADO", claveHash: "x" } })).id;
  ctx.efectivo = (await prisma.mediosdepago.create({ data: { nombre: `${P} Efectivo`, esEfectivo: true } })).id;
  ctx.mp = (await prisma.mediosdepago.create({ data: { nombre: `${P} MercadoPago` } })).id;
  ctx.cuenta = (await prisma.mediosdepago.create({ data: { nombre: `${P} Cuenta`, esCuentaCorriente: true } })).id;
  ctx.clienteId = (await prisma.clientes.create({ data: { nombre: `${P} Cliente`, telefono: "1", limiteCredito: 10000, creadoEn: new Date() } })).id;

  await venta("2001-09-10T15:00:00Z", [A(3)], [{ medioId: ctx.mp, monto: 3000 }]);
  await venta("2001-09-11T15:00:00Z", [B(1)], [{ medioId: ctx.mp, monto: 600 }]);
  await venta("2001-09-12T15:00:00Z", [A(1)], [{ medioId: ctx.efectivo, monto: 1000 }]);
  await venta("2001-09-13T15:00:00Z", [A(10)], [{ medioId: ctx.efectivo, monto: 10000 }], { anulada: true });
  await venta("2001-09-20T15:00:00Z", [B(2)], [{ medioId: ctx.cuenta, monto: 1200 }], { clienteId: ctx.clienteId });
  // 30/09 23:30 en Argentina = 01/10 02:30 UTC: es de septiembre.
  await venta("2001-10-01T02:30:00Z", [A(1)], [{ medioId: ctx.mp, monto: 1000 }]);
  // Cobro del fiado en octubre.
  await prisma.movimientoscliente.create({
    data: { clienteId: ctx.clienteId, tipo: "PAGO", monto: -1200, saldoNuevo: 0, medioId: ctx.efectivo, usuarioId: ctx.usuarioId, fecha: new Date("2001-10-05T15:00:00Z") },
  });
  await prisma.gastos.create({ data: { nombre: `${P} Luz`, tipo: "Servicios", fecha: new Date("2001-09-15"), total: 500, usuarioId: ctx.usuarioId, medioId: ctx.mp, afectaCaja: false } });
  await prisma.gastos.create({ data: { nombre: `${P} Envío`, tipo: "Envíos", fecha: new Date("2001-09-16"), total: 200, usuarioId: ctx.usuarioId, medioId: ctx.efectivo, afectaCaja: true } });

  // Los gastos guardan el día como medianoche UTC (así los crea la API): el del 1/10 es de octubre.
  await prisma.gastos.create({ data: { nombre: `${P} Alquiler`, tipo: "Alquiler", fecha: new Date("2001-10-01"), total: 1000, usuarioId: ctx.usuarioId, medioId: ctx.mp, afectaCaja: false } });

  await baja("2001-08-31T15:00:00Z", "A", -1, "CORRECCION"); // agosto: no se lista en septiembre
  await baja("2001-09-14T15:00:00Z", "A", -5, "CORRECCION"); // 12:00: recurrente
  await baja("2001-09-14T16:00:00Z", "B", -2, "RECUENTO"); // 13:00: faltante en recuento
  await baja("2001-09-15T09:30:00Z", "B", -1, "ROTURA_PERDIDA"); // 06:30: fuera de horario (B suma 3: no es recurrente)
});

afterAll(async () => {
  await limpiar();
  await prisma.$disconnect();
});

describe("armarPanel", () => {
  it("septiembre: cobrado, costo de lo vendido, gastos, ticket y medio líder (criterio 3 del PDF)", async () => {
    const p = await armarPanel(rango("2001-09-01", "2001-09-30"), CFG);
    expect(p.kpis).toEqual({
      ventasTotales: 5600,
      gastosTotales: 700,
      costoVendido: 2000,
      gananciaNeta: 2900,
      cantidadVentas: 5,
      ticketPromedio: 1360,
      medioLider: { medioId: ctx.mp, nombre: `${P} MercadoPago`, transacciones: 3, porcentaje: 75, monto: 4600 },
    });
  });

  it("septiembre: ranking sin la anulada", async () => {
    const p = await armarPanel(rango("2001-09-01", "2001-09-30"), CFG);
    expect(p.top10).toEqual([
      { id: `${P}-A`, nombre: `${P} Libro A`, unidades: 5, ingreso: 5000, margen: 4500 },
      { id: `${P}-B`, nombre: `${P} Libro B`, unidades: 3, ingreso: 1800, margen: 300 },
    ]);
    expect(p.destacados.unidades?.id).toBe(`${P}-A`);
    expect(p.destacados.ganancia?.id).toBe(`${P}-A`);
  });

  it("septiembre: alertas con usuario, hora y unidades (criterio 2 del PDF)", async () => {
    const p = await armarPanel(rango("2001-09-01", "2001-09-30"), CFG);
    expect(p.alertas.map((a) => [a.producto.id, a.tipo, a.unidades, a.etiquetas])).toEqual([
      [`${P}-B`, "ROTURA_PERDIDA", 1, ["FUERA_DE_HORARIO"]],
      [`${P}-B`, "RECUENTO", 2, ["FALTANTE_RECUENTO"]],
      [`${P}-A`, "CORRECCION", 5, ["RECURRENTE"]],
    ]);
    expect(p.alertas[2]).toMatchObject({ usuario: `${P} Empleado`, fecha: "2001-09-14T15:00:00.000Z" });
  });

  it("octubre: el cobro del fiado suma a ventas y al medio líder sin costo; la venta de las 23:30 del 30/09 no está", async () => {
    const p = await armarPanel(rango("2001-10-01", "2001-10-31"), CFG);
    expect(p.kpis).toEqual({
      ventasTotales: 1200,
      gastosTotales: 1000,
      costoVendido: 0,
      gananciaNeta: 200,
      cantidadVentas: 0,
      ticketPromedio: 0,
      medioLider: { medioId: ctx.efectivo, nombre: `${P} Efectivo`, transacciones: 1, porcentaje: 100, monto: 1200 },
    });
    expect(p.top10).toEqual([]);
    expect(p.destacados).toEqual({ unidades: null, ganancia: null });
  });

  it("el rango recorta todos los bloques (criterio 1 del PDF) y un rango vacío da todo en 0", async () => {
    const p = await armarPanel(rango("2001-09-01", "2001-09-10"), CFG);
    expect(p.kpis).toMatchObject({ ventasTotales: 3000, gastosTotales: 0, costoVendido: 300, cantidadVentas: 1 });
    expect(p.top10.map((x) => [x.id, x.unidades])).toEqual([[`${P}-A`, 3]]);
    expect(p.alertas).toEqual([]);
    const vacio = await armarPanel(rango("2001-01-01", "2001-01-31"), CFG);
    expect(vacio.kpis).toEqual({ ventasTotales: 0, gastosTotales: 0, costoVendido: 0, gananciaNeta: 0, cantidadVentas: 0, ticketPromedio: 0, medioLider: null });
  });
});
