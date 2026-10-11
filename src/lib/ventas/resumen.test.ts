import { describe, expect, it } from "vitest";
import type { VentaLectura } from "@/types/ventas";
import { claveMes, resumenDelDia, totalesPorMesYMedio } from "./resumen";

const venta = (v: Partial<VentaLectura>): VentaLectura => ({
  id: 1,
  fecha: "2026-10-11T15:00:00.000Z",
  total: 1000,
  estado: "ACTIVA",
  anuladaEn: null,
  motivoAnulacion: null,
  anuladaPor: null,
  requiereNotaCredito: false,
  solicitaFactura: false,
  facturaEmail: null,
  facturaCuitRazon: null,
  usuario: null,
  estadoFacturacion: "PENDIENTE",
  detalles: [],
  pagos: [{ id: 1, monto: 1000, facturado: false, medio: { id: 1, nombre: "EFECTIVO" } }],
  ...v,
});

const medios = [
  { id: "1", nombre: "EFECTIVO" },
  { id: "2", nombre: "POSNET" },
];

describe("resumenDelDia", () => {
  it("suma el día por medio usando los renglones de pago y excluye anuladas", () => {
    const hoy = new Date("2026-10-11T18:00:00.000Z");
    const r = resumenDelDia(
      [
        venta({ id: 1 }),
        venta({
          id: 2,
          total: 10000,
          pagos: [
            { id: 2, monto: 6000, facturado: false, medio: { id: 1, nombre: "EFECTIVO" } },
            { id: 3, monto: 4000, facturado: false, medio: { id: 2, nombre: "POSNET" } },
          ],
        }),
        venta({ id: 3, estado: "ANULADA", total: 500 }),
        venta({ id: 4, fecha: "2026-10-01T15:00:00.000Z" }),
      ],
      medios,
      hoy
    );
    expect(r.total).toBe(11000);
    expect(r.porMedio).toEqual([
      { id: 1, nombre: "EFECTIVO", total: 7000 },
      { id: 2, nombre: "POSNET", total: 4000 },
    ]);
  });
});

describe("totalesPorMesYMedio", () => {
  it("agrupa por mes y medio sin anuladas", () => {
    const r = totalesPorMesYMedio([venta({ id: 1 }), venta({ id: 2, estado: "ANULADA" })]);
    const clave = claveMes(new Date("2026-10-11T15:00:00.000Z"));
    expect(r.porMes[clave]).toBe(1000);
    expect(r.porMesYMedio[clave][1]).toBe(1000);
  });
});
