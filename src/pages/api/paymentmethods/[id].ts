import { Prisma } from "@prisma/client";
import { conPermiso } from "@/lib/auth/conPermiso";
import { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../lib/prisma";
import { responderErrorInterno } from "@/lib/errores";
import { rechazoBorrarMedio } from "@/lib/clientes/reglas";

async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const id = Number(req.query.id);

  try {
    switch (req.method) {
      case "DELETE": {
        const medio = await prisma.mediosdepago.findUnique({ where: { id }, select: { esCuentaCorriente: true } });
        const rechazo = medio ? rechazoBorrarMedio(medio) : null;
        if (rechazo) return res.status(409).json({ error: rechazo });
        const deletedPaymentMethod = await prisma.mediosdepago.delete({
          where: { id },
        });
        res
          .status(200)
          .json({ message: "Metodo de pago eliminada con exito", deletedPaymentMethod });
        break;
      }
    }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return res.status(409).json({ error: "Ese medio de pago tiene ventas registradas" });
    }
    return responderErrorInterno(res, error);
  }
}

export default conPermiso({ DELETE: "catalogo.editar" }, handler);
