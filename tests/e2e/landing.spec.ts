import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("landing page explains the product and accepts a repository", async ({
  page,
}, testInfo) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", {
      name: "See the architecture. Understand the code.",
    }),
  ).toBeVisible();
  await expect(page.getByText("Your code is not a prompt.")).toBeVisible();
  await expect(page.getByText(/Install from source with/)).toBeVisible();
  await expect(
    page.getByText(/Static illustration of the bundled demo/),
  ).toBeVisible();

  const repository = page.getByLabel(
    "Public GitHub URL or absolute local repository path",
  );
  await repository.fill("/tmp/example-repository");
  await page.getByRole("button", { name: "Map repository" }).click();
  await expect(page).toHaveURL(
    /\/workspace\?repository=%2Ftmp%2Fexample-repository/,
  );

  if (testInfo.project.name === "chromium") {
    // Axe must measure settled colors, not a theme color transition mid-flight.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  }
});

test("theme toggle and mobile navigation remain usable", async ({ page }) => {
  await page.goto("/");
  const toggle = page.getByRole("button", { name: /Switch to .* theme/ });
  await toggle.click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme",
    /light|dark/,
  );
  await expect(
    page.getByRole("button", { name: "Explore the bundled demo" }),
  ).toBeVisible();
});
