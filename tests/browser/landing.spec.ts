import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("landing page explains the product and links into the app", async ({
  page,
}) => {
  await page.goto("/welcome");
  await expect(
    page.getByRole("heading", { level: 1, name: "Make every connection." }),
  ).toBeVisible();
  const main = page.getByRole("main");
  await expect(
    main.getByRole("link", { name: "Try the demo" }).first(),
  ).toHaveAttribute("href", "/");
  await expect(
    main.getByRole("link", { name: /Sign in/ }).first(),
  ).toHaveAttribute("href", "/login");
  for (const name of ["Map", "Ask", "Reliability", "FAQ"])
    await expect(
      page
        .getByRole("navigation", { name: "Fog Mode" })
        .getByRole("link", { name, exact: true }),
    ).toBeVisible();
  await expect(page.getByRole("figure", { name: /Route map/ })).toBeVisible();
  await page.waitForTimeout(1500);
  // Audit the torn-poster footer once it has assembled, not while it is hidden.
  const footer = page.locator("footer.tpf");
  await footer.scrollIntoViewIfNeeded();
  await expect(footer).toHaveClass(/\bs3\b/);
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
test("the hero assistant turns a plain request into a search and a map", async ({
  page,
}) => {
  await page.goto("/welcome");
  await page
    .getByRole("textbox", { name: "Ask Fog Mode" })
    .fill("Kal Pune se Nashik jaana hai, Kalyan hoke");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const plan = page.getByRole("list", { name: "Your journey" });
  await expect(plan).toContainText("Pune");
  await expect(plan).toContainText("Kalyan");
  await expect(plan).toContainText("Nashik Road");
  const search = page.getByRole("link", {
    name: "Find trains for this connection",
  });
  await expect(search).toHaveAttribute(
    "href",
    /\/search\?from=PUNE&via=KYN&to=NK&date=\d{4}-\d{2}-\d{2}/,
  );
  await expect(
    page.getByRole("figure", { name: /change at Kalyan/ }).last(),
  ).toBeVisible();
  await search.click();
  await expect(
    page.getByRole("heading", { name: "Where the change happens" }),
  ).toBeVisible();
});
test("the workspace assistant answers from the tracked journey", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("figure", { name: /Route map/ })).toBeVisible();
  await page.getByRole("button", { name: /Ask Fog Mode/ }).click();
  const dialog = page.getByRole("dialog", { name: "Ask Fog Mode" });
  await dialog
    .getByRole("textbox", { name: "Ask Fog Mode" })
    .fill("Will I make my connection?");
  await dialog.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(dialog.getByText(/Pune → Nashik Road/)).toBeVisible();
  await expect(
    dialog.getByRole("link", { name: "Open your overview" }),
  ).toBeVisible();
});
test("cross-site requests to the assistant are refused", async ({
  request,
}) => {
  const response = await request.post("/api/assistant", {
    data: { query: "Pune to Nashik via Kalyan" },
    headers: { origin: "https://example.com" },
  });
  expect(response.status()).toBe(403);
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

test("footer hands an email to sign-up without putting it in the URL", async ({
  page,
}) => {
  await page.goto("/welcome");
  const footer = page.locator("footer.tpf");
  await footer.scrollIntoViewIfNeeded();
  await expect(
    footer.getByRole("link", { name: "Source on GitHub" }),
  ).toHaveAttribute("href", "https://github.com/Harsh-DevOps117/WINTER-HACK");
  const field = footer.getByLabel(
    "Get an email the moment your change is at risk",
  );
  await field.fill("not-an-email");
  await footer.getByRole("button", { name: "Continue to sign up" }).click();
  await expect(footer.getByRole("status")).toHaveText("check that email");
  await field.fill("traveller@example.com");
  await footer.getByRole("button", { name: "Continue to sign up" }).click();
  await expect(page).toHaveURL(/\/signup$/);
  await expect(page.getByLabel("Email address")).toHaveValue(
    "traveller@example.com",
  );
});
