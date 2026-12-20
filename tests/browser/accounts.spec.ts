import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
const password = "TravellerPassword!2026";
async function signup(
  page: Page,
  email = `traveller-${randomUUID()}@example.test`,
  name = "Test Traveller",
) {
  await page.goto("/signup");
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: "Create my account", exact: true })
    .click();
  await expect(page.getByText(/Demo verification code:/)).toBeVisible();
  const text = await page.locator(".demo-code code").textContent();
  await page.getByLabel("Verification code").fill(text!.trim());
  await page.getByRole("button", { name: "Verify email", exact: true }).click();
  await expect(
    page.getByText("Email verified. You can now sign in."),
  ).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: "Sign in", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("heading", { name: "Your way home, looked after." }),
  ).toBeVisible();
  return email;
}
async function adminLogin(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill("admin@fogmode.demo");
  await page.getByLabel("Password", { exact: true }).fill("FogModeDemo!2026");
  await page
    .getByRole("button", { name: "Sign in", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("heading", { name: "Every connection, cared for." }),
  ).toBeVisible();
}
test("signup verifies email, persists across browser sessions, and signs out", async ({
  page,
  browser,
}) => {
  const email = await signup(page);
  await page.goto("/settings");
  await expect(page.getByText(email, { exact: true }).first()).toBeVisible();
  await page.locator('input[name="transfer"]').fill("19");
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByRole("status")).toContainText("Preferences saved");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "A calmer way home." }),
  ).toBeVisible();
  const context = await browser.newContext();
  const second = await context.newPage();
  await second.goto("/login");
  await second.getByLabel("Email address").fill(email);
  await second.getByLabel("Password", { exact: true }).fill(password);
  await second
    .getByRole("button", { name: "Sign in", exact: true })
    .last()
    .click();
  await expect(
    second.getByRole("heading", { name: "Your way home, looked after." }),
  ).toBeVisible();
  await second.goto("/settings");
  await expect(second.locator('input[name="transfer"]')).toHaveValue("19");
  await context.close();
});
test("each verified traveller controls only their own email consent", async ({
  page,
  browser,
}) => {
  const email = await signup(page);
  await page.goto("/settings");
  await expect(
    page.getByText("Email alerts off", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Enable my email alerts" }).click();
  await expect(
    page.getByText("Confirmation pending", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Simulate confirmation" }).click();
  await expect(
    page.getByText("Email alerts on", { exact: true }),
  ).toBeVisible();
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  const otherEmail = await signup(other);
  await other.goto("/settings");
  await expect(
    other.getByText("Email alerts off", { exact: true }),
  ).toBeVisible();
  await expect(other.locator(".verified-address")).toContainText(otherEmail);
  await expect(other.locator(".verified-address")).not.toContainText(email);
  await otherContext.close();
  await page.getByRole("button", { name: "Turn email alerts off" }).click();
  await expect(
    page.getByText("Email alerts off", { exact: true }),
  ).toBeVisible();
});
test("ordinary users and guest sessions cannot open admin pages", async ({
  page,
}) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login$/);
  await signup(page);
  await expect(
    page.getByRole("link", { name: "Admin dashboard", exact: true }),
  ).toHaveCount(0);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/forbidden$/);
  await expect(
    page.getByRole("heading", { name: "This space is for operators." }),
  ).toBeVisible();
});
test("admin sees travellers, can pause monitoring, and actions appear in audit history", async ({
  page,
}) => {
  await adminLogin(page);
  await page
    .getByRole("button", { name: "Pause monitoring", exact: true })
    .click();
  await expect(
    page.getByText("Monitoring is paused", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Resume monitoring", exact: true })
    .click();
  await expect(
    page.getByText("Monitoring is ready", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "System & audit", exact: true }).click();
  await expect(
    page.getByText("monitoring · paused", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("monitoring · resumed", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Delivery log", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Delivery, without the guesswork." }),
  ).toBeVisible();
});
test("admin suspension blocks the traveller workspace and can be reversed", async ({
  page,
  browser,
}) => {
  const email = await signup(page, undefined, "Suspension test");
  const context = await browser.newContext();
  const admin = await context.newPage();
  await adminLogin(admin);
  await admin.getByRole("link", { name: "Travellers", exact: true }).click();
  const row = admin.getByRole("row").filter({ hasText: email });
  await row.getByRole("button", { name: "Suspend", exact: true }).click();
  await row.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(row.getByText("suspended", { exact: true })).toBeVisible();
  await page.goto("/");
  await expect(page).toHaveURL(/\/suspended$/);
  await row.getByRole("button", { name: "Restore", exact: true }).click();
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Your way home, looked after." }),
  ).toBeVisible();
  await context.close();
});
test("search is not a subscription and selected trains prefill the journey form", async ({
  page,
}) => {
  await signup(page);
  await page.goto("/search");
  await page.getByLabel("From station code").fill("PUNE");
  await page.getByLabel("Change at", { exact: true }).fill("KYN");
  await page.getByLabel("To station code").fill("NK");
  await page
    .getByRole("button", { name: "Find connections", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: /Possible connections/ }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Monitor this connection" })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator('input[name="firstNumber"]')).toHaveValue(
    "12124",
  );
  await expect(dialog.locator('input[name="secondFromCode"]')).toHaveValue(
    "KYN",
  );
  await page.keyboard.press("Escape");
  await page.goto("/settings");
  await expect(
    page.getByText("Email alerts off", { exact: true }),
  ).toBeVisible();
});
test("mobile admin dashboard keeps the page inside the viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await adminLogin(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});
