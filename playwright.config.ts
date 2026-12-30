import { defineConfig } from '@playwright/test';

// Set PW_PORT to serve the site on another port.
const port = Number(process.env.PW_PORT ?? 4173);
const url = `http://localhost:${port}`;
// Set PW_CHROME to use an installed browser instead of Playwright's own.
const executablePath = process.env.PW_CHROME;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: url,
    browserName: 'chromium',
    launchOptions: executablePath ? { executablePath } : {},
  },
  projects: [
    { name: 'phone', use: { viewport: { width: 360, height: 740 }, hasTouch: true } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    // The dev server, because it also serves pages that are never built.
    command: `npm run dev -- --port ${port} --strictPort`,
    url,
    reuseExistingServer: false,
  },
});
