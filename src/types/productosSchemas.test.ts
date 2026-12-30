import { describe, expect, it } from "vitest";
import { ajusteStockSchema, aumentoPreciosSchema, crearProductoSchema, ingresoStockSchema, modificarProductoSchema } from "./productosSchemas";

const alta = {
  id: " 779123 ",
  nombre: "Cuaderno",
  categoria: "1",
  proveedor: "2",
  preciocompra: "1500",
  precioventa: "3000",
  stock: "5",
  stockminimo: "1",
  tiendaonline: "false",
  fechavencimiento: "",
  observaciones: null,
};

describe("crearProductoSchema", () => {
  it("convierte números en texto y tiendaonline 'false' en 0", () => {
    expect(crearProductoSchema.parse(alta)).toEqual({
      id: "779123",
      nombre: "Cuaderno",
      categoria: 1,
      proveedor: 2,
      preciocompra: 1500,
      precioventa: 3000,
      stock: 5,
      stockminimo: 1,
      tiendaonline: 0,
      fechavencimiento: null,
      observaciones: "",
    });
  });
  it("acepta tiendaonline true/'true'/1 como 1 y una fecha ISO", () => {
    const r = crearProductoSchema.parse({ ...alta, tiendaonline: true, fechavencimiento: "2026-12-31T03:00:00.000Z" });
    expect(r.tiendaonline).toBe(1);
    expect(r.fechavencimiento).toEqual(new Date("2026-12-31T03:00:00.000Z"));
  });
  it("rechaza stock negativo y precio con decimales", () => {
    expect(crearProductoSchema.safeParse({ ...alta, stock: "-1" }).success).toBe(false);
    expect(crearProductoSchema.safeParse({ ...alta, precioventa: "10.5" }).success).toBe(false);
  });
});

describe("modificarProductoSchema", () => {
  it("descarta el stock aunque venga", () => {
    const r = modificarProductoSchema.parse({ ...alta, stock: 999 });
    expect(r).not.toHaveProperty("stock");
    expect(r).not.toHaveProperty("id");
  });
});

describe("ajuste e ingreso", () => {
  it("validan tipo y cantidades", () => {
    expect(ajusteStockSchema.safeParse({ tipo: "RECUENTO", valor: 3 }).success).toBe(true);
    expect(ajusteStockSchema.safeParse({ tipo: "OTRO", valor: 3 }).success).toBe(false);
    expect(ingresoStockSchema.safeParse({ cantidad: 0 }).success).toBe(false);
    expect(ingresoStockSchema.parse({ cantidad: 4, preciocompra: 5000 })).toEqual({ cantidad: 4, preciocompra: 5000 });
  });
});

describe("aumentoPreciosSchema", () => {
  const valido = (alcance: unknown, porcentajeCentesimos = 1250) => aumentoPreciosSchema.safeParse({ alcance, porcentajeCentesimos }).success;
  it("acepta todos, una categoría o una selección, y exige indicar el alcance", () => {
    expect(valido({ tipo: "TODOS" })).toBe(true);
    expect(valido({ tipo: "CATEGORIA", categoriaId: 3 })).toBe(true);
    expect(valido({ tipo: "PRODUCTOS", productoIds: ["A"] })).toBe(true);
    expect(valido(undefined)).toBe(false);
    expect(valido({ tipo: "CATEGORIA" })).toBe(false);
    expect(valido({ tipo: "PRODUCTOS", productoIds: [] })).toBe(false);
  });
  it("rechaza porcentajes fuera de rango", () => {
    for (const p of [0, -500, 20001]) expect(valido({ tipo: "TODOS" }, p)).toBe(false);
  });
});

describe("tope del ingreso", () => {
  it("rechaza más de 9.999 unidades (por ejemplo, un código escaneado en Cantidad)", () => {
    expect(ingresoStockSchema.safeParse({ cantidad: 9999 }).success).toBe(true);
    const r = ingresoStockSchema.safeParse({ cantidad: 12345 });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toBe("La cantidad máxima por ingreso es 9.999");
  });
});
