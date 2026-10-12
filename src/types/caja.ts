// Formas de lectura de la caja (compartidas por la API y la interfaz).

export interface EstadoCaja {
  caja: { id: number; abiertaEn: string; abiertaPor: string; fondoInicial: number } | null;
  pendientes: { cantidad: number; monto: number };
  esperado: number | null;
  horaCierre: string;
  fondoPropuesto: number;
  gastosHoyPorMedio: { medioId: number; total: number }[];
  cobrosHoyPorMedio: { medioId: number; total: number }[];
}

export interface CajaResumen {
  id: number;
  abiertaEn: string;
  abiertaPor: string | null;
  fondoInicial: number;
  ajusteApertura: number;
  cerradaEn: string | null;
  cerradaPor: string | null;
  esperado: number | null;
  contado: number | null;
  diferencia: number | null;
  motivoDiferencia: string | null;
  quedaParaManana: number | null;
}

export interface DetalleCaja extends CajaResumen {
  movimientos: { id: number; tipo: string; monto: number; motivo: string; usuario: string; fecha: string; ventaId: number | null }[];
  ventas: { ventaId: number; fecha: string; monto: number; anulada: boolean }[];
  gastos: { id: number; nombre: string; total: number; fecha: string }[];
  cobros: { id: number; cliente: string; monto: number; fecha: string }[];
  desglosePorDia: { dia: string; total: number }[];
}

export interface ResultadoCierre {
  esperado: number;
  contado: number;
  diferencia: number;
  retiro: number;
  desglosePorDia: { dia: string; total: number }[];
}

export interface Configuracion {
  horaCierre: string;
  horaApertura: string;
  umbralBajasMes: number;
}
