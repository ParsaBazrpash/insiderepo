import { defineConfig } from "tsup";

export default defineConfig({
  entry: { generate: "scripts/demos/generate.ts" },
  outDir: "scripts/demos/.dist",
  format: ["esm"],
  platform: "node",
  target: "node22",
  dts: false,
  clean: true,
});
