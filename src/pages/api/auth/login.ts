import { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import {
  compararClave,
  estaBloqueado,
  MAX_INTENTOS,
  MINUTOS_BLOQUEO,
  minutosRestantes,
  registrarFallo,
} from "@/lib/auth/claves";
import { cookieSesion, firmarSesion, secretoSesion } from "@/lib/auth/sesion";
import { loginSchema } from "@/types/usuariosSchemas";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ error: "Método no permitido" });
  }
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Datos inválidos" });

  try {
    const ahora = new Date();
    const usuario = await prisma.usuarios.findFirst({ where: { id: parsed.data.usuarioId, activo: true } });
    if (!usuario) return res.status(401).json({ error: "Usuario no encontrado" });

    if (usuario.bloqueadoHasta && estaBloqueado(usuario.bloqueadoHasta, ahora)) {
      return res.status(423).json({
        error: `Usuario bloqueado, reintentá en ${minutosRestantes(usuario.bloqueadoHasta, ahora)} minutos`,
      });
    }

    const correcta = await compararClave(parsed.data.clave, usuario.claveHash);
    if (!correcta) {
      const fallo = registrarFallo(usuario.intentosFallidos, ahora);
      await prisma.usuarios.update({ where: { id: usuario.id }, data: fallo });
      if (fallo.bloqueadoHasta) {
        return res.status(423).json({ error: `Usuario bloqueado, reintentá en ${MINUTOS_BLOQUEO} minutos` });
      }
      return res.status(401).json({
        error: `Clave incorrecta (quedan ${MAX_INTENTOS - fallo.intentosFallidos} intentos)`,
      });
    }

    await prisma.usuarios.update({
      where: { id: usuario.id },
      data: { intentosFallidos: 0, bloqueadoHasta: null, ultimoLogin: ahora },
    });
    const token = await firmarSesion({ id: usuario.id, rol: usuario.rol }, secretoSesion(), ahora);
    res.setHeader("Set-Cookie", cookieSesion(token));
    return res.status(200).json({ id: usuario.id, nombre: usuario.nombre, rol: usuario.rol });
  } catch (error) {
    return res.status(500).json({ error: "Hubo un problema en la llamada", data: error instanceof Error ? error.message : error });
  }
}
