import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "render.bench.ts",
  reporter: "list",
  workers: 1,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://127.0.0.1:3108",
  },
  webServer: {
    command:
      "NEXT_TELEMETRY_DISABLED=1 node apps/web/node_modules/next/dist/bin/next start apps/web --hostname 127.0.0.1 --port 3108",
    cwd: "..",
    url: "http://127.0.0.1:3108",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
