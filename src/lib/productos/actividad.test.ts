import { describe, expect, it } from "vitest";
import { diferenciasDeProducto, ETIQUETA_CAMPO, type ProductoAuditable } from "./actividad";

const nombres = {
  categorias: new Map([[1, "Lápices"], [2, "Cuadernos"]]),
  proveedores: new Map([[7, "Distribuidora Sur"]]),
};

const base: ProductoAuditable = {
  nombre: "Lápiz negro",
  categoria: 1,
  proveedor: 7,
  preciocompra: 3000,
  precioventa: 5000,
  stockminimo: 2,
  fechavencimiento: null,
  tiendaonline: 0,
  observaciones: null,
};

describe("diferenciasDeProducto", () => {
  it("sin cambios no devuelve nada (null y vacío en observaciones son lo mismo)", () => {
    expect(diferenciasDeProducto(base, { ...base, observaciones: "" }, nombres)).toEqual([]);
  });

  it("precio y costo generan dos filas formateadas", () => {
    expect(diferenciasDeProducto(base, { ...base, precioventa: 6000, preciocompra: 3500 }, nombres)).toEqual([
      { campo: "preciocompra", valorAnterior: "$ 3.000", valorNuevo: "$ 3.500" },
      { campo: "precioventa", valorAnterior: "$ 5.000", valorNuevo: "$ 6.000" },
    ]);
  });

  it("categoría y proveedor se muestran por nombre", () => {
    expect(diferenciasDeProducto(base, { ...base, categoria: 2 }, nombres)).toEqual([
      { campo: "categoria", valorAnterior: "Lápices", valorNuevo: "Cuadernos" },
    ]);
  });

  it("vencimiento, tienda online y observaciones en texto legible", () => {
    const r = diferenciasDeProducto(
      { ...base, fechavencimiento: new Date("2026-12-31T03:00:00Z") },
      { ...base, tiendaonline: 1, observaciones: "Sin tapa" },
      nombres
    );
    expect(r).toEqual([
      { campo: "fechavencimiento", valorAnterior: "31/12/2026", valorNuevo: "Sin vencimiento" },
      { campo: "tiendaonline", valorAnterior: "No", valorNuevo: "Sí" },
      { campo: "observaciones", valorAnterior: "(vacío)", valorNuevo: "Sin tapa" },
    ]);
  });

  it("tiene etiqueta para cada campo auditado", () => {
    expect(ETIQUETA_CAMPO.precioventa).toBe("Precio de venta");
    expect(ETIQUETA_CAMPO.preciocompra).toBe("Costo");
  });
});
