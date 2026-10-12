import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { crearCliente, listarClientes, responderErrorDeCliente } from "@/lib/clientes/servicio";
import { clienteSchema } from "@/types/clientesSchemas";
import { primerError } from "@/types/ventasSchemas";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  try {
    if (req.method === "GET") return res.status(200).json(await listarClientes(typeof req.query.q === "string" ? req.query.q : undefined));
    const parsed = clienteSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
    return res.status(201).json(await crearCliente(parsed.data, req.usuario.id));
  } catch (error) {
    return responderErrorDeCliente(res, error);
  }
}

export default conPermiso({ GET: "clientes.ver", POST: "clientes.editar" }, handler);
