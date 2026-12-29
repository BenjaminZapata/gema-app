import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { listarActividad, responderErrorDeProducto } from "@/lib/productos/servicio";
import { filtroActividadSchema } from "@/types/productosSchemas";
import { primerError } from "@/types/ventasSchemas";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const parsed = filtroActividadSchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
  try {
    return res.status(200).json(await listarActividad(parsed.data));
  } catch (error) {
    return responderErrorDeProducto(res, error);
  }
}

export default conPermiso({ GET: "actividad.ver" }, handler);
