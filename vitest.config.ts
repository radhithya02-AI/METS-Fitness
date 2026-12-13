import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      include: ["src/domain/**", "src/data/**", "src/ai/**", "src/server/**", "src/ui/**/*.ts"],
      // The WebGL scene needs a GPU context, which jsdom has not; it is checked in the browser screenshots instead.
      exclude: ["**/*.test.ts", "src/data/client.ts", "src/server/runtime.ts", "src/ui/three/**"],
      thresholds: { lines: 90, functions: 90, branches: 85, statements: 90 },
    },
  },
});
