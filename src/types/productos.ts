// Formas de lectura de movimientos y actividad (compartidas por la API y la interfaz).
import type { TipoMovimiento } from "@/lib/productos/stock";

export interface RefUsuarioProducto {
  id: number;
  nombre: string;
}

export interface MovimientoLectura {
  id: number;
  fecha: string;
  tipo: TipoMovimiento;
  cantidad: number;
  stockAnterior: number;
  stockNuevo: number;
  usuario: RefUsuarioProducto;
  ventaId: number | null;
  observacion: string | null;
}

export type FilaActividad =
  | {
      tipo: "producto";
      clave: string;
      fecha: string;
      usuario: RefUsuarioProducto;
      producto: { id: string; nombre: string };
      accion: "ALTA" | "MODIFICACION" | "BAJA" | "REACTIVACION";
      campo: string | null;
      valorAnterior: string | null;
      valorNuevo: string | null;
    }
  | {
      tipo: "stock";
      clave: string;
      fecha: string;
      usuario: RefUsuarioProducto;
      producto: { id: string; nombre: string };
      movimiento: TipoMovimiento;
      cantidad: number;
      stockAnterior: number;
      stockNuevo: number;
      observacion: string | null;
    };

export interface ResultadoActividad {
  filas: FilaActividad[];
  hayMas: boolean;
}
