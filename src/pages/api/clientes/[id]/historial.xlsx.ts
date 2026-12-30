import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { historialXlsx, responderErrorDeCliente } from "@/lib/clientes/servicio";
import { idDeCliente } from "../[id]";

const fecha = (v: unknown, finDelDia: boolean) =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T${finDelDia ? "23:59:59.999" : "00:00:00.000"}-03:00`) : undefined;

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const id = idDeCliente(req);
  if (id === null) return res.status(400).json({ error: "Cliente inválido" });
  try {
    const archivo = await historialXlsx(id, fecha(req.query.desde, false), fecha(req.query.hasta, true));
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="historial-cliente-${id}.xlsx"`);
    return res.status(200).send(archivo);
  } catch (error) {
    return responderErrorDeCliente(res, error);
  }
}

export default conPermiso({ GET: "clientes.exportar" }, handler);
