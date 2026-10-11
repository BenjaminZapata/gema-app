import { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import {
  compararClave,
  estaBloqueado,
  MAX_INTENTOS,
  MINUTOS_BLOQUEO,
  minutosRestantes,
} from "@/lib/auth/claves";
import { cookieSesion, firmarSesion, secretoSesion } from "@/lib/auth/sesion";
import { loginSchema } from "@/types/usuariosSchemas";
import { responderErrorInterno } from "@/lib/errores";

// Reserva un intento de forma atómica antes de comparar la clave: así, aunque lleguen muchos
// pedidos simultáneos, como máximo MAX_INTENTOS claves se comparan antes del bloqueo.
async function reservarIntento(id: number, ahora: Date): Promise<boolean> {
  const filas = await prisma.$executeRaw`
    UPDATE usuarios SET intentosFallidos = intentosFallidos + 1
    WHERE id = ${id} AND activo = true AND intentosFallidos < ${MAX_INTENTOS}
      AND (bloqueadoHasta IS NULL OR bloqueadoHasta <= ${ahora})`;
  return filas === 1;
}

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

    // Si el bloqueo anterior ya venció, el contador vuelve a cero.
    if (usuario.bloqueadoHasta && !estaBloqueado(usuario.bloqueadoHasta, ahora)) {
      await prisma.usuarios.updateMany({
        where: { id: usuario.id, bloqueadoHasta: usuario.bloqueadoHasta },
        data: { intentosFallidos: 0, bloqueadoHasta: null },
      });
    }

    if (!(await reservarIntento(usuario.id, ahora))) {
      const actual = await prisma.usuarios.findUniqueOrThrow({ where: { id: usuario.id } });
      let hasta = actual.bloqueadoHasta;
      if (!hasta || !estaBloqueado(hasta, ahora)) {
        // Se agotaron los intentos sin que quedara bloqueado (pedidos simultáneos): bloquear ahora.
        hasta = new Date(ahora.getTime() + MINUTOS_BLOQUEO * 60_000);
        await prisma.usuarios.update({ where: { id: usuario.id }, data: { bloqueadoHasta: hasta } });
      }
      return res.status(423).json({
        error: `Usuario bloqueado, reintentá en ${minutosRestantes(hasta, ahora)} minutos`,
      });
    }

    const correcta = await compararClave(parsed.data.clave, usuario.claveHash);
    if (!correcta) {
      const actual = await prisma.usuarios.findUniqueOrThrow({ where: { id: usuario.id } });
      if (actual.intentosFallidos >= MAX_INTENTOS) {
        await prisma.usuarios.update({
          where: { id: usuario.id },
          data: { bloqueadoHasta: new Date(ahora.getTime() + MINUTOS_BLOQUEO * 60_000) },
        });
        return res.status(423).json({ error: `Usuario bloqueado, reintentá en ${MINUTOS_BLOQUEO} minutos` });
      }
      return res.status(401).json({
        error: `Clave incorrecta (quedan ${MAX_INTENTOS - actual.intentosFallidos} intentos)`,
      });
    }

    await prisma.usuarios.update({
      where: { id: usuario.id },
      data: { intentosFallidos: 0, bloqueadoHasta: null, ultimoLogin: ahora },
    });
    const token = await firmarSesion(
      { id: usuario.id, rol: usuario.rol, version: usuario.sesionVersion },
      secretoSesion(),
      ahora
    );
    res.setHeader("Set-Cookie", cookieSesion(token));
    return res.status(200).json({ id: usuario.id, nombre: usuario.nombre, rol: usuario.rol });
  } catch (error) {
    return responderErrorInterno(res, error);
  }
}
