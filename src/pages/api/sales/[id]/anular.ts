import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { anularVenta, obtenerVenta, responderErrorDeVenta } from "@/lib/ventas/servicio";
import { anularVentaSchema, primerError } from "@/types/ventasSchemas";
import { idDeVenta } from "../[id]";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const id = idDeVenta(req);
  if (id === null) return res.status(400).json({ error: "El ID de la venta no es válido" });
  const parsed = anularVentaSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
  try {
    await anularVenta(id, parsed.data.motivo, req.usuario.id);
    return res.status(200).json(await obtenerVenta(id));
  } catch (error) {
    return responderErrorDeVenta(res, error);
  }
}

export default conPermiso({ POST: "ventas.anular" }, handler);
