import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { generateSyntheticRepository, type SyntheticSize } from "./generate";

// Browser rendering benchmark: real analysis through the production server,
// then ELK layout and React Flow rendering per mode and detail cap.

type RenderSample = {
  mode: string;
  detailLevel: number;
  nodes: number;
  layoutMs: number;
  longTasks: number;
  longestTaskMs: number;
};

const SIZES: SyntheticSize[] = ["medium", "large"];
const MODES = ["architecture", "modules", "functions", "api"];
const results: Record<string, unknown> = {};

test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const tasks: number[] = [];
    Object.assign(window, { __longTasks: tasks });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) tasks.push(entry.duration);
    }).observe({ type: "longtask", buffered: true });
  });
});

for (const size of SIZES) {
  test(`render synthetic-${size}`, async ({ page }) => {
    test.setTimeout(15 * 60_000);
    const root = path.join(os.tmpdir(), "insiderepo-bench", size);
    await generateSyntheticRepository(root, size);

    const started = Date.now();
    await page.goto(`/workspace?repository=${encodeURIComponent(root)}`);
    await expect(page.locator(".react-flow__node").first()).toBeVisible({
      timeout: 10 * 60_000,
    });
    await settle(page);
    const firstGraphMs = Date.now() - started;

    const samples: RenderSample[] = [];
    for (const mode of MODES) {
      const available = await page
        .getByLabel("Graph mode")
        .locator(`option[value="${mode}"]`)
        .count();
      if (!available) continue;
      for (const detailLevel of [1, 2, 3]) {
        await page.getByLabel("Graph settings").click();
        await page.getByLabel("Detail level").selectOption(String(detailLevel));
        await page.keyboard.press("Escape");
        await settle(page);
        await page.evaluate(() => {
          if ("__longTasks" in window && Array.isArray(window.__longTasks))
            window.__longTasks.length = 0;
        });
        const before = Date.now();
        await page.getByLabel("Graph mode").selectOption(mode);
        await settle(page);
        const layoutMs = Date.now() - before;
        const tasks = await page.evaluate(() =>
          "__longTasks" in window && Array.isArray(window.__longTasks)
            ? window.__longTasks.filter(
                (item): item is number => typeof item === "number",
              )
            : [],
        );
        samples.push({
          mode,
          detailLevel,
          nodes: await page.locator(".react-flow__node").count(),
          layoutMs,
          longTasks: tasks.length,
          longestTaskMs: Math.round(Math.max(0, ...tasks)),
        });
        await page.getByLabel("Graph mode").selectOption("architecture");
        await settle(page);
      }
    }
    results[`synthetic-${size}`] = { firstGraphMs, samples };
  });
}

test.afterAll(async () => {
  const directory = path.resolve("benchmarks", "results");
  await mkdir(directory, { recursive: true });
  await writeFile(
    path.join(directory, "render-latest.json"),
    `${JSON.stringify(
      {
        environment: {
          node: process.version,
          platform: `${os.platform()} ${os.release()} ${os.arch()}`,
          cpu: os.cpus()[0]?.model ?? "unknown",
          browser: "Playwright Chromium (headless), 1280x720 viewport",
          measurement:
            "wall-clock from mode change until the layout status disappears and node count is stable for 300 ms; long tasks from PerformanceObserver",
        },
        results,
      },
      null,
      2,
    )}\n`,
  );
});

async function settle(page: Page) {
  await expect(page.locator(".layout-status")).toHaveCount(0, {
    timeout: 5 * 60_000,
  });
  let previous = -1;
  for (;;) {
    const count = await page.locator(".react-flow__node").count();
    if (count === previous) return;
    previous = count;
    await page.waitForTimeout(300);
  }
}
