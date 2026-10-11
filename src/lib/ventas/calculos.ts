// Cálculos de venta sin dependencias: los usan el formulario (vista en vivo) y la API (fuente de verdad).

export const MAX_DESCUENTO = 10000;
export const MENSAJE_DEBAJO_COSTO = "El descuento excede el costo del producto.";

export interface LineaEntrada {
  precioLista: number;
  costo: number;
  cantidad: number;
  descuentoCentesimos: number;
}

export interface LineaCalculada {
  bruto: number;
  descontado: number;
  subtotal: number;
  debajoDelCosto: boolean;
}

export interface PagoEntrada {
  medioId: number;
  monto: number;
}

// Decena más cercana, la mitad hacia arriba.
export function redondearDecena(n: number): number {
  return Math.floor((n + 5) / 10) * 10;
}

export function calcularLinea({ precioLista, costo, cantidad, descuentoCentesimos }: LineaEntrada): LineaCalculada {
  const bruto = precioLista * cantidad;
  if (descuentoCentesimos === 0) return { bruto, descontado: 0, subtotal: bruto, debajoDelCosto: false };
  // Todo en enteros para no arrastrar errores de punto flotante: bruto × (10000 − d) / 10000, redondeado a la decena.
  const subtotal = Math.floor((bruto * (MAX_DESCUENTO - descuentoCentesimos) + 50000) / 100000) * 10;
  return { bruto, descontado: bruto - subtotal, subtotal, debajoDelCosto: subtotal < costo * cantidad };
}

export function calcularVenta(lineas: LineaEntrada[]) {
  const calculadas = lineas.map(calcularLinea);
  return {
    lineas: calculadas,
    total: calculadas.reduce((suma, l) => suma + l.subtotal, 0),
    hayDebajoDelCosto: calculadas.some((l) => l.debajoDelCosto),
  };
}

export function validarDescuento(d: number): string | null {
  return Number.isInteger(d) && d >= 0 && d <= MAX_DESCUENTO ? null : "El descuento debe estar entre 0,01 % y 100 %";
}

export function validarPagos(total: number, pagos: PagoEntrada[]): string | null {
  if (pagos.some((p) => !Number.isInteger(p.monto) || p.monto <= 0)) {
    return "Cada pago tiene que ser un monto entero mayor a 0";
  }
  if (new Set(pagos.map((p) => p.medioId)).size !== pagos.length) return "No se puede repetir un medio de pago";
  if (pagos.length === 0) return total === 0 ? null : "Falta cargar el pago";
  const suma = pagos.reduce((s, p) => s + p.monto, 0);
  return suma === total ? null : `Los pagos suman ${formatearPesos(suma)} y el total es ${formatearPesos(total)}`;
}

// "12,5" → 1250. Vacío → 0 (sin descuento). null si no es un porcentaje válido.
export function porcentajeACentesimos(texto: string): number | null {
  const limpio = texto.trim().replace(",", ".");
  if (limpio === "") return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(limpio)) return null;
  const centesimos = Math.round(Number(limpio) * 100);
  return centesimos <= MAX_DESCUENTO ? centesimos : null;
}

export function centesimosATexto(c: number): string {
  return `${(c / 100).toLocaleString("es-AR", { maximumFractionDigits: 2 })} %`;
}

export function formatearPesos(n: number): string {
  return `$ ${n.toLocaleString("es-AR")}`;
}
