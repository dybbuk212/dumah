import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
  },
  test: {
    environment: "node",
    globals: true,
    include: ["tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/lib/queue/**", "src/lib/auth/**", "src/lib/mail/**"],
      exclude: ["**/*.d.ts", "**/*.test.ts"],
    },
  },
});
