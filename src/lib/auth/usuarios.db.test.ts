// Prueba de integración contra la base de desarrollo (usa DATABASE_URL y SESION_SECRETO de .env.local).
// Se corre con: npm run test:db
// Desactiva por un momento a los demás dueños para que queden exactamente dos, y al final los restaura.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import { hashearClave } from "@/lib/auth/claves";
import { firmarSesion, secretoSesion } from "@/lib/auth/sesion";
import editarUsuario from "@/pages/api/usuarios/[id]";
import yo from "@/pages/api/auth/yo";

const PREFIJO = "Prueba Carrera Dueño";

function crearRes() {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    headers: {} as Record<string, unknown>,
    status(c: number) { res.statusCode = c; return res; },
    json(b: unknown) { res.body = b; return res; },
    setHeader(k: string, v: unknown) { res.headers[k] = v; return res; },
  };
  return res;
}

async function cookieDe(id: number) {
  const u = await prisma.usuarios.findUniqueOrThrow({ where: { id } });
  return firmarSesion({ id, rol: u.rol, version: u.sesionVersion }, secretoSesion());
}

async function llamar(handler: (req: NextApiRequest, res: NextApiResponse) => unknown, token: string, method: string, query = {}, body = {}) {
  const req = { method, query, body, cookies: { gema_sesion: token } } as unknown as NextApiRequest;
  const res = crearRes();
  await handler(req, res as unknown as NextApiResponse);
  return res;
}

describe("gestión de usuarios con cambios simultáneos", () => {
  let otrosDuenos: number[] = [];
  let a = 0;
  let b = 0;
  let empleado = 0;

  beforeAll(async () => {
    await prisma.usuarios.deleteMany({ where: { nombre: { startsWith: PREFIJO } } });
    otrosDuenos = (await prisma.usuarios.findMany({ where: { rol: "DUENO", activo: true }, select: { id: true } })).map((u) => u.id);
    await prisma.usuarios.updateMany({ where: { id: { in: otrosDuenos } }, data: { activo: false } });
    const claveHash = await hashearClave("clave-de-prueba");
    a = (await prisma.usuarios.create({ data: { nombre: `${PREFIJO} A`, rol: "DUENO", claveHash } })).id;
    b = (await prisma.usuarios.create({ data: { nombre: `${PREFIJO} B`, rol: "DUENO", claveHash } })).id;
    empleado = (await prisma.usuarios.create({ data: { nombre: `${PREFIJO} Empleado`, rol: "EMPLEADO", claveHash: await hashearClave("1234") } })).id;
  });

  afterAll(async () => {
    await prisma.usuarios.deleteMany({ where: { nombre: { startsWith: PREFIJO } } });
    await prisma.usuarios.updateMany({ where: { id: { in: otrosDuenos } }, data: { activo: true } });
    await prisma.$disconnect();
  });

  it("dos dueños que se desactivan entre sí al mismo tiempo no dejan el sistema sin dueño", async () => {
    const [tokenA, tokenB] = [await cookieDe(a), await cookieDe(b)];
    const respuestas = await Promise.all([
      llamar(editarUsuario, tokenA, "PUT", { id: String(b) }, { activo: false }),
      llamar(editarUsuario, tokenB, "PUT", { id: String(a) }, { activo: false }),
    ]);
    expect(respuestas.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect(await prisma.usuarios.count({ where: { id: { in: [a, b] }, activo: true } })).toBe(1);
  });

  it("cambiarle la clave a un empleado cierra la sesión que tenía abierta", async () => {
    const duenoActivo = (await prisma.usuarios.findFirstOrThrow({ where: { id: { in: [a, b] }, activo: true } })).id;
    const tokenEmpleado = await cookieDe(empleado);
    expect((await llamar(yo, tokenEmpleado, "GET")).statusCode).toBe(200);

    const cambio = await llamar(editarUsuario, await cookieDe(duenoActivo), "PUT", { id: String(empleado) }, { clave: "5678" });
    expect(cambio.statusCode).toBe(200);
    expect((await llamar(yo, tokenEmpleado, "GET")).statusCode).toBe(401);
  });

  it("si un dueño se cambia su propia clave, recibe una cookie nueva y sigue adentro", async () => {
    const duenoActivo = (await prisma.usuarios.findFirstOrThrow({ where: { id: { in: [a, b] }, activo: true } })).id;
    const cambio = await llamar(editarUsuario, await cookieDe(duenoActivo), "PUT", { id: String(duenoActivo) }, { clave: "otra-clave-larga" });
    expect(cambio.statusCode).toBe(200);
    const cookie = String(cambio.headers["Set-Cookie"]);
    const token = cookie.split(";")[0].replace("gema_sesion=", "");
    expect((await llamar(yo, token, "GET")).statusCode).toBe(200);
  });
});
