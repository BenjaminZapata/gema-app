import { describe, expect, it } from "vitest";
import {
  disponible,
  esMoroso,
  MENSAJE_MOROSO,
  MENSAJE_SUSPENDIDO,
  mediosSinCuentaCorriente,
  mensajeLimite,
  rechazoBorrarMedio,
  nuevaDeudaDesde,
  validarAjuste,
  validarCobro,
  validarVentaACuenta,
} from "./reglas";

const ahora = new Date("2026-10-12T15:00:00Z");
const diasAtras = (n: number) => new Date(ahora.getTime() - n * 24 * 60 * 60 * 1000);

describe("esMoroso", () => {
  it("sin deuda nunca es moroso", () => {
    expect(esMoroso({ saldo: 0, deudaDesde: diasAtras(90), ultimoPagoEn: null }, ahora)).toBe(false);
  });
  it("deuda reciente no es morosa", () => {
    expect(esMoroso({ saldo: 500, deudaDesde: diasAtras(10), ultimoPagoEn: null }, ahora)).toBe(false);
  });
  it("nunca pagó y la deuda tiene 31 días: moroso", () => {
    expect(esMoroso({ saldo: 500, deudaDesde: diasAtras(31), ultimoPagoEn: null }, ahora)).toBe(true);
  });
  it("la deuda es vieja pero pagó hace 5 días: no es moroso", () => {
    expect(esMoroso({ saldo: 500, deudaDesde: diasAtras(90), ultimoPagoEn: diasAtras(5) }, ahora)).toBe(false);
  });
  it("pagó hace 40 días y sigue debiendo desde hace 60: moroso", () => {
    expect(esMoroso({ saldo: 500, deudaDesde: diasAtras(60), ultimoPagoEn: diasAtras(40) }, ahora)).toBe(true);
  });
  it("pagó todo hace un año y volvió a deber hace 3 días: no es moroso", () => {
    expect(esMoroso({ saldo: 500, deudaDesde: diasAtras(3), ultimoPagoEn: diasAtras(365) }, ahora)).toBe(false);
  });
});

describe("validarVentaACuenta", () => {
  const base = { estado: "ACTIVO" as const, saldo: 3000, limiteCredito: 10000, deudaDesde: diasAtras(3), ultimoPagoEn: null };
  it("dentro del límite pasa", () => {
    expect(validarVentaACuenta(base, 7000, ahora)).toBeNull();
    expect(disponible(base)).toBe(7000);
  });
  it("supera el límite: mensaje con lo disponible", () => {
    expect(validarVentaACuenta(base, 7001, ahora)).toBe(mensajeLimite(7000));
    expect(mensajeLimite(7000)).toBe("Venta rechazada: El monto supera el límite de crédito disponible ($ 7.000 disponibles).");
  });
  it("orden: suspendido antes que moroso, moroso antes que límite", () => {
    const moroso = { ...base, deudaDesde: diasAtras(45) };
    expect(validarVentaACuenta({ ...moroso, estado: "SUSPENDIDO" }, 99999, ahora)).toBe(MENSAJE_SUSPENDIDO);
    expect(validarVentaACuenta(moroso, 99999, ahora)).toBe(MENSAJE_MOROSO);
    expect(MENSAJE_SUSPENDIDO).toBe("Venta rechazada: El cliente se encuentra Suspendido.");
  });
  it("límite 0: no se le fía y lo disponible nunca es negativo", () => {
    expect(validarVentaACuenta({ ...base, saldo: 0, limiteCredito: 0, deudaDesde: null }, 1, ahora)).toBe(mensajeLimite(0));
    expect(disponible({ limiteCredito: 1000, saldo: 5000 })).toBe(0);
  });
});

describe("nuevaDeudaDesde", () => {
  const antes = diasAtras(20);
  it("empieza a deber: ahora", () => {
    expect(nuevaDeudaDesde(0, 500, null, ahora)).toEqual(ahora);
    expect(nuevaDeudaDesde(-200, 100, null, ahora)).toEqual(ahora);
  });
  it("sigue debiendo: conserva la fecha", () => {
    expect(nuevaDeudaDesde(500, 800, antes, ahora)).toEqual(antes);
  });
  it("queda sin deuda: vacía", () => {
    expect(nuevaDeudaDesde(500, 0, antes, ahora)).toBeNull();
    expect(nuevaDeudaDesde(500, -100, antes, ahora)).toBeNull();
  });
});

describe("validaciones de cobro y ajuste", () => {
  it("cobro: entero positivo y no más que la deuda", () => {
    expect(validarCobro(1000, 1000)).toBeNull();
    expect(validarCobro(1000, 0)).toBe("El monto tiene que ser un entero mayor a 0");
    expect(validarCobro(1000, 1500)).toBe("El pago no puede superar la deuda ($ 1.000)");
  });
  it("ajuste: distinto de 0, con observación y sin dejar saldo negativo", () => {
    expect(validarAjuste(1000, -300, "Redondeo")).toBeNull();
    expect(validarAjuste(1000, 0, "x")).toBe("El ajuste tiene que ser un entero distinto de 0");
    expect(validarAjuste(1000, 200, "  ")).toBe("La observación es obligatoria");
    expect(validarAjuste(1000, -1500, "x")).toBe("El saldo no puede quedar negativo");
  });
});

describe("medio Cuenta Corriente", () => {
  it("no se puede borrar", () => {
    expect(rechazoBorrarMedio({ esCuentaCorriente: true })).toBe("El medio Cuenta Corriente no se puede eliminar: lo usan las ventas a cuenta");
    expect(rechazoBorrarMedio({ esCuentaCorriente: false })).toBeNull();
  });
  it("no se ofrece donde no corresponde (gastos)", () => {
    const medios = [{ id: 1, esCuentaCorriente: false }, { id: 2, esCuentaCorriente: true }, { id: 3 }];
    expect(mediosSinCuentaCorriente(medios).map((m) => m.id)).toEqual([1, 3]);
  });
});
