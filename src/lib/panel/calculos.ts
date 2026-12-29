// Reglas del panel sin dependencias de la base: rango de fechas, KPIs, ranking de productos y alertas de stock.
import { horaArgentina } from "@/lib/caja/calculos";
import { diaArgentina } from "@/lib/ventas/facturacion";
import type { Configuracion } from "@/types/caja";
import type { AlertaStock, EtiquetaAlerta, Kpis, MedioLider, ProductoPanel } from "@/types/panel";

export const MAX_DIAS_RANGO = 366;
export const MAX_ALERTAS = 200;
const DIA_MS = 24 * 60 * 60 * 1000;

export const TEXTO_ETIQUETA: Record<EtiquetaAlerta, string> = {
  RECURRENTE: "Bajas recurrentes",
  FUERA_DE_HORARIO: "Fuera de horario",
  FALTANTE_RECUENTO: "Faltante en recuento",
};

// ---------- Rango ----------

function esDia(texto: unknown): texto is string {
  if (typeof texto !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const d = new Date(`${texto}T12:00:00Z`);
  // "2026-02-30" se convierte en 2 de marzo: la vuelta a texto lo detecta.
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === texto;
}

export function sumarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Comienzo de un día en Argentina (UTC−3, sin horario de verano).
export const inicioDelDia = (dia: string) => new Date(`${dia}T00:00:00.000-03:00`);

export interface Rango {
  desde: string;
  hasta: string;
  inicio: Date;
  fin: Date;
}

export function validarRango(desde: unknown, hasta: unknown): Rango | { error: string } {
  if (!esDia(desde) || !esDia(hasta)) return { error: "Fecha inválida" };
  if (desde > hasta) return { error: "La fecha DESDE no puede ser posterior a HASTA" };
  if ((Date.parse(hasta) - Date.parse(desde)) / DIA_MS + 1 > MAX_DIAS_RANGO) return { error: "El rango no puede superar 366 días" };
  return { desde, hasta, inicio: inicioDelDia(desde), fin: inicioDelDia(sumarDias(hasta, 1)) };
}

export type Preajuste = "HOY" | "SEMANA" | "MES" | "ULTIMOS_30";

export function preajuste(p: Preajuste, hoy: string): { desde: string; hasta: string } {
  switch (p) {
    case "HOY":
      return { desde: hoy, hasta: hoy };
    case "SEMANA": {
      const diaSemana = new Date(`${hoy}T12:00:00Z`).getUTCDay(); // 0 = domingo
      return { desde: sumarDias(hoy, -((diaSemana + 6) % 7)), hasta: hoy };
    }
    case "MES":
      return { desde: `${hoy.slice(0, 8)}01`, hasta: hoy };
    case "ULTIMOS_30":
      return { desde: sumarDias(hoy, -29), hasta: hoy };
  }
}

// Las bajas recurrentes se miden por mes calendario completo: se consultan los meses que toca el rango.
export function mesesDelRango(r: { desde: string; hasta: string }): { inicio: Date; fin: Date } {
  const [anio, mes] = r.hasta.split("-").map(Number);
  const siguiente = mes === 12 ? `${anio + 1}-01-01` : `${anio}-${String(mes + 1).padStart(2, "0")}-01`;
  return { inicio: inicioDelDia(`${r.desde.slice(0, 8)}01`), fin: inicioDelDia(siguiente) };
}

// ---------- KPIs ----------

export interface TotalPorMedio {
  medioId: number;
  nombre: string;
  transacciones: number;
  monto: number;
}

// Une los pagos de ventas y los cobros de deuda del mismo medio.
export function combinarPorMedio(...listas: TotalPorMedio[][]): TotalPorMedio[] {
  const porId = new Map<number, TotalPorMedio>();
  listas.flat().forEach((f) => {
    const previo = porId.get(f.medioId);
    porId.set(f.medioId, previo ? { ...previo, transacciones: previo.transacciones + f.transacciones, monto: previo.monto + f.monto } : { ...f });
  });
  return [...porId.values()];
}

export function medioLider(filas: TotalPorMedio[]): MedioLider | null {
  const total = filas.reduce((s, f) => s + f.transacciones, 0);
  if (total === 0) return null;
  const [l] = filas.filter((f) => f.transacciones > 0).sort((a, b) => b.transacciones - a.transacciones || b.monto - a.monto || a.medioId - b.medioId);
  return { medioId: l.medioId, nombre: l.nombre, transacciones: l.transacciones, porcentaje: Math.round((100 * l.transacciones) / total), monto: l.monto };
}

export interface DatosKpis {
  cobradoVentas: number; // pagos de ventas activas del rango, sin cuenta corriente
  cobradoDeudas: number; // cobros de deuda del rango (positivo)
  gastosTotales: number;
  costoVendido: number;
  cantidadVentas: number;
  sumaTotalesVentas: number;
  porMedio: TotalPorMedio[];
}

export function calcularKpis(d: DatosKpis): Kpis {
  const ventasTotales = d.cobradoVentas + d.cobradoDeudas;
  return {
    ventasTotales,
    gastosTotales: d.gastosTotales,
    costoVendido: d.costoVendido,
    gananciaNeta: ventasTotales - d.costoVendido - d.gastosTotales,
    cantidadVentas: d.cantidadVentas,
    ticketPromedio: d.cantidadVentas ? Math.round(d.sumaTotalesVentas / d.cantidadVentas) : 0,
    medioLider: medioLider(d.porMedio),
  };
}

// ---------- Productos ----------

export interface FilaProducto {
  id: string;
  nombre: string;
  unidades: number;
  ingreso: number;
  costo: number;
}

const porMargen = (a: ProductoPanel, b: ProductoPanel) => b.margen - a.margen || b.unidades - a.unidades || a.nombre.localeCompare(b.nombre);
const porUnidades = (a: ProductoPanel, b: ProductoPanel) => b.unidades - a.unidades || b.margen - a.margen || a.nombre.localeCompare(b.nombre);

export function rankingProductos(filas: FilaProducto[]) {
  const productos: ProductoPanel[] = filas.map((f) => ({ id: f.id, nombre: f.nombre, unidades: f.unidades, ingreso: f.ingreso, margen: f.ingreso - f.costo }));
  const top = [...productos].sort(porMargen);
  return {
    destacados: { unidades: [...productos].sort(porUnidades)[0] ?? null, ganancia: top[0] ?? null },
    top10: top.slice(0, 10),
  };
}

// ---------- Alertas de stock ----------

export interface BajaManual {
  id: number;
  fecha: Date;
  productoId: string;
  producto: string;
  usuario: string;
  tipo: "RECUENTO" | "ROTURA_PERDIDA" | "CORRECCION";
  cantidad: number; // negativa
}

// `bajas` trae los meses completos que toca el rango (ver mesesDelRango); se listan solo las del rango.
export function etiquetarAlertas(
  bajas: BajaManual[],
  rango: { inicio: Date; fin: Date },
  h: Pick<Configuracion, "horaApertura" | "horaCierre" | "umbralBajasMes">
): AlertaStock[] {
  const negativas = bajas.filter((b) => b.cantidad < 0);
  const claveMes = (b: BajaManual) => `${b.productoId}|${diaArgentina(b.fecha).slice(0, 7)}`;
  const restadoPorMes = new Map<string, number>();
  negativas.forEach((b) => restadoPorMes.set(claveMes(b), (restadoPorMes.get(claveMes(b)) ?? 0) - b.cantidad));

  return negativas
    .filter((b) => b.fecha >= rango.inicio && b.fecha < rango.fin)
    .map((b): AlertaStock => {
      const hora = horaArgentina(b.fecha);
      const etiquetas: EtiquetaAlerta[] = [];
      if ((restadoPorMes.get(claveMes(b)) ?? 0) > h.umbralBajasMes) etiquetas.push("RECURRENTE");
      if (hora < h.horaApertura || hora >= h.horaCierre) etiquetas.push("FUERA_DE_HORARIO");
      if (b.tipo === "RECUENTO") etiquetas.push("FALTANTE_RECUENTO");
      return { id: b.id, fecha: b.fecha.toISOString(), producto: { id: b.productoId, nombre: b.producto }, usuario: b.usuario, tipo: b.tipo, unidades: -b.cantidad, etiquetas };
    })
    .filter((a) => a.etiquetas.length > 0)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id)
    .slice(0, MAX_ALERTAS);
}
