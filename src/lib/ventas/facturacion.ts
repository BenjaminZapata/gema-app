// Facturación por renglón de pago, agrupada por día (hora de Argentina) y medio de pago.

export type EstadoFacturacion = "PENDIENTE" | "PARCIAL" | "FACTURADA";

export const AVISO_NOTA_CREDITO = "Esta venta ya fue facturada en ARCA: recordá emitir la nota de crédito.";

export function estadoFacturacion(pagos: { facturado: boolean }[]): EstadoFacturacion {
  const facturados = pagos.filter((p) => p.facturado).length;
  if (facturados === pagos.length) return "FACTURADA";
  return facturados === 0 ? "PENDIENTE" : "PARCIAL";
}

const FORMATO_DIA = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Argentina/Buenos_Aires",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function diaArgentina(fecha: Date): string {
  return FORMATO_DIA.format(fecha);
}

export interface PagoParaAgrupar {
  pagoId: number;
  ventaId: number;
  fecha: Date;
  medioId: number;
  medioNombre: string;
  monto: number;
}

export interface GrupoFacturacion {
  dia: string;
  medioId: number;
  medioNombre: string;
  cantidadVentas: number;
  total: number;
  pagoIds: number[];
  ventaIds: number[];
}

// Una venta con varios medios de pago está en varios grupos, pero se cuenta una sola vez.
export function contarVentas(grupos: GrupoFacturacion[]): number {
  return new Set(grupos.flatMap((g) => g.ventaIds)).size;
}

export function agruparPorDiaYMedio(pagos: PagoParaAgrupar[]): GrupoFacturacion[] {
  const grupos = new Map<string, GrupoFacturacion>();
  for (const p of pagos) {
    const dia = diaArgentina(p.fecha);
    const clave = `${dia}|${p.medioId}`;
    const grupo =
      grupos.get(clave) ??
      { dia, medioId: p.medioId, medioNombre: p.medioNombre, cantidadVentas: 0, total: 0, pagoIds: [], ventaIds: [] };
    grupo.total += p.monto;
    grupo.pagoIds.push(p.pagoId);
    if (!grupo.ventaIds.includes(p.ventaId)) grupo.ventaIds.push(p.ventaId);
    grupo.cantidadVentas = grupo.ventaIds.length;
    grupos.set(clave, grupo);
  }
  return [...grupos.values()].sort((a, b) =>
    a.dia === b.dia ? a.medioNombre.localeCompare(b.medioNombre) : b.dia.localeCompare(a.dia)
  );
}
