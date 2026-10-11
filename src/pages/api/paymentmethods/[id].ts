import { conPermiso } from "@/lib/auth/conPermiso";
import { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../lib/prisma";
import { responderErrorInterno } from "@/lib/errores";

async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const id = Number(req.query.id);

  try {
    switch (req.method) {
      case "DELETE":
        const deletedPaymentMethod = await prisma.mediosdepago.delete({
          where: { id },
        });
        res
          .status(200)
          .json({ message: "Metodo de pago eliminada con exito", deletedPaymentMethod });
        break;
    }
  } catch (error) {
    return responderErrorInterno(res, error);
  }
}

export default conPermiso({ DELETE: "catalogo.editar" }, handler);
