import { NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { compararClave, hashearClave, validarClave } from "@/lib/auth/claves";
import { cambiarClaveSchema } from "@/types/usuariosSchemas";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const parsed = cambiarClaveSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Datos inválidos" });
  try {
    const usuario = await prisma.usuarios.findUniqueOrThrow({ where: { id: req.usuario.id } });
    if (!(await compararClave(parsed.data.claveActual, usuario.claveHash))) {
      return res.status(400).json({ error: "La clave actual no es correcta" });
    }
    const errorClave = validarClave(usuario.rol, parsed.data.claveNueva);
    if (errorClave) return res.status(400).json({ error: errorClave });
    await prisma.usuarios.update({
      where: { id: usuario.id },
      data: { claveHash: await hashearClave(parsed.data.claveNueva) },
    });
    return res.status(200).json({ ok: true });
  } catch (error) {
    return res.status(500).json({ error: "Hubo un problema en la llamada", data: error instanceof Error ? error.message : error });
  }
}

export default conPermiso({ PUT: "sesion.usar" }, handler);
