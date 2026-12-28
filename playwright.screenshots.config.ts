import { defineConfig } from "@playwright/test";

// Separate config so screenshots are only taken on request: `npm run screenshots`.
export default defineConfig({
  testDir: "./e2e-screenshots",
  outputDir: "./test-results/screenshots",
  reporter: "list",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:5192",
    browserName: "chromium",
    viewport: { width: 1280, height: 860 },
    deviceScaleFactor: 1,
  },
  webServer: {
    command: "npm run build && npm run preview -- --port 5192 --strictPort",
    url: "http://127.0.0.1:5192",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
