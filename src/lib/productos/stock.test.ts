import { describe, expect, it } from "vitest";
import { calcularAjuste, ETIQUETA_TIPO_MOVIMIENTO, MAX_INGRESO, requiereConfirmarIngreso } from "./stock";

describe("calcularAjuste", () => {
  it("recuento: la diferencia entre lo contado y el sistema, en ambos sentidos", () => {
    expect(calcularAjuste("RECUENTO", 12, 9)).toEqual({ cantidad: -3, stockNuevo: 9 });
    expect(calcularAjuste("RECUENTO", 5, 7)).toEqual({ cantidad: 2, stockNuevo: 7 });
  });
  it("recuento que coincide registra 0", () => {
    expect(calcularAjuste("RECUENTO", 4, 4)).toEqual({ cantidad: 0, stockNuevo: 4 });
  });
  it("rotura o pérdida resta y no puede pasar del stock", () => {
    expect(calcularAjuste("ROTURA_PERDIDA", 10, 3)).toEqual({ cantidad: -3, stockNuevo: 7 });
    expect(calcularAjuste("ROTURA_PERDIDA", 2, 3)).toEqual({ error: "No hay tantas unidades en stock" });
    expect(calcularAjuste("ROTURA_PERDIDA", 2, 0)).toEqual({ error: "Ingresá cuántas unidades se perdieron" });
  });
  it("corrección fija el stock, incluso a 0", () => {
    expect(calcularAjuste("CORRECCION", 8, 0)).toEqual({ cantidad: -8, stockNuevo: 0 });
    expect(calcularAjuste("CORRECCION", 0, 15)).toEqual({ cantidad: 15, stockNuevo: 15 });
  });
  it("rechaza negativos y decimales", () => {
    expect(calcularAjuste("RECUENTO", 5, -1)).toEqual({ error: "Ingresá un número entero mayor o igual a 0" });
    expect(calcularAjuste("CORRECCION", 5, 2.5)).toEqual({ error: "Ingresá un número entero mayor o igual a 0" });
  });
});

describe("ETIQUETA_TIPO_MOVIMIENTO", () => {
  it("tiene texto para cada tipo", () => {
    expect(ETIQUETA_TIPO_MOVIMIENTO.ROTURA_PERDIDA).toBe("Rotura o pérdida");
    expect(Object.keys(ETIQUETA_TIPO_MOVIMIENTO)).toHaveLength(7);
  });
});

describe("cantidad de ingreso", () => {
  it("pide confirmación desde 1.000 unidades y el máximo es 9.999", () => {
    expect(requiereConfirmarIngreso(999)).toBe(false);
    expect(requiereConfirmarIngreso(1000)).toBe(true);
    expect(MAX_INGRESO).toBe(9999);
  });
});
