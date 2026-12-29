import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { listarFacturacion, marcarFacturado, responderErrorDeVenta } from "@/lib/ventas/servicio";
import { facturarSchema, primerError } from "@/types/ventasSchemas";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  try {
    if (req.method === "GET") return res.status(200).json(await listarFacturacion());
    const parsed = facturarSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
    const actualizados = await marcarFacturado(parsed.data.pagoIds, parsed.data.facturado, req.usuario.id);
    return res.status(200).json({ actualizados });
  } catch (error) {
    return responderErrorDeVenta(res, error);
  }
}

export default conPermiso({ GET: "ventas.facturar", POST: "ventas.facturar" }, handler);
