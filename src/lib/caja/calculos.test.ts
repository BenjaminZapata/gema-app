import { describe, expect, it } from "vitest";
import { desglosePorDia, esperadoDeCaja, estadoDeCaja, horaArgentina, textoCobros, textoPendientes, validarCierre, validarHora, validarRetiro } from "./calculos";

describe("esperadoDeCaja", () => {
  it("fondo + ventas en efectivo + ingresos − retiros − gastos", () => {
    expect(esperadoDeCaja({ fondoInicial: 10000, pagosEfectivo: 2000, ingresos: 500, retiros: 3000, gastosEfectivo: 1200 })).toBe(8300);
  });
  it("caso del PDF: 2.000 de ventas previas y fondo de 10.000 dan 12.000", () => {
    expect(esperadoDeCaja({ fondoInicial: 10000, pagosEfectivo: 2000, ingresos: 0, retiros: 0, gastosEfectivo: 0 })).toBe(12000);
  });
});

describe("validarCierre", () => {
  it("sin diferencia no pide motivo y calcula el retiro", () => {
    expect(validarCierre({ esperado: 12000, contado: 12000, quedaParaManana: 10000 })).toEqual({ diferencia: 0, retiro: 2000 });
  });
  it("faltante sin motivo es error; con motivo pasa", () => {
    expect(validarCierre({ esperado: 12000, contado: 11500, quedaParaManana: 10000 })).toEqual({ error: "Hay una diferencia: indicá el motivo" });
    expect(validarCierre({ esperado: 12000, contado: 11500, motivo: "Vuelto mal dado", quedaParaManana: 10000 })).toEqual({ diferencia: -500, retiro: 1500 });
  });
  it("sobrante también pide motivo", () => {
    expect(validarCierre({ esperado: 100, contado: 150, motivo: "  ", quedaParaManana: 0 })).toEqual({ error: "Hay una diferencia: indicá el motivo" });
  });
  it("lo que queda para mañana tiene que estar entre 0 y lo contado", () => {
    expect(validarCierre({ esperado: 1000, contado: 1000, quedaParaManana: 1500 })).toEqual({ error: "Lo que queda en caja no puede ser más que lo contado" });
    expect(validarCierre({ esperado: 1000, contado: 1000, quedaParaManana: -1 })).toEqual({ error: "Lo que queda en caja tiene que ser un número entero mayor o igual a 0" });
  });
  it("lo contado tiene que ser entero mayor o igual a 0", () => {
    expect(validarCierre({ esperado: 1000, contado: -5, quedaParaManana: 0 })).toEqual({ error: "El efectivo contado tiene que ser un número entero mayor o igual a 0" });
  });
});

describe("validarRetiro", () => {
  it("se puede retirar hasta lo disponible, ni un peso más", () => {
    expect(validarRetiro(5000, 5000)).toBeNull();
    expect(validarRetiro(5001, 5000)).toMatch(/supera lo disponible/);
    expect(validarRetiro(1, -2000)).toMatch(/supera lo disponible/);
  });
});

describe("estadoDeCaja", () => {
  // 11/10 15:00 en Argentina = 18:00 UTC
  const ahora = new Date("2026-10-11T18:00:00Z");
  const base = { abierta: true, pendientes: 0, ahora, horaCierre: "20:30", abiertaEn: new Date("2026-10-11T12:00:00Z") };
  it("abierta hoy y antes del cierre: verde", () => {
    expect(estadoDeCaja(base)).toBe("VERDE");
  });
  it("desde la hora de cierre: rojo de cierre", () => {
    expect(estadoDeCaja({ ...base, ahora: new Date("2026-10-11T23:30:00Z") })).toBe("ROJO_CIERRE");
  });
  it("abierta desde otro día gana sobre la hora de cierre", () => {
    expect(estadoDeCaja({ ...base, ahora: new Date("2026-10-12T23:45:00Z") })).toBe("ROJO_OTRO_DIA");
  });
  it("sin caja: amarillo con pendientes, gris sin pendientes", () => {
    expect(estadoDeCaja({ ...base, abierta: false, abiertaEn: null, pendientes: 2 })).toBe("AMARILLO");
    expect(estadoDeCaja({ ...base, abierta: false, abiertaEn: null })).toBe("SIN_CAJA");
  });
});

describe("textoCobros", () => {
  it("lista los cobros de cuenta corriente con cliente y monto", () => {
    expect(textoCobros([])).toBe("Ninguno");
    expect(textoCobros([{ cliente: "Ana", monto: 5000 }, { cliente: "Beto", monto: 300 }])).toBe("Ana $ 5.000 · Beto $ 300");
  });
});

describe("auxiliares", () => {
  it("hora y desglose en hora argentina", () => {
    expect(horaArgentina(new Date("2026-10-11T23:30:00Z"))).toBe("20:30");
    expect(
      desglosePorDia([
        { fecha: new Date("2026-10-12T13:00:00Z"), monto: 300 },
        { fecha: new Date("2026-10-11T02:30:00Z"), monto: 100 },
        { fecha: new Date("2026-10-11T20:00:00Z"), monto: 200 },
      ])
    ).toEqual([
      { dia: "2026-10-10", total: 100 },
      { dia: "2026-10-11", total: 200 },
      { dia: "2026-10-12", total: 300 },
    ]);
  });
  it("valida HH:MM", () => {
    expect(validarHora("20:30")).toBe(true);
    expect(validarHora("00:00")).toBe(true);
    expect(validarHora("24:00")).toBe(false);
    expect(validarHora("8:30")).toBe(false);
  });
  it("texto de pendientes en singular y plural", () => {
    expect(textoPendientes(1)).toBe("1 venta en efectivo sin abrir caja");
    expect(textoPendientes(3)).toBe("3 ventas en efectivo sin abrir caja");
  });
});
