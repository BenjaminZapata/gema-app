import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { editarCliente, fichaCliente, responderErrorDeCliente } from "@/lib/clientes/servicio";
import { clienteSchema } from "@/types/clientesSchemas";
import { primerError } from "@/types/ventasSchemas";

export function idDeCliente(req: ReqConUsuario): number | null {
  const id = Number(req.query.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const id = idDeCliente(req);
  if (id === null) return res.status(400).json({ error: "Cliente inválido" });
  try {
    if (req.method === "GET") return res.status(200).json(await fichaCliente(id));
    const parsed = clienteSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
    return res.status(200).json(await editarCliente(id, parsed.data));
  } catch (error) {
    return responderErrorDeCliente(res, error);
  }
}

export default conPermiso({ GET: "clientes.ver", PUT: "clientes.editar" }, handler);
