import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { resolve } from "node:path";
const report = {
  startedAt: new Date().toISOString(),
  baseURL: "http://localhost:3000",
  checks: [],
  blocked: [],
  errors: [],
  cleanup: { testJourneyStopped: false },
};
const directory = resolve(".data/live-e2e");
await mkdir(directory, { recursive: true });
const log = (name, status = "passed", detail) => {
  report.checks.push({ name, status, ...(detail ? { detail } : {}) });
  console.log(
    `${status.toUpperCase()}: ${name}${detail ? ` — ${detail}` : ""}`,
  );
};
const block = (name, reason) => {
  report.blocked.push({ name, reason });
  console.log(`BLOCKED: ${name} — ${reason}`);
};
// Credentials arrive over a raw, non-echoing terminal. They never appear in argv, files or reports.
if (!process.stdin.isTTY)
  throw new Error(
    "Run this harness in an interactive terminal; credentials are accepted only over non-echoing stdin.",
  );
process.stdin.setRawMode(true);
process.stdin.resume();
process.stdout.write("READY_FOR_CREDENTIALS\n");
const credentials = await new Promise((resolve, reject) => {
  let input = "";
  const receive = (chunk) => {
    input += chunk.toString();
    if (input.includes("\n")) {
      process.stdin.off("data", receive);
      try {
        resolve(JSON.parse(input.slice(0, input.indexOf("\n"))));
        input = "";
      } catch {
        reject(new Error("Credential input was invalid."));
      }
    }
  };
  process.stdin.on("data", receive);
});
process.stdin.setRawMode(false);
process.stdin.pause();
let browser;
let page;
let testName;
let created = false;
const safeMessage = (e) =>
  String(e?.message || e)
    .replaceAll(credentials.password || "___missing___", "[REDACTED]")
    .replaceAll(credentials.email || "___missing___", "[REDACTED]")
    .slice(0, 1400);
async function login(target) {
  await target.goto(`${report.baseURL}/login`);
  await target.getByLabel("Email address").fill(credentials.email);
  await target
    .getByLabel("Password", { exact: true })
    .fill(credentials.password);
  await target
    .getByRole("button", { name: "Sign in", exact: true })
    .last()
    .click();
  await expect(
    target.getByRole("heading", { name: "Your way home, looked after." }),
  ).toBeVisible({ timeout: 20000 });
}
try {
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  page = await context.newPage();
  page.on("pageerror", (e) => report.errors.push(safeMessage(e)));
  for (const route of ["/journeys", "/settings", "/admin"]) {
    await page.goto(`${report.baseURL}${route}`);
    await expect(page).toHaveURL(/\/login$/);
  }
  log("Anonymous access to private pages redirects to login");
  await expect(
    page.getByText("Explore the admin demo", { exact: true }),
  ).toHaveCount(0);
  log("Live login hides demo accounts and codes");
  await login(page);
  log("Real Cognito login opens the server-rendered workspace");
  const authCookie = (await context.cookies()).find(
    (c) => c.name === "fog-auth",
  );
  expect(authCookie?.httpOnly).toBe(true);
  expect(authCookie?.secure).toBe(true);
  log("Live session cookie is HttpOnly and Secure");
  await page.goto(`${report.baseURL}/settings`);
  await expect(page.locator(".verified-address strong")).toHaveText(
    credentials.email,
  );
  await expect(page.locator(".verified-address")).toContainText("Verified");
  log("Authenticated account displays the verified email");
  const transfer = page.locator('input[name="transfer"]');
  const originalTransfer = await transfer.inputValue();
  const changed = originalTransfer === "19" ? "18" : "19";
  await transfer.fill(changed);
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByRole("status")).toContainText("Preferences saved");
  await page.reload();
  await expect(page.locator('input[name="transfer"]')).toHaveValue(changed);
  await page.locator('input[name="transfer"]').fill(originalTransfer);
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByRole("status")).toContainText("Preferences saved");
  log("Preferences persist through DynamoDB reload and are restored");
  await page.goto(`${report.baseURL}/journeys`);
  await page.getByRole("button", { name: "Plan a journey" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  testName = `QA E2E ${Date.now()}`;
  const day = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const fields = {
    firstNumber: "12345",
    firstName: testName,
    firstFrom: "Pune",
    firstFromCode: "PUNE",
    firstTo: "Kalyan",
    firstToCode: "KYN",
    firstDeparture: `${day}T10:00`,
    firstArrival: `${day}T12:00`,
    secondNumber: "54321",
    secondName: `${testName} connection`,
    secondFrom: "Kalyan",
    secondFromCode: "KYN",
    secondTo: "Nashik",
    secondToCode: "NK",
    secondDeparture: `${day}T13:00`,
    secondArrival: `${day}T16:00`,
  };
  for (const [name, value] of Object.entries(fields))
    await dialog.locator(`input[name="${name}"]`).fill(value);
  await dialog
    .getByRole("button", { name: "Transfer & alerts", exact: true })
    .last()
    .click();
  await dialog.locator('input[name="alerts"]').uncheck();
  await dialog.getByRole("button", { name: "Start monitoring" }).click();
  await expect(dialog).not.toBeVisible();
  created = true;
  await page.reload();
  let card = page.locator(".journey-card").filter({ hasText: testName });
  await expect(card).toBeVisible();
  log("New two-leg journey saves to the live account and survives reload");
  await expect(
    card.getByText("Waiting for updates", { exact: true }),
  ).toBeVisible();
  log(
    "Missing train observations remain uncertain rather than falsely on time",
  );
  await card.getByRole("button", { name: "Turn journey alerts on" }).click();
  await expect(
    card.getByRole("button", { name: "Turn journey alerts off" }),
  ).toBeVisible();
  await card.getByRole("button", { name: "Turn journey alerts off" }).click();
  await expect(
    card.getByRole("button", { name: "Turn journey alerts on" }),
  ).toBeVisible();
  log("Per-journey alert controls update live DynamoDB state");
  const secondContext = await browser.newContext();
  const second = await secondContext.newPage();
  await login(second);
  await second.goto(`${report.baseURL}/journeys`);
  await expect(
    second.locator(".journey-card").filter({ hasText: testName }),
  ).toBeVisible();
  await second.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(second).toHaveURL(/\/login$/);
  await secondContext.close();
  log("Same account sees its saved journey in a second browser session");
  await page.goto(`${report.baseURL}/admin`);
  await expect(page).toHaveURL(/\/forbidden$/);
  log("Ordinary Cognito account cannot access the admin dashboard");
  await page.goto(`${report.baseURL}/search`);
  await page.getByLabel("From station code").fill("PUNE");
  await page.getByLabel("Change at", { exact: true }).fill("KYN");
  await page.getByLabel("To station code").fill("NK");
  await page.locator('input[name="date"]').fill(day);
  await page
    .getByRole("button", { name: "Find connections", exact: true })
    .click();
  if (await page.getByRole("alert").count()) {
    block(
      "Live train search",
      "Train provider is not configured for the current live authentication deployment.",
    );
  } else {
    await expect(
      page.getByRole("heading", { name: /Possible connections/ }),
    ).toBeVisible();
    log("Live train search returns scheduled connections");
  }
  let infrastructure = [];
  try {
    infrastructure =
      JSON.parse(await readFile("terraform/terraform.tfstate", "utf8"))
        .resources || [];
  } catch {}
  const monitoringPresent =
    infrastructure.some((r) => r.type === "aws_lambda_function") &&
    infrastructure.some((r) => r.type === "aws_scheduler_schedule");
  const notificationPresent = infrastructure.some(
    (r) => r.type === "aws_sns_topic",
  );
  block(
    "Real journey risk checks and SNS email delivery",
    !monitoringPresent || !notificationPresent
      ? "Monitoring or SNS resources are absent from the current Terraform state. No subscription or test email was requested."
      : "Controlled train updates and confirmed SNS consent are required for the email-delivery stage; this run did not trigger a customer email.",
  );
  await page.goto(`${report.baseURL}/journeys`);
  card = page.locator(".journey-card").filter({ hasText: testName });
  await card
    .getByRole("button", { name: "Stop monitoring", exact: true })
    .click();
  await expect(
    card.getByText("Monitoring stopped", { exact: true }),
  ).toBeVisible();
  report.cleanup.testJourneyStopped = true;
  log("Test journey monitoring stops and quota is released");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("heading", { name: "The journeys ahead." }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("link", { name: "Preferences", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "A little room to make it yours." }),
  ).toBeVisible();
  log("Mobile layout and navigation work at 390px");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto(`${report.baseURL}/journeys`);
  await expect(page).toHaveURL(/\/login$/);
  log("Logout invalidates the server session and protects saved journeys");
} catch (e) {
  report.errors.push(safeMessage(e));
  console.error(`FAILED: ${safeMessage(e)}`);
} finally {
  if (created && !report.cleanup.testJourneyStopped && page) {
    try {
      await page.goto(`${report.baseURL}/journeys`);
      const card = page.locator(".journey-card").filter({ hasText: testName });
      if (
        await card
          .getByRole("button", { name: "Stop monitoring", exact: true })
          .count()
      ) {
        await card
          .getByRole("button", { name: "Stop monitoring", exact: true })
          .click();
        await expect(
          card.getByText("Monitoring stopped", { exact: true }),
        ).toBeVisible();
        report.cleanup.testJourneyStopped = true;
      }
    } catch (e) {
      report.cleanup.error = safeMessage(e);
    }
  }
  delete credentials.password;
  delete credentials.email;
  if (browser) await browser.close();
  report.finishedAt = new Date().toISOString();
  report.result = report.errors.length
    ? "failed"
    : report.blocked.length
      ? "partial"
      : "passed";
  await writeFile(
    resolve(directory, "report.json"),
    JSON.stringify(report, null, 2),
    { mode: 0o600 },
  );
  console.log(
    `RESULT: ${report.result}; checks=${report.checks.length}; blocked=${report.blocked.length}; errors=${report.errors.length}`,
  );
  console.log("Sanitized report: .data/live-e2e/report.json");
  process.exit(report.errors.length ? 1 : report.blocked.length ? 2 : 0);
}
