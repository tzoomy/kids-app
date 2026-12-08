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

const PREVIEW_PORT = process.env.PW_PORT ?? '4173';

// The game takes its size from `screen` (game-shell AC-33). The desktop preset pins a 1920x1080 screen; without it the
// screen follows each test's viewport, as on a fullscreen tablet.
const { screen: _presetScreen, ...desktopChrome } = devices['Desktop Chrome'] as (typeof devices)[string] & { screen?: unknown };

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
    baseURL: `http://localhost:${PREVIEW_PORT}/kids-app/`,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npm run build && npm run preview -- --port ${PREVIEW_PORT}`,
    url: `http://localhost:${PREVIEW_PORT}/kids-app/`,
    // PW_PORT: do not reuse another worktree's server on the default 4173.
    reuseExistingServer: !process.env.CI && !process.env.PW_PORT,
    timeout: 120_000,
  },
  // Landscape only: held upright the game shows a rotate cover (game-shell AC-33).
  projects: [
    {
      name: 'landscape-1280x800',
      use: { ...desktopChrome, viewport: { width: 1280, height: 800 } },
    },
  ],
});
