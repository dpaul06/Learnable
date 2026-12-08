import { defineConfig } from '@playwright/test';

// Tests run against the production build, at phone and desktop sizes, in installed Google Chrome.
// TEST_PORT lets two copies of the repo (e.g. git worktrees) test at the same time without sharing a server.
const port = Number(process.env.TEST_PORT || 4322);

export default defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  fullyParallel: true,
  // On GitHub's shared runners the 1-hour-plus run sees one-off stalls and slow timing checks; retry each
  // failed test once there. A test that fails twice still fails the run, and retried passes are listed as flaky.
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${port}`, channel: 'chrome' },
  projects: [
    { name: 'phone', use: { viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true } },
    { name: 'desktop', use: { viewport: { width: 1366, height: 900 } } },
  ],
  webServer: {
    command: `npm run build && npx astro preview --port ${port} --ignore-lock`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
