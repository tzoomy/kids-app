// Workshop / chrome-kit buttons use Gemini WebP at art/ui/<id>.webp (docs/specs/workshop-features.md AC-19).
// The missing-file fallback is a cream plaque with one plain glyph in the button's role (never a blank disc) —
// never the old flat Material green.
import { describe, expect, it } from 'vitest';
import {
  BUTTON,
  BUTTON_ART,
  UI_BUTTON_IDS,
  drawArrowIcon,
  drawBackIcon,
  drawContinueIcon,
  drawHandleIcon,
  drawHomeIcon,
  drawPlayIcon,
  drawSkipIcon,
  fitArtDisplaySize,
  uiButtonPath,
} from '../../src/games/mysteryEgg/buttonArt';

const MATERIAL_GREEN = [0x4caf50, 0x2e7d32, 0x2f7d32];
const ILLUSTRATION = new Set(['strokeTriangle', 'strokePath', 'beginPath', 'arc', 'lineBetween']);

type Call = [string, ...unknown[]];
function recorder(): { g: never; calls: Call[] } {
  const calls: Call[] = [];
  const g = new Proxy({}, { get: (_t, name: string) => (...args: unknown[]) => { calls.push([name, ...args]); return g; } });
  return { g: g as never, calls };
}
const colours = (calls: Call[]): number[] =>
  calls.filter(([n]) => n === 'fillStyle' || n === 'lineStyle').map((c) => (c[0] === 'fillStyle' ? (c[1] as number) : (c[2] as number)));

describe('workshop button art', () => {
  it('[AC-19] every button face is a WebP slot at art/ui/<id>.webp', () => {
    expect([...UI_BUTTON_IDS]).toEqual(['ui-play', 'ui-go', 'ui-back', 'ui-skip', 'ui-home', 'ui-continue']);
    for (const id of UI_BUTTON_IDS) {
      expect(uiButtonPath(id)).toBe(`art/ui/${id}.webp`);
    }
    expect(BUTTON.play.id).toBe('ui-play');
    expect(BUTTON.continue.id).toBe('ui-continue');
    expect(BUTTON.home.kind).toBe('round');
    expect(BUTTON.play.kind).toBe('rect');
  });

  it('[AC-19] Play, Go, Back, Skip and Home fallbacks are a cream plaque with a brown outline and a glyph (never a blank face), never Material green', () => {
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
      for (const [fn] of calls) expect(ILLUSTRATION, `${name} drew ${fn}`).not.toContain(fn);
      expect(calls.some(([fn]) => fn === 'fillRoundedRect' || fn === 'fillCircle'), name).toBe(true);
      expect(used, name).toContain(BUTTON_ART.ink);
      expect(calls.some(([fn]) => fn === 'fillTriangle'), `${name} has no glyph`).toBe(true);
    }
  });

  it('[AC-19] Continue fallback is the same cream plaque with a violet outline and a violet arrow (not a play-green plate and not the brown Play triangle)', () => {
    const { g, calls } = recorder();
    drawContinueIcon(g, 180, 112);
    const used = new Set(colours(calls));
    expect(used).toContain(BUTTON_ART.plate);
    expect(used).toContain(BUTTON_ART.door);
    expect(used).not.toContain(0x4caf50);
    expect(used).not.toContain(BUTTON_ART.outline);
    expect(used).not.toContain(BUTTON_ART.ink);
    for (const [fn] of calls) expect(ILLUSTRATION, `Continue drew ${fn}`).not.toContain(fn);
    expect(calls.some(([fn]) => fn === 'fillRoundedRect')).toBe(true);
    expect(calls.some(([fn]) => fn === 'fillTriangle'), 'Continue has no glyph').toBe(true);
  });

  it('[AC-19] the rotate and flip handle fallbacks are a plain cream disc, not a white disc with a green ring and not a drawn arrow', () => {
    for (const mode of ['rotate', 'flip'] as const) {
      const { g, calls } = recorder();
      drawHandleIcon(g, 48, mode);
      const used = colours(calls);
      expect(used, mode).toContain(BUTTON_ART.plate);
      expect(used, mode).toContain(BUTTON_ART.outline);
      expect(used, mode).not.toContain(0xffffff);
      expect(used, mode).not.toContain(0x2f7d32);
      for (const [fn] of calls) expect(ILLUSTRATION, `${mode} drew ${fn}`).not.toContain(fn);
    }
  });

  it('[AC-19] fitArtDisplaySize keeps the source aspect: by height when that fits the box, otherwise by width', () => {
    // ui-play 512×302 in the old 210×100 plaque: size by height, not squashed flat.
    expect(fitArtDisplaySize(210, 100, 512, 302)).toEqual({ w: (100 * 512) / 302, h: 100 });
    expect(fitArtDisplaySize(100, 100, 512, 512)).toEqual({ w: 100, h: 100 });
    // A box narrower than the art aspect: size by width.
    expect(fitArtDisplaySize(80, 200, 512, 302)).toEqual({ w: 80, h: (80 * 302) / 512 });
    expect(fitArtDisplaySize(0, 100, 512, 302)).toEqual({ w: 0, h: 100 });
  });
});
