import { describe, expect, it } from "vitest";
import { agruparPorDiaYMedio, contarVentas, diaArgentina, estadoFacturacion, type PagoParaAgrupar } from "./facturacion";

describe("estadoFacturacion", () => {
  it("pendiente, parcial o facturada según sus pagos", () => {
    expect(estadoFacturacion([{ facturado: false }, { facturado: false }])).toBe("PENDIENTE");
    expect(estadoFacturacion([{ facturado: true }, { facturado: false }])).toBe("PARCIAL");
    expect(estadoFacturacion([{ facturado: true }])).toBe("FACTURADA");
  });
  it("una venta de total 0 sin pagos no tiene nada que facturar", () => {
    expect(estadoFacturacion([])).toBe("FACTURADA");
  });
});

describe("diaArgentina", () => {
  it("usa la hora de Argentina aunque en UTC ya sea el día siguiente", () => {
    // 10/10 23:30 en Argentina = 11/10 02:30 UTC
    expect(diaArgentina(new Date("2026-10-11T02:30:00Z"))).toBe("2026-10-10");
    expect(diaArgentina(new Date("2026-10-11T03:00:00Z"))).toBe("2026-10-11");
  });
});

describe("agruparPorDiaYMedio", () => {
  const pago = (p: Partial<PagoParaAgrupar>): PagoParaAgrupar => ({
    pagoId: 1,
    ventaId: 1,
    fecha: new Date("2026-10-10T15:00:00Z"),
    medioId: 1,
    medioNombre: "EFECTIVO",
    monto: 100,
    ...p,
  });

  it("suma por día y medio, cuenta ventas distintas y ordena del día más nuevo al más viejo", () => {
    const grupos = agruparPorDiaYMedio([
      pago({ pagoId: 1, ventaId: 10, monto: 6000 }),
      pago({ pagoId: 2, ventaId: 10, medioId: 2, medioNombre: "POSNET", monto: 4000 }),
      pago({ pagoId: 3, ventaId: 11, monto: 500 }),
      pago({ pagoId: 4, ventaId: 12, fecha: new Date("2026-10-11T15:00:00Z"), monto: 700 }),
    ]);
    expect(grupos).toEqual([
      { dia: "2026-10-11", medioId: 1, medioNombre: "EFECTIVO", cantidadVentas: 1, total: 700, pagoIds: [4], ventaIds: [12] },
      { dia: "2026-10-10", medioId: 1, medioNombre: "EFECTIVO", cantidadVentas: 2, total: 6500, pagoIds: [1, 3], ventaIds: [10, 11] },
      { dia: "2026-10-10", medioId: 2, medioNombre: "POSNET", cantidadVentas: 1, total: 4000, pagoIds: [2], ventaIds: [10] },
    ]);
  });

  it("sin pagos no hay grupos", () => {
    expect(agruparPorDiaYMedio([])).toEqual([]);
  });

  it("contarVentas cuenta ventas, no grupos, y una vez la que tiene dos medios", () => {
    expect(contarVentas([])).toBe(0);
    const mismoGrupo = agruparPorDiaYMedio([pago({ pagoId: 1, ventaId: 10 }), pago({ pagoId: 2, ventaId: 11 })]);
    expect(mismoGrupo).toHaveLength(1);
    expect(contarVentas(mismoGrupo)).toBe(2);
    expect(contarVentas(agruparPorDiaYMedio([pago({ pagoId: 1, ventaId: 10 }), pago({ pagoId: 2, ventaId: 10, medioId: 2 })]))).toBe(1);
  });
});
