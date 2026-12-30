import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { modificarVenta, obtenerVenta, responderErrorDeVenta } from "@/lib/ventas/servicio";
import { modificarVentaSchema, primerError } from "@/types/ventasSchemas";

export function idDeVenta(req: ReqConUsuario): number | null {
  const id = Number(req.query.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const id = idDeVenta(req);
  if (id === null) return res.status(400).json({ error: "El ID de la venta no es válido" });
  try {
    if (req.method === "PUT") {
      const parsed = modificarVentaSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
      await modificarVenta(id, parsed.data, req.usuario.id);
    }
    const venta = await obtenerVenta(id);
    if (!venta) return res.status(404).json({ error: "Venta no encontrada" });
    return res.status(200).json(venta);
  } catch (error) {
    return responderErrorDeVenta(res, error);
  }
}

export default conPermiso({ GET: "ventas.leer", PUT: "ventas.modificar" }, handler);
