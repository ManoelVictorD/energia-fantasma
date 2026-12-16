import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary"],
      include: ["src/energyMath.ts", "src/simulator.ts", "src/profiles.ts"],
      thresholds: { statements: 89, branches: 87, functions: 83, lines: 91 },
    },
    
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
