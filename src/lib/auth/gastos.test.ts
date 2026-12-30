import { describe, expect, it } from "vitest";
import { filtroGastos, puedeModificarGasto, puedeUsarTipo } from "./gastos";
import type { UsuarioSesion } from "./crearConPermiso";

const DUENO: UsuarioSesion = { id: 1, nombre: "D", rol: "DUENO" };
const GERENTE: UsuarioSesion = { id: 2, nombre: "G", rol: "GERENTE" };
const EMPLEADO: UsuarioSesion = { id: 3, nombre: "E", rol: "EMPLEADO" };

describe("filtroGastos", () => {
  it("dueño y gerente ven todo", () => {
    expect(filtroGastos(DUENO)).toEqual({});
    expect(filtroGastos(GERENTE)).toEqual({});
  });
  it("el empleado ve solo los propios y nunca Sueldos", () => {
    expect(filtroGastos(EMPLEADO)).toEqual({ usuarioId: 3, tipo: { not: "Sueldos" } });
  });
});

describe("puedeUsarTipo", () => {
  it("solo dueño y gerente pueden usar Sueldos", () => {
    expect(puedeUsarTipo(DUENO, "Sueldos")).toBe(true);
    expect(puedeUsarTipo(GERENTE, "Sueldos")).toBe(true);
    expect(puedeUsarTipo(EMPLEADO, "Sueldos")).toBe(false);
    expect(puedeUsarTipo(EMPLEADO, "Envíos")).toBe(true);
  });
});

describe("puedeModificarGasto", () => {
  it("dueño y gerente modifican cualquiera, incluso los viejos sin usuario", () => {
    expect(puedeModificarGasto(GERENTE, { usuarioId: null, tipo: "Sueldos" })).toBe(true);
  });
  it("el empleado solo modifica los propios que no sean Sueldos", () => {
    expect(puedeModificarGasto(EMPLEADO, { usuarioId: 3, tipo: "Envíos" })).toBe(true);
    expect(puedeModificarGasto(EMPLEADO, { usuarioId: 9, tipo: "Envíos" })).toBe(false);
    expect(puedeModificarGasto(EMPLEADO, { usuarioId: null, tipo: "Envíos" })).toBe(false);
    expect(puedeModificarGasto(EMPLEADO, { usuarioId: 3, tipo: "Sueldos" })).toBe(false);
  });
});
