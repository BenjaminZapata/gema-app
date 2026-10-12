import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { guardarHoraCierre, leerHoraCierre, responderErrorDeCaja } from "@/lib/caja/servicio";
import { horaCierreSchema } from "@/types/cajaSchemas";
import { primerError } from "@/types/ventasSchemas";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  try {
    if (req.method === "PUT") {
      const parsed = horaCierreSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
      await guardarHoraCierre(parsed.data.horaCierre);
    }
    return res.status(200).json({ horaCierre: await leerHoraCierre() });
  } catch (error) {
    return responderErrorDeCaja(res, error);
  }
}

export default conPermiso({ GET: "sesion.usar", PUT: "configuracion.editar" }, handler);
