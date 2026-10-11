import { puede, type Rol } from "./permisos";

export function puedeGestionar(actor: Rol, rolObjetivo: Rol): boolean {
  if (puede(actor, "usuarios.gestionarTodos")) return true;
  return puede(actor, "usuarios.gestionarEmpleados") && rolObjetivo === "EMPLEADO";
}

export function dejaSinDueno(p: {
  rolActual: Rol;
  activoActual: boolean;
  rolNuevo: Rol;
  activoNuevo: boolean;
  otrosDuenosActivos: number;
}): boolean {
  const eraDuenoActivo = p.rolActual === "DUENO" && p.activoActual;
  const sigueDuenoActivo = p.rolNuevo === "DUENO" && p.activoNuevo;
  return eraDuenoActivo && !sigueDuenoActivo && p.otrosDuenosActivos === 0;
}

export function validarSetup(cantidadUsuarios: number): string | null {
  return cantidadUsuarios > 0 ? "La configuración inicial ya fue realizada" : null;
}
