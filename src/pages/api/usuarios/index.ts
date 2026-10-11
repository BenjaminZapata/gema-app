import { NextApiResponse } from "next";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { hashearClave, validarClave } from "@/lib/auth/claves";
import { puede } from "@/lib/auth/permisos";
import { puedeGestionar } from "@/lib/auth/reglasUsuarios";
import { crearUsuarioSchema } from "@/types/usuariosSchemas";

export const SELECT_USUARIO = {
  id: true,
  nombre: true,
  rol: true,
  activo: true,
  creado: true,
  ultimoLogin: true,
} as const;

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  try {
    switch (req.method) {
      case "GET": {
        const where = puede(req.usuario.rol, "usuarios.gestionarTodos") ? {} : { rol: "EMPLEADO" as const };
        const usuarios = await prisma.usuarios.findMany({
          where,
          select: SELECT_USUARIO,
          orderBy: [{ activo: "desc" }, { rol: "asc" }, { nombre: "asc" }],
        });
        return res.status(200).json(usuarios);
      }
      case "POST": {
        const parsed = crearUsuarioSchema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: "Datos inválidos" });
        const { nombre, rol, clave } = parsed.data;
        if (!puedeGestionar(req.usuario.rol, rol)) {
          return res.status(403).json({ error: "No tenés permiso para crear usuarios con ese rol" });
        }
        const errorClave = validarClave(rol, clave);
        if (errorClave) return res.status(400).json({ error: errorClave });
        const creado = await prisma.usuarios.create({
          data: { nombre, rol, claveHash: await hashearClave(clave) },
          select: SELECT_USUARIO,
        });
        return res.status(201).json(creado);
      }
    }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return res.status(409).json({ error: "Ya existe un usuario con ese nombre" });
    }
    return res.status(500).json({ error: "Hubo un problema en la llamada", data: error instanceof Error ? error.message : error });
  }
}

export default conPermiso({ GET: "usuarios.gestionarEmpleados", POST: "usuarios.gestionarEmpleados" }, handler);
