import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { leerIdProducto } from "@/lib/productos/api";
import { ingresarStock, responderErrorDeProducto } from "@/lib/productos/servicio";
import { ingresoStockSchema } from "@/types/productosSchemas";
import { primerError } from "@/types/ventasSchemas";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const id = leerIdProducto(req);
  if (!id) return res.status(400).json({ error: "Código de producto inválido" });
  const parsed = ingresoStockSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
  try {
    return res.status(200).json(await ingresarStock(id, parsed.data, req.usuario.id));
  } catch (error) {
    return responderErrorDeProducto(res, error);
  }
}

export default conPermiso({ POST: "stock.ingresar" }, handler);
