// Formas de lectura de clientes y su cuenta corriente (compartidas por la API y la interfaz).

export interface ClienteLectura {
  id: number;
  nombre: string;
  telefono: string;
  email: string | null;
  limiteCredito: number;
  saldo: number;
  estado: "ACTIVO" | "SUSPENDIDO";
  deudaDesde: string | null;
  ultimoPagoEn: string | null;
  ultimoMovimientoEn: string | null;
  moroso: boolean;
  disponible: number;
}

export interface MovimientoClienteLectura {
  id: number;
  fecha: string;
  tipo: "COMPRA" | "PAGO" | "AJUSTE" | "ANULACION";
  monto: number;
  saldoNuevo: number;
  ventaId: number | null;
  medio: string | null;
  observacion: string | null;
  usuario: string;
  productos: string | null;
}

export interface FichaCliente {
  cliente: ClienteLectura;
  movimientos: MovimientoClienteLectura[];
}
