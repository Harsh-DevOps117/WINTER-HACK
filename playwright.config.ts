import { defineConfig, devices } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";
export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:3100", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run start",
    url: "http://127.0.0.1:3100/api/health",
    reuseExistingServer: false,
    env: {
      PORT: "3100",
      DATA_MODE: "demo",
      REQUIRE_REAL_EMAIL: "false",
      TRAIN_PROVIDER: "demo",
      DEMO_DATA_DIR: join(tmpdir(), `fog-mode-e2e-${process.pid}`),
    },
    timeout: 30000,
  },
});
