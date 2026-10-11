// Totales para el panel "Resumen" de Ventas. Las ventas anuladas nunca suman.
import type { VentaLectura } from "@/types/ventas";

export function ventasActivas(ventas: VentaLectura[]): VentaLectura[] {
  return ventas.filter((v) => v.estado === "ACTIVA");
}

const mismoDia = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function resumenDelDia(
  ventas: VentaLectura[],
  medios: { id: string | number; nombre: string }[],
  hoy = new Date()
) {
  const delDia = ventasActivas(ventas).filter((v) => mismoDia(new Date(v.fecha), hoy));
  const porMedio = new Map<number, number>();
  delDia.forEach((v) => v.pagos.forEach((p) => porMedio.set(p.medio.id, (porMedio.get(p.medio.id) ?? 0) + p.monto)));
  return {
    total: delDia.reduce((s, v) => s + v.total, 0),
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
