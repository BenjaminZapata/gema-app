import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { detalleCaja, responderErrorDeCaja } from "@/lib/caja/servicio";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const id = Number(req.query.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Caja inválida" });
  try {
    return res.status(200).json(await detalleCaja(id));
  } catch (error) {
    return responderErrorDeCaja(res, error);
  }
}

export default conPermiso({ GET: "caja.historial" }, handler);
