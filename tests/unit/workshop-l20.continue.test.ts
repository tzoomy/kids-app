// Workshop L20 win screen (docs/specs/workshop-l20.md AC-19): Continue must not look like Play.
import { describe, expect, it } from 'vitest';
import { BUTTON_ART, CONTINUE_COLOURS, drawContinueIcon } from '../../src/games/mysteryEgg/workshop/l20Icons';

/** The old flat Material green Play plate, which Continue must still never use. */
const PLAY_GREEN = 0x4caf50;

type Call = [string, ...unknown[]];
/** A recording stand-in for Phaser's Graphics: every fill/line colour and shape call, in order. */
function recorder(): { g: never; calls: Call[] } {
  const calls: Call[] = [];
  const g = new Proxy({}, { get: (_t, name: string) => (...args: unknown[]) => { calls.push([name, ...args]); return g; } });
  return { g: g as never, calls };
}
const colours = (calls: Call[]): Set<number> => new Set(calls.filter(([n]) => n === 'fillStyle' || n === 'lineStyle').map((c) => (c[0] === 'fillStyle' ? (c[1] as number) : (c[2] as number))));

describe('workshop L20 Continue button', () => {
  it('[AC-19] Continue fallback is a cream plaque with a violet outline (not Play green, and not a drawn door or triangle)', () => {
    const next = recorder();
    drawContinueIcon(next.g, 180, 112);
    const GREEN = [0x4caf50, 0x2e7d32];
    for (const c of colours(next.calls)) expect(GREEN, `colour ${c.toString(16)}`).not.toContain(c);
    expect(colours(next.calls)).toContain(BUTTON_ART.plate);
    expect(colours(next.calls)).toContain(BUTTON_ART.door);
    expect(CONTINUE_COLOURS.base).toBe(BUTTON_ART.plate);
    expect(CONTINUE_COLOURS.base).not.toBe(PLAY_GREEN);
    expect(CONTINUE_COLOURS.edge).toBe(BUTTON_ART.door);
    // No code-drawn illustration: the painted door comes from Gemini's ui-continue.webp when it lands.
    expect(next.calls.filter(([n]) => n === 'fillTriangle').length).toBe(0);
    expect(next.calls.some(([n]) => n === 'fillRoundedRect')).toBe(true);
  });

  it('[AC-19] everything is drawn inside the button box', () => {
    const { g, calls } = recorder();
    drawContinueIcon(g, 180, 112);
    for (const [name, ...a] of calls) {
      if (name === 'fillRect' || name === 'fillRoundedRect' || name === 'strokeRoundedRect') {
        const [x, y, w, h] = a as number[];
        expect(x).toBeGreaterThanOrEqual(-90);
        expect(y).toBeGreaterThanOrEqual(-56);
        expect(x + w).toBeLessThanOrEqual(90);
        expect(y + h).toBeLessThanOrEqual(56);
      }
    }
  });
});
