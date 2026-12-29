import { describe, expect, it } from "vitest";
import { buscarPorNombre, precioConAumento } from "./aumento";

describe("precioConAumento", () => {
  it("aplica el porcentaje y redondea para abajo a un número terminado en 0 o 5", () => {
    expect(precioConAumento(1234, 1000)).toBe(1355); // 1.357,4
    expect(precioConAumento(1000, 1250)).toBe(1125); // justo
    expect(precioConAumento(999, 1000)).toBe(1095); // 1.098,9
    expect(precioConAumento(1000, 1099)).toBe(1105); // 1.109,9
  });
  it("un resultado que ya es redondo no baja por decimales", () => {
    for (let p = 500; p <= 100000; p += 500) expect(precioConAumento(p, 700)).toBe((p / 100) * 107);
  });
  it("nunca baja un precio: si el redondeo se come el aumento, queda igual", () => {
    expect(precioConAumento(12, 1000)).toBe(12);
    expect(precioConAumento(100, 100)).toBe(100);
    expect(precioConAumento(0, 1000)).toBe(0);
  });
});

describe("buscarPorNombre", () => {
  const productos = ["Lápiz negro", "Caja de LAPICES", "Portalápiz", "Goma"].map((nombre) => ({ nombre }));
  const nombres = (t: string) => buscarPorNombre(productos, t).map((p) => p.nombre);
  it("encuentra el texto al principio, en el medio o al final, sin acentos ni mayúsculas", () => {
    expect(nombres("lapi")).toEqual(["Lápiz negro", "Caja de LAPICES", "Portalápiz"]);
    expect(nombres(" z neg ")).toEqual(["Lápiz negro"]);
    expect(nombres("xyz")).toEqual([]);
  });
  it("sin texto no muestra nada", () => {
    expect(nombres("  ")).toEqual([]);
  });
});
