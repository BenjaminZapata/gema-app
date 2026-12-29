// Respuesta de GET /api/panel.

export type EtiquetaAlerta = "RECURRENTE" | "FUERA_DE_HORARIO" | "FALTANTE_RECUENTO";

export interface MedioLider {
  medioId: number;
  nombre: string;
  transacciones: number;
  porcentaje: number;
  monto: number;
}

export interface Kpis {
  ventasTotales: number;
  gastosTotales: number;
  costoVendido: number;
  gananciaNeta: number;
  cantidadVentas: number;
  ticketPromedio: number;
  medioLider: MedioLider | null;
}

export interface ProductoPanel {
  id: string;
  nombre: string;
  unidades: number;
  ingreso: number;
  margen: number;
}

export interface AlertaStock {
  id: number;
  fecha: string;
  producto: { id: string; nombre: string };
  usuario: string;
  tipo: "RECUENTO" | "ROTURA_PERDIDA" | "CORRECCION";
  unidades: number;
  etiquetas: EtiquetaAlerta[];
}

export interface Panel {
  desde: string;
  hasta: string;
  kpis: Kpis;
  destacados: { unidades: ProductoPanel | null; ganancia: ProductoPanel | null };
  top10: ProductoPanel[];
  alertas: AlertaStock[];
}
