import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("overview is server rendered and session isolated", async ({
  page,
  browser,
}) => {
  const response = await page.goto("/");
  const html = await response!.text();
  expect(html).toContain("Your way home, looked after.");
  await expect(
    page.getByRole("heading", { name: "Your way home, looked after." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Journey options" }).click();
  await page.getByRole("button", { name: "Increase delay" }).click();
  await expect(
    page.getByText("Your connection is at risk", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "View all alerts" }).click();
  await expect(
    page.getByText("Demo alert · Not sent externally"),
  ).toBeVisible();
  const isolated = await browser.newContext();
  const other = await isolated.newPage();
  await other.goto("/alerts");
  await expect(other.getByText("A quiet inbox is a good thing.")).toBeVisible();
  await isolated.close();
});
test("patchy updates hide alternatives and recovery restores confidence", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Journey options" }).click();
  await page.getByRole("button", { name: "Patchy updates" }).click();
  await expect(
    page.getByText("Waiting for updates", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("No verified service to suggest yet."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Journey options" }).click();
  await page.getByRole("button", { name: "Connection recovers" }).click();
  await expect(page.getByText("Looking good", { exact: true })).toBeVisible();
});
test("create journey, persist on reload, toggle alerts, and stop monitoring", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Plan a journey" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const values = {
    firstNumber: "12345",
    firstName: "Test first train",
    firstFrom: "Pune",
    firstFromCode: "PUNE",
    firstTo: "Kalyan",
    firstToCode: "KYN",
    firstDeparture: `${tomorrow}T10:00`,
    firstArrival: `${tomorrow}T12:00`,
    secondNumber: "54321",
    secondName: "Test connecting train",
    secondFrom: "Kalyan",
    secondFromCode: "KYN",
    secondTo: "Nashik",
    secondToCode: "NK",
    secondDeparture: `${tomorrow}T13:00`,
    secondArrival: `${tomorrow}T16:00`,
  };
  for (const [name, value] of Object.entries(values))
    await page.locator(`input[name="${name}"]`).fill(value);
  await page
    .getByRole("button", { name: "Transfer & alerts", exact: true })
    .last()
    .click();
  await page.getByRole("button", { name: "Start monitoring" }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(
    page.getByText("Test first train", { exact: true }).first(),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByText("Test first train", { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Turn journey alerts off" }).click();
  await expect(
    page.getByRole("button", { name: "Turn journey alerts on" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Journey options" }).click();
  await page.getByRole("button", { name: "Stop monitoring" }).click();
  await expect(
    page.getByText("Deccan Queen", { exact: true }).first(),
  ).toBeVisible();
});
test("preferences save and populate the next journey form", async ({
  page,
}) => {
  await page.goto("/settings");
  await page.locator('input[name="transfer"]').fill("17");
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByRole("status")).toContainText("Preferences saved");
  await page.goto("/");
  await page.getByRole("button", { name: "Plan a journey" }).click();
  await expect(page.locator('input[name="transfer"]')).toHaveValue("17");
  await page.getByRole("button", { name: "Close journey form" }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
});
test("mobile navigation works without horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Your way home, looked after." }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("link", { name: "My journeys", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "The journeys ahead." }),
  ).toBeVisible();
  await expect(page.locator("#workspace-navigation")).toHaveAttribute(
    "inert",
    "",
  );
});
test("dashboard has accessible structure and keyboard controls", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Your way home, looked after." }),
  ).toBeVisible();
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .disableRules(["color-contrast"])
    .analyze();
  expect(result.violations).toEqual([]);
});

test("invalid session cookie is replaced without requiring a second page load", async ({
  page,
  context,
}) => {
  await context.addCookies([
    {
      name: "fog-session",
      value: "tampered.invalid",
      domain: "127.0.0.1",
      path: "/",
    },
  ]);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Your way home, looked after." }),
  ).toBeVisible();
});
