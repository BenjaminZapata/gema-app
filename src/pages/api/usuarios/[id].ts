import { NextApiResponse } from "next";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { hashearClave, requiereClaveNueva, validarClave } from "@/lib/auth/claves";
import { dejaSinDueno, invalidaSesiones, puedeGestionar } from "@/lib/auth/reglasUsuarios";
import { cookieSesion, firmarSesion, secretoSesion } from "@/lib/auth/sesion";
import { editarUsuarioSchema } from "@/types/usuariosSchemas";
import { SELECT_USUARIO } from "./index";
import { esConflictoDeTransaccion, responderErrorInterno } from "@/lib/errores";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const id = Number(req.query.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "ID inválido" });
  const parsed = editarUsuarioSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "Datos inválidos" });
  const datos = parsed.data;

  try {
    const objetivo = await prisma.usuarios.findUnique({ where: { id } });
    if (!objetivo) return res.status(404).json({ error: "Usuario no encontrado" });

    const rolNuevo = datos.rol ?? objetivo.rol;
    const activoNuevo = datos.activo ?? objetivo.activo;
    if (!puedeGestionar(req.usuario.rol, objetivo.rol) || !puedeGestionar(req.usuario.rol, rolNuevo)) {
      return res.status(403).json({ error: "No tenés permiso para modificar este usuario" });
    }
    if (requiereClaveNueva(objetivo.rol, rolNuevo) && !datos.clave) {
      return res.status(400).json({ error: "Al cambiar a este rol hay que cargar una clave nueva" });
    }
    if (datos.clave !== undefined && datos.clave !== "") {
      const errorClave = validarClave(rolNuevo, datos.clave);
      if (errorClave) return res.status(400).json({ error: errorClave });
    }

    const claveHash = datos.clave ? await hashearClave(datos.clave) : null;
    const cerrarSesiones = invalidaSesiones({
      rolActual: objetivo.rol,
      rolNuevo,
      activoActual: objetivo.activo,
      activoNuevo,
      cambiaClave: claveHash !== null,
    });

    // Serializable: dos cambios simultáneos no pueden dejar a la vez sin dueño activo.
    const actualizado = await prisma.$transaction(
      async (tx) => {
        const otrosDuenosActivos = await tx.usuarios.count({
          where: { rol: "DUENO", activo: true, NOT: { id } },
        });
        if (
          dejaSinDueno({
            rolActual: objetivo.rol,
            activoActual: objetivo.activo,
            rolNuevo,
            activoNuevo,
            otrosDuenosActivos,
          })
        ) {
          return null;
        }
        return tx.usuarios.update({
          where: { id },
          data: {
            nombre: datos.nombre,
            rol: rolNuevo,
            activo: activoNuevo,
            ...(claveHash ? { claveHash, intentosFallidos: 0, bloqueadoHasta: null } : {}),
            ...(cerrarSesiones ? { sesionVersion: { increment: 1 } } : {}),
          },
          select: { ...SELECT_USUARIO, sesionVersion: true },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );
    if (!actualizado) return res.status(409).json({ error: "Tiene que quedar al menos un dueño activo" });

    const { sesionVersion, ...usuario } = actualizado;
    // Si alguien se modificó a sí mismo y sigue activo, se le renueva la cookie para no echarlo.
    if (cerrarSesiones && id === req.usuario.id && usuario.activo) {
      const token = await firmarSesion({ id, rol: usuario.rol, version: sesionVersion }, secretoSesion());
      res.setHeader("Set-Cookie", cookieSesion(token));
    }
    return res.status(200).json(usuario);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return res.status(409).json({ error: "Ya existe un usuario con ese nombre" });
    }
    if (esConflictoDeTransaccion(error)) {
      return res.status(409).json({ error: "Otro cambio se hizo al mismo tiempo, volvé a intentar" });
    }
    return responderErrorInterno(res, error);
  }
}

export default conPermiso({ PUT: "usuarios.gestionarEmpleados" }, handler);
