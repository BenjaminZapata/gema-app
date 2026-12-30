import { prisma } from "@/lib/prisma";
import { crearConPermiso } from "./crearConPermiso";
import { secretoSesion } from "./sesion";

export type { ReqConUsuario, UsuarioSesion } from "./crearConPermiso";

export const conPermiso = crearConPermiso({
  secreto: secretoSesion,
  buscarUsuarioActivo: (id) =>
    prisma.usuarios.findFirst({
      where: { id, activo: true },
      select: { id: true, nombre: true, rol: true, sesionVersion: true },
    }),
});
