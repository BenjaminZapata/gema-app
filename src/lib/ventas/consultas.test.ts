import { describe, expect, it } from "vitest";
import { aVentaLectura, type VentaConsultada } from "./consultas";

const ventaVieja: VentaConsultada = {
  id: 470,
  fecha: new Date("2026-06-24T12:43:15.495Z"),
  total: 400,
  estado: "ACTIVA",
  anuladaEn: null,
  motivoAnulacion: null,
  requiereNotaCredito: false,
  solicitaFactura: false,
  facturaEmail: null,
  facturaCuitRazon: null,
  usuario: null,
  cliente: null,
  anuladaPor: null,
  detalles: [
    { productocodigo: "10020101", cantidad: 2, preciounitario: 150, descuentoCentesimos: 0, subtotal: 300, producto: { nombre: "COPIA DOBLE FAZ", categoria: 4 } },
    { productocodigo: "100101010", cantidad: 1, preciounitario: 100, descuentoCentesimos: 0, subtotal: 100, producto: { nombre: "COPIA SIMPLE", categoria: 4 } },
  ],
  pagos: [{ id: 1, monto: 400, facturado: true, medio: { id: 3, nombre: "POSNET" } }],
};

describe("aVentaLectura", () => {
  it("convierte una venta migrada (sin descuentos, un pago facturado)", () => {
    expect(aVentaLectura(ventaVieja)).toEqual({
      id: 470,
      fecha: "2026-06-24T12:43:15.495Z",
      total: 400,
      estado: "ACTIVA",
      anuladaEn: null,
      motivoAnulacion: null,
      anuladaPor: null,
      requiereNotaCredito: false,
      solicitaFactura: false,
      facturaEmail: null,
      facturaCuitRazon: null,
      usuario: null,
  cliente: null,
      estadoFacturacion: "FACTURADA",
      detalles: [
        { productocodigo: "10020101", nombre: "COPIA DOBLE FAZ", categoria: 4, cantidad: 2, preciounitario: 150, descuentoCentesimos: 0, subtotal: 300 },
        { productocodigo: "100101010", nombre: "COPIA SIMPLE", categoria: 4, cantidad: 1, preciounitario: 100, descuentoCentesimos: 0, subtotal: 100 },
      ],
      pagos: [{ id: 1, monto: 400, facturado: true, medio: { id: 3, nombre: "POSNET" } }],
    });
  });

  it("nunca expone el costo", () => {
    const texto = JSON.stringify(aVentaLectura(ventaVieja));
    expect(texto).not.toMatch(/costo|preciocompra/i);
  });

  it("calcula el estado de facturación parcial", () => {
    const venta = { ...ventaVieja, pagos: [...ventaVieja.pagos, { id: 2, monto: 1, facturado: false, medio: { id: 1, nombre: "EFECTIVO" } }] };
    expect(aVentaLectura(venta).estadoFacturacion).toBe("PARCIAL");
  });
});
