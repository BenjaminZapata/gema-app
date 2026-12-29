import { NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { filtroGastos, puedeModificarGasto, puedeUsarTipo } from "@/lib/auth/gastos";
import { gastoUpdateSchema } from "@/types/gastosSchemas";
import { INCLUIR_USUARIO, LEER_CONFIRMADO } from "./index";
import { asignarGastoACaja, responderErrorDeCaja } from "@/lib/caja/servicio";
import { cajaEstaCerrada, mediosEfectivo } from "@/lib/caja/enganches";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const idParam = req.query.id;
  if (Array.isArray(idParam)) return res.status(400).json({ error: "Se recibió más de un ID" });
  const id = Number(idParam);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "ID inválido" });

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
    if (await cajaEstaCerrada(prisma, existente.cajaId)) {
      return res.status(409).json({ error: "Ese gasto ya está en una caja cerrada" });
    }

    if (req.method === "PUT") {
      const parsed = gastoUpdateSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Datos inválidos" });
      }
      if (parsed.data.tipo && !puedeUsarTipo(req.usuario, parsed.data.tipo)) {
        return res.status(403).json({ error: "No tenés permiso para registrar gastos de tipo Sueldos" });
      }
      const medioId = parsed.data.medioId ?? existente.medioId;
      const afectaCaja = parsed.data.afectaCaja ?? existente.afectaCaja;
      const updated = await prisma.$transaction(async (tx) => {
        const esEfectivo = medioId !== null && (await mediosEfectivo(tx, [medioId])).size > 0;
        const total = parsed.data.total ?? existente.total;
        // Lo que ya estaba restado no vuelve a contar: solo se valida lo que se suma al gasto.
        const yaRestado = existente.cajaId !== null ? existente.total : 0;
        const cajaId = !(afectaCaja && esEfectivo) ? null : total <= yaRestado ? existente.cajaId : await asignarGastoACaja(tx, total - yaRestado);
        return tx.gastos.update({ where: { id }, data: { ...parsed.data, cajaId }, include: INCLUIR_USUARIO });
      }, LEER_CONFIRMADO);
      return res.status(200).json(updated);
    }

    await prisma.gastos.delete({ where: { id } });
    return res.status(200).json({ message: "Gasto eliminado" });
  } catch (error) {
    return responderErrorDeCaja(res, error);
  }
}

export default conPermiso({ GET: "gastos.leer", PUT: "gastos.editar", DELETE: "gastos.eliminar" }, handler);
