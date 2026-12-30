// Reglas de cuenta corriente sin dependencias de la base: las usan el servidor y el formulario de venta.
import { formatearPesos } from "@/lib/ventas/calculos";

export const DIAS_MOROSIDAD = 30;
const MS_POR_DIA = 24 * 60 * 60 * 1000;

export const MENSAJE_SUSPENDIDO = "Venta rechazada: El cliente se encuentra Suspendido.";
export const MENSAJE_MOROSO =
  "Venta rechazada: El cliente presenta más de 30 días sin registrar pagos. Debe abonar la deuda pendiente antes de fiar nuevamente.";
export const ALERTA_MOROSA = "Cuenta con Deuda Morosa: +30 días sin pagos";

export function mensajeLimite(disponibleActual: number): string {
  return `Venta rechazada: El monto supera el límite de crédito disponible (${formatearPesos(disponibleActual)} disponibles).`;
}

export interface EstadoCuenta {
  estado: "ACTIVO" | "SUSPENDIDO";
  saldo: number;
  limiteCredito: number;
  deudaDesde: Date | null;
  ultimoPagoEn: Date | null;
}

// Moroso: debe y pasaron más de 30 días desde lo más reciente entre su último pago y el momento en que empezó a deber.
export function esMoroso(c: Pick<EstadoCuenta, "saldo" | "deudaDesde" | "ultimoPagoEn">, ahora: Date): boolean {
  if (c.saldo <= 0) return false;
  const fechas = [c.deudaDesde, c.ultimoPagoEn].filter((f): f is Date => f !== null).map((f) => f.getTime());
  if (fechas.length === 0) return false;
  return ahora.getTime() - Math.max(...fechas) > DIAS_MOROSIDAD * MS_POR_DIA;
}

export function disponible(c: Pick<EstadoCuenta, "limiteCredito" | "saldo">): number {
  return Math.max(0, c.limiteCredito - c.saldo);
}

export function validarVentaACuenta(c: EstadoCuenta, monto: number, ahora: Date): string | null {
  if (c.estado === "SUSPENDIDO") return MENSAJE_SUSPENDIDO;
  if (esMoroso(c, ahora)) return MENSAJE_MOROSO;
  if (monto > disponible(c)) return mensajeLimite(disponible(c));
  return null;
}

export function nuevaDeudaDesde(saldoAnterior: number, saldoNuevo: number, deudaDesdeAnterior: Date | null, ahora: Date): Date | null {
  if (saldoNuevo <= 0) return null;
  if (saldoAnterior <= 0) return ahora;
  return deudaDesdeAnterior ?? ahora;
}

export function validarCobro(saldo: number, monto: number): string | null {
  if (!Number.isInteger(monto) || monto <= 0) return "El monto tiene que ser un entero mayor a 0";
  if (monto > saldo) return `El pago no puede superar la deuda (${formatearPesos(Math.max(saldo, 0))})`;
  return null;
}

export function validarAjuste(saldo: number, monto: number, observacion: string): string | null {
  if (!Number.isInteger(monto) || monto === 0) return "El ajuste tiene que ser un entero distinto de 0";
  if (!observacion.trim()) return "La observación es obligatoria";
  if (saldo + monto < 0) return "El saldo no puede quedar negativo";
  return null;
}

// Sin el medio marcado no hay forma de vender a cuenta (crearlo de nuevo no lo marca).
export function rechazoBorrarMedio(m: { esCuentaCorriente: boolean }): string | null {
  return m.esCuentaCorriente ? "El medio Cuenta Corriente no se puede eliminar: lo usan las ventas a cuenta" : null;
}

// Para selectores donde fiar no tiene sentido (por ejemplo, el medio con que se pagó un gasto).
export function mediosSinCuentaCorriente<T extends { esCuentaCorriente?: boolean }>(medios: T[]): T[] {
  return medios.filter((m) => !m.esCuentaCorriente);
}
