import { defineConfig, devices } from "@playwright/test";
import fs from "fs";
import path from "path";

const envTestPath = path.resolve(__dirname, ".env.test");
const testEnv: Record<string, string> = {};
if (fs.existsSync(envTestPath)) {
  const envContent = fs.readFileSync(envTestPath, "utf-8");
  for (const line of envContent.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const [key, ...values] = trimmed.split("=");
    if (key && values.length > 0) {
      testEnv[key.trim()] = values.join("=").trim();
    }
  }
}

const useDevServer = process.env.PW_USE_DEV === "1";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45000,
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  use: {
    baseURL: "http://localhost:3099",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "phone-chromium",
      use: { ...devices["Pixel 5"], viewport: { width: 390, height: 844 } },
    },
    {
      name: "phone-webkit",
      use: { ...devices["iPhone 13"], viewport: { width: 390, height: 844 } },
    },
    {
      name: "tablet-chromium",
      use: { viewport: { width: 768, height: 1024 } },
    },
    {
      name: "desktop-chromium",
      use: { viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command: useDevServer ? "npm run dev -- -p 3099" : "npm run start -- -p 3099",
    url: "http://localhost:3099/login",
    reuseExistingServer: false,
    timeout: 120000,
    env: {
      ...process.env,
      ...testEnv,
      NEXT_PUBLIC_APP_URL: "http://localhost:3099",
      NODE_ENV: useDevServer ? "development" : "production",
      ...(useDevServer ? { NEXT_DIST_DIR: ".next-pw-dev" } : {}),
    },
  },
});
