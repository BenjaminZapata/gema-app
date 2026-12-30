import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { leerIdProducto } from "@/lib/productos/api";
import { cambiarActivo, modificarProducto, responderErrorDeProducto } from "@/lib/productos/servicio";
import { modificarProductoSchema } from "@/types/productosSchemas";
import { primerError } from "@/types/ventasSchemas";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const id = leerIdProducto(req);
  if (!id) return res.status(400).json({ error: "Código de producto inválido" });
  try {
    if (req.method === "DELETE") return res.status(200).json(await cambiarActivo(id, false, req.usuario.id));
    const parsed = modificarProductoSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
    return res.status(200).json(await modificarProducto(id, parsed.data, req.usuario.id));
  } catch (error) {
    return responderErrorDeProducto(res, error);
  }
}

// DELETE se mantiene como verbo, pero da de baja: el producto conserva su historial.
export default conPermiso({ PUT: "productos.editar", DELETE: "productos.baja" }, handler);
