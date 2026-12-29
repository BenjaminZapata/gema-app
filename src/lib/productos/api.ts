import type { NextApiRequest } from "next";

export function leerIdProducto(req: NextApiRequest): string | null {
  const id = req.query.id;
  return typeof id === "string" && id.trim() ? id : null;
}
