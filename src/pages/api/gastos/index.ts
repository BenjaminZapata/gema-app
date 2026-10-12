import { NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { filtroGastos, puedeUsarTipo } from "@/lib/auth/gastos";
import { gastoSchema } from "@/types/gastosSchemas";
import { responderErrorInterno } from "@/lib/errores";
import { cajaAbiertaId, mediosEfectivo } from "@/lib/caja/enganches";

export const INCLUIR_USUARIO = {
  usuario: { select: { id: true, nombre: true } },
  medio: { select: { id: true, nombre: true, esEfectivo: true } },
} as const;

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
          return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Datos inválidos" });
        }
        if (!puedeUsarTipo(req.usuario, parsed.data.tipo)) {
          return res.status(403).json({ error: "No tenés permiso para registrar gastos de tipo Sueldos" });
        }
        const created = await prisma.$transaction(async (tx) => {
          const esEfectivo = (await mediosEfectivo(tx, [parsed.data.medioId])).size > 0;
          // Solo el efectivo que descuenta de la caja se asigna a una caja (o queda pendiente si no hay una abierta).
          const cajaId = parsed.data.afectaCaja && esEfectivo ? await cajaAbiertaId(tx) : null;
          return tx.gastos.create({
            data: {
              nombre: parsed.data.nombre,
              tipo: parsed.data.tipo,
              fecha: parsed.data.fecha,
              observaciones: parsed.data.observaciones ?? "",
              total: parsed.data.total,
              usuarioId: req.usuario.id,
              medioId: parsed.data.medioId,
              afectaCaja: parsed.data.afectaCaja,
              cajaId,
            },
            include: INCLUIR_USUARIO,
          });
        });
        return res.status(201).json(created);
      }
    }
  } catch (error) {
    return responderErrorInterno(res, error);
  }
}

export default conPermiso({ GET: "gastos.leer", POST: "gastos.crear" }, handler);
