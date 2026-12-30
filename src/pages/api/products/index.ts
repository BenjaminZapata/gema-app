import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { prisma } from "@/lib/prisma";
import { crearProducto, responderErrorDeProducto } from "@/lib/productos/servicio";
import { crearProductoSchema } from "@/types/productosSchemas";
import { primerError } from "@/types/ventasSchemas";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  try {
    if (req.method === "GET") {
      // Por defecto solo los activos; ?bajas=1 para la lista de dados de baja.
      const productos = await prisma.productos.findMany({ where: { activo: req.query.bajas !== "1" } });
      return res.status(200).json(productos);
    }
    const parsed = crearProductoSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
    return res.status(201).json(await crearProducto(parsed.data, req.usuario.id));
  } catch (error) {
    return responderErrorDeProducto(res, error);
  }
}

export default conPermiso({ GET: "productos.leer", POST: "productos.editar" }, handler);
