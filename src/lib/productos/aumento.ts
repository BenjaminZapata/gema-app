// Aumentos masivos de precios de venta. Sin dependencias: lo usan el servidor y la vista previa del diálogo.
export const MAX_AUMENTO_CENTESIMOS = 20000; // 200 %
export const MAX_PRODUCTOS_AUMENTO = 20000;
const MULTIPLO = 5;

// El precio nuevo termina en 0 o 5, redondeando para abajo: 1.234 + 10 % = 1.357,4 → 1.355.
// Si por redondear quedaría igual o más barato (12 + 10 % = 13,2 → 10), el precio no se toca: un aumento nunca baja un precio.
export function precioConAumento(precio: number, porcentajeCentesimos: number): number {
  const redondeado = Math.floor((precio * (10000 + porcentajeCentesimos)) / (10000 * MULTIPLO)) * MULTIPLO;
  return Math.max(precio, redondeado);
}

const normalizar = (texto: string) =>
  texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

// El texto puede estar al principio, en el medio o al final del nombre. Sin distinguir mayúsculas ni acentos.
export function buscarPorNombre<T extends { nombre: string }>(productos: T[], texto: string): T[] {
  const buscado = normalizar(texto.trim());
  return buscado ? productos.filter((p) => normalizar(p.nombre).includes(buscado)) : [];
}
