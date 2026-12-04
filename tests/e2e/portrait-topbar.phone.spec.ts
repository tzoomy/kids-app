import { test, expect, type Page, type TestInfo } from '@playwright/test';
import { GAME_SCENE, getStableBox, tapTestId, tapWorldBuilding, waitForScene, type PageRect } from './helpers/journey';

// Regression spec for the game HUD top bar on a PHONE in portrait (portrait-phone audit, items C1, H3, M3).
// Bug: on 360x800 / 412x915 the top bar (`.shell-top-bar`: back, `.shell-progress` min(50vw,320px), `.shell-row` with stars,
// timer and help; flex-wrap) wraps to two rows, so (M3) the help pill drops below the others and overlaps the top of the game
// canvas. The DOM request bubble that used to cover help/back is gone (game-shell AC-34); replay is a Phaser control on the canvas.
// Out of scope here: the Phaser replay button inside the playfield, Sticker Board, Colouring, map, wardrobe, picker cards.
//
// Target behaviour asserted below (per game, per phone viewport):
//   1. The top bar is a single row: back, stars, timer, help (and the progress bar) share one row; the bar is not taller than a control.
//   2. `hud-back` and `hud-help` are fully tappable (document.elementFromPoint hits the control or a descendant
//      at its centre and near its 4 corners).
//   3. Sizes: back and help >= 64x64 CSS px.
//   4. Every control is inside the viewport. No DOM request bubble (`prompt-bubble` / `.shell-prompt-bubble`) is present.
// The landscape tablet layout (1280x800) must stay unchanged: a guard pins its single row, sizes, and progress width.
//
// Rules (docs/PROCESS.md section 4): every test enters through the real map building and the real picker card (real taps via the
// journey helpers; no goToScreen). Hooks only read state (active scenes, building hit rectangle). Geometry assertions are
// `expect.soft`, so one run reports every violation of every game; hard expects stay only where later code depends on them.
// No screenshots: everything is asserted from DOM geometry. Taps are mouse clicks like the other journey specs.
//
// Orientation gating (@single-orientation): the phone viewports override the project viewport, so each phone test would run
// twice. They run in the portrait project only; the landscape guard runs in the landscape project only.
//
// The request bubble is gone in every games-room scene (AC-34); the no-bubble assertion is hard.

const PORTRAIT_PROJECT = 'portrait-800x1280';
const LANDSCAPE_PROJECT = 'landscape-1280x800';
const MIN_TAP = 64;
const BAR_HEIGHT_SLACK = 4; // px: bar may be at most this much taller than its tallest control
const OVERLAP_TOLERANCE = 0.5; // px, sub-pixel layout rounding
const GEOMETRY_TOLERANCE = 2; // px, landscape pin

const PHONE_VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 412, height: 915 },
] as const;

interface GameEntry {
  gameId: string;
  worldId: string;
  name: string;
}

const GAMES: readonly GameEntry[] = [
  { gameId: 'picnic-train', worldId: 'number-garden', name: 'Picnic Train' }, // Hebrew prompt wraps to 2 lines: the worst case
  { gameId: 'sorting-beds', worldId: 'number-garden', name: 'Sorting Beds' },
  { gameId: 'who-lives-here', worldId: 'nature-lab', name: 'Who Lives Here' },
  { gameId: 'who-is-hiding', worldId: 'nature-lab', name: 'Who Is Hiding' },
  { gameId: 'animal-restaurant', worldId: 'language-house', name: 'Animal Restaurant' },
  { gameId: 'balloon-pop', worldId: 'number-garden', name: 'Balloon Pop' },
  // Shadow Match is on the chrome kit (docs/specs/home-h2.md): no top-bar back/help any more; its phone layout is pinned in home-h2.kit.spec.ts.
  { gameId: 'kitchen-orchestra', worldId: 'language-house', name: 'Kitchen Orchestra' },
];

function onlyProject(testInfo: TestInfo, projectName: string): void {
  if (testInfo.project.name !== projectName) test.skip();
}

const fmt = (r: PageRect | null): string =>
  r ? `[x ${r.x.toFixed(1)}, y ${r.y.toFixed(1)}, w ${r.width.toFixed(1)}, h ${r.height.toFixed(1)}]` : '[absent]';

/** Real taps: map building -> picker/trail card (scrolled into view first: the portrait trail may scroll) -> game scene. */
async function enterGameByTap(page: Page, game: GameEntry): Promise<void> {
  await tapWorldBuilding(page, 'profile-a', game.worldId);
  const card = page.locator(`[data-testid="game-picker-${game.gameId}"]`);
  await card.waitFor({ state: 'visible', timeout: 10_000 });
  await card.scrollIntoViewIfNeeded();
  await tapTestId(page, `game-picker-${game.gameId}`);
  await waitForScene(page, GAME_SCENE[game.gameId]);
}

interface TapProbe {
  /** Points whose topmost element is neither the control nor one of its descendants, with what was hit instead. */
  misses: string[];
  /** Points that were probed (centre + 4 inset corners). */
  probed: number;
}

/**
 * `document.elementFromPoint` at the centre and at the 4 corners of a control. Corners are inset by 4 px plus the part of the
 * corner radius that cuts the box (r * (1 - 1/sqrt 2)), because Chrome hit-tests rounded corners: a point at 4 px from the
 * corner of a 20 px-radius pill is outside the pill even though it is inside its bounding box.
 */
async function probeTaps(page: Page, testId: string): Promise<TapProbe> {
  return page.evaluate((id) => {
    const target = document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    if (!target) return { misses: [`${id}: element not found`], probed: 0 };
    const r = target.getBoundingClientRect();
    const radius = Math.min(parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0, r.width / 2, r.height / 2);
    const inset = Math.min(4 + radius * (1 - Math.SQRT1_2), r.width / 2 - 0.5, r.height / 2 - 0.5);
    const points: [string, number, number][] = [
      ['centre', r.left + r.width / 2, r.top + r.height / 2],
      ['top-left', r.left + inset, r.top + inset],
      ['top-right', r.right - inset, r.top + inset],
      ['bottom-left', r.left + inset, r.bottom - inset],
      ['bottom-right', r.right - inset, r.bottom - inset],
    ];
    const describe = (n: Element | null): string => {
      if (!n) return 'nothing (point outside the viewport)';
      const testid = (n as HTMLElement).dataset?.testid;
      return `<${n.tagName.toLowerCase()}${n.id ? `#${n.id}` : ''}${n.className && typeof n.className === 'string' ? `.${n.className.trim().split(/\s+/).join('.')}` : ''}${testid ? ` data-testid=${testid}` : ''}>`;
    };
    const misses: string[] = [];
    for (const [name, x, y] of points) {
      const hit = document.elementFromPoint(x, y);
      if (!hit || (hit !== target && !target.contains(hit))) misses.push(`${name} (${x.toFixed(1)}, ${y.toFixed(1)}) hits ${describe(hit)}`);
    }
    return { misses, probed: points.length };
  }, testId);
}

async function maybeBox(page: Page, selector: string): Promise<PageRect | null> {
  const loc = page.locator(selector).first();
  if ((await loc.count()) === 0 || !(await loc.isVisible())) return null;
  return loc.boundingBox();
}

interface Measured {
  back: PageRect;
  help: PageRect;
  stars: PageRect;
  balance: PageRect;
  progress: PageRect | null;
  bar: PageRect | null;
  bubble: PageRect | null;
  canvas: PageRect | null;
}

/** Waits for the HUD to settle, then reads every box once. The request bubble must be absent (AC-34). */
async function measure(page: Page, label: string): Promise<Measured> {
  // Hard: later code depends on these. Each also waits until the element is visible and has stopped moving.
  const back = await getStableBox(page, 'hud-back');
  const help = await getStableBox(page, 'hud-help');
  const stars = await getStableBox(page, 'star-count');
  const balance = await getStableBox(page, 'leisure-balance');
  const bubble = await maybeBox(page, '[data-testid="prompt-bubble"]');
  const progress = await maybeBox(page, '.shell-progress');
  const bar = await maybeBox(page, '.shell-top-bar');
  const canvas = await maybeBox(page, '#game-root canvas');
  expect(canvas, `${label}: game canvas present`).not.toBeNull();
  return { back, help, stars, balance, progress, bar, bubble, canvas };
}

function controlsOf(m: Measured): [string, PageRect][] {
  const list: [string, PageRect][] = [
    ['hud-back', m.back],
    ['star-count', m.stars],
    ['leisure-balance', m.balance],
    ['hud-help', m.help],
  ];
  if (m.progress) list.push(['.shell-progress', m.progress]);
  return list;
}

const boxesText = (m: Measured): string =>
  [...controlsOf(m), ['.shell-top-bar', m.bar] as [string, PageRect | null], ['prompt-bubble', m.bubble] as [string, PageRect | null], ['canvas', m.canvas] as [string, PageRect | null]]
    .map(([n, b]) => `${n} ${fmt(b)}`)
    .join('; ');

/** Assertions 1-3: shared by the phone matrix and the landscape guard. The request bubble must be absent. */
async function assertTopBar(page: Page, label: string, m: Measured, opts: { viewportWidth: number; viewportHeight: number }): Promise<void> {
  const ctx = boxesText(m);
  const controls = controlsOf(m);

  // 1) One row: every control's vertical span overlaps every other's (max top < min bottom); the bar is no taller than a control.
  const maxTop = Math.max(...controls.map(([, b]) => b.y));
  const minBottom = Math.min(...controls.map(([, b]) => b.y + b.height));
  expect.soft(maxTop, `${label}: top bar is ONE row (max control top ${maxTop.toFixed(1)} < min control bottom ${minBottom.toFixed(1)}): ${ctx}`).toBeLessThan(minBottom);
  expect(m.bar, `${label}: .shell-top-bar present`).not.toBeNull();
  const tallest = Math.max(...controls.map(([, b]) => b.height));
  expect.soft(m.bar!.height, `${label}: .shell-top-bar height ${m.bar!.height.toFixed(1)} <= tallest control ${tallest.toFixed(1)} + ${BAR_HEIGHT_SLACK}: ${ctx}`).toBeLessThanOrEqual(tallest + BAR_HEIGHT_SLACK);

  // Every control stays inside the viewport.
  for (const [name, b] of controls) {
    expect.soft(b.x, `${label}: ${name} left edge inside viewport: ${ctx}`).toBeGreaterThanOrEqual(0);
    expect.soft(b.x + b.width, `${label}: ${name} right edge inside viewport ${opts.viewportWidth}: ${ctx}`).toBeLessThanOrEqual(opts.viewportWidth + OVERLAP_TOLERANCE);
    expect.soft(b.y, `${label}: ${name} top edge inside viewport: ${ctx}`).toBeGreaterThanOrEqual(0);
    expect.soft(b.y + b.height, `${label}: ${name} bottom edge inside viewport ${opts.viewportHeight}: ${ctx}`).toBeLessThanOrEqual(opts.viewportHeight + OVERLAP_TOLERANCE);
  }

  // 3) Sizes.
  for (const [name, b] of [['hud-back', m.back], ['hud-help', m.help]] as const) {
    expect.soft(b.width, `${label}: ${name} width >= ${MIN_TAP}: ${ctx}`).toBeGreaterThanOrEqual(MIN_TAP);
    expect.soft(b.height, `${label}: ${name} height >= ${MIN_TAP}: ${ctx}`).toBeGreaterThanOrEqual(MIN_TAP);
  }
  expect(m.bubble, `${label}: no DOM request bubble (game-shell AC-34): ${ctx}`).toBeNull();

  // 2) Tappability: back and help answer taps at the centre and near the corners.
  const tapTargets = ['hud-back', 'hud-help'];
  for (const id of tapTargets) {
    const probe = await probeTaps(page, id);
    expect.soft(probe.misses, `${label}: ${id} fully tappable (${probe.probed} points probed), misses: ${probe.misses.join(' | ') || 'none'}; ${ctx}`).toEqual([]);
  }
}

for (const viewport of PHONE_VIEWPORTS) {
  test.describe(`game top bar on a phone in portrait ${viewport.width}x${viewport.height} @single-orientation`, () => {
    test.use({ viewport });

    for (const game of GAMES) {
      test(`${game.name}: one-row top bar, tappable 64 px back/help, no request bubble`, async ({ page }, testInfo) => {
        onlyProject(testInfo, PORTRAIT_PROJECT);
        test.setTimeout(60_000);
        await enterGameByTap(page, game);
        const label = `${game.name} @${viewport.width}x${viewport.height}`;
        const m = await measure(page, label);
        await assertTopBar(page, label, m, { viewportWidth: viewport.width, viewportHeight: viewport.height });
      });
    }
  });
}

test.describe('game top bar in landscape 1280x800 stays unchanged @single-orientation', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  // Guard, not RED: these pass on main. Pins the tablet layout so the portrait fix cannot move it.
  for (const game of GAMES.filter((g) => g.gameId === 'picnic-train' || g.gameId === 'sorting-beds')) {
    test(`${game.name}: single-row bar, tappable 64 px controls, no request bubble, progress width as before`, async ({ page }, testInfo) => {
      onlyProject(testInfo, LANDSCAPE_PROJECT);
      test.setTimeout(60_000);
      await enterGameByTap(page, game);
      const label = `${game.name} @1280x800`;
      const m = await measure(page, label);
      await assertTopBar(page, label, m, { viewportWidth: 1280, viewportHeight: 800 });

      // .shell-progress width is min(50vw, 320px) = 320 at 1280.
      expect(m.progress, `${label}: .shell-progress shown`).not.toBeNull();
      expect.soft(Math.abs(m.progress!.width - Math.min(0.5 * 1280, 320)), `${label}: .shell-progress width ${m.progress!.width.toFixed(1)} vs 320 (+-${GEOMETRY_TOLERANCE})`).toBeLessThanOrEqual(GEOMETRY_TOLERANCE);
    });
  }
});
