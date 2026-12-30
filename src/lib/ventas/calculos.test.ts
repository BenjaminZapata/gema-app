import { describe, expect, it } from "vitest";
import {
  calcularLinea,
  calcularVenta,
  centesimosATexto,
  formatearPesos,
  porcentajeACentesimos,
  redondearDecena,
  validarDescuento,
  validarPagos,
} from "./calculos";

describe("redondearDecena", () => {
  it("redondea a la decena más cercana, la mitad hacia arriba", () => {
    expect(redondearDecena(127.5)).toBe(130);
    expect(redondearDecena(122)).toBe(120);
    expect(redondearDecena(125)).toBe(130);
    expect(redondearDecena(0)).toBe(0);
  });
});

describe("calcularLinea", () => {
  it("sin descuento no redondea ni controla el costo", () => {
    expect(calcularLinea({ precioLista: 155, costo: 200, cantidad: 2, descuentoCentesimos: 0 })).toEqual({
      bruto: 310,
      descontado: 0,
      subtotal: 310,
      debajoDelCosto: false,
    });
  });

  it("libro de $10.000 con 15 % queda en $8.500 con $1.500 descontados (PDF)", () => {
    expect(calcularLinea({ precioLista: 10000, costo: 4000, cantidad: 1, descuentoCentesimos: 1500 })).toEqual({
      bruto: 10000,
      descontado: 1500,
      subtotal: 8500,
      debajoDelCosto: false,
    });
  });

  it("redondea el subtotal con descuento a la decena", () => {
    expect(calcularLinea({ precioLista: 150, costo: 50, cantidad: 1, descuentoCentesimos: 1500 }).subtotal).toBe(130);
    expect(calcularLinea({ precioLista: 1220, costo: 50, cantidad: 1, descuentoCentesimos: 9000 }).subtotal).toBe(120);
  });

  it("marca debajo del costo evaluando después de redondear", () => {
    // 1000 con 50 % = 500; costo 500 → no está debajo
    expect(calcularLinea({ precioLista: 1000, costo: 500, cantidad: 1, descuentoCentesimos: 5000 }).debajoDelCosto).toBe(false);
    // 1000 con 50,5 % = 495 → redondea a 500 (mitad arriba) → no está debajo
    expect(calcularLinea({ precioLista: 1000, costo: 500, cantidad: 1, descuentoCentesimos: 5050 }).debajoDelCosto).toBe(false);
    // 1000 con 51 % = 490 → debajo de 500
    expect(calcularLinea({ precioLista: 1000, costo: 500, cantidad: 1, descuentoCentesimos: 5100 }).debajoDelCosto).toBe(true);
  });

  it("el control de costo multiplica por la cantidad", () => {
    expect(calcularLinea({ precioLista: 100, costo: 80, cantidad: 3, descuentoCentesimos: 1000 })).toMatchObject({
      subtotal: 270,
      debajoDelCosto: false,
    });
    expect(calcularLinea({ precioLista: 100, costo: 95, cantidad: 3, descuentoCentesimos: 1000 }).debajoDelCosto).toBe(true);
  });

  it("100 % solo pasa si el costo es 0", () => {
    expect(calcularLinea({ precioLista: 500, costo: 0, cantidad: 1, descuentoCentesimos: 10000 })).toMatchObject({
      subtotal: 0,
      debajoDelCosto: false,
    });
    expect(calcularLinea({ precioLista: 500, costo: 1, cantidad: 1, descuentoCentesimos: 10000 }).debajoDelCosto).toBe(true);
  });
});

describe("calcularVenta", () => {
  it("producto A al 10 % y B sin descuento (PDF)", () => {
    const r = calcularVenta([
      { precioLista: 2000, costo: 1000, cantidad: 1, descuentoCentesimos: 1000 },
      { precioLista: 555, costo: 300, cantidad: 2, descuentoCentesimos: 0 },
    ]);
    expect(r.lineas.map((l) => l.subtotal)).toEqual([1800, 1110]);
    expect(r.lineas[0].descontado).toBe(200);
    expect(r.total).toBe(2910);
    expect(r.hayDebajoDelCosto).toBe(false);
  });
});

describe("validarDescuento", () => {
  it("acepta enteros de 0 a 10000", () => {
    expect(validarDescuento(0)).toBeNull();
    expect(validarDescuento(1)).toBeNull();
    expect(validarDescuento(10000)).toBeNull();
  });
  it("rechaza fuera de rango o con decimales", () => {
    expect(validarDescuento(10001)).not.toBeNull();
    expect(validarDescuento(-1)).not.toBeNull();
    expect(validarDescuento(12.5)).not.toBeNull();
  });
});

describe("validarPagos", () => {
  const efectivo = (monto: number) => ({ medioId: 1, monto });
  it("acepta pagos que suman exacto", () => {
    expect(validarPagos(8500, [efectivo(5000), { medioId: 2, monto: 3500 }])).toBeNull();
  });
  it("rechaza de menos y de más", () => {
    expect(validarPagos(8500, [efectivo(8000)])).toBe("Los pagos suman $ 8.000 y el total es $ 8.500");
    expect(validarPagos(8500, [efectivo(10000)])).toBe("Los pagos suman $ 10.000 y el total es $ 8.500");
  });
  it("rechaza un medio repetido", () => {
    expect(validarPagos(200, [efectivo(100), efectivo(100)])).toBe("No se puede repetir un medio de pago");
  });
  it("rechaza montos en 0, negativos o con decimales", () => {
    expect(validarPagos(100, [efectivo(0), { medioId: 2, monto: 100 }])).toBe("Cada pago tiene que ser un monto entero mayor a 0");
    expect(validarPagos(100, [efectivo(100.5)])).toBe("Cada pago tiene que ser un monto entero mayor a 0");
  });
  it("sin pagos solo vale si el total es 0", () => {
    expect(validarPagos(0, [])).toBeNull();
    expect(validarPagos(100, [])).toBe("Falta cargar el pago");
  });
});

describe("porcentajeACentesimos", () => {
  it("acepta punto o coma y hasta dos decimales", () => {
    expect(porcentajeACentesimos("15")).toBe(1500);
    expect(porcentajeACentesimos("12,5")).toBe(1250);
    expect(porcentajeACentesimos(" 12.75 ")).toBe(1275);
    expect(porcentajeACentesimos("0,01")).toBe(1);
    expect(porcentajeACentesimos("100")).toBe(10000);
  });
  it("vacío es sin descuento", () => {
    expect(porcentajeACentesimos("")).toBe(0);
    expect(porcentajeACentesimos("  ")).toBe(0);
  });
  it("rechaza más de 100, tres decimales o texto", () => {
    expect(porcentajeACentesimos("100,01")).toBeNull();
    expect(porcentajeACentesimos("1,234")).toBeNull();
    expect(porcentajeACentesimos("abc")).toBeNull();
    expect(porcentajeACentesimos("-5")).toBeNull();
  });
});

describe("formatos", () => {
  it("formatea pesos y porcentajes en castellano", () => {
    expect(formatearPesos(8500)).toBe("$ 8.500");
    expect(formatearPesos(0)).toBe("$ 0");
    expect(centesimosATexto(1250)).toBe("12,5 %");
    expect(centesimosATexto(1500)).toBe("15 %");
  });
});
