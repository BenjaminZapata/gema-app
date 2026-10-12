// Totales para el panel "Resumen" de Ventas. Las ventas anuladas nunca suman.
import type { VentaLectura } from "@/types/ventas";

export function ventasActivas(ventas: VentaLectura[]): VentaLectura[] {
  return ventas.filter((v) => v.estado === "ACTIVA");
}

const mismoDia = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function resumenDelDia(
  ventas: VentaLectura[],
  medios: { id: string | number; nombre: string; esCuentaCorriente?: boolean }[],
  hoy = new Date(),
  gastosPorMedio: { medioId: number; total: number }[] = [],
  cobrosPorMedio: { medioId: number; total: number }[] = []
) {
  const delDia = ventasActivas(ventas).filter((v) => mismoDia(new Date(v.fecha), hoy));
  // Lo fiado no es plata que entró: el renglón de cuenta corriente no suma al total ni al desglose.
  const cuenta = new Set(medios.filter((m) => m.esCuentaCorriente).map((m) => Number(m.id)));
  const porMedio = new Map<number, number>();
  let fiado = 0;
  delDia.forEach((v) =>
    v.pagos.forEach((p) => {
      if (cuenta.has(p.medio.id)) fiado += p.monto;
      else porMedio.set(p.medio.id, (porMedio.get(p.medio.id) ?? 0) + p.monto);
    })
  );
  // Gastos del día que afectan caja: restan del balance de su medio de pago (efectivo o digital).
  gastosPorMedio.forEach((g) => porMedio.set(g.medioId, (porMedio.get(g.medioId) ?? 0) - g.total));
  // Cobros de cuenta corriente del día: suman al balance de su medio.
  cobrosPorMedio.forEach((c) => porMedio.set(c.medioId, (porMedio.get(c.medioId) ?? 0) + c.total));
  return {
    total: delDia.reduce((s, v) => s + v.total, 0) - fiado,
    porMedio: medios
      .filter((m) => porMedio.has(Number(m.id)))
      .map((m) => ({ id: Number(m.id), nombre: m.nombre, total: porMedio.get(Number(m.id)) ?? 0 })),
  };
}

export const claveMes = (fecha: Date) => `${fecha.getFullYear()}-${fecha.getMonth()}`;

export function totalesPorMesYMedio(ventas: VentaLectura[]) {
  const porMes: Record<string, number> = {};
  const porMesYMedio: Record<string, Record<number, number>> = {};
  ventasActivas(ventas).forEach((v) => {
    const clave = claveMes(new Date(v.fecha));
    porMes[clave] = (porMes[clave] ?? 0) + v.total;
    porMesYMedio[clave] = porMesYMedio[clave] ?? {};
    v.pagos.forEach((p) => {
      porMesYMedio[clave][p.medio.id] = (porMesYMedio[clave][p.medio.id] ?? 0) + p.monto;
    });
  });
  return { porMes, porMesYMedio };
}

// Los gráficos salen de los detalles de cada venta (nombre y categoría incluidos), no de la lista de
// productos activos: un producto dado de baja sigue sumando lo que vendió.
export function totalesPorCategoria(ventas: VentaLectura[], categorias: { id: number; nombre: string }[]) {
  const totales = new Map<number, number>();
  ventasActivas(ventas).forEach((v) =>
    v.detalles.forEach((d) => totales.set(d.categoria, (totales.get(d.categoria) ?? 0) + d.subtotal))
  );
  return [...totales].map(([id, value]) => ({ id, label: categorias.find((c) => c.id === id)?.nombre ?? String(id), value }));
}

export function totalesPorProducto(ventas: VentaLectura[]) {
  const totales = new Map<string, { nombre: string; unidades: number; value: number }>();
  ventasActivas(ventas).forEach((v) =>
    v.detalles.forEach((d) => {
      const t = totales.get(d.productocodigo) ?? { nombre: d.nombre, unidades: 0, value: 0 };
      t.unidades += d.cantidad;
      t.value += d.subtotal;
      totales.set(d.productocodigo, t);
    })
  );
  return [...totales].map(([id, t]) => ({
    id,
    label: `${t.nombre.length > 30 ? t.nombre.substring(0, 27) + "..." : t.nombre} (${t.unidades})`,
    value: t.value,
  }));
}
