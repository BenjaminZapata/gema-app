import { describe, expect, it } from "vitest";
import {
  calcularKpis,
  combinarPorMedio,
  etiquetarAlertas,
  medioLider,
  mesesDelRango,
  preajuste,
  rankingProductos,
  validarRango,
  type BajaManual,
} from "./calculos";

describe("validarRango", () => {
  it("convierte días de Argentina a instantes, con hasta incluido", () => {
    const r = validarRango("2026-09-01", "2026-09-30");
    expect(r).toEqual({
      desde: "2026-09-01",
      hasta: "2026-09-30",
      inicio: new Date("2026-09-01T03:00:00.000Z"),
      fin: new Date("2026-10-01T03:00:00.000Z"),
    });
  });
  it("rechaza fechas inválidas, invertidas y rangos de más de 366 días", () => {
    expect(validarRango("2026-02-30", "2026-03-01")).toEqual({ error: "Fecha inválida" });
    expect(validarRango(undefined, "2026-03-01")).toEqual({ error: "Fecha inválida" });
    expect(validarRango("01/09/2026", "2026-09-30")).toEqual({ error: "Fecha inválida" });
    expect(validarRango("2026-09-02", "2026-09-01")).toEqual({ error: "La fecha DESDE no puede ser posterior a HASTA" });
    expect(validarRango("2025-01-01", "2026-01-02")).toEqual({ error: "El rango no puede superar 366 días" });
    expect("error" in validarRango("2024-01-01", "2024-12-31")).toBe(false);
  });
});

describe("preajuste", () => {
  it("hoy, semana desde el lunes, mes actual y últimos 30 días", () => {
    // 2026-10-14 es miércoles.
    expect(preajuste("HOY", "2026-10-14")).toEqual({ desde: "2026-10-14", hasta: "2026-10-14" });
    expect(preajuste("SEMANA", "2026-10-14")).toEqual({ desde: "2026-10-12", hasta: "2026-10-14" });
    expect(preajuste("SEMANA", "2026-10-18")).toEqual({ desde: "2026-10-12", hasta: "2026-10-18" });
    expect(preajuste("SEMANA", "2026-10-12")).toEqual({ desde: "2026-10-12", hasta: "2026-10-12" });
    expect(preajuste("MES", "2026-10-14")).toEqual({ desde: "2026-10-01", hasta: "2026-10-14" });
    expect(preajuste("ULTIMOS_30", "2026-03-10")).toEqual({ desde: "2026-02-09", hasta: "2026-03-10" });
  });
});

describe("mesesDelRango", () => {
  it("abarca los meses completos que toca el rango", () => {
    expect(mesesDelRango({ desde: "2026-09-15", hasta: "2026-10-03" })).toEqual({
      inicio: new Date("2026-09-01T03:00:00.000Z"),
      fin: new Date("2026-11-01T03:00:00.000Z"),
    });
    expect(mesesDelRango({ desde: "2026-12-05", hasta: "2026-12-20" }).fin).toEqual(new Date("2027-01-01T03:00:00.000Z"));
  });
});

describe("medio líder y KPIs", () => {
  const mp = { medioId: 2, nombre: "MERCADOPAGO", transacciones: 3, monto: 4600 };
  it("une pagos y cobros del mismo medio y elige por transacciones", () => {
    const filas = combinarPorMedio([mp, { medioId: 1, nombre: "EFECTIVO", transacciones: 1, monto: 1000 }], [{ medioId: 1, nombre: "EFECTIVO", transacciones: 1, monto: 500 }]);
    expect(filas).toContainEqual({ medioId: 1, nombre: "EFECTIVO", transacciones: 2, monto: 1500 });
    expect(medioLider(filas)).toEqual({ medioId: 2, nombre: "MERCADOPAGO", transacciones: 3, porcentaje: 60, monto: 4600 });
  });
  it("empate de transacciones: gana el de mayor monto", () => {
    expect(medioLider([{ ...mp, transacciones: 2, monto: 100 }, { medioId: 1, nombre: "EFECTIVO", transacciones: 2, monto: 900 }])?.nombre).toBe("EFECTIVO");
  });
  it("sin transacciones: null; sin ventas: ticket 0", () => {
    expect(medioLider([])).toBeNull();
    const k = calcularKpis({ cobradoVentas: 0, cobradoDeudas: 0, gastosTotales: 300, costoVendido: 0, cantidadVentas: 0, sumaTotalesVentas: 0, porMedio: [] });
    expect(k).toEqual({ ventasTotales: 0, gastosTotales: 300, costoVendido: 0, gananciaNeta: -300, cantidadVentas: 0, ticketPromedio: 0, medioLider: null });
  });
  it("ganancia neta = cobrado − costo de lo vendido − gastos; ticket redondeado", () => {
    const k = calcularKpis({ cobradoVentas: 5600, cobradoDeudas: 1200, gastosTotales: 700, costoVendido: 2000, cantidadVentas: 3, sumaTotalesVentas: 1000, porMedio: [mp] });
    expect(k).toMatchObject({ ventasTotales: 6800, gananciaNeta: 4100, ticketPromedio: 333 });
  });
});

describe("rankingProductos", () => {
  it("margen = ingreso − costo; destacados y Top 10 con desempates", () => {
    const filas = Array.from({ length: 12 }, (_, i) => ({ id: `P${i}`, nombre: `Producto ${String(i).padStart(2, "0")}`, unidades: 1, ingreso: 100 * i, costo: 0 }));
    filas.push({ id: "MUCHAS", nombre: "Lápiz", unidades: 50, ingreso: 500, costo: 450 });
    filas.push({ id: "EMPATE", nombre: "Agenda", unidades: 1, ingreso: 1100, costo: 0 });
    const r = rankingProductos(filas);
    expect(r.top10).toHaveLength(10);
    expect(r.top10[0]).toEqual({ id: "EMPATE", nombre: "Agenda", unidades: 1, ingreso: 1100, margen: 1100 });
    expect(r.top10[1].id).toBe("P11");
    expect(r.destacados.ganancia?.id).toBe("EMPATE");
    expect(r.destacados.unidades).toMatchObject({ id: "MUCHAS", margen: 50 });
  });
  it("sin ventas: destacados null y Top 10 vacío", () => {
    expect(rankingProductos([])).toEqual({ destacados: { unidades: null, ganancia: null }, top10: [] });
  });
});

describe("etiquetarAlertas", () => {
  const h = { horaApertura: "07:00", horaCierre: "20:30", umbralBajasMes: 3 };
  const rango = { inicio: new Date("2026-09-01T03:00:00.000Z"), fin: new Date("2026-10-01T03:00:00.000Z") };
  let id = 0;
  // `hora` en hora Argentina.
  const baja = (dia: string, hora: string, productoId: string, cantidad: number, tipo: BajaManual["tipo"] = "CORRECCION"): BajaManual => ({
    id: ++id,
    fecha: new Date(`${dia}T${hora}:00.000-03:00`),
    productoId,
    producto: `Libro ${productoId}`,
    usuario: "Empleado",
    tipo,
    cantidad,
  });

  it("una baja de 5 en horario dispara 'recurrente' con usuario, hora y unidades (criterio 2 del PDF)", () => {
    const [a] = etiquetarAlertas([baja("2026-09-14", "12:00", "A", -5)], rango, h);
    expect(a).toEqual({
      id: a.id,
      fecha: "2026-09-14T15:00:00.000Z",
      producto: { id: "A", nombre: "Libro A" },
      usuario: "Empleado",
      tipo: "CORRECCION",
      unidades: 5,
      etiquetas: ["RECURRENTE"],
    });
  });
  it("umbral: 3 en el mes no alerta, 4 sí; el mes completo cuenta aunque la baja esté fuera del rango", () => {
    expect(etiquetarAlertas([baja("2026-09-10", "12:00", "B", -2), baja("2026-09-11", "12:00", "B", -1)], rango, h)).toEqual([]);
    const cuatro = etiquetarAlertas([baja("2026-09-10", "12:00", "B", -2), baja("2026-09-11", "12:00", "B", -2)], rango, h);
    expect(cuatro.map((x) => x.etiquetas)).toEqual([["RECURRENTE"], ["RECURRENTE"]]);
    // Octubre: se suma para su mes pero no se lista porque está fuera del rango.
    const borde = etiquetarAlertas([baja("2026-09-30", "12:00", "C", -2), baja("2026-10-01", "12:00", "C", -2)], rango, h);
    expect(borde).toEqual([]);
  });
  it("horario: 06:59 y el cierre justo alertan; 07:00 y 20:29 no", () => {
    const r = etiquetarAlertas(
      [baja("2026-09-02", "06:59", "D", -1), baja("2026-09-03", "07:00", "E", -1), baja("2026-09-04", "20:29", "F", -1), baja("2026-09-05", "20:30", "G", -1)],
      rango,
      h
    );
    expect(r.map((x) => [x.producto.id, x.etiquetas])).toEqual([
      ["G", ["FUERA_DE_HORARIO"]],
      ["D", ["FUERA_DE_HORARIO"]],
    ]);
  });
  it("recuento con faltante siempre alerta; etiquetas combinadas; ignora subas", () => {
    const r = etiquetarAlertas([baja("2026-09-06", "22:00", "H", -4, "RECUENTO"), baja("2026-09-07", "12:00", "I", 3, "RECUENTO")], rango, h);
    expect(r).toHaveLength(1);
    expect(r[0].etiquetas).toEqual(["RECURRENTE", "FUERA_DE_HORARIO", "FALTANTE_RECUENTO"]);
  });
});
