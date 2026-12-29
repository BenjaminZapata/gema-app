import { describe, expect, it } from "vitest";
import type { VentaLectura } from "@/types/ventas";
import { claveMes, resumenDelDia, totalesPorCategoria, totalesPorMesYMedio, totalesPorProducto } from "./resumen";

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
  cliente: null,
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
  it("lo fiado no es ingreso: el medio Cuenta Corriente no suma al total ni al desglose", () => {
    const hoy = new Date("2026-10-11T18:00:00.000Z");
    const conCuenta = [...medios, { id: "3", nombre: "CUENTA CORRIENTE", esCuentaCorriente: true }];
    const mixta = venta({
      id: 2,
      total: 3000,
      pagos: [
        { id: 2, monto: 1000, facturado: false, medio: { id: 1, nombre: "EFECTIVO" } },
        { id: 3, monto: 2000, facturado: false, medio: { id: 3, nombre: "CUENTA CORRIENTE" } },
      ],
    });
    const r = resumenDelDia([mixta], conCuenta, hoy, [], [{ medioId: 2, total: 500 }]);
    expect(r.total).toBe(1000);
    expect(r.porMedio).toEqual([
      { id: 1, nombre: "EFECTIVO", total: 1000 },
      { id: 2, nombre: "POSNET", total: 500 },
    ]);
  });

  it("suma los cobros de cuenta corriente del día a su medio", () => {
    const hoy = new Date("2026-10-11T18:00:00.000Z");
    const r = resumenDelDia([venta({ id: 1 })], medios, hoy, [], [{ medioId: 2, total: 400 }]);
    expect(r.porMedio).toEqual([
      { id: 1, nombre: "EFECTIVO", total: 1000 },
      { id: 2, nombre: "POSNET", total: 400 },
    ]);
  });

  it("resta los gastos del día que afectan caja de cada medio", () => {
    const hoy = new Date("2026-10-11T18:00:00.000Z");
    const r = resumenDelDia([venta({ id: 1 })], medios, hoy, [{ medioId: 1, total: 300 }, { medioId: 2, total: 50 }]);
    expect(r.porMedio).toEqual([
      { id: 1, nombre: "EFECTIVO", total: 700 },
      { id: 2, nombre: "POSNET", total: -50 },
    ]);
  });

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

describe("gráficos por categoría y por producto", () => {
  const detalle = (productocodigo: string, nombre: string, categoria: number, cantidad: number, subtotal: number) => ({
    productocodigo,
    nombre,
    categoria,
    cantidad,
    preciounitario: subtotal / cantidad,
    descuentoCentesimos: 0,
    subtotal,
  });
  const ventas = [
    // "DADO-DE-BAJA" ya no está en la lista de productos activos: sus ventas tienen que seguir contando.
    venta({ id: 1, detalles: [detalle("A1", "Lápiz", 1, 2, 1600), detalle("DADO-DE-BAJA", "Goma vieja", 2, 1, 300)] }),
    venta({ id: 2, detalles: [detalle("A1", "Lápiz", 1, 1, 800)] }),
    venta({ id: 3, estado: "ANULADA", detalles: [detalle("A1", "Lápiz", 1, 5, 4000)] }),
  ];

  it("suma por categoría con el nombre de la categoría, sin anuladas", () => {
    expect(totalesPorCategoria(ventas, [{ id: 1, nombre: "Lápices" }, { id: 2, nombre: "Gomas" }])).toEqual([
      { id: 1, label: "Lápices", value: 2400 },
      { id: 2, label: "Gomas", value: 300 },
    ]);
  });

  it("suma por producto con unidades en la etiqueta, aunque esté dado de baja", () => {
    expect(totalesPorProducto(ventas)).toEqual([
      { id: "A1", label: "Lápiz (3)", value: 2400 },
      { id: "DADO-DE-BAJA", label: "Goma vieja (1)", value: 300 },
    ]);
  });
});
