// Workshop / chrome-kit buttons share the game's cream plaque and brown outline (docs/specs/workshop-features.md AC-19;
// decided by the owner 2026-12-03). They must not use the old flat Material green, which looked unlike the painted scenery.
import { describe, expect, it } from 'vitest';
import {
  BUTTON_ART,
  drawArrowIcon,
  drawBackIcon,
  drawContinueIcon,
  drawHandleIcon,
  drawHomeIcon,
  drawPlayIcon,
  drawSkipIcon,
} from '../../src/games/mysteryEgg/buttonArt';

const MATERIAL_GREEN = [0x4caf50, 0x2e7d32, 0x2f7d32];

type Call = [string, ...unknown[]];
function recorder(): { g: never; calls: Call[] } {
  const calls: Call[] = [];
  const g = new Proxy({}, { get: (_t, name: string) => (...args: unknown[]) => { calls.push([name, ...args]); return g; } });
  return { g: g as never, calls };
}
const colours = (calls: Call[]): number[] =>
  calls.filter(([n]) => n === 'fillStyle' || n === 'lineStyle').map((c) => (c[0] === 'fillStyle' ? (c[1] as number) : (c[2] as number)));

describe('workshop button art', () => {
  it('[AC-19] Play, Go, Back, Skip and Home are painted on the cream plaque with a brown outline, never Material green', () => {
    for (const [name, draw] of [
      ['play', drawPlayIcon],
      ['go', drawArrowIcon],
      ['back', drawBackIcon],
      ['skip', drawSkipIcon],
      ['home', drawHomeIcon],
    ] as const) {
      const { g, calls } = recorder();
      draw(g, 180, 112);
      const used = colours(calls);
      expect(used, name).toContain(BUTTON_ART.plate);
      expect(used, name).toContain(BUTTON_ART.outline);
      for (const c of used) expect(MATERIAL_GREEN, `${name} used ${c.toString(16)}`).not.toContain(c);
    }
  });

  it('[AC-19] Continue uses the same cream plaque, with a violet door (not a play-green plate and not a play-only triangle)', () => {
    const { g, calls } = recorder();
    drawContinueIcon(g, 180, 112);
    const used = new Set(colours(calls));
    expect(used).toContain(BUTTON_ART.plate);
    expect(used).toContain(BUTTON_ART.outline);
    expect(used).toContain(BUTTON_ART.door);
    expect(used).not.toContain(0x4caf50);
    expect(used).toContain(BUTTON_ART.ink);
    expect(calls.filter(([n]) => n === 'fillRect' || n === 'fillRoundedRect').length).toBeGreaterThanOrEqual(3);
    expect(calls.filter(([n]) => n === 'fillTriangle').length).toBeGreaterThanOrEqual(1);
  });

  it('[AC-19] the rotate and flip handle fallbacks are the same cream disc, not a white disc with a green ring', () => {
    for (const mode of ['rotate', 'flip'] as const) {
      const { g, calls } = recorder();
      drawHandleIcon(g, 48, mode);
      const used = colours(calls);
      expect(used, mode).toContain(BUTTON_ART.plate);
      expect(used, mode).toContain(BUTTON_ART.outline);
      expect(used, mode).toContain(BUTTON_ART.ink);
      expect(used, mode).not.toContain(0xffffff);
      expect(used, mode).not.toContain(0x2f7d32);
    }
  });
});
