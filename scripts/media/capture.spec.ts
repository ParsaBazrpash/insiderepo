import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { encodeAnimatedPng } from "./apng";

const root = process.cwd();
const media = path.join(root, "docs/media");
const storefront = path.join(root, "examples/storefront");
const frames: { png: Buffer; delayMs: number }[] = [];

test.describe.configure({ mode: "serial" });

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

test("record a short launch demonstration", async ({ browser }) => {
  const videoDirectory = path.join(root, "test-results/media/launch-video");
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    colorScheme: "dark",
    reducedMotion: "reduce",
    recordVideo: {
      dir: videoDirectory,
      size: { width: 1280, height: 720 },
    },
  });
  const page = await context.newPage();
  await page.goto(`/workspace?repository=${encodeURIComponent(storefront)}`);
  await settle(page);
  await page.waitForTimeout(1_200);

  for (const directory of ["src", "src/services"]) {
    const node = page.locator(
      `.react-flow__node[data-id="directory:${directory}"]`,
    );
    await node.focus();
    await page.keyboard.press("Space");
    await settle(page);
    await page.waitForTimeout(900);
  }

  await selectBySearch(page, "money.ts", /module · src\/lib\/money\.ts/);
  await page.getByRole("button", { name: /Highlight impact/ }).click();
  await settle(page);
  await revealInspectorSection(page, "Potential change impact");
  await page.waitForTimeout(2_400);

  await selectBySearch(page, "placeOrder", /placeOrder.*function/);
  await page.getByRole("button", { name: /Open call paths/ }).click();
  await settle(page);
  await revealInspectorSection(page, "Static call paths");
  await page.waitForTimeout(2_400);

  await selectBySearch(
    page,
    "promotions",
    /module · src\/services\/promotions/,
  );
  await page.getByLabel("Graph mode").selectOption("cycles");
  await settle(page);
  await page.waitForTimeout(2_400);

  const video = page.video();
  await context.close();
  if (video) await video.saveAs(path.join(media, "launch-demo.webm"));
  await rm(videoDirectory, { recursive: true, force: true });
});

test("render social preview graphics from real product media", async ({
  page,
}) => {
  const [logo, screenshot] = await Promise.all([
    readFile(path.join(root, "docs/assets/insiderepo-logo-dark.svg")),
    readFile(path.join(media, "change-impact.png")),
  ]);
  const logoUrl = `data:image/svg+xml;base64,${logo.toString("base64")}`;
  const screenshotUrl = `data:image/png;base64,${screenshot.toString("base64")}`;

  await renderSocialPreview(page, {
    width: 1280,
    height: 640,
    logoUrl,
    screenshotUrl,
    output: "social-preview.png",
  });
  await renderSocialPreview(page, {
    width: 1080,
    height: 1080,
    logoUrl,
    screenshotUrl,
    output: "social-preview-square.png",
  });
});

async function renderSocialPreview(
  page: Page,
  options: {
    width: number;
    height: number;
    logoUrl: string;
    screenshotUrl: string;
    output: string;
  },
) {
  const { width, height, logoUrl, screenshotUrl, output } = options;
  await page.setViewportSize({ width, height });
  await page.setContent(`
    <style>
      * { box-sizing: border-box; }
      html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; }
      body {
        color: #f0f3f8;
        font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background:
          radial-gradient(circle at 12% 18%, rgba(79, 70, 229, .34), transparent 35%),
          radial-gradient(circle at 88% 90%, rgba(45, 212, 191, .16), transparent 30%),
          #090d13;
      }
      main { position: relative; width: 100%; height: 100%; padding: 7%; }
      .grid {
        position: absolute; inset: 0; opacity: .13;
        background-image: linear-gradient(rgba(165,180,252,.2) 1px, transparent 1px), linear-gradient(90deg, rgba(165,180,252,.2) 1px, transparent 1px);
        background-size: 42px 42px;
      }
      .copy { position: relative; z-index: 2; width: ${width === height ? "86%" : "47%"}; }
      .logo { width: ${width === height ? "330px" : "300px"}; max-width: 75%; }
      h1 { margin: ${width === height ? "54px" : "48px"} 0 18px; font-size: ${width === height ? "70px" : "58px"}; line-height: 1.03; letter-spacing: -2.6px; }
      h1 span { color: #a5b4fc; }
      p { margin: 0; color: #c8d0dc; font-size: ${width === height ? "29px" : "24px"}; line-height: 1.45; max-width: 680px; }
      .chips { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 32px; }
      .chip { padding: 10px 14px; border: 1px solid #35405a; border-radius: 999px; color: #dbe3ef; background: rgba(17,23,32,.82); font-size: 17px; }
      .shot {
        position: absolute; z-index: 1; overflow: hidden; border: 1px solid #43506b;
        box-shadow: 0 35px 90px rgba(0,0,0,.62); background: #111720;
        ${width === height ? "left: 7%; right: 7%; bottom: 6%; height: 40%; border-radius: 22px;" : "right: -5%; top: 12%; width: 55%; height: 76%; border-radius: 24px; transform: perspective(1400px) rotateY(-6deg) rotateX(1deg);"}
      }
      .shot img { width: 100%; height: 100%; object-fit: cover; object-position: center; }
      .eyebrow { margin-top: 22px; color: #5eead4; font-size: 16px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
    </style>
    <main>
      <div class="grid"></div>
      <section class="copy">
        <img class="logo" src="${logoUrl}" alt="InsideRepo">
        <div class="eyebrow">Local-first · evidence-backed</div>
        <h1>See the architecture.<br><span>Understand the code.</span></h1>
        <p>Interactive architecture maps for JavaScript and TypeScript repositories—without running their code.</p>
        <div class="chips"><span class="chip">Change impact</span><span class="chip">Call paths</span><span class="chip">Cycles</span></div>
      </section>
      <div class="shot"><img src="${screenshotUrl}" alt="InsideRepo change-impact view"></div>
    </main>
  `);
  await expect(page.locator(".shot img")).toBeVisible();
  await page.screenshot({ path: path.join(media, output) });
}
