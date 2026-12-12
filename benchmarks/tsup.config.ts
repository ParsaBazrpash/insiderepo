import { defineConfig } from "tsup";

export default defineConfig({
  entry: { run: "benchmarks/run.ts" },
  outDir: "benchmarks/.dist",
  format: ["esm"],
  platform: "node",
  target: "node20",
  dts: false,
  clean: true,
  banner: {
    js: 'import { createRequire as createNodeRequire } from "node:module"; import { fileURLToPath as nodeFileURLToPath } from "node:url"; import { dirname as nodeDirectoryName } from "node:path"; const require = createNodeRequire(import.meta.url); const __filename = nodeFileURLToPath(import.meta.url); const __dirname = nodeDirectoryName(__filename);',
  },
  noExternal: [/.*/],
});
