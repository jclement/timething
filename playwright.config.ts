import { defineConfig, devices } from "@playwright/test";

// E2E_PORT lets the suite run when something else already holds Vite's
// default port (e.g. a port-forwarding tunnel from another machine).
const port = Number(process.env.E2E_PORT ?? 5173);
const baseURL = `http://localhost:${port}`;
// The CSP check runs against the production build (vite preview) on the
// next port up; see e2e/csp.prod.ts.
const prodPort = port + 1;
const prodURL = `http://localhost:${prodPort}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["iPhone 14"] } },
    {
      name: "csp",
      testMatch: /.*\.prod\.ts/,
      use: { ...devices["Desktop Chrome"], baseURL: prodURL, acceptDownloads: true },
    },
  ],
  webServer: [
    {
      command: `npm run dev -- --port ${port} --strictPort`,
      url: baseURL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      // Production build + preview so public/_headers (CSP) is applied.
      command: `npm run build && npx vite preview --port ${prodPort} --strictPort`,
      url: prodURL,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
