import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("landing page explains the product and links into the app", async ({
  page,
}) => {
  await page.goto("/welcome");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Know if you'll make your connection.",
    }),
  ).toBeVisible();
  const main = page.getByRole("main");
  await expect(
    main.getByRole("link", { name: "Try the demo" }).first(),
  ).toHaveAttribute("href", "/");
  await expect(
    main.getByRole("link", { name: "Sign in" }).first(),
  ).toHaveAttribute("href", "/login");
  for (const name of ["How it works", "Reliability", "Plan B", "Architecture"])
    await expect(
      page.getByRole("navigation").getByRole("link", { name }),
    ).toBeVisible();
  await page.waitForTimeout(1500);
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(result.violations).toEqual([]);
  await main.getByRole("link", { name: "Try the demo" }).first().click();
  await expect(
    page.getByRole("heading", { name: "Your way home, looked after." }),
  ).toBeVisible();
});
test("landing page fits a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/welcome");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
});
test("snowfall runs by default and stops when reduced motion is requested", async ({
  page,
  browser,
}) => {
  await page.goto("/welcome");
  await expect(page.locator("[data-snow]")).toBeVisible();
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const calm = await context.newPage();
  await calm.goto("http://127.0.0.1:3100/welcome");
  await expect(calm.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(calm.locator("[data-snow]")).toBeHidden();
  await context.close();
});
