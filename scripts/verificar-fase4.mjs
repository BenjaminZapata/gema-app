// Verifica las migraciones de la Fase 4. Uso: node --env-file=.env.local scripts/verificar-fase4.mjs [--antes]
// DATABASE_URL del entorno manda sobre .env.local.
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const q = async (sql) => (await prisma.$queryRawUnsafe(sql)).map((f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === "bigint" ? Number(v) : v])));
try {
  const conteo = async (t) => (await q(`SELECT COUNT(*) n FROM \`${t}\``))[0].n;
  const base = { ventas: await conteo("ventas"), pagosventa: await conteo("pagosventa"), gastos: await conteo("gastos"), productos: await conteo("productos") };
  console.log("Conteos:", base);
  if (!process.argv.includes("--antes")) {
    console.log("Medios en efectivo:", await q("SELECT id, nombre FROM mediosdepago WHERE esEfectivo = 1"));
    console.log("Cajas:", await q("SELECT id, abiertaPorId, cerradaEn IS NOT NULL cerrada, motivoDiferencia FROM cajas"));
    console.log("Pagos en efectivo pendientes (debe ser 0):", await q(
      "SELECT COUNT(*) n FROM pagosventa p JOIN mediosdepago m ON m.id = p.medioId WHERE m.esEfectivo = 1 AND p.cajaId IS NULL"));
    console.log("Gastos sin medio:", await q("SELECT id, observaciones FROM gastos WHERE medioId IS NULL"));
    console.log("Hora de cierre:", await q("SELECT valor FROM configuracion WHERE clave = 'horaCierre'"));
  }
} finally {
  await prisma.$disconnect();
}
