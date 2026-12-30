import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { crearVenta, listarVentas, obtenerVenta, responderErrorDeVenta } from "@/lib/ventas/servicio";
import { crearVentaSchema, primerError } from "@/types/ventasSchemas";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  try {
    if (req.method === "GET") return res.status(200).json(await listarVentas());

    const parsed = crearVentaSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
    const id = await crearVenta(parsed.data, req.usuario.id);
    return res.status(201).json(await obtenerVenta(id));
  } catch (error) {
    return responderErrorDeVenta(res, error);
  }
}

export default conPermiso({ GET: "ventas.leer", POST: "ventas.crear" }, handler);
