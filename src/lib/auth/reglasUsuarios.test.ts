import { describe, expect, it } from "vitest";
import { dejaSinDueno, invalidaSesiones, puedeGestionar, validarSetup } from "./reglasUsuarios";

describe("puedeGestionar", () => {
  it("el dueño gestiona cualquier rol", () => {
    expect(puedeGestionar("DUENO", "DUENO")).toBe(true);
    expect(puedeGestionar("DUENO", "GERENTE")).toBe(true);
    expect(puedeGestionar("DUENO", "EMPLEADO")).toBe(true);
  });
  it("el gerente solo gestiona empleados", () => {
    expect(puedeGestionar("GERENTE", "EMPLEADO")).toBe(true);
    expect(puedeGestionar("GERENTE", "GERENTE")).toBe(false);
    expect(puedeGestionar("GERENTE", "DUENO")).toBe(false);
  });
  it("el empleado no gestiona a nadie", () => {
    expect(puedeGestionar("EMPLEADO", "EMPLEADO")).toBe(false);
  });
});

describe("dejaSinDueno", () => {
  const base = { rolActual: "DUENO" as const, activoActual: true, rolNuevo: "DUENO" as const, activoNuevo: true };
  it("bloquea desactivar o cambiar de rol al último dueño activo", () => {
    expect(dejaSinDueno({ ...base, activoNuevo: false, otrosDuenosActivos: 0 })).toBe(true);
    expect(dejaSinDueno({ ...base, rolNuevo: "GERENTE", otrosDuenosActivos: 0 })).toBe(true);
  });
  it("lo permite si queda otro dueño activo", () => {
    expect(dejaSinDueno({ ...base, activoNuevo: false, otrosDuenosActivos: 1 })).toBe(false);
  });
  it("no aplica a quien no era dueño activo", () => {
    expect(dejaSinDueno({ ...base, rolActual: "GERENTE", rolNuevo: "GERENTE", activoNuevo: false, otrosDuenosActivos: 0 })).toBe(false);
    expect(dejaSinDueno({ ...base, activoActual: false, activoNuevo: false, otrosDuenosActivos: 0 })).toBe(false);
  });
  it("editar el nombre del único dueño no lo deja sin dueño", () => {
    expect(dejaSinDueno({ ...base, otrosDuenosActivos: 0 })).toBe(false);
  });
});

describe("validarSetup", () => {
  it("solo permite el setup si no hay usuarios", () => {
    expect(validarSetup(0)).toBeNull();
    expect(validarSetup(1)).toBe("La configuración inicial ya fue realizada");
  });
});

describe("invalidaSesiones", () => {
  const base = { rolActual: "EMPLEADO", rolNuevo: "EMPLEADO", activoActual: true, activoNuevo: true, cambiaClave: false } as const;
  it("no invalida si solo cambia el nombre", () => {
    expect(invalidaSesiones(base)).toBe(false);
  });
  it("invalida si cambia la clave, el rol o se desactiva", () => {
    expect(invalidaSesiones({ ...base, cambiaClave: true })).toBe(true);
    expect(invalidaSesiones({ ...base, rolNuevo: "GERENTE" })).toBe(true);
    expect(invalidaSesiones({ ...base, activoNuevo: false })).toBe(true);
  });
});
