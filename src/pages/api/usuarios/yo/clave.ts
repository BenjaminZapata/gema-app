import { NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { compararClave, hashearClave, validarClave } from "@/lib/auth/claves";
import { cookieSesion, firmarSesion, secretoSesion } from "@/lib/auth/sesion";
import { cambiarClaveSchema } from "@/types/usuariosSchemas";
import { responderErrorInterno } from "@/lib/errores";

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
    // Subir la versión cierra las sesiones abiertas en otras PCs; esta recibe una cookie nueva.
    const actualizado = await prisma.usuarios.update({
      where: { id: usuario.id },
      data: { claveHash: await hashearClave(parsed.data.claveNueva), sesionVersion: { increment: 1 } },
    });
    const token = await firmarSesion(
      { id: actualizado.id, rol: actualizado.rol, version: actualizado.sesionVersion },
      secretoSesion()
    );
    res.setHeader("Set-Cookie", cookieSesion(token));
    return res.status(200).json({ ok: true });
  } catch (error) {
    return responderErrorInterno(res, error);
  }
}

export default conPermiso({ PUT: "sesion.usar" }, handler);
