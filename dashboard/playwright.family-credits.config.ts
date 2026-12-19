import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/family-credits/browser",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:5190",
    headless: true,
    trace: "retain-on-failure",
    serviceWorkers: "block",
  },
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 5190 --strictPort",
    url: "http://127.0.0.1:5190/family-credits/",
    reuseExistingServer: false,
  },
  projects: [
    {
      name: "ipad-layout",
      use: { ...devices["iPad Mini"], browserName: "chromium" },
    },
    {
      name: "mobile",
      use: { ...devices["iPhone 13"], browserName: "chromium" },
    },
  ],
});
