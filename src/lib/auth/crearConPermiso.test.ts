import { describe, expect, it, vi } from "vitest";
import type { NextApiRequest, NextApiResponse } from "next";
import { crearConPermiso, type UsuarioSesion } from "./crearConPermiso";
import { firmarSesion } from "./sesion";

const SECRETO = "s".repeat(40);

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

function crearReq(method: string, token?: string) {
  return { method, cookies: token ? { gema_sesion: token } : {} } as unknown as NextApiRequest;
}

function preparar(usuarioEnBase: UsuarioSesion | null, sesionVersion = 0) {
  const buscarUsuarioActivo = vi.fn(async () => (usuarioEnBase ? { ...usuarioEnBase, sesionVersion } : null));
  const conPermiso = crearConPermiso({ secreto: () => SECRETO, buscarUsuarioActivo });
  const handler = vi.fn((_req, res: NextApiResponse) => res.status(200).json({ ok: true }));
  return { conPermiso, handler, buscarUsuarioActivo };
}

const EMPLEADO: UsuarioSesion = { id: 3, nombre: "Ana", rol: "EMPLEADO" };

describe("conPermiso", () => {
  it("responde 405 si el método no está mapeado", async () => {
    const { conPermiso, handler } = preparar(EMPLEADO);
    const res = crearRes();
    await conPermiso({ GET: "ventas.leer" }, handler)(crearReq("DELETE"), res as unknown as NextApiResponse);
    expect(res.statusCode).toBe(405);
    expect(handler).not.toHaveBeenCalled();
  });

  it("responde 401 sin cookie o con cookie inválida", async () => {
    const { conPermiso, handler } = preparar(EMPLEADO);
    const res1 = crearRes();
    await conPermiso({ GET: "ventas.leer" }, handler)(crearReq("GET"), res1 as unknown as NextApiResponse);
    const res2 = crearRes();
    await conPermiso({ GET: "ventas.leer" }, handler)(crearReq("GET", "basura"), res2 as unknown as NextApiResponse);
    expect(res1.statusCode).toBe(401);
    expect(res2.statusCode).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it("responde 401 si el usuario fue desactivado aunque la cookie siga vigente", async () => {
    const { conPermiso, handler, buscarUsuarioActivo } = preparar(null);
    const token = await firmarSesion({ id: 3, rol: "EMPLEADO" }, SECRETO);
    const res = crearRes();
    await conPermiso({ GET: "ventas.leer" }, handler)(crearReq("GET", token), res as unknown as NextApiResponse);
    expect(buscarUsuarioActivo).toHaveBeenCalledWith(3);
    expect(res.statusCode).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it("responde 403 si el rol no tiene permiso", async () => {
    const { conPermiso, handler } = preparar(EMPLEADO);
    const token = await firmarSesion({ id: 3, rol: "EMPLEADO" }, SECRETO);
    const res = crearRes();
    await conPermiso({ POST: "catalogo.editar" }, handler)(crearReq("POST", token), res as unknown as NextApiResponse);
    expect(res.statusCode).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });

  it("usa el rol actual de la base, no el del token", async () => {
    const { conPermiso, handler } = preparar(EMPLEADO);
    const token = await firmarSesion({ id: 3, rol: "DUENO" }, SECRETO);
    const res = crearRes();
    await conPermiso({ GET: "usuarios.gestionarTodos" }, handler)(crearReq("GET", token), res as unknown as NextApiResponse);
    expect(res.statusCode).toBe(403);
  });

  it("llama al handler con req.usuario cuando todo está bien", async () => {
    const { conPermiso, handler } = preparar(EMPLEADO);
    const token = await firmarSesion({ id: 3, rol: "EMPLEADO" }, SECRETO);
    const req = crearReq("GET", token);
    const res = crearRes();
    await conPermiso({ GET: "ventas.leer" }, handler)(req, res as unknown as NextApiResponse);
    expect(res.statusCode).toBe(200);
    expect(handler).toHaveBeenCalledOnce();
    expect((req as unknown as { usuario: UsuarioSesion }).usuario).toEqual(EMPLEADO);
  });

  it("responde 401 si la versión de sesión del token quedó vieja (clave, rol o estado cambiados)", async () => {
    const { conPermiso, handler } = preparar(EMPLEADO, 2);
    const token = await firmarSesion({ id: 3, rol: "EMPLEADO", version: 1 }, SECRETO);
    const res = crearRes();
    await conPermiso({ GET: "ventas.leer" }, handler)(crearReq("GET", token), res as unknown as NextApiResponse);
    expect(res.statusCode).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it("acepta el token cuando la versión coincide", async () => {
    const { conPermiso, handler } = preparar(EMPLEADO, 2);
    const token = await firmarSesion({ id: 3, rol: "EMPLEADO", version: 2 }, SECRETO);
    const req = crearReq("GET", token);
    const res = crearRes();
    await conPermiso({ GET: "ventas.leer" }, handler)(req, res as unknown as NextApiResponse);
    expect(res.statusCode).toBe(200);
    expect((req as unknown as { usuario: UsuarioSesion }).usuario).toEqual(EMPLEADO);
  });
});
