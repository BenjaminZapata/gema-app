// Verifica las migraciones de la Fase 5. Uso: node --env-file=.env.local scripts/verificar-fase5.mjs [--antes]
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const q = async (sql) => (await prisma.$queryRawUnsafe(sql)).map((f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === "bigint" ? Number(v) : v])));
try {
  const conteo = async (t) => (await q(`SELECT COUNT(*) n FROM \`${t}\``))[0].n;
  console.log("Conteos:", { ventas: await conteo("ventas"), pagosventa: await conteo("pagosventa"), mediosdepago: await conteo("mediosdepago"), cajas: await conteo("cajas") });
  if (!process.argv.includes("--antes")) {
    console.log("Medios de cuenta corriente (debe haber exactamente 1):", await q("SELECT id, nombre FROM mediosdepago WHERE esCuentaCorriente = 1"));
    console.log("Clientes:", await conteo("clientes"));
  }
} finally {
  await prisma.$disconnect();
}
