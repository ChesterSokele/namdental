import { defineConfig } from "vitest/config";
import { resolve } from "node:path";
export default defineConfig({
  resolve: { alias: { "@": resolve(__dirname, "src") } },
  test: { env: { APP_SECRET: "test-secret-not-for-production-0123456789" }, include: ["tests/**/*.test.ts"], fileParallelism: false, testTimeout: 20000 },
});
