// Arma el panel de Inicio: consultas agregadas en la base y reglas puras de ./calculos.
import { prisma } from "@/lib/prisma";
import { leerConfiguracion } from "@/lib/caja/servicio";
import type { Configuracion } from "@/types/caja";
import type { Panel } from "@/types/panel";
import { calcularKpis, combinarPorMedio, etiquetarAlertas, mesesDelRango, rankingProductos, sumarDias, type Rango, type TotalPorMedio } from "./calculos";

const AJUSTES_MANUALES = ["RECUENTO", "ROTURA_PERDIDA", "CORRECCION"] as const;

interface FilaCruda {
  id: string;
  nombre: string;
  unidades: unknown;
  ingreso: unknown;
  costo: unknown;
}

export async function armarPanel(r: Rango, cfg?: Configuracion): Promise<Panel> {
  const fecha = { gte: r.inicio, lt: r.fin };
  const ventaActiva = { estado: "ACTIVA" as const, fecha };
  const meses = mesesDelRango(r);
  // La fecha de un gasto es un día guardado como medianoche UTC (no un instante): se filtra por días, no por hora Argentina.
  const diasDeGastos = { gte: new Date(`${r.desde}T00:00:00.000Z`), lt: new Date(`${sumarDias(r.hasta, 1)}T00:00:00.000Z`) };

  const [ventas, pagos, cobros, gastos, productos, bajas, config] = await Promise.all([
    prisma.ventas.aggregate({ _sum: { total: true }, _count: { _all: true }, where: ventaActiva }),
    prisma.pagosventa.groupBy({
      by: ["medioId"],
      _sum: { monto: true },
      _count: { _all: true },
      where: { venta: ventaActiva, medio: { esCuentaCorriente: false } },
    }),
    prisma.movimientoscliente.groupBy({ by: ["medioId"], _sum: { monto: true }, _count: { _all: true }, where: { tipo: "PAGO", fecha, medioId: { not: null } } }),
    prisma.gastos.aggregate({ _sum: { total: true }, where: { fecha: diasDeGastos } }),
    prisma.$queryRaw<FilaCruda[]>`
      SELECT d.productocodigo AS id, p.nombre AS nombre,
             SUM(d.cantidad) AS unidades, SUM(d.subtotal) AS ingreso, SUM(d.costounitario * d.cantidad) AS costo
      FROM detalledeventas d
      JOIN ventas v ON v.id = d.ventacodigo
      JOIN productos p ON p.id = d.productocodigo
      WHERE v.estado = 'ACTIVA' AND v.fecha >= ${r.inicio} AND v.fecha < ${r.fin}
      GROUP BY d.productocodigo, p.nombre`,
    prisma.movimientosstock.findMany({
      where: { tipo: { in: [...AJUSTES_MANUALES] }, cantidad: { lt: 0 }, fecha: { gte: meses.inicio, lt: meses.fin } },
      include: { producto: { select: { nombre: true } }, usuario: { select: { nombre: true } } },
    }),
    cfg ? Promise.resolve(cfg) : leerConfiguracion(),
  ]);

  const ids = [...new Set([...pagos.map((p) => p.medioId), ...cobros.map((c) => c.medioId as number)])];
  const nombres = new Map((await prisma.mediosdepago.findMany({ where: { id: { in: ids } }, select: { id: true, nombre: true } })).map((m) => [m.id, m.nombre]));
  const deVentas: TotalPorMedio[] = pagos.map((p) => ({ medioId: p.medioId, nombre: nombres.get(p.medioId) ?? "", transacciones: p._count._all, monto: p._sum.monto ?? 0 }));
  // Los cobros de deuda se guardan con monto negativo (bajan la deuda).
  const deDeudas: TotalPorMedio[] = cobros.map((c) => ({ medioId: c.medioId as number, nombre: nombres.get(c.medioId as number) ?? "", transacciones: c._count._all, monto: -(c._sum.monto ?? 0) }));

  const filas = productos.map((f) => ({ id: f.id, nombre: f.nombre, unidades: Number(f.unidades), ingreso: Number(f.ingreso), costo: Number(f.costo) }));
  const kpis = calcularKpis({
    cobradoVentas: deVentas.reduce((s, m) => s + m.monto, 0),
    cobradoDeudas: deDeudas.reduce((s, m) => s + m.monto, 0),
    gastosTotales: gastos._sum.total ?? 0,
    costoVendido: filas.reduce((s, f) => s + f.costo, 0),
    cantidadVentas: ventas._count._all,
    sumaTotalesVentas: ventas._sum.total ?? 0,
    porMedio: combinarPorMedio(deVentas, deDeudas),
  });

  const alertas = etiquetarAlertas(
    bajas.map((b) => ({
      id: b.id,
      fecha: b.fecha,
      productoId: b.productoId,
      producto: b.producto.nombre,
      usuario: b.usuario.nombre,
      tipo: b.tipo as (typeof AJUSTES_MANUALES)[number],
      cantidad: b.cantidad,
    })),
    r,
    config
  );

  return { desde: r.desde, hasta: r.hasta, kpis, ...rankingProductos(filas), alertas };
}
