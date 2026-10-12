import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { guardarConfiguracion, leerConfiguracion, responderErrorDeCaja } from "@/lib/caja/servicio";
import { configuracionSchema } from "@/types/cajaSchemas";
import { primerError } from "@/types/ventasSchemas";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  try {
    if (req.method === "PUT") {
      const parsed = configuracionSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
      return res.status(200).json(await guardarConfiguracion(parsed.data));
    }
    return res.status(200).json(await leerConfiguracion());
  } catch (error) {
    return responderErrorDeCaja(res, error);
  }
}

export default conPermiso({ GET: "sesion.usar", PUT: "configuracion.editar" }, handler);
