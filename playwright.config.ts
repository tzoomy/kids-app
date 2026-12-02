import { defineConfig, devices, type ReporterDescription } from '@playwright/test';

const CI = !!process.env.CI;
// Set by the CI e2e-shard jobs: each shard writes a blob report (blob-report/) that the `e2e` job
// merges into one HTML report plus a JSON file for the flaky summary (docs/PROCESS.md, "CI: affected tests").
const SHARDED = !!process.env.PW_SHARDED;

const reporter: ReporterDescription[] = !CI
  ? [['list']]
  : SHARDED
    ? [['list'], ['blob']]
    : [['list'], ['json', { outputFile: 'playwright-report/results.json' }], ['html', { open: 'never' }]];

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  fullyParallel: true,
  // CI: one retry, so a timing flake turns green in-job and is reported as "flaky" (never hidden);
  // stop after 10 failures so a systemic break does not burn the whole run.
  retries: CI ? 1 : 0,
  maxFailures: CI ? 10 : 0,
  reporter,
  use: {
    baseURL: 'http://localhost:4173/kids-app/',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173',
    url: 'http://localhost:4173/kids-app/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: 'landscape-1280x800',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'portrait-800x1280',
      use: { ...devices['Desktop Chrome'], viewport: { width: 800, height: 1280 } },
    },
  ],
});
