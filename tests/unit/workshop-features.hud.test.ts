// Workshop in-level HUD size (docs/specs/workshop-features.md AC-19; lead decision 2026-12-02 on Maor's tablet note "the helper
// buttons are too big"): the home/exit button draws a ~58 CSS px disc and keeps an invisible hit of at least 72 CSS px, at every
// supported viewport, from the live board scale. The flip handle keeps its 48 CSS px layout. The home-screen chrome kit is separate.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { boardFitScale, buttonBox, HOME_BUTTON, HUD_DISC_CSS, HUD_HIT_CSS, hudButtonSize } from '../../src/games/mysteryEgg/workshop/l20Hud';
import { PACK_KEEP_OUTS } from '../../src/games/mysteryEgg/workshop/packLayout';
import { HANDLE_MIN_CSS, handleLayout } from '../../src/games/mysteryEgg/workshop/freePlacement/rotateLayout';

const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 1180, height: 820 },
  { width: 820, height: 1180 },
  { width: 800, height: 1280 },
];
const TABLET = { width: 1180, height: 820 };

describe('workshop-features HUD: a smaller visible disc, a big invisible hit', () => {
  it('[AC-19] the board fit scale is the letterbox rule (the smaller of the two axis ratios of the 1280x800 board)', () => {
    expect(boardFitScale({ width: 1280, height: 800 })).toBe(1);
    expect(boardFitScale(TABLET)).toBeCloseTo(Math.min(1180 / 1280, 820 / 800), 10);
    expect(boardFitScale({ width: 820, height: 1180 })).toBeCloseTo(820 / 1280, 10);
  });

  it('[AC-19] at the 1180x820 tablet the home disc is 56-60 CSS px and its hit at least 72 CSS px (the old button was 96 board px = 88.5 CSS)', () => {
    const s = boardFitScale(TABLET);
    const size = hudButtonSize(s);
    expect(size.disc * s).toBeGreaterThanOrEqual(56);
    expect(size.disc * s).toBeLessThanOrEqual(60);
    expect(size.hit * s).toBeGreaterThanOrEqual(72);
    expect(size.hit).toBeGreaterThan(size.disc);
    expect(HUD_DISC_CSS).toBeGreaterThanOrEqual(56);
    expect(HUD_DISC_CSS).toBeLessThanOrEqual(60);
    expect(HUD_HIT_CSS).toBeGreaterThanOrEqual(72);
  });

  it('[AC-19] the same CSS sizes hold at every supported viewport (landscape 1280x800 and 1180x820, portrait 820x1180 and 800x1280)', () => {
    for (const v of VIEWPORTS) {
      const s = boardFitScale(v);
      const size = hudButtonSize(s);
      expect(size.disc * s, JSON.stringify(v)).toBeCloseTo(HUD_DISC_CSS, 5);
      expect(size.hit * s, JSON.stringify(v)).toBeGreaterThanOrEqual(HUD_HIT_CSS);
      expect(size.hit * s, JSON.stringify(v)).toBeLessThan(HUD_HIT_CSS + 2);
    }
  });

  it('[AC-19] the home spot covers the largest hit (the smallest board scale), so the pack keep-out keeps parts out from under it', () => {
    const largest = Math.max(...VIEWPORTS.map((v) => hudButtonSize(boardFitScale(v)).hit));
    expect(HOME_BUTTON.w).toBe(largest);
    expect(HOME_BUTTON.h).toBe(largest);
    const box = buttonBox(HOME_BUTTON);
    expect(box.x0).toBeGreaterThanOrEqual(0);
    expect(box.x1).toBeLessThanOrEqual(1280);
    expect(box.y0).toBeGreaterThanOrEqual(0);
    const keepOut = PACK_KEEP_OUTS[0];
    expect(keepOut.at).toEqual({ x: HOME_BUTTON.x, y: HOME_BUTTON.y });
    expect(keepOut.shape.kind).toBe('poly');
    const pts = keepOut.shape.kind === 'poly' ? keepOut.shape.points : [];
    expect(Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x))).toBe(largest);
    expect(Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y))).toBe(largest);
  });

  it('[AC-19] the flip handle keeps its 48 CSS px layout (about 49 CSS px at the tablet)', () => {
    const s = boardFitScale(TABLET);
    const layout = handleLayout({ rotation: { mode: 'flip' }, placed: true, box: { minX: 100, minY: 100, maxX: 340, maxY: 240 }, cssPerBoard: s });
    expect(HANDLE_MIN_CSS).toBe(48);
    expect(layout).not.toBeNull();
    expect(layout!.w * s).toBeGreaterThanOrEqual(48);
    expect(layout!.w * s).toBeLessThan(50);
  });

  it('[AC-19] every in-level Workshop scene sizes its home button through hudButtonSize (no 96 px MIN_TAP floor)', () => {
    const base = readFileSync(resolve(__dirname, '../../src/games/mysteryEgg/workshop/WorkshopScene.ts'), 'utf8');
    expect(base).toMatch(/hudButtonSize\(/);
    expect(base).toMatch(/makeButton\(this, home\.x, home\.y, [^)]*drawHomeIcon, \(\) => this\.goBack\(\), 0\)/);
    // L1 uses the shared spot (no 96 x 96 copy of its own).
    const l1 = readFileSync(resolve(__dirname, '../../src/games/mysteryEgg/MysteryEggBuildScene.ts'), 'utf8');
    expect(l1).not.toMatch(/HOME_POS = \{[^}]*w: 96/);
    expect(l1).toMatch(/home: HOME_BUTTON/);
  });
});
