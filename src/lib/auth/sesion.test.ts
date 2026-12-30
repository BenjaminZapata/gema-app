import { describe, expect, it } from "vitest";
import { cookieBorrada, cookieSesion, firmarSesion, verificarSesion } from "./sesion";

const SECRETO = "s".repeat(40);
const AHORA = new Date("2026-10-11T08:00:00Z");
const masSeg = (s: number) => new Date(AHORA.getTime() + s * 1000);

describe("firmarSesion / verificarSesion", () => {
  it("devuelve id, rol y versión de un token válido", async () => {
    const token = await firmarSesion({ id: 7, rol: "GERENTE", version: 3 }, SECRETO, AHORA);
    expect(await verificarSesion(token, SECRETO, masSeg(60))).toEqual({ id: 7, rol: "GERENTE", version: 3 });
  });

  it("un token sin versión (emitido antes de existir) cuenta como versión 0", async () => {
    const token = await firmarSesion({ id: 7, rol: "GERENTE" }, SECRETO, AHORA);
    expect(await verificarSesion(token, SECRETO, masSeg(60))).toEqual({ id: 7, rol: "GERENTE", version: 0 });
  });

  it("sigue válido a las 11:59 h y vence a las 12 h", async () => {
    const token = await firmarSesion({ id: 1, rol: "DUENO" }, SECRETO, AHORA);
    expect(await verificarSesion(token, SECRETO, masSeg(12 * 3600 - 60))).not.toBeNull();
    expect(await verificarSesion(token, SECRETO, masSeg(12 * 3600 + 1))).toBeNull();
  });

  it("rechaza tokens firmados con otro secreto, alterados o ausentes", async () => {
    const token = await firmarSesion({ id: 1, rol: "DUENO" }, SECRETO, AHORA);
    expect(await verificarSesion(token, "o".repeat(40), AHORA)).toBeNull();
    expect(await verificarSesion(token.slice(0, -2) + "xx", SECRETO, AHORA)).toBeNull();
    expect(await verificarSesion(undefined, SECRETO, AHORA)).toBeNull();
    expect(await verificarSesion("basura", SECRETO, AHORA)).toBeNull();
  });

  it("no firma con un secreto corto", async () => {
    await expect(firmarSesion({ id: 1, rol: "DUENO" }, "corto", AHORA)).rejects.toThrow("SESION_SECRETO");
  });

  it("con secreto corto o vacío, verificar devuelve null", async () => {
    const token = await firmarSesion({ id: 1, rol: "DUENO" }, SECRETO, AHORA);
    expect(await verificarSesion(token, "", AHORA)).toBeNull();
  });
});

describe("cookies", () => {
  it("la cookie de sesión es httpOnly, Lax y dura 12 h", () => {
    const c = cookieSesion("TOKEN");
    expect(c).toContain("gema_sesion=TOKEN");
    expect(c).toContain("HttpOnly");
    expect(c).toContain("SameSite=Lax");
    expect(c).toContain("Path=/");
    expect(c).toContain("Max-Age=43200");
  });
  it("la cookie borrada vence inmediatamente", () => {
    expect(cookieBorrada()).toContain("gema_sesion=;");
    expect(cookieBorrada()).toContain("Max-Age=0");
  });
});
