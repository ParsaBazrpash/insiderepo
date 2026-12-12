import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "capture.spec.ts",
  outputDir: "../../test-results/media",
  timeout: 240_000,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3121",
    viewport: { width: 1440, height: 900 },
    colorScheme: "dark",
    reducedMotion: "reduce",
  },
  webServer: {
    command:
      "NEXT_TELEMETRY_DISABLED=1 node apps/web/node_modules/next/dist/bin/next start apps/web --hostname 127.0.0.1 --port 3121",
    cwd: "../..",
    url: "http://127.0.0.1:3121",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
