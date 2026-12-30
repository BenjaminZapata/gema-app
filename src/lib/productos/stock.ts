// Ajustes manuales de stock. Ningún ajuste puede dejar el stock por debajo de 0.

export type TipoAjuste = "RECUENTO" | "ROTURA_PERDIDA" | "CORRECCION";
export type TipoMovimiento = "VENTA" | "ANULACION" | "INGRESO" | TipoAjuste | "ALTA";

export const ETIQUETA_TIPO_MOVIMIENTO: Record<TipoMovimiento, string> = {
  VENTA: "Venta",
  ANULACION: "Anulación de venta",
  INGRESO: "Ingreso de mercadería",
  RECUENTO: "Recuento",
  ROTURA_PERDIDA: "Rotura o pérdida",
  CORRECCION: "Corrección",
  ALTA: "Alta",
};

// Ingreso de mercadería: tope por ingreso y umbral desde el que se pide confirmar. Un código escaneado
// por error en "Cantidad a sumar" (con el Enter del lector) no debe sumar miles de unidades sin aviso.
export const MAX_INGRESO = 9999;
const UMBRAL_CONFIRMAR_INGRESO = 1000;

export function requiereConfirmarIngreso(cantidad: number): boolean {
  return cantidad >= UMBRAL_CONFIRMAR_INGRESO;
}

// Recuento: valor = cantidad contada. Rotura o pérdida: valor = unidades perdidas. Corrección: valor = stock correcto.
export function calcularAjuste(
  tipo: TipoAjuste,
  stockActual: number,
  valor: number
): { cantidad: number; stockNuevo: number } | { error: string } {
  if (!Number.isInteger(valor) || valor < 0) return { error: "Ingresá un número entero mayor o igual a 0" };
  if (tipo === "ROTURA_PERDIDA") {
    if (valor === 0) return { error: "Ingresá cuántas unidades se perdieron" };
    if (valor > stockActual) return { error: "No hay tantas unidades en stock" };
    return { cantidad: -valor, stockNuevo: stockActual - valor };
  }
  return { cantidad: valor - stockActual, stockNuevo: valor };
}
