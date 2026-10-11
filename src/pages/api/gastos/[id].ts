import { NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { filtroGastos, puedeModificarGasto, puedeUsarTipo } from "@/lib/auth/gastos";
import { gastoUpdateSchema } from "@/types/gastosSchemas";
import { INCLUIR_USUARIO } from "./index";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const idParam = req.query.id;
  if (Array.isArray(idParam)) return res.status(400).json({ error: "Se recibió más de un ID" });
  const id = Number(idParam);
  if (isNaN(id)) return res.status(400).json({ error: "ID inválido" });

  try {
    if (req.method === "GET") {
      const gasto = await prisma.gastos.findFirst({ where: { id, ...filtroGastos(req.usuario) }, include: INCLUIR_USUARIO });
      if (!gasto) return res.status(404).json({ error: "No encontrado" });
      return res.status(200).json(gasto);
    }

    const existente = await prisma.gastos.findUnique({ where: { id } });
    if (!existente) return res.status(404).json({ error: "No encontrado" });
    if (!puedeModificarGasto(req.usuario, existente)) {
      return res.status(403).json({ error: "No tenés permiso para modificar este gasto" });
    }

    if (req.method === "PUT") {
      const parsed = gastoUpdateSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return res.status(400).json({ error: "Datos inválidos", details: parsed.error.format() });
      }
      if (parsed.data.tipo && !puedeUsarTipo(req.usuario, parsed.data.tipo)) {
        return res.status(403).json({ error: "No tenés permiso para registrar gastos de tipo Sueldos" });
      }
      const updated = await prisma.gastos.update({ where: { id }, data: parsed.data, include: INCLUIR_USUARIO });
      return res.status(200).json(updated);
    }

    await prisma.gastos.delete({ where: { id } });
    return res.status(200).json({ message: "Gasto eliminado" });
  } catch (error) {
    return res.status(500).json({ error: "Hubo un problema en la llamada", data: error instanceof Error ? error.message : error });
  }
}

export default conPermiso({ GET: "gastos.leer", PUT: "gastos.editar", DELETE: "gastos.eliminar" }, handler);
