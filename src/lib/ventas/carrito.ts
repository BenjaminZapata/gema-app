// Estado puro del formulario de venta. El hook useCarritoVenta lo envuelve con React.
import { calcularLinea, type LineaCalculada } from "./calculos";

export interface LineaCarrito {
  productoId: string;
  cantidad: number;
  descuentoCentesimos: number;
  // El texto del descuento no es un porcentaje válido: la venta no se puede confirmar hasta corregirlo.
  descuentoInvalido?: boolean;
}

export interface PagoCarrito {
  medioId: number | null;
  monto: number;
}

export type FilaCarrito = LineaCarrito & LineaCalculada & { nombre: string; precioLista: number };

// El lector manda el código entero y Enter; al tipear a mano se espera este tiempo sin teclas.
export const ESPERA_ESCANER_MS = 150;
export function buscarPorCodigo<T extends { id: string }>(productos: T[], texto: string): T | undefined {
  const codigo = texto.trim();
  if (!codigo) return undefined;
  return productos.find((p) => p.id === codigo);
}

// Qué hacer con lo escrito en el campo de código. Al pausar (sin Enter) solo se agrega si coincide:
// avisar y seleccionar el texto en ese momento borraría lo que se está tipeando a mano.
export function accionDeCodigo<T extends { id: string }>(
  productos: T[],
  texto: string,
  conEnter: boolean
): { tipo: "agregar"; producto: T } | { tipo: "avisar"; codigo: string } | { tipo: "nada" } {
  const producto = buscarPorCodigo(productos, texto);
  if (producto) return { tipo: "agregar", producto };
  const codigo = texto.trim();
  return conEnter && codigo ? { tipo: "avisar", codigo } : { tipo: "nada" };
}

export function agregarAlCarrito(
  lineas: LineaCarrito[],
  producto: { id: string; nombre: string; stock: number }
): { lineas: LineaCarrito[]; error?: string } {
  const existente = lineas.find((l) => l.productoId === producto.id);
  if (!existente) {
    if (producto.stock <= 0) return { lineas, error: `Sin stock de ${producto.nombre}` };
    return { lineas: [...lineas, { productoId: producto.id, cantidad: 1, descuentoCentesimos: 0 }] };
  }
  if (existente.cantidad >= producto.stock) return { lineas, error: `No hay más stock de ${producto.nombre}` };
  return { lineas: lineas.map((l) => (l === existente ? { ...l, cantidad: l.cantidad + 1 } : l)) };
}

export function cambiarCantidad(lineas: LineaCarrito[], productoId: string, cantidad: number): LineaCarrito[] {
  if (cantidad <= 0) return lineas.filter((l) => l.productoId !== productoId);
  return lineas.map((l) => (l.productoId === productoId ? { ...l, cantidad } : l));
}

export function marcarDescuentoInvalido(lineas: LineaCarrito[], productoId: string, invalido: boolean): LineaCarrito[] {
  return lineas.map((l) => (l.productoId === productoId ? { ...l, descuentoInvalido: invalido } : l));
}

export function cambiarDescuento(lineas: LineaCarrito[], productoId: string, descuentoCentesimos: number): LineaCarrito[] {
  return lineas.map((l) => (l.productoId === productoId ? { ...l, descuentoCentesimos } : l));
}

export function calcularCarrito(
  lineas: LineaCarrito[],
  productos: { id: string; nombre: string; precioventa: number; preciocompra: number }[]
) {
  const filas: FilaCarrito[] = [];
  for (const l of lineas) {
    const p = productos.find((x) => x.id === l.productoId);
    if (!p) continue;
    const calculo = calcularLinea({ precioLista: p.precioventa, costo: p.preciocompra, cantidad: l.cantidad, descuentoCentesimos: l.descuentoCentesimos });
    filas.push({ ...l, ...calculo, nombre: p.nombre, precioLista: p.precioventa });
  }
  return {
    filas,
    total: filas.reduce((s, f) => s + f.subtotal, 0),
    hayDebajoDelCosto: filas.some((f) => f.debajoDelCosto),
    hayDescuentoInvalido: lineas.some((l) => l.descuentoInvalido),
  };
}

export function restante(total: number, pagos: PagoCarrito[]): number {
  return total - pagos.reduce((s, p) => s + p.monto, 0);
}

export function emailValido(texto: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto.trim());
}

export interface DatosFacturaForm {
  solicita: boolean;
  email: string;
  cuitRazon: string;
}

export const FACTURA_VACIA: DatosFacturaForm = { solicita: false, email: "", cuitRazon: "" };
