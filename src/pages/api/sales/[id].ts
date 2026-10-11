import { conPermiso } from "@/lib/auth/conPermiso";
import { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../lib/prisma";
import { responderErrorInterno } from "@/lib/errores";

async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const id = Number(req.query.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "El ID de la venta no es valido" });
  }

  try {
    switch (req.method) {
      case "DELETE":
        const deletedSaleData = await prisma.$transaction(async (tx) => {
          //* 1. Obtenemos la data para restaurar el stock mas tarde
          const saleDetails = await tx.detalledeventas.findMany({
            where: { ventacodigo: id },
            select: {
              productocodigo: true,
              cantidad: true,
            },
          });

          if (!saleDetails || saleDetails.length == 0) {
            const saleExists = await tx.ventas.findUnique({
              where: { id: id },
              select: { id: true },
            });
            if (!saleExists) {
              throw new Error(
                `Venta con ID ${id} no encontrada para eliminar.`
              );
            }
          }

          for (const detail of saleDetails) {
            await tx.productos.update({
              where: {
                id: detail.productocodigo,
              },
              data: {
                stock: {
                  increment: Number(detail.cantidad),
                },
                fechamodificacion: new Date(),
              },
            });
          }

          await tx.detalledeventas.deleteMany({
            where: {
              ventacodigo: id,
            },
          });

          const deletedSale = await tx.ventas.delete({
            where: { id: id },
          });
          return deletedSale;
        });

        res.status(200).json(deletedSaleData);
        break;

      default:
        res.setHeader("Allow", ["DELETE"]);
        res.status(405).end(`Method ${req.method} Not Allowed`);
    }
  } catch (error) {
    return responderErrorInterno(res, error);
  }
}

export default conPermiso({ DELETE: "ventas.eliminar" }, handler);
