import { NextApiRequest, NextApiResponse } from "next";
import { cookieBorrada } from "@/lib/auth/sesion";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ error: "Método no permitido" });
  }
  res.setHeader("Set-Cookie", cookieBorrada());
  return res.status(200).json({ ok: true });
}
