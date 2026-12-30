import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Pruebas de integración contra la base de desarrollo (DATABASE_URL y SESION_SECRETO de .env.local).
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    // Los archivos comparten la base (y la única caja abierta): se corren de a uno.
    fileParallelism: false,
    include: ["src/**/*.db.test.ts"],
  },
});
