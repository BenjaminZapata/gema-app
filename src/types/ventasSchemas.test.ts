import { describe, expect, it } from "vitest";
import { anularVentaSchema, crearVentaSchema, facturarSchema, modificarVentaSchema, primerError } from "./ventasSchemas";

describe("crearVentaSchema", () => {
  const base = { lineas: [{ productoId: "123", cantidad: 1, descuentoCentesimos: 0 }], pagos: [{ medioId: 1, monto: 100 }] };
  it("acepta una venta mínima y recorta el código", () => {
    const r = crearVentaSchema.parse({ ...base, lineas: [{ productoId: " 123 ", cantidad: 1, descuentoCentesimos: 0 }] });
    expect(r.lineas[0].productoId).toBe("123");
  });
  it("rechaza sin líneas, cantidad 0 y descuento fuera de rango", () => {
    expect(crearVentaSchema.safeParse({ ...base, lineas: [] }).success).toBe(false);
    expect(crearVentaSchema.safeParse({ ...base, lineas: [{ productoId: "1", cantidad: 0, descuentoCentesimos: 0 }] }).success).toBe(false);
    expect(crearVentaSchema.safeParse({ ...base, lineas: [{ productoId: "1", cantidad: 1, descuentoCentesimos: 10001 }] }).success).toBe(false);
  });
  it("si pide factura exige un email válido", () => {
    const r = crearVentaSchema.safeParse({ ...base, factura: { email: "no-es-mail" } });
    expect(r.success).toBe(false);
    if (!r.success) expect(primerError(r.error)).toBe("Email inválido");
    expect(crearVentaSchema.safeParse({ ...base, factura: { email: "a@b.com" } }).success).toBe(true);
  });
  it("ignora precios o fecha que mande el navegador", () => {
    const r = crearVentaSchema.parse({ ...base, total: 1, fecha: "2020-01-01", lineas: [{ ...base.lineas[0], preciounitario: 1 }] });
    expect(r).not.toHaveProperty("total");
    expect(r.lineas[0]).not.toHaveProperty("preciounitario");
  });
});

describe("otros esquemas", () => {
  it("anular exige motivo no vacío", () => {
    expect(anularVentaSchema.safeParse({ motivo: "   " }).success).toBe(false);
    expect(anularVentaSchema.parse({ motivo: " error de carga " }).motivo).toBe("error de carga");
  });
  it("modificar exige al menos un cambio y acepta factura null", () => {
    expect(modificarVentaSchema.safeParse({}).success).toBe(false);
    expect(modificarVentaSchema.safeParse({ factura: null }).success).toBe(true);
  });
  it("facturar exige ids", () => {
    expect(facturarSchema.safeParse({ pagoIds: [], facturado: true }).success).toBe(false);
    expect(facturarSchema.safeParse({ pagoIds: [1, 2], facturado: false }).success).toBe(true);
  });
});
