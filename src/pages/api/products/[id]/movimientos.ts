import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { leerIdProducto } from "@/lib/productos/api";
import { listarMovimientos, responderErrorDeProducto } from "@/lib/productos/servicio";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const id = leerIdProducto(req);
  if (!id) return res.status(400).json({ error: "Código de producto inválido" });
  try {
    return res.status(200).json(await listarMovimientos(id));
  } catch (error) {
    return responderErrorDeProducto(res, error);
  }
}

export default conPermiso({ GET: "stock.verMovimientos" }, handler);
