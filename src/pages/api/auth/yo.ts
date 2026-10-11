import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";

export default conPermiso({ GET: "sesion.usar" }, (req: ReqConUsuario, res: NextApiResponse) =>
  res.status(200).json(req.usuario)
);
