import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { ajustar, responderErrorDeCliente } from "@/lib/clientes/servicio";
import { ajusteClienteSchema } from "@/types/clientesSchemas";
import { primerError } from "@/types/ventasSchemas";
import { idDeCliente } from "../[id]";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const id = idDeCliente(req);
  if (id === null) return res.status(400).json({ error: "Cliente inválido" });
  const parsed = ajusteClienteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
  try {
    return res.status(200).json(await ajustar(id, parsed.data, req.usuario.id));
  } catch (error) {
    return responderErrorDeCliente(res, error);
  }
}

export default conPermiso({ POST: "clientes.ajustar" }, handler);
