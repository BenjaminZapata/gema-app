import { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", ["GET"]);
    return res.status(405).json({ error: "Método no permitido" });
  }
  try {
    const usuarios = await prisma.usuarios.findMany({
      where: { activo: true },
      select: { id: true, nombre: true, rol: true },
      orderBy: [{ rol: "asc" }, { nombre: "asc" }],
    });
    return res.status(200).json(usuarios);
  } catch (error) {
    return res.status(500).json({ error: "Hubo un problema en la llamada", data: error instanceof Error ? error.message : error });
  }
}
