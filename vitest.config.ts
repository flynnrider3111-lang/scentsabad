import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(process.cwd(), "src") },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    testTimeout: 20000,
    hookTimeout: 20000,
    coverage: {
      reporter: ["text", "html"],
      include: ["src/lib/security.ts", "src/lib/passwords.ts", "src/lib/account-validation.ts"],
    },
  },
});
