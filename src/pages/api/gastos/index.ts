import { NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { filtroGastos, puedeUsarTipo } from "@/lib/auth/gastos";
import { gastoSchema } from "@/types/gastosSchemas";

export const INCLUIR_USUARIO = { usuario: { select: { id: true, nombre: true } } } as const;

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  try {
    switch (req.method) {
      case "GET": {
        const gastos = await prisma.gastos.findMany({
          where: filtroGastos(req.usuario),
          orderBy: { fecha: "desc" },
          include: INCLUIR_USUARIO,
        });
        return res.status(200).json(gastos);
      }
      case "POST": {
        const parsed = gastoSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({ error: "Datos inválidos", details: parsed.error.format() });
        }
        if (!puedeUsarTipo(req.usuario, parsed.data.tipo)) {
          return res.status(403).json({ error: "No tenés permiso para registrar gastos de tipo Sueldos" });
        }
        const created = await prisma.gastos.create({
          data: {
            nombre: parsed.data.nombre,
            tipo: parsed.data.tipo,
            fecha: parsed.data.fecha,
            observaciones: parsed.data.observaciones ?? "",
            total: parsed.data.total,
            usuarioId: req.usuario.id,
          },
          include: INCLUIR_USUARIO,
        });
        return res.status(201).json(created);
      }
    }
  } catch (error) {
    return res.status(500).json({ error: "Hubo un problema en la llamada", data: error instanceof Error ? error.message : error });
  }
}

export default conPermiso({ GET: "gastos.leer", POST: "gastos.crear" }, handler);
