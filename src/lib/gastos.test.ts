import { describe, expect, it } from "vitest";
import { fechaDeGasto } from "./gastos";

describe("fechaDeGasto", () => {
  it("conserva el día guardado en cualquier zona horaria", () => {
    const f = fechaDeGasto("2026-12-01T00:00:00.000Z");
    expect([f.getFullYear(), f.getMonth() + 1, f.getDate()]).toEqual([2026, 12, 1]);
  });
});
