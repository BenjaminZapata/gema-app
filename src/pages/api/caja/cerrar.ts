import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { cerrarCaja, responderErrorDeCaja } from "@/lib/caja/servicio";
import { cerrarCajaSchema } from "@/types/cajaSchemas";
import { primerError } from "@/types/ventasSchemas";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const parsed = cerrarCajaSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
  try {
    return res.status(200).json(await cerrarCaja(parsed.data, req.usuario.id));
  } catch (error) {
    return responderErrorDeCaja(res, error);
  }
}

export default conPermiso({ POST: "caja.operar" }, handler);
