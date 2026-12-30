// Aplica las migraciones de Prisma sin perder datos.
// - Base existente creada antes de usar migraciones: registra 0_baseline como aplicada (no ejecuta SQL).
// - Base vacía: prisma migrate deploy crea todo.
// - Base con la migración vieja "20250514004935_definitivo" registrada: aborta sin tocar nada.
import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

const MIGRACION_VIEJA = "20250514004935_definitivo";
const BASELINE = "0_baseline";

const correr = (comando) => execSync(comando, { stdio: "inherit" });

const existeTabla = async (prisma, tabla) => {
  const filas = await prisma.$queryRaw`
    SELECT COUNT(*) AS n FROM information_schema.tables
    WHERE table_schema = DATABASE() AND table_name = ${tabla}`;
  return Number(filas[0].n) > 0;
};

const main = async () => {
  const prisma = new PrismaClient();
  try {
    const hayNegocio = await existeTabla(prisma, "categorias");
    let baselineRegistrada = false;
    if (await existeTabla(prisma, "_prisma_migrations")) {
      const vieja = await prisma.$queryRaw`
        SELECT COUNT(*) AS n FROM _prisma_migrations WHERE migration_name = ${MIGRACION_VIEJA}`;
      if (Number(vieja[0].n) > 0) {
        throw new Error(
          `La base tiene registrada la migración ${MIGRACION_VIEJA}. Revisar a mano antes de continuar; no se aplicó ningún cambio.`
        );
      }
      const base = await prisma.$queryRaw`
        SELECT COUNT(*) AS n FROM _prisma_migrations
        WHERE migration_name = ${BASELINE} AND finished_at IS NOT NULL AND rolled_back_at IS NULL`;
      baselineRegistrada = Number(base[0].n) > 0;
    }
    await prisma.$disconnect();

    if (hayNegocio && !baselineRegistrada) {
      console.log(`Base existente sin registro de migraciones: se marca ${BASELINE} como aplicada.`);
      correr(`npx prisma migrate resolve --applied ${BASELINE}`);
    }
    correr("npx prisma migrate deploy");
    console.log("Migraciones al día.");
  } catch (error) {
    await prisma.$disconnect().catch(() => {});
    console.error("ERROR en la migración:", error instanceof Error ? error.message : error);
    process.exit(1);
  }
};

main();
