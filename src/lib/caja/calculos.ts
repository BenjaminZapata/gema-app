// Cálculos de caja sin dependencias de la base: los usan el servidor y el recuadro de Ventas.
import { diaArgentina } from "@/lib/ventas/facturacion";
import { formatearPesos } from "@/lib/ventas/calculos";

export function esperadoDeCaja(s: { fondoInicial: number; pagosEfectivo: number; ingresos: number; retiros: number; gastosEfectivo: number }) {
  return s.fondoInicial + s.pagosEfectivo + s.ingresos - s.retiros - s.gastosEfectivo;
}

const enteroNoNegativo = (n: number) => Number.isInteger(n) && n >= 0;

export function validarCierre(d: {
  esperado: number;
  contado: number;
  motivo?: string;
  quedaParaManana: number;
}): { diferencia: number; retiro: number } | { error: string } {
  if (!enteroNoNegativo(d.contado)) return { error: "El efectivo contado tiene que ser un número entero mayor o igual a 0" };
  if (!enteroNoNegativo(d.quedaParaManana)) return { error: "Lo que queda en caja tiene que ser un número entero mayor o igual a 0" };
  if (d.quedaParaManana > d.contado) return { error: "Lo que queda en caja no puede ser más que lo contado" };
  const diferencia = d.contado - d.esperado;
  if (diferencia !== 0 && !d.motivo?.trim()) return { error: "Hay una diferencia: indicá el motivo" };
  return { diferencia, retiro: d.contado - d.quedaParaManana };
}

// Sin el monto disponible en el mensaje: el diálogo se usa en el mostrador y los montos están en "Resumen".
export function validarRetiro(monto: number, disponible: number): string | null {
  return monto > disponible ? "No hay tanto efectivo en la caja: el retiro supera lo disponible (miralo en Resumen)" : null;
}

export const ETIQUETA_RESTA_CAJA = "Se resta de la caja diaria";
export const MENSAJE_GASTO_SIN_CAJA = `No hay una caja abierta: abrila, o desmarcá "${ETIQUETA_RESTA_CAJA}" si se pagó con otro efectivo`;
export const MENSAJE_GASTO_SUPERA_CAJA = `El gasto supera el efectivo disponible en la caja (miralo en Resumen). Si se pagó con otro efectivo, desmarcá "${ETIQUETA_RESTA_CAJA}"`;
export const MENSAJE_DEVOLUCION_SIN_CAJA = "Para devolver el efectivo de esta venta tiene que haber una caja abierta";
export const MENSAJE_DEVOLUCION_SUPERA_CAJA =
  "No hay efectivo suficiente en la caja para devolver esta venta (miralo en Resumen). Registrá un ingreso de efectivo y volvé a intentar";
export const MENSAJE_CAMBIO_SUPERA_CAJA =
  "Ese cambio de pagos dejaría la caja en negativo: ese efectivo ya salió de la caja. Registrá un ingreso de efectivo y volvé a intentar";

export type ColorCaja = "VERDE" | "AMARILLO" | "ROJO_CIERRE" | "ROJO_OTRO_DIA" | "SIN_CAJA";

const FORMATO_HORA = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/Argentina/Buenos_Aires",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function horaArgentina(fecha: Date): string {
  return FORMATO_HORA.format(fecha);
}

export function estadoDeCaja(d: { abierta: boolean; pendientes: number; ahora: Date; horaCierre: string; abiertaEn: Date | null }): ColorCaja {
  if (d.abierta) {
    if (d.abiertaEn && diaArgentina(d.abiertaEn) < diaArgentina(d.ahora)) return "ROJO_OTRO_DIA";
    if (horaArgentina(d.ahora) >= d.horaCierre) return "ROJO_CIERRE";
    return "VERDE";
  }
  return d.pendientes > 0 ? "AMARILLO" : "SIN_CAJA";
}

export function desglosePorDia(pagos: { fecha: Date; monto: number }[]) {
  const totales = new Map<string, number>();
  for (const p of pagos) {
    const dia = diaArgentina(p.fecha);
    totales.set(dia, (totales.get(dia) ?? 0) + p.monto);
  }
  return [...totales].map(([dia, total]) => ({ dia, total })).sort((a, b) => a.dia.localeCompare(b.dia));
}

export function validarHora(texto: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(texto);
}

export function textoPendientes(cantidad: number): string {
  return cantidad === 1 ? "1 venta en efectivo sin abrir caja" : `${cantidad} ventas en efectivo sin abrir caja`;
}

// Cobros de cuenta corriente en efectivo que suman al esperado de la caja.
export function textoCobros(cobros: { cliente: string; monto: number }[]): string {
  return cobros.length === 0 ? "Ninguno" : cobros.map((c) => `${c.cliente} ${formatearPesos(c.monto)}`).join(" · ");
}
