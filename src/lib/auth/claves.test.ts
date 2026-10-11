import { describe, expect, it } from "vitest";
import {
  compararClave,
  estaBloqueado,
  hashearClave,
  minutosRestantes,
  registrarFallo,
  requiereClaveNueva,
  validarClave,
} from "./claves";

const AHORA = new Date("2026-10-11T12:00:00Z");
const masMs = (ms: number) => new Date(AHORA.getTime() + ms);

describe("validarClave", () => {
  it("acepta PIN de 4 a 6 dígitos, incluso con ceros a la izquierda", () => {
    expect(validarClave("EMPLEADO", "0123")).toBeNull();
    expect(validarClave("GERENTE", "000000")).toBeNull();
  });
  it("rechaza PIN corto, largo, con letras o vacío", () => {
    expect(validarClave("EMPLEADO", "123")).toBe("El PIN debe tener entre 4 y 6 números");
    expect(validarClave("EMPLEADO", "1234567")).not.toBeNull();
    expect(validarClave("EMPLEADO", "12a4")).not.toBeNull();
    expect(validarClave("EMPLEADO", "")).not.toBeNull();
  });
  it("exige contraseña de al menos 8 caracteres al dueño", () => {
    expect(validarClave("DUENO", "1234")).toBe("La contraseña debe tener al menos 8 caracteres");
    expect(validarClave("DUENO", "abcdefgh")).toBeNull();
  });
  it("rechaza valores que no son texto", () => {
    expect(validarClave("DUENO", undefined)).toBe("La clave es obligatoria");
    expect(validarClave("EMPLEADO", 1234)).toBe("La clave es obligatoria");
  });
});

describe("hashearClave / compararClave", () => {
  it("valida la clave correcta y rechaza otra", async () => {
    const hash = await hashearClave("0123");
    expect(hash).not.toContain("0123");
    expect(await compararClave("0123", hash)).toBe(true);
    expect(await compararClave("123", hash)).toBe(false);
  });
});

describe("registrarFallo", () => {
  it("suma intentos sin bloquear hasta el quinto", () => {
    expect(registrarFallo(0, AHORA)).toEqual({ intentosFallidos: 1, bloqueadoHasta: null });
    expect(registrarFallo(3, AHORA)).toEqual({ intentosFallidos: 4, bloqueadoHasta: null });
  });
  it("al quinto fallo bloquea 5 minutos y reinicia el contador", () => {
    expect(registrarFallo(4, AHORA)).toEqual({ intentosFallidos: 0, bloqueadoHasta: masMs(5 * 60_000) });
  });
});

describe("estaBloqueado", () => {
  it("solo está bloqueado mientras bloqueadoHasta sea futuro", () => {
    expect(estaBloqueado(null, AHORA)).toBe(false);
    expect(estaBloqueado(masMs(1000), AHORA)).toBe(true);
    expect(estaBloqueado(AHORA, AHORA)).toBe(false);
    expect(estaBloqueado(masMs(-1000), AHORA)).toBe(false);
  });
});

describe("minutosRestantes", () => {
  it("redondea hacia arriba y nunca devuelve menos de 1", () => {
    expect(minutosRestantes(masMs(4.5 * 60_000), AHORA)).toBe(5);
    expect(minutosRestantes(masMs(10_000), AHORA)).toBe(1);
  });
});

describe("requiereClaveNueva", () => {
  it("solo cuando cambia el tipo de clave (contraseña <-> PIN)", () => {
    expect(requiereClaveNueva("EMPLEADO", "GERENTE")).toBe(false);
    expect(requiereClaveNueva("EMPLEADO", "DUENO")).toBe(true);
    expect(requiereClaveNueva("DUENO", "GERENTE")).toBe(true);
    expect(requiereClaveNueva("DUENO", "DUENO")).toBe(false);
  });
});
