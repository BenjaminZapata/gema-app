import type { NextApiRequest, NextApiResponse } from "next";
import { puede, type Accion, type Rol } from "./permisos";
import { COOKIE_SESION, verificarSesion } from "./sesion";

export interface UsuarioSesion {
  id: number;
  nombre: string;
  rol: Rol;
}

export type ReqConUsuario = NextApiRequest & { usuario: UsuarioSesion };

type Metodo = "GET" | "POST" | "PUT" | "DELETE";
export type AccionesPorMetodo = Partial<Record<Metodo, Accion>>;
type Handler = (req: ReqConUsuario, res: NextApiResponse) => unknown | Promise<unknown>;

export interface DependenciasPermiso {
  secreto: () => string;
  buscarUsuarioActivo: (id: number) => Promise<(UsuarioSesion & { sesionVersion: number }) | null>;
}

export function crearConPermiso(deps: DependenciasPermiso) {
  return function conPermiso(acciones: AccionesPorMetodo, handler: Handler) {
    return async function manejar(req: NextApiRequest, res: NextApiResponse) {
      const accion = acciones[req.method as Metodo];
      if (!accion) {
        res.setHeader("Allow", Object.keys(acciones));
        return res.status(405).json({ error: `Método ${req.method} no permitido` });
      }
      const sesion = await verificarSesion(req.cookies?.[COOKIE_SESION], deps.secreto());
      if (!sesion) return res.status(401).json({ error: "Sesión no válida" });
      const encontrado = await deps.buscarUsuarioActivo(sesion.id);
      if (!encontrado || encontrado.sesionVersion !== sesion.version) {
        return res.status(401).json({ error: "Sesión no válida" });
      }
      const usuario: UsuarioSesion = { id: encontrado.id, nombre: encontrado.nombre, rol: encontrado.rol };
      if (!puede(usuario.rol, accion)) {
        return res.status(403).json({ error: "No tenés permiso para realizar esta acción" });
      }
      (req as ReqConUsuario).usuario = usuario;
      return handler(req as ReqConUsuario, res);
    };
  };
}
