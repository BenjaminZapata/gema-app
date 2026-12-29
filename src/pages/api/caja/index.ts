import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { estadoActual, responderErrorDeCaja } from "@/lib/caja/servicio";

async function handler(_req: ReqConUsuario, res: NextApiResponse) {
  try {
    return res.status(200).json(await estadoActual());
  } catch (error) {
    return responderErrorDeCaja(res, error);
  }
}

export default conPermiso({ GET: "caja.operar" }, handler);
