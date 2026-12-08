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

// Galaxy Z Fold screens (docs/TEAM-RULES.md, "Process rules"). The inner and cover-landscape projects run only the
// layout/smoke tests below: the listed specs, narrowed by title. @single-orientation tests skip themselves there unless
// they have a row or branch for that project.
const FOLD_LAYOUT_SPECS = [
  'balloon-pop.journey',
  'game-shell.nits',
  'home-workshop.journey',
  'hud',
  'leisure-colouring.platform',
  'letter-monster.journey',
  'magic-magnet.journey',
  'number-bridge.journey',
  'picnic-train.journey',
  'picnic-train.picker',
  'potion-lab.journey',
  'science-world.map',
  'shadow-match.journey',
  'sink-or-float.journey',
  'sorting-beds.journey',
  'station-trail',
  'sticker-board.journey',
  'travel-suitcase.journey',
  'wardrobe.journey',
  'who-is-hiding.journey',
  'who-lives-here.journey',
  'word-train.journey',
].map((name) => `**/${name}.spec.ts`);
const FOLD_LAYOUT_TITLES =
  /smoke:|64 ?(CSS )?px|64x64|64px|inside the (viewport|screen)|overlaps neither|with no overlap|playable in both orientations|canvas fills/;

// The Fold inner screen, near-square (about 1.1), touch. As on the device, `screen` is stale and wide (about 1867x800)
// while the window is near-square.
const foldInner = (width: number, height: number) => ({
  testMatch: FOLD_LAYOUT_SPECS,
  grep: FOLD_LAYOUT_TITLES,
  use: { ...desktopChrome, viewport: { width, height }, screen: { width: 1867, height: 800 }, isMobile: true, hasTouch: true },
});

// The Fold cover screen, a phone held either way.
const foldCover = (width: number, height: number) => ({
  ...desktopChrome,
  viewport: { width, height },
  deviceScaleFactor: 2.625,
  isMobile: true,
  hasTouch: true,
});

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
  // The game is landscape only: held upright it shows a rotate cover (game-shell AC-33), so the portrait cover project
  // checks that cover and nothing else. CI runs the fold-* projects in their own job (.github/workflows/ci.yml).
  projects: [
    {
      name: 'landscape-1280x800',
      use: { ...desktopChrome, viewport: { width: 1280, height: 800 } },
    },
    { name: 'fold-inner-832', ...foldInner(832, 750) },
    { name: 'fold-inner-1024', ...foldInner(1024, 923) },
    {
      name: 'fold-cover-portrait',
      testMatch: ['**/game-shell.nits.spec.ts'],
      grep: /held upright the rotate cover/,
      use: foldCover(412, 915),
    },
    { name: 'fold-cover-landscape', testMatch: FOLD_LAYOUT_SPECS, grep: FOLD_LAYOUT_TITLES, use: foldCover(915, 412) },
  ],
});
