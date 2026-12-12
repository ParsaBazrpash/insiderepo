import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("bundled repository is analyzed and explored with real graph data", async ({
  page,
}, testInfo) => {
  test.slow();
  await page.goto("/workspace?demo=1");

  await expect(page.getByTestId("graph-canvas")).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.locator(".react-flow__node").first()).toBeVisible();
  await expect(page.getByLabel("Graph mode")).toHaveValue("architecture");

  await page.getByLabel("Graph mode").selectOption("files");
  await expect(page.getByLabel("Graph mode")).toHaveValue("files");
  await page.locator(".react-flow__node").first().click();
  await expect(page.getByLabel("Selected node inspector")).toBeVisible();

  if (testInfo.project.name === "chromium") {
    await page.keyboard.press("Control+k");
    await expect(page.getByLabel("Search repository")).toBeFocused();
    await page.getByLabel("Search repository").fill("users");
    await expect(page.locator(".react-flow__node").first()).toBeVisible();

    const results = await new AxeBuilder({ page })
      .include(".workspace-page")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  }
});

test("graph nodes can be expanded and selected from the keyboard", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "keyboard journey");
  test.slow();
  await page.goto("/workspace?demo=1");
  const src = page.locator('.react-flow__node[data-id="directory:src"]');
  await expect(src).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".react-flow__minimap-node").first()).toBeVisible();

  await src.focus();
  await page.keyboard.press("Space");
  const module = page.locator(
    '.react-flow__node[data-id="module:src/index.ts"]',
  );
  await expect(module).toBeVisible();
  await expect(
    page.locator('.react-flow__node[data-id="module:src/services/users.ts"]'),
  ).toHaveCount(0);

  await module.focus();
  await page.keyboard.press("Enter");
  const inspector = page.getByLabel("Selected node inspector");
  await expect(inspector).toBeVisible();
  await expect(
    inspector.getByRole("heading", { name: "index.ts" }),
  ).toBeVisible();
});

test("graph modes reflect relationships found by analysis", async ({
  page,
}) => {
  test.slow();
  await page.goto("/workspace?demo=1");
  await expect(page.getByTestId("graph-canvas")).toBeVisible({
    timeout: 30_000,
  });
  const options = await page
    .getByLabel("Graph mode")
    .locator("option")
    .allTextContents();
  expect(options).toContain("API routes");
  expect(options).toContain("Cycles");
  expect(options).not.toContain("Change impact");
});
