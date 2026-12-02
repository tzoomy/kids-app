// PR-H2 layout clearance of the migrated proof game (docs/specs/home-h2.md AC-07).
import { describe, expect, test } from 'vitest';
import { baseSizeFor } from '../../src/game/baseSize';
import { kitPlacement, type KitSpot } from '../../src/ui/chromeKit';
import { computeShadowLayout } from '../../src/games/hiding/shadowLayout';

const VIEWPORTS: ReadonlyArray<[number, number]> = [
  [1280, 800],
  [800, 1280],
  [1180, 820],
  [820, 1180],
  [768, 1024],
  // The phone windows the portrait top-bar spec uses.
  [360, 800],
  [412, 915],
];

const box = (s: KitSpot) => ({ left: s.x - s.size / 2, right: s.x + s.size / 2, top: s.y - s.size / 2, bottom: s.y + s.size / 2 });
const overlaps = (a: { left: number; right: number; top: number; bottom: number }, b: typeof a): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

describe('[AC-07] Shadow Match clears the kit corners', () => {
  for (const [vw, vh] of VIEWPORTS) {
    for (let n = 2; n <= 6; n++) {
      test(`[AC-07] ${n} silhouettes at viewport ${vw}x${vh}: no tap target or speaker touches back or Bip, targets >= 64 CSS px, on screen`, () => {
        const g = baseSizeFor(vw, vh);
        const css = Math.min(vw / g.width, vh / g.height);
        const kit = kitPlacement({ gameWidth: g.width, gameHeight: g.height, canvasCssWidth: g.width * css });
        const layout = computeShadowLayout(g.width, g.height, n, kit);
        const kitBoxes = [box(kit.back), box(kit.bip)];
        const { replay } = layout;
        const speaker = { left: replay.x - replay.radius, right: replay.x + replay.radius, top: replay.y - replay.radius, bottom: replay.y + replay.radius };
        for (const k of kitBoxes) expect(overlaps(speaker, k)).toBe(false);
        for (const s of layout.slots) {
          expect(s.hit.left).toBeGreaterThanOrEqual(0);
          expect(s.hit.right).toBeLessThanOrEqual(g.width);
          expect(s.hit.top).toBeGreaterThanOrEqual(0);
          expect(s.hit.bottom).toBeLessThanOrEqual(g.height);
          expect((s.hit.right - s.hit.left) * css).toBeGreaterThanOrEqual(64);
          expect((s.hit.bottom - s.hit.top) * css).toBeGreaterThanOrEqual(64);
          for (const k of kitBoxes) expect(overlaps(s.hit, k)).toBe(false);
        }
      });
    }
  }

  test('[AC-07] without a kit the layout is the legacy one (Who\'s Hiding? shares nothing)', () => {
    const a = computeShadowLayout(1280, 800, 4);
    expect(a.slots[0]!.feetY).toBeGreaterThan(0);
  });
});
