import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { responderErrorInterno } from "@/lib/errores";
import { validarRango } from "@/lib/panel/calculos";
import { armarPanel } from "@/lib/panel/servicio";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const rango = validarRango(req.query.desde, req.query.hasta);
  if ("error" in rango) return res.status(400).json({ error: rango.error });
  try {
    return res.status(200).json(await armarPanel(rango));
  } catch (error) {
    return responderErrorInterno(res, error);
  }
}

export default conPermiso({ GET: "panel.ver" }, handler);
