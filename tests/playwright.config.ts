import { defineConfig, devices } from "@playwright/test";
import { SITE_URL } from "../site.config.ts";

// Runs against the built site (`astro preview` on SITE_URL) and the preview server (PREVIEW_ORIGIN).
// Start both first: pnpm build && pnpm --filter site preview & pnpm previews:serve &
export default defineConfig({
  testDir: ".",
  testMatch: /.*\.spec\.ts/,
  timeout: 45_000,
  retries: 1,
  workers: 4,
  reporter: [["list"], ["html", { open: "never", outputFolder: "../playwright-report" }]],
  outputDir: "../test-results",
  use: {
    baseURL: SITE_URL.replace("localhost", "127.0.0.1"),
    colorScheme: "dark",
    permissions: ["clipboard-read", "clipboard-write"],
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
});
