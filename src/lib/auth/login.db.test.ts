// Prueba de integración contra la base de desarrollo (usa DATABASE_URL y SESION_SECRETO de .env.local).
// Se corre con: npm run test:db
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import { hashearClave, MAX_INTENTOS } from "@/lib/auth/claves";
import handler from "@/pages/api/auth/login";

const NOMBRE = "Prueba Concurrencia Login";

function crearRes() {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status(c: number) { res.statusCode = c; return res; },
    json(b: unknown) { res.body = b; return res; },
    setHeader() { return res; },
  };
  return res;
}

async function intentar(usuarioId: number, clave: string) {
  const req = { method: "POST", body: { usuarioId, clave } } as unknown as NextApiRequest;
  const res = crearRes();
  await handler(req, res as unknown as NextApiResponse);
  return res;
}

describe("login con intentos simultáneos", () => {
  let id = 0;

  beforeAll(async () => {
    await prisma.usuarios.deleteMany({ where: { nombre: NOMBRE } });
    const u = await prisma.usuarios.create({
      data: { nombre: NOMBRE, rol: "EMPLEADO", claveHash: await hashearClave("4321") },
    });
    id = u.id;
  });

  afterAll(async () => {
    await prisma.usuarios.deleteMany({ where: { nombre: NOMBRE } });
    await prisma.$disconnect();
  });

  it("4 fallos seguidos avisan los intentos restantes y la clave correcta entra y reinicia el contador", async () => {
    const mensajes: unknown[] = [];
    for (let i = 0; i < 4; i++) mensajes.push((await intentar(id, "9999")).body);
    expect(mensajes[0]).toEqual({ error: "Clave incorrecta (quedan 4 intentos)" });
    expect(mensajes[3]).toEqual({ error: "Clave incorrecta (quedan 1 intentos)" });
    expect((await intentar(id, "4321")).statusCode).toBe(200);
    expect((await prisma.usuarios.findUniqueOrThrow({ where: { id } })).intentosFallidos).toBe(0);
  });

  it("20 PIN incorrectos en paralelo comparan como máximo 5 claves y dejan al usuario bloqueado", async () => {
    const respuestas = await Promise.all(Array.from({ length: 20 }, () => intentar(id, "9999")));
    const comparadas = respuestas.filter((r) => r.statusCode === 401).length;
    expect(comparadas).toBeLessThanOrEqual(MAX_INTENTOS);
    const final = await prisma.usuarios.findUniqueOrThrow({ where: { id } });
    expect(final.bloqueadoHasta).not.toBeNull();
    expect((await intentar(id, "4321")).statusCode).toBe(423);
  });
});
