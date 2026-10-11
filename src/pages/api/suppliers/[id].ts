import { conPermiso } from "@/lib/auth/conPermiso";
import { prisma } from "@/lib/prisma";
import { NextApiRequest, NextApiResponse } from "next";
import { responderErrorInterno } from "@/lib/errores";

async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const id = Number(req.query.id);
  try {
    switch (req.method) {
      case "DELETE":
        const deletedSupplier = await prisma.proveedor.delete({
          where: { id },
        });
        res.status(201).json(deletedSupplier);
    }
  } catch (error) {
    return responderErrorInterno(res, error, "Hubo un error al eliminar el proveedor");
  }
}

export default conPermiso({ DELETE: "catalogo.editar" }, handler);
