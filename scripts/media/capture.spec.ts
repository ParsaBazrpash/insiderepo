import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { encodeAnimatedPng } from "./apng";

const root = process.cwd();
const media = path.join(root, "docs/media");
const storefront = path.join(root, "examples/storefront");
const frames: { png: Buffer; delayMs: number }[] = [];

async function settle(page: Page) {
  await expect(page.locator(".react-flow__node").first()).toBeVisible({
    timeout: 30_000,
  });
  await page.waitForTimeout(900);
}

async function capture(page: Page, name: string | undefined, delayMs: number) {
  const png = await page.screenshot();
  if (name) await writeFile(path.join(media, `${name}.png`), png);
  frames.push({ png, delayMs });
}

/** Captures with the file sidebar collapsed so the graph gets more width. */
async function captureWide(page: Page, name: string, delayMs: number) {
  await page.getByLabel("Toggle repository sidebar").click();
  await page.locator(".react-flow__controls-fitview").click();
  await page.waitForTimeout(500);
  await capture(page, name, delayMs);
  await page.getByLabel("Toggle repository sidebar").click();
}

async function revealInspectorSection(page: Page, heading: string) {
  await page
    .getByLabel("Selected node inspector")
    .getByRole("heading", { name: heading })
    .evaluate((element) => element.scrollIntoView({ block: "start" }));
}

async function selectBySearch(page: Page, query: string, result: RegExp) {
  const search = page.getByLabel("Search repository");
  await search.fill(query);
  await page.getByRole("option", { name: result }).first().click();
  await search.fill("");
}

test("capture README screenshots and demo animation", async ({ browser }) => {
  if (!existsSync(path.join(root, "pnpm-workspace.yaml")))
    throw new Error("Run `pnpm media` from the repository root.");
  await rm(media, { recursive: true, force: true });
  await mkdir(media, { recursive: true });
  const videoDirectory = path.join(root, "test-results/media/video");
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: "dark",
    reducedMotion: "reduce",
    recordVideo: {
      dir: videoDirectory,
      size: { width: 1440, height: 900 },
    },
  });
  const page = await context.newPage();

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForTimeout(600);
  await capture(page, "landing", 2000);

  await page.goto(`/workspace?repository=${encodeURIComponent(storefront)}`);
  await expect(page.getByTestId("graph-canvas")).toBeVisible({
    timeout: 60_000,
  });
  await settle(page);
  await capture(page, undefined, 1400);

  for (const directory of ["src", "src/services"]) {
    const node = page.locator(
      `.react-flow__node[data-id="directory:${directory}"]`,
    );
    await node.focus();
    await page.keyboard.press("Space");
    await settle(page);
  }
  const checkout = page.locator(
    '.react-flow__node[data-id="module:src/services/checkout.ts"]',
  );
  await checkout.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Selected node inspector")).toBeVisible();
  await page.getByLabel("Graph mode").selectOption("architecture");
  await settle(page);
  await capture(page, "architecture", 2400);

  await page.getByLabel("Graph mode").selectOption("modules");
  await settle(page);
  await captureWide(page, "dependency-graph", 2200);

  await selectBySearch(page, "money.ts", /module · src\/lib\/money\.ts/);
  await page.getByRole("button", { name: /Highlight impact/ }).click();
  await expect(page.getByLabel("Graph mode")).toHaveValue("impact");
  await settle(page);
  await revealInspectorSection(page, "Potential change impact");
  await captureWide(page, "change-impact", 2800);

  await selectBySearch(page, "placeOrder", /placeOrder.*function/);
  await page.getByRole("button", { name: /Open call paths/ }).click();
  await expect(page.getByLabel("Graph mode")).toHaveValue("paths");
  await settle(page);
  await revealInspectorSection(page, "Static call paths");
  await captureWide(page, "call-paths", 2800);

  await selectBySearch(
    page,
    "promotions",
    /module · src\/services\/promotions/,
  );
  await page.getByLabel("Graph mode").selectOption("cycles");
  await settle(page);
  await captureWide(page, "circular-dependencies", 2400);

  await selectBySearch(page, "/api/checkout", /POST \/api\/checkout/);
  await expect(page.getByLabel("Graph mode")).toHaveValue("api");
  await settle(page);
  await capture(page, "api-routes", 2000);

  await page.getByLabel("Graph mode").selectOption("guide");
  await expect(page.getByLabel("Developer onboarding guide")).toBeVisible();
  await page.waitForTimeout(500);
  await capture(page, "onboarding", 2400);

  await selectBySearch(page, "money.ts", /module · src\/lib\/money\.ts/);
  await page.getByRole("button", { name: /Highlight impact/ }).click();
  await settle(page);
  await revealInspectorSection(page, "Potential change impact");
  await page.getByRole("button", { name: /Switch to light theme/ }).click();
  await page.waitForTimeout(600);
  await captureWide(page, "change-impact-light", 2400);
  await page.getByRole("button", { name: /Switch to dark theme/ }).click();

  await page.goto(`/workspace?repository=${encodeURIComponent(root)}`);
  await expect(page.getByTestId("graph-canvas")).toBeVisible({
    timeout: 90_000,
  });
  await settle(page);
  await page.getByLabel("Graph mode").selectOption("compare");
  await page.getByRole("button", { name: /Compare revisions/ }).click();
  await expect(page.getByText("Added files")).toBeVisible({ timeout: 120_000 });
  await page.waitForTimeout(800);
  await capture(page, "revision-compare", 2400);

  const video = page.video();
  await context.close();
  if (video) await video.saveAs(path.join(media, "insiderepo-demo.webm"));
  await rm(videoDirectory, { recursive: true, force: true });

  const storyline = frames.slice(0, 9);
  await writeFile(
    path.join(media, "insiderepo-demo.png"),
    encodeAnimatedPng(storyline),
  );
});
