// The soft "no" on a rejected drop (docs/specs/workshop-free-placement.md, "Sound"): which drops make it, and that the
// placeholder is gentle (short, low gain, no buzz) and is the fallback while the real file (sfx-ws-nope.ogg) is missing.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RAMP_SLOT } from '../../src/games/mysteryEgg/layout';
import { dropSfx } from '../../src/games/mysteryEgg/workshop/freePlacement/dropFeedback';
import { resolveL1Drop } from '../../src/games/mysteryEgg/workshop/freePlacement/l1Board';
import { magnetRadiusBoard } from '../../src/games/mysteryEgg/workshop/freePlacement/scale';
import { NOPE_NOTES } from '../../src/games/mysteryEgg/placeholderSfx';
import { eggSfxIds, playEggSfx } from '../../src/games/mysteryEgg/eggSound';
import { allAssetsManifest } from '../../src/games/mysteryEgg/assets';
import { eggAvailability } from '../../src/games/mysteryEgg/voiceProvider';

const R = magnetRadiusBoard(1);
const at = (kind: 'ramp' | 'ball' | 'bell', p: { x: number; y: number }) => dropSfx(resolveL1Drop(kind, p, R), p);

describe('which drops make a sound', () => {
  it('[AC-04] every rejected drop on the board requests the soft no exactly once: fixture, bell, keep-out, part, out of bounds, decoy', () => {
    expect(at('ramp', { x: 210, y: 320 })).toBe('sfx-ws-nope'); // shelf
    expect(at('ramp', { x: 750, y: 540 })).toBe('sfx-ws-nope'); // table
    expect(at('ramp', { x: 800, y: 420 })).toBe('sfx-ws-nope'); // bell
    expect(at('ramp', { x: 200, y: 160 })).toBe('sfx-ws-nope'); // ball start keep-out
    expect(at('ramp', { x: 20, y: 400 })).toBe('sfx-ws-nope'); // out of bounds
    expect(at('ball', { x: 640, y: 250 })).toBe('sfx-ws-nope'); // a decoy dropped on the board
    expect(at('bell', { x: RAMP_SLOT.x, y: RAMP_SLOT.y })).toBe('sfx-ws-nope');
  });

  it('[AC-04] a legal free drop and a snap never make the no (they make the pop)', () => {
    expect(at('ramp', { x: 640, y: 250 })).toBe('sfx-pop');
    expect(at('ramp', { x: RAMP_SLOT.x + 20, y: RAMP_SLOT.y })).toBe('sfx-pop');
  });

  it('[AC-04] a part put back into the tray is not scolded: no sound at all', () => {
    expect(at('ramp', { x: 540, y: 722 })).toBeNull();
    expect(at('ball', { x: 340, y: 722 })).toBeNull();
  });
});

describe('the placeholder no', () => {
  it('[AC-04] is gentle: at most 0.4 s, quiet, two falling notes, sine or triangle only (no square or sawtooth buzz)', () => {
    expect(NOPE_NOTES).toHaveLength(2);
    const end = Math.max(...NOPE_NOTES.map((n) => n.delay + n.duration));
    expect(end).toBeLessThanOrEqual(0.4);
    for (const n of NOPE_NOTES) {
      expect(['sine', 'triangle']).toContain(n.type);
      expect(n.volume).toBeLessThanOrEqual(0.12);
      expect(n.freq).toBeLessThan(700); // low and round, not a shrill beep
      expect(n.freq).toBeGreaterThan(200);
    }
    expect(NOPE_NOTES[1].freq).toBeLessThan(NOPE_NOTES[0].freq);
    expect(NOPE_NOTES[1].delay).toBeGreaterThan(NOPE_NOTES[0].delay);
  });

  it('[AC-04] the real file is a manifest key (Gemini media); while that file is marked missing the synth placeholder plays and no file is requested', () => {
    expect(eggSfxIds()).toContain('sfx-ws-nope');
    expect(allAssetsManifest()['sfx-ws-nope']).toMatchObject({ kind: 'sfx', path: 'audio/mystery-egg/sfx-ws-nope.ogg' });
    eggAvailability.markMissing('sfx-ws-nope');
    const audioCtor = vi.fn();
    vi.stubGlobal('Audio', audioCtor);
    const oscillators: { type: string; frequency: { setValueAtTime: ReturnType<typeof vi.fn> } }[] = [];
    const node = () => ({ connect: () => node(), gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, start: vi.fn(), stop: vi.fn() });
    class FakeCtx {
      state = 'running';
      currentTime = 0;
      destination = {};
      createOscillator() {
        const o = { ...node(), type: 'sine', frequency: { setValueAtTime: vi.fn() } };
        oscillators.push(o);
        return o;
      }
      createGain() {
        return node();
      }
    }
    vi.stubGlobal('AudioContext', FakeCtx);
    Object.defineProperty(window, 'AudioContext', { value: FakeCtx, configurable: true });
    playEggSfx('sfx-ws-nope');
    expect(audioCtor).not.toHaveBeenCalled(); // no file is requested
    expect(oscillators).toHaveLength(2);
    expect(oscillators.map((o) => o.type)).toEqual(NOPE_NOTES.map((n) => n.type));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  eggAvailability.markLoaded('sfx-ws-nope');
});
