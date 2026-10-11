import type { NextApiResponse } from "next";
import { Prisma } from "@prisma/client";

// Conflicto entre transacciones simultáneas (MySQL aborta una con deadlock): conviene reintentar.
export function esConflictoDeTransaccion(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) return error.code === "P2034";
  return error instanceof Error && /deadlock/i.test(error.message);
}

// El detalle del error queda en el log del servidor; al navegador solo le llega un mensaje genérico.
export function responderErrorInterno(res: NextApiResponse, error: unknown, mensaje = "Hubo un problema en la llamada") {
  console.error(error);
  return res.status(500).json({ error: mensaje });
}
