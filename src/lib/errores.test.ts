import { describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import type { NextApiResponse } from "next";
import { esConflictoDeTransaccion, responderErrorInterno } from "./errores";

const errorPrisma = (code: string, message = "x") =>
  new Prisma.PrismaClientKnownRequestError(message, { code, clientVersion: "test" });

describe("esConflictoDeTransaccion", () => {
  it("reconoce el conflicto de escritura o deadlock de Prisma (P2034)", () => {
    expect(esConflictoDeTransaccion(errorPrisma("P2034"))).toBe(true);
  });
  it("reconoce el deadlock de MySQL que llega como error genérico", () => {
    expect(esConflictoDeTransaccion(new Error("Deadlock found when trying to get lock; try restarting transaction"))).toBe(true);
  });
  it("no confunde otros errores", () => {
    expect(esConflictoDeTransaccion(errorPrisma("P2002"))).toBe(false);
    expect(esConflictoDeTransaccion(new Error("otra cosa"))).toBe(false);
    expect(esConflictoDeTransaccion("texto")).toBe(false);
  });
});

describe("responderErrorInterno", () => {
  it("responde 500 sin el detalle del error y lo deja en el log del servidor", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = { status: vi.fn(), json: vi.fn() };
    res.status.mockReturnValue(res);
    const error = new Error("Can't reach database server at db:3306 con clave secreta");
    responderErrorInterno(res as unknown as NextApiResponse, error);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: "Hubo un problema en la llamada" });
    expect(log).toHaveBeenCalledWith(error);
    log.mockRestore();
  });
});
