import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // Las pruebas *.db.test.ts necesitan la base de desarrollo: npm run test:db (vitest.db.config.ts)
    exclude: ["src/**/*.db.test.ts", "node_modules/**"],
  },
});
