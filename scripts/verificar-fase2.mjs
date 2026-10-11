// Verifica la migración fase2_ventas. Uso:
//   node --env-file=.env.local scripts/verificar-fase2.mjs --antes   (antes de migrar: solo conteos)
//   node --env-file=.env.local scripts/verificar-fase2.mjs           (después de migrar)
// DATABASE_URL del entorno manda sobre .env.local.
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const antes = process.argv.includes("--antes");
try {
  const conteo = async (tabla) => Number((await prisma.$queryRawUnsafe(`SELECT COUNT(*) AS n FROM \`${tabla}\``))[0].n);
  const conteos = {
    ventas: await conteo("ventas"),
    detalledeventas: await conteo("detalledeventas"),
    productos: await conteo("productos"),
  };
  if (!antes) conteos.pagosventa = await conteo("pagosventa");
  console.log("Conteos:", conteos);

  if (!antes) {
    const pagosMal = await prisma.$queryRaw`
      SELECT v.id FROM ventas v LEFT JOIN pagosventa p ON p.ventaId = v.id
      GROUP BY v.id
      HAVING COUNT(p.id) <> 1 OR SUM(p.monto) <> MAX(v.total) OR MIN(p.facturado) = 0`;
    console.log(pagosMal.length === 0 ? "OK: cada venta tiene un pago igual al total y facturado" : "ERROR pagos:", pagosMal);

    const descuadradas = await prisma.$queryRaw`
      SELECT v.id, v.total, SUM(d.subtotal) AS suma FROM ventas v JOIN detalledeventas d ON d.ventacodigo = v.id
      GROUP BY v.id, v.total HAVING SUM(d.subtotal) <> v.total`;
    console.log(
      descuadradas.length === 0 ? "OK: los subtotales suman el total en todas las ventas" : "AVISO (datos viejos, no se modifican):",
      descuadradas.map((d) => ({ id: d.id, total: d.total, suma: Number(d.suma) }))
    );
  }
} finally {
  await prisma.$disconnect();
}
