//! MYSQL/REDUX
export interface CategoryTypes {
  id: number;
  nombre: string;
}

export interface ExpirationFunctionTypes {
  color?: "error" | "warning" | "inherit";
  expiresSoon: boolean;
  message?: string;
}

export interface SupplierTypes {
  direccion: string;
  id?: number;
  nombre: string;
  pagina: string;
  telefono: string;
}

export interface ProductTypes {
  categoria: number;
  fechamodificacion?: Date | null;
  fechavencimiento: Date | null;
  id: string;
  nombre: string;
  observaciones: null | string | undefined;
  preciocompra: number;
  precioventa: number;
  proveedor: number;
  stock: number;
  stockminimo: number;
  tiendaonline: number;
}

export interface PaymentMethodsTypes {
  id: string;
  nombre: string;
  observaciones: string;
  esEfectivo?: boolean;
  esCuentaCorriente?: boolean;
}

export interface UsuarioRefTypes {
  id: number;
  nombre: string;
}

export type { VentaLectura as SalesTypes, DetalleVentaLectura as SaleDetailTypes } from "./ventas";

//! FILTROS LISTA DE PRODUCTOS
export interface ProductFiltersStateTypes {
  lowStock: boolean;
  name?: string | undefined;
  price: { min?: number; max?: number };
  selectedCategoryIds: string[];
  selectedSupplierIds: string[];
  lastUpdated: "none" | "mas-antiguos" | "mas-recientes";
  withExpiration: boolean;
}

export interface PieChartDataTypes {
  id: number | string;
  label: string;
  value: number;
}
