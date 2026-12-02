import { test, expect, type Page, type TestInfo } from '@playwright/test';
import { seedIntroSeen, waitForMainThreadQuiet } from './helpers/mainThread';

// Parent long-press gate (docs/specs/parent-longpress-gate.md, AC-09..AC-13).
// Real mouse input only: move to the button centre, press, wait, release. These tests deliberately run
// WITHOUT `?e2e=1` (the bypass would skip the multiplication gate) and use no seed/read hooks. They never
// take screenshots. Timing is measured on the Node side from just after `mouse.down()` resolves, so the page
// timer (started by the pointerdown) is always slightly ahead of our clock: "not yet open" checks stay
// well below 3000 ms and "open" checks wait with a generous timeout.

const LANDSCAPE = 'landscape-1280x800';
const GATE_BTN = '[data-testid="parent-gate-btn"]';
const PROGRESS = '[data-testid="parent-gate-progress"]';
const SETTINGS_EXIT = '[data-testid="parent-exit-btn"]';
const PROFILE_A = '[data-testid="profile-a"]';
const GATE_QUESTION = /כמה זה/;
/** A 3 s hold completes 3 s after the press plus any main-thread stall (software WebGL on CI): wait for it with a generous budget. */
const HOLD_COMPLETION_BUDGET_MS = 25_000;

function skipIfNotLandscape(testInfo: TestInfo): void {
  if (testInfo.project.name !== LANDSCAPE) test.skip();
}

async function openProfileSelect(page: Page): Promise<void> {
  // Relative to baseURL; no `?e2e=1` so the real multiplication gate is active.
  await page.goto('./');
  await expect(page.locator(PROFILE_A)).toBeVisible();
  await expect(page.locator(GATE_BTN)).toBeVisible();
}

/**
 * Waits until the parent button is settled: visible, no running CSS/Web animation or transition on it or its ancestors, and its
 * bounding box unchanged for several consecutive animation frames (a profile-select re-render, a fade-in or a layout shift right
 * after load would otherwise move or replace it under a 3 s hold, which then never completes under 2 workers). Returns the box.
 */
async function settledGateButtonBox(page: Page): Promise<{ x: number; y: number; width: number; height: number }> {
  await expect(page.locator(GATE_BTN)).toBeVisible();
  const handle = await page.waitForFunction(
    (selector) => {
      const w = window as unknown as { __gateSettle?: { el: Element | null; key: string; frames: number; raf: number } };
      const state = (w.__gateSettle ??= { el: null, key: '', frames: 0, raf: 0 });
      if (!state.raf) {
        const tick = (): void => {
          const el = document.querySelector(selector);
          const r = el?.getBoundingClientRect();
          const animating = !!el && (el.getAnimations({ subtree: false }).length > 0 || (el.parentElement?.getAnimations().length ?? 0) > 0);
          const key = r ? `${r.x.toFixed(1)}|${r.y.toFixed(1)}|${r.width.toFixed(1)}|${r.height.toFixed(1)}` : '';
          state.frames = el && el === state.el && key === state.key && r && r.width > 0 && !animating ? state.frames + 1 : 0;
          state.el = el;
          state.key = key;
          state.raf = requestAnimationFrame(tick);
        };
        state.raf = requestAnimationFrame(tick);
      }
      if (state.frames < 5) return null; // about 80 ms at 60 fps with an unchanged box
      const r = document.querySelector(selector)!.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    },
    GATE_BTN,
    { polling: 'raf', timeout: 10_000 },
  );
  const box = (await handle.jsonValue()) as { x: number; y: number; width: number; height: number };
  await page.evaluate(() => {
    const st = (window as unknown as { __gateSettle?: { raf: number } }).__gateSettle;
    if (st?.raf) cancelAnimationFrame(st.raf);
    delete (window as unknown as { __gateSettle?: unknown }).__gateSettle;
  });
  return box;
}


/**
 * Diagnostics for the home (workshop) parent-button hold: records, in the page, everything that can end a hold (pointer leave / cancel / capture loss,
 * window blur, resize, and the button being replaced or detached) so a CI failure says WHY the 3 s hold never completed.
 */
async function recordHoldBreakers(page: Page): Promise<() => Promise<string[]>> {
  await page.evaluate(() => {
    const log: string[] = [];
    const t0 = performance.now();
    const note = (what: string): void => void log.push(`${Math.round(performance.now() - t0)}ms ${what}`);
    const w = window as unknown as { __holdLog?: string[] };
    w.__holdLog = log;
    const btn = document.querySelector('[data-testid="parent-gate-btn"]');
    for (const type of ['pointerleave', 'pointercancel', 'lostpointercapture', 'blur', 'pointerup']) btn?.addEventListener(type, () => note(`button ${type}`));
    for (const type of ['blur', 'resize', 'orientationchange', 'visibilitychange']) window.addEventListener(type, () => note(`window ${type}`));
    window.addEventListener('pointerdown', (e) => note(`pointerdown id ${e.pointerId} on ${(e.target as Element | null)?.tagName}`), true);
    // A heartbeat: a stalled main thread or throttled timers show up as a long gap; also the hold's own progress at read time.
    let last = performance.now();
    let maxGap = 0;
    setInterval(() => {
      const now = performance.now();
      maxGap = Math.max(maxGap, now - last);
      last = now;
    }, 100);
    (window as unknown as { __holdState?: () => string }).__holdState = () =>
      `maxTimerGapMs ${Math.round(maxGap)}; visibility ${document.visibilityState}; focus ${document.hasFocus()}; progress ${document.querySelector('[data-testid="parent-gate-progress"]')?.getAttribute('aria-valuenow') ?? 'none'}; ` +
      `settings exit ${document.querySelectorAll('[data-testid="parent-exit-btn"]').length}; button connected ${btn?.isConnected}; matches :hover ${btn?.matches(':hover')}; at ${Math.round(performance.now() - t0)}ms`;
    new MutationObserver(() => note(`chrome mutated; original button connected: ${btn?.isConnected}; same node in DOM: ${document.querySelector('[data-testid="parent-gate-btn"]') === btn}`)).observe(document.body, { childList: true, subtree: true });
  });
  const nodeSide: string[] = [];
  page.on('pageerror', (err) => nodeSide.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') nodeSide.push(`console.${msg.type()}: ${msg.text().slice(0, 200)}`);
  });
  return async () => [
    ...(await page.evaluate(() => (window as unknown as { __holdLog?: string[] }).__holdLog ?? [])),
    await page.evaluate(() => (window as unknown as { __holdState?: () => string }).__holdState?.() ?? 'no state'),
    ...nodeSide,
  ];
}

/** Moves the real mouse to the centre of the settled parent button and presses. Returns the press time (Node clock). */
async function pressParentButton(page: Page): Promise<number> {
  const box = await settledGateButtonBox(page);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  // The press must land on the button itself (not on something that slid over it while the mouse moved).
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[data-testid="parent-gate-btn"]') !== null, [cx, cy]), 'the parent button is under the pointer').toBe(true);
  await page.mouse.down();
  return Date.now();
}

async function waitUntilHeldFor(startedAt: number, heldMs: number): Promise<void> {
  const remaining = startedAt + heldMs - Date.now();
  if (remaining > 0) await new Promise((r) => setTimeout(r, remaining));
}

/** A quick real tap (well under the 500 ms tap threshold). */
async function shortPress(page: Page): Promise<void> {
  const startedAt = await pressParentButton(page);
  await waitUntilHeldFor(startedAt, 80);
  await page.mouse.up();
}

/** Reads "a × b" from the multiplication gate and returns the product. */
async function readGateAnswer(page: Page): Promise<number> {
  const question = page.getByText(GATE_QUESTION);
  await expect(question).toBeVisible();
  // Strip the invisible RLM / LRM direction marks (U+200F, U+200E) before parsing the digits.
  const text = (await question.innerText()).replace(/\u{200f}|\u{200e}/gu, '');
  const m = text.match(/(\d+)\s*[×x*]\s*(\d+)/) ?? text.match(/(\d+)\D+(\d+)/);
  if (!m) throw new Error(`cannot parse the gate question: "${text}"`);
  return Number(m[1]) * Number(m[2]);
}

test.describe('parent long-press gate (profile select + home workshop parent button)', () => {
  test('[AC-09] real 3 s hold of the parent button opens the settings (not before) and never shows the multiplication question', async ({ page }) => {
    test.setTimeout(60_000); // room for the generous hold-completion budget below
    await openProfileSelect(page);

    const startedAt = await pressParentButton(page);

    await waitUntilHeldFor(startedAt, 2500);
    await expect(page.locator(SETTINGS_EXIT)).toHaveCount(0);
    await expect(page.getByText(GATE_QUESTION)).toHaveCount(0);

    // The hold completes at 3000 ms (page clock) plus any main-thread stall (software WebGL on CI fires the timer late): wait generously.
    await expect(page.locator(SETTINGS_EXIT)).toBeVisible({ timeout: HOLD_COMPLETION_BUDGET_MS });
    expect(Date.now() - startedAt, 'settings must not open before the 3 s hold is done').toBeGreaterThanOrEqual(2900);
    await expect(page.getByText(GATE_QUESTION)).toHaveCount(0);

    // Releasing afterwards must not open the multiplication gate either (trailing click is suppressed).
    await page.mouse.up();
    await page.waitForTimeout(600);
    await expect(page.locator(SETTINGS_EXIT)).toBeVisible();
    await expect(page.getByText(GATE_QUESTION)).toHaveCount(0);
  });

  test('[AC-10] @single-orientation a short real press shows the multiplication gate; a correct answer opens the settings and cancel returns', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await openProfileSelect(page);

    // Short press -> multiplication gate, settings stay closed.
    await shortPress(page);
    await expect(page.getByText(GATE_QUESTION)).toBeVisible();
    await expect(page.locator(SETTINGS_EXIT)).toHaveCount(0);

    // Cancel returns to profile select.
    await page.getByRole('button', { name: 'ביטול' }).click();
    await expect(page.locator(PROFILE_A)).toBeVisible();
    await expect(page.getByText(GATE_QUESTION)).toHaveCount(0);

    // Short press again, answer correctly -> parent settings.
    await shortPress(page);
    const answer = await readGateAnswer(page);
    await page.locator('input[type="number"]').fill(String(answer));
    await page.getByRole('button', { name: 'כניסה' }).click();
    await expect(page.locator(SETTINGS_EXIT)).toBeVisible();
  });

  test('[AC-11] @single-orientation progress shows on the button while held, its aria-valuenow grows, and it is gone after release', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await openProfileSelect(page);
    await expect(page.locator(PROGRESS)).toHaveCount(0);

    const startedAt = await pressParentButton(page);
    const bar = page.locator(PROGRESS);
    await expect(bar).toBeVisible({ timeout: 1_000 });
    await expect(bar).toHaveAttribute('role', 'progressbar');

    await waitUntilHeldFor(startedAt, 600);
    const early = Number(await bar.getAttribute('aria-valuenow'));
    await waitUntilHeldFor(startedAt, 1600);
    const later = Number(await bar.getAttribute('aria-valuenow'));
    expect(later, `aria-valuenow should grow while held (early ${early}, later ${later})`).toBeGreaterThan(early);
    expect(later).toBeGreaterThan(0);
    expect(later).toBeLessThan(100);

    // Release after 1.6 s: cancelled hold, so the bar goes away and nothing opens.
    await page.mouse.up();
    await expect(bar).toHaveCount(0);
    await expect(page.locator(SETTINGS_EXIT)).toHaveCount(0);
  });

  test('[AC-12] @single-orientation releasing after 1.5 s opens nothing, and the very next short press opens the multiplication gate', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await openProfileSelect(page);

    const startedAt = await pressParentButton(page);
    await waitUntilHeldFor(startedAt, 1500);
    await page.mouse.up();

    // Nothing opens: not the settings, not the multiplication gate (the trailing click is suppressed).
    await page.waitForTimeout(700);
    await expect(page.locator(SETTINGS_EXIT)).toHaveCount(0);
    await expect(page.getByText(GATE_QUESTION)).toHaveCount(0);
    await expect(page.locator(PROFILE_A)).toBeVisible();
    await expect(page.locator(PROGRESS)).toHaveCount(0);

    // No lockout: the next short press works at once.
    await shortPress(page);
    await expect(page.getByText(GATE_QUESTION)).toBeVisible();
    await expect(page.locator(SETTINGS_EXIT)).toHaveCount(0);
  });

  test('[AC-12] @single-orientation a second pointer landing off the button during a real hold cancels it: nothing opens after 3 s', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    await openProfileSelect(page);

    const startedAt = await pressParentButton(page);
    await waitUntilHeldFor(startedAt, 1000);

    // A second finger / resting palm lands on the page, away from the button. A bubbling PointerEvent on
    // <body> with a different pointerId (not a test hook): the page sees it like a real second touch.
    await page.evaluate(() => {
      document.body.dispatchEvent(
        new PointerEvent('pointerdown', {
          pointerId: 42,
          isPrimary: false,
          pointerType: 'touch',
          button: 0,
          clientX: 5,
          clientY: 5,
          bubbles: true,
          cancelable: true,
        }),
      );
    });

    await waitUntilHeldFor(startedAt, 3500);
    await page.waitForTimeout(300);
    await expect(page.locator(SETTINGS_EXIT)).toHaveCount(0);
    await expect(page.getByText(GATE_QUESTION)).toHaveCount(0);
    await expect(page.locator(PROFILE_A)).toBeVisible();
    await expect(page.locator(PROGRESS)).toHaveCount(0);

    await page.mouse.up();
  });

  test('[AC-13] @single-orientation the same 3 s hold works on the home (workshop) parent button after picking a profile', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(75_000); // the workshop home must settle first (waitForMainThreadQuiet)
    await openProfileSelect(page);

    // Real tap on the profile; the workshop's DOM top bar (home-chrome) marks that home is up. No hooks without ?e2e=1.
    await seedIntroSeen(page, 'a'); // persisted state only: skip the intro slides' decode freeze on CI
    await page.locator(PROFILE_A).click();
    await expect(page.locator('[data-testid="home-chrome"]')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator(PROFILE_A)).toHaveCount(0);
    // The workshop loads its art and intro right after it appears: press only once the main thread is quiet (CI froze ~9 s).
    await waitForMainThreadQuiet(page);

    const breakers = await recordHoldBreakers(page);
    const startedAt = await pressParentButton(page);
    await waitUntilHeldFor(startedAt, 2500);
    await expect(page.locator(SETTINGS_EXIT)).toHaveCount(0);
    await expect(page.getByText(GATE_QUESTION)).toHaveCount(0);

    await expect(page.locator(SETTINGS_EXIT), `the hold never completed; events during the hold: ${JSON.stringify(await breakers())}`).toBeVisible({ timeout: HOLD_COMPLETION_BUDGET_MS });
    expect(Date.now() - startedAt, 'settings must not open before the 3 s hold is done').toBeGreaterThanOrEqual(2900);
    await expect(page.getByText(GATE_QUESTION)).toHaveCount(0);

    await page.mouse.up();
    await page.waitForTimeout(600);
    await expect(page.locator(SETTINGS_EXIT)).toBeVisible();
    await expect(page.getByText(GATE_QUESTION)).toHaveCount(0);
  });

  test('[AC-15] @single-orientation a window resize during the 3 s hold on the home (workshop) parent button does not cancel it (the home chrome is not rebuilt under the finger)', async ({ page }, testInfo) => {
    skipIfNotLandscape(testInfo);
    test.setTimeout(75_000); // the workshop home must settle first (waitForMainThreadQuiet)
    await openProfileSelect(page);
    await seedIntroSeen(page, 'a'); // persisted state only: skip the intro slides' decode freeze on CI
    await page.locator(PROFILE_A).click();
    await expect(page.locator('[data-testid="home-chrome"]')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator(PROFILE_A)).toHaveCount(0);
    // The workshop loads its art and intro right after it appears: press only once the main thread is quiet (CI froze ~9 s).
    await waitForMainThreadQuiet(page);

    const breakers = await recordHoldBreakers(page);
    const startedAt = await pressParentButton(page);
    await waitUntilHeldFor(startedAt, 1000);
    // A late layout pass (the scale manager or the browser settling after the map appears) fires `resize` mid-hold.
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await waitUntilHeldFor(startedAt, 2500);
    await expect(page.locator(SETTINGS_EXIT)).toHaveCount(0);

    await expect(page.locator(SETTINGS_EXIT), `the hold never completed; events during the hold: ${JSON.stringify(await breakers())}`).toBeVisible({ timeout: HOLD_COMPLETION_BUDGET_MS });
    expect(Date.now() - startedAt, 'settings must not open before the 3 s hold is done').toBeGreaterThanOrEqual(2900);
    await page.mouse.up();
  });
});
