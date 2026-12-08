import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: "list",
  use: { trace: "retain-on-failure" },
  projects: [
    { name: "edge", use: { ...devices["Desktop Chrome"], channel: "msedge" } },
    { name: "mobile-webkit", use: { ...devices["iPhone 13"] } },
  ],
  webServer: [
    {
      command: "node e2e/mock-dashboard-api.mjs",
      url: "http://127.0.0.1:4175/api/health",
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: "npm run dev --prefix menu-web -- --host 127.0.0.1",
      url: "http://127.0.0.1:5173/waleed-eltantawy",
      env: { VITE_API_URL: "/api" },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: "npm run preview --prefix dashboard-web -- --host 127.0.0.1 --port 4174",
      url: "http://127.0.0.1:4174",
      env: { E2E_MOCK_API: "1" },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
