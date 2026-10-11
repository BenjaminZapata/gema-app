import { NextApiRequest, NextApiResponse } from "next";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashearClave, validarClave } from "@/lib/auth/claves";
import { validarSetup } from "@/lib/auth/reglasUsuarios";
import { cookieSesion, firmarSesion, secretoSesion } from "@/lib/auth/sesion";
import { setupSchema } from "@/types/usuariosSchemas";
import { esConflictoDeTransaccion, responderErrorInterno } from "@/lib/errores";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    switch (req.method) {
      case "GET": {
        const cantidad = await prisma.usuarios.count();
        return res.status(200).json({ necesitaSetup: cantidad === 0 });
      }
      case "POST": {
        const parsed = setupSchema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: "Datos inválidos" });
        const errorClave = validarClave("DUENO", parsed.data.clave);
        if (errorClave) return res.status(400).json({ error: errorClave });

        const claveHash = await hashearClave(parsed.data.clave);
        // Serializable: dos pedidos simultáneos no pueden crear dos dueños iniciales.
        const creado = await prisma
          .$transaction(
            async (tx) => {
              if (validarSetup(await tx.usuarios.count())) return null;
              return tx.usuarios.create({
                data: { nombre: parsed.data.nombre, rol: "DUENO", claveHash, ultimoLogin: new Date() },
                select: { id: true, nombre: true, rol: true, sesionVersion: true },
              });
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
          )
          .catch((error) => {
            if (esConflictoDeTransaccion(error)) return null;
            throw error;
          });
        if (!creado) return res.status(409).json({ error: "La configuración inicial ya fue realizada" });

        const token = await firmarSesion(
          { id: creado.id, rol: creado.rol, version: creado.sesionVersion },
          secretoSesion()
        );
        res.setHeader("Set-Cookie", cookieSesion(token));
        return res.status(201).json({ id: creado.id, nombre: creado.nombre, rol: creado.rol });
      }
      default:
        res.setHeader("Allow", ["GET", "POST"]);
        return res.status(405).json({ error: "Método no permitido" });
    }
  } catch (error) {
    return responderErrorInterno(res, error);
  }
}
