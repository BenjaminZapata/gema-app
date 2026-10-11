import { NextApiResponse } from "next";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { hashearClave, requiereClaveNueva, validarClave } from "@/lib/auth/claves";
import { dejaSinDueno, puedeGestionar } from "@/lib/auth/reglasUsuarios";
import { editarUsuarioSchema } from "@/types/usuariosSchemas";
import { SELECT_USUARIO } from "./index";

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

    const otrosDuenosActivos = await prisma.usuarios.count({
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
      return res.status(409).json({ error: "Tiene que quedar al menos un dueño activo" });
    }

    const actualizado = await prisma.usuarios.update({
      where: { id },
      data: {
        nombre: datos.nombre,
        rol: rolNuevo,
        activo: activoNuevo,
        ...(datos.clave
          ? { claveHash: await hashearClave(datos.clave), intentosFallidos: 0, bloqueadoHasta: null }
          : {}),
      },
      select: SELECT_USUARIO,
    });
    return res.status(200).json(actualizado);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return res.status(409).json({ error: "Ya existe un usuario con ese nombre" });
    }
    return res.status(500).json({ error: "Hubo un problema en la llamada", data: error instanceof Error ? error.message : error });
  }
}

export default conPermiso({ PUT: "usuarios.gestionarEmpleados" }, handler);
