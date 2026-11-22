import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  timeout: 180000,
  expect: { timeout: 15000 },
  workers: 1,
  retries: 0,
  use: {
    actionTimeout: 15000,
    baseURL: process.env.LABQUEST_BASE_URL || "http://localhost:8080",
    headless: true,
    trace: "off",
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? {
          executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
          args: ["--no-sandbox"],
        }
      : {},
  },
});
