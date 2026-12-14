import { defineConfig, devices } from "@playwright/test";
import { randomUUID } from "node:crypto";
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 90000,
  expect: { timeout: 15000 },
  use: {
    baseURL: "http://localhost:8181",
    ...devices["iPhone 13"],
    browserName: "chromium",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      cwd: "apps/api",
      command: "tsx src/main.ts",
      url: "http://localhost:4100/health",
      timeout: 120000,
      reuseExistingServer: false,
      env: {
        PORT: "4100",
        DEMO_STATE_PATH: `../../test-results/api-${randomUUID()}.json`,
        DATABASE_URL: "",
        PARTNER_TOKEN: "e2e-partner-local-only-key",
        ADMIN_TOKEN: "e2e-admin-local-only-key",
        WEB_ORIGINS: "http://localhost:3100,http://localhost:8181",
      },
    },
    {
      cwd: "apps/web",
      command: "next dev --port 3100",
      url: "http://localhost:3100",
      timeout: 180000,
      reuseExistingServer: false,
      env: {
        API_URL: "http://localhost:4100",
        NEXT_PUBLIC_API_URL: "http://localhost:4100",
        NEXT_PUBLIC_SITE_URL: "http://localhost:3100",
      },
    },
    {
      cwd: "apps/mobile",
      command: "expo start --web --port 8181 --max-workers 1",
      url: "http://localhost:8181",
      timeout: 180000,
      reuseExistingServer: false,
      env: {
        EXPO_PUBLIC_API_URL: "http://localhost:4100",
        EXPO_PUBLIC_WEB_URL: "http://localhost:3100",
      },
    },
  ],
});
