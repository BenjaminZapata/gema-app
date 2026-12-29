// Tabla única de permisos. Sin dependencias: se usa en la API, el middleware y la interfaz.
export type Rol = "DUENO" | "GERENTE" | "EMPLEADO";

export const ROLES: readonly Rol[] = ["DUENO", "GERENTE", "EMPLEADO"];

const TODOS: readonly Rol[] = ROLES;
const DUENO_Y_GERENTE: readonly Rol[] = ["DUENO", "GERENTE"];
const SOLO_DUENO: readonly Rol[] = ["DUENO"];

export const PERMISOS = {
  "sesion.usar": TODOS,
  "catalogo.leer": TODOS,
  "catalogo.editar": DUENO_Y_GERENTE,
  "productos.leer": TODOS,
  "productos.editar": TODOS,
  "productos.baja": TODOS,
  "productos.aumentoMasivo": DUENO_Y_GERENTE,
  "stock.ajustar": TODOS,
  "stock.ingresar": TODOS,
  "stock.verMovimientos": DUENO_Y_GERENTE,
  "actividad.ver": SOLO_DUENO,
  "caja.operar": TODOS,
  "caja.historial": TODOS,
  "clientes.ver": TODOS,
  "clientes.editar": TODOS,
  "clientes.cobrar": TODOS,
  "clientes.exportar": TODOS,
  "clientes.suspender": DUENO_Y_GERENTE,
  "clientes.ajustar": DUENO_Y_GERENTE,
  "ventas.leer": TODOS,
  "ventas.crear": TODOS,
  "ventas.anular": TODOS,
  "ventas.modificar": TODOS,
  "ventas.facturar": TODOS,
  "gastos.leer": TODOS,
  "gastos.crear": TODOS,
  "gastos.editar": TODOS,
  "gastos.eliminar": TODOS,
  "gastos.sueldos": DUENO_Y_GERENTE,
  "gastos.verTodos": DUENO_Y_GERENTE,
  "panel.ver": DUENO_Y_GERENTE,
  "usuarios.gestionarEmpleados": DUENO_Y_GERENTE,
  "usuarios.gestionarTodos": SOLO_DUENO,
  "filtros.porUsuario": SOLO_DUENO,
  "configuracion.editar": SOLO_DUENO,
} as const satisfies Record<string, readonly Rol[]>;

export type Accion = keyof typeof PERMISOS;

export function puede(rol: Rol | null | undefined, accion: Accion): boolean {
  if (!rol) return false;
  return (PERMISOS[accion] as readonly Rol[]).includes(rol);
}

export function tipoDeClave(rol: Rol): "contrasena" | "pin" {
  return rol === "DUENO" ? "contrasena" : "pin";
}

export const ETIQUETA_ROL: Record<Rol, string> = {
  DUENO: "Dueño",
  GERENTE: "Gerente",
  EMPLEADO: "Empleado",
};
