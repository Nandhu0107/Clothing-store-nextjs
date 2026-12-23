import { defineConfig, devices } from "@playwright/test";

// Browser tests. They start a dev server of their own (see webServer) and use
// the local database with seed data: npm run db:start && npm run db:seed.
process.loadEnvFile(".env");

export default defineConfig({
  testDir: "tests/e2e",
  // Keeps enough stock of the sample product for repeated runs.
  globalSetup: "./tests/e2e/global-setup.ts",
  // One at a time: the local database serves one connection at a time.
  workers: 1,
  fullyParallel: false,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // The tests start their own dev server with the test payment window and
  // test courier, so they never reach Razorpay or Shiprocket even when .env
  // holds real keys. (Next.js prefers these over .env.) Stop your own
  // `npm run dev` first: the local database serves one connection at a time.
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: false,
    env: {
      ...(Object.fromEntries(
        Object.entries(process.env).filter(([, v]) => v !== undefined),
      ) as Record<string, string>),
      PAYMENT_GATEWAY: "fake",
      SHIPPING_PROVIDER: "fake",
    },
    timeout: 180_000,
  },
});
