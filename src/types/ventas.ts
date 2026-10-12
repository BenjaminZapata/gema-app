// Forma en que la API devuelve una venta. La comparten el servidor y la interfaz; no incluye costos.
import type { EstadoFacturacion } from "@/lib/ventas/facturacion";

export interface RefUsuario {
  id: number;
  nombre: string;
}

export interface DetalleVentaLectura {
  productocodigo: string;
  nombre: string;
  // Id de la categoría del producto (los gráficos la usan aunque el producto esté dado de baja).
  categoria: number;
  cantidad: number;
  preciounitario: number;
  descuentoCentesimos: number;
  subtotal: number;
}

export interface PagoVentaLectura {
  id: number;
  medio: { id: number; nombre: string };
  monto: number;
  facturado: boolean;
}

export interface VentaLectura {
  id: number;
  fecha: string;
  total: number;
  estado: "ACTIVA" | "ANULADA";
  anuladaEn: string | null;
  motivoAnulacion: string | null;
  anuladaPor: RefUsuario | null;
  requiereNotaCredito: boolean;
  solicitaFactura: boolean;
  facturaEmail: string | null;
  facturaCuitRazon: string | null;
  usuario: RefUsuario | null;
  // Cliente al que se le fió (venta a cuenta corriente).
  cliente: { id: number; nombre: string } | null;
  estadoFacturacion: EstadoFacturacion;
  detalles: DetalleVentaLectura[];
  pagos: PagoVentaLectura[];
}
