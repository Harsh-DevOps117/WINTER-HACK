import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
const reservation = createServer();
await new Promise((resolve) => reservation.listen(0, "127.0.0.1", resolve));
const port = reservation.address().port;
await new Promise((resolve) => reservation.close(resolve));
const server = spawn(process.execPath, [".next/standalone/server.js"], {
  env: {
    ...process.env,
    PORT: String(port),
    HOSTNAME: "127.0.0.1",
    DATA_MODE: "aws",
    SESSION_SECRET: randomBytes(48).toString("hex"),
    AWS_REGION: "ap-south-1",
    COGNITO_USER_POOL_ID: "ap-south-1_SmokeOnly",
    COGNITO_CLIENT_ID: "smoke-client",
    DYNAMODB_TABLE: "smoke-only",
  },
  stdio: ["ignore", "pipe", "pipe"],
});
let output = "";
server.stdout.on("data", (chunk) => (output += chunk));
server.stderr.on("data", (chunk) => (output += chunk));
try {
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(`${base}/api/health`);
      if (r.ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(ready, `Standalone server failed to start: ${output}`);
  for (const path of ["/login", "/signup"]) {
    const response = await fetch(`${base}${path}`);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.ok(html.includes("Email address"));
    assert.ok(
      !html.includes("admin@fogmode.demo"),
      `${path} leaked demo credentials into live mode`,
    );
    assert.ok(
      !html.includes("Continue exploring the demo"),
      `${path} rendered the demo entry point in live mode`,
    );
  }
  const home = await fetch(`${base}/`, { redirect: "manual" });
  assert.equal(
    home.status,
    200,
    "signed-out visitors should get the landing page at /",
  );
  const landing = await home.text();
  assert.ok(
    landing.includes("Make every connection."),
    "/ did not render the landing page",
  );
  assert.ok(
    landing.includes('href="/signup"'),
    "landing page is missing the sign-up link",
  );
  assert.ok(
    !landing.includes("Try the demo"),
    "landing page offered the demo in live mode",
  );
  // Workspace pages stream, so the sign-in redirect arrives in the page payload.
  const alerts = await (await fetch(`${base}/alerts`)).text();
  assert.ok(
    alerts.includes("NEXT_REDIRECT;replace;/login") &&
      !alerts.includes("Make every connection."),
    "signed-out workspace pages should still send visitors to sign in",
  );
  console.log(
    "Live auth pages and the landing page render correctly at runtime; demo credentials stay out of AWS mode. No AWS API calls were made.",
  );
} finally {
  server.kill("SIGTERM");
  await new Promise((resolve) => server.once("exit", resolve));
}
