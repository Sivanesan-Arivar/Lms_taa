// Playwright settings for capturing documentation screenshots from the running local stack.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.ts$/,
  outputDir: './.results/output',
  // One browser at a time: keeps the API's per-session rate limit happy and the shots stable.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 10 * 60 * 1000,
  reporter: [['list']],
  use: {
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    colorScheme: 'light',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
});
