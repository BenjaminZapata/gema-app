// Integración: la API de gastos asigna caja y protege los gastos de cajas cerradas. npm run test:db
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import { firmarSesion, secretoSesion } from "@/lib/auth/sesion";
import crearGasto from "@/pages/api/gastos/index";
import gastoPorId from "@/pages/api/gastos/[id]";
import { abrirCaja, cerrarCaja } from "./servicio";

const PREFIJO = "PRUEBA-F4G";
const ctx = { efectivo: 0, tarjeta: 0, token: "", cajasPrevias: [] as number[] };

function res() {
  const r = { statusCode: 200, body: undefined as unknown, status(c: number) { r.statusCode = c; return r; }, json(b: unknown) { r.body = b; return r; }, setHeader() { return r; } };
  return r;
}
async function llamar(h: (q: NextApiRequest, s: NextApiResponse) => unknown, method: string, body?: unknown, query: Record<string, string> = {}) {
  const r = res();
  await h({ method, body, query, cookies: { gema_sesion: ctx.token } } as unknown as NextApiRequest, r as unknown as NextApiResponse);
  return r;
}

beforeAll(async () => {
  await prisma.cajas.updateMany({ where: { abiertaUnica: 1 }, data: { abiertaUnica: null, cerradaEn: new Date(), esperado: 0, contado: 0, diferencia: 0, quedaParaManana: 0 } });
  ctx.cajasPrevias = (await prisma.cajas.findMany({ select: { id: true } })).map((c) => c.id);
  ctx.efectivo = (await prisma.mediosdepago.create({ data: { nombre: `${PREFIJO} Efectivo`, esEfectivo: true } })).id;
  ctx.tarjeta = (await prisma.mediosdepago.create({ data: { nombre: `${PREFIJO} Tarjeta` } })).id;
  const dueno = await prisma.usuarios.findFirstOrThrow({ where: { rol: "DUENO", activo: true } });
  ctx.token = await firmarSesion({ id: dueno.id, rol: dueno.rol, version: dueno.sesionVersion }, secretoSesion());
});

afterAll(async () => {
  await prisma.cajas.updateMany({ where: { abiertaUnica: 1 }, data: { abiertaUnica: null, cerradaEn: new Date(), esperado: 0, contado: 0, diferencia: 0, quedaParaManana: 0 } });
  const cajas = (await prisma.cajas.findMany({ where: { id: { notIn: ctx.cajasPrevias } }, select: { id: true } })).map((c) => c.id);
  await prisma.gastos.deleteMany({ where: { nombre: { startsWith: PREFIJO } } });
  await prisma.movimientoscaja.deleteMany({ where: { cajaId: { in: cajas } } });
  await prisma.pagosventa.updateMany({ where: { cajaId: { in: cajas } }, data: { cajaId: null } });
  await prisma.cajas.deleteMany({ where: { id: { in: cajas } } });
  await prisma.mediosdepago.deleteMany({ where: { nombre: { startsWith: PREFIJO } } });
  await prisma.$disconnect();
});

describe("API de gastos con caja", () => {
  it("asigna la caja abierta al gasto en efectivo que descuenta, y no deja tocarlo una vez cerrada", async () => {
    const { caja } = await abrirCaja(1000, (await prisma.usuarios.findFirstOrThrow({ where: { rol: "DUENO" } })).id);
    const fecha = new Date().toISOString().slice(0, 10);
    const r = await llamar(crearGasto, "POST", { nombre: `${PREFIJO} luz`, tipo: "Servicios", fecha, total: 400, medioId: ctx.efectivo, afectaCaja: true });
    expect(r.statusCode).toBe(201);
    const gasto = r.body as { id: number; cajaId: number | null; medio: { nombre: string } };
    expect(gasto.cajaId).toBe(caja.id);
    const digital = await llamar(crearGasto, "POST", { nombre: `${PREFIJO} alquiler`, tipo: "Alquiler", fecha, total: 9000, medioId: ctx.tarjeta, afectaCaja: true });
    expect((digital.body as { cajaId: number | null }).cajaId).toBeNull();
    await cerrarCaja({ contado: 600, quedaParaManana: 0 }, (await prisma.usuarios.findFirstOrThrow({ where: { rol: "DUENO" } })).id);
    expect((await llamar(gastoPorId, "PUT", { total: 1 }, { id: String(gasto.id) })).statusCode).toBe(409);
    expect((await llamar(gastoPorId, "DELETE", undefined, { id: String(gasto.id) })).statusCode).toBe(409);
  });

  it("un gasto nuevo sin medio de pago da 400", async () => {
    const r = await llamar(crearGasto, "POST", { nombre: `${PREFIJO} x`, tipo: "Otros", fecha: "2026-10-12", total: 1 });
    expect(r.statusCode).toBe(400);
  });
});
