import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { abrirCaja, responderErrorDeCaja } from "@/lib/caja/servicio";
import { abrirCajaSchema } from "@/types/cajaSchemas";
import { primerError } from "@/types/ventasSchemas";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const parsed = abrirCajaSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
  try {
    const r = await abrirCaja(parsed.data.fondoInicial, req.usuario.id);
    return res.status(201).json({ cajaId: r.caja.id, pendientesAsignados: r.pendientesAsignados });
  } catch (error) {
    return responderErrorDeCaja(res, error);
  }
}

export default conPermiso({ POST: "caja.operar" }, handler);
