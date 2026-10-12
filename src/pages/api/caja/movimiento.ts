import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { registrarMovimientoCaja, responderErrorDeCaja } from "@/lib/caja/servicio";
import { movimientoCajaSchema } from "@/types/cajaSchemas";
import { primerError } from "@/types/ventasSchemas";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const parsed = movimientoCajaSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
  try {
    await registrarMovimientoCaja(parsed.data, req.usuario.id);
    return res.status(201).json({ ok: true });
  } catch (error) {
    return responderErrorDeCaja(res, error);
  }
}

export default conPermiso({ POST: "caja.operar" }, handler);
