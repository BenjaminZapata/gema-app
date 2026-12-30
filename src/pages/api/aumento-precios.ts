import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { aumentarPrecios, responderErrorDeProducto } from "@/lib/productos/servicio";
import { aumentoPreciosSchema } from "@/types/productosSchemas";
import { primerError } from "@/types/ventasSchemas";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const parsed = aumentoPreciosSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
  try {
    return res.status(200).json({ actualizados: await aumentarPrecios(parsed.data, req.usuario.id) });
  } catch (error) {
    return responderErrorDeProducto(res, error);
  }
}

export default conPermiso({ POST: "productos.aumentoMasivo" }, handler);
