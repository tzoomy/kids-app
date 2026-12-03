// The speaker's gentle bob and pulse (docs/specs/game-shell.md AC-31): pure motion over plain transform objects, no Phaser.
import { describe, expect, it } from 'vitest';
import { SpeakerMotion, type MotionVisual } from '../../src/anim/speakerMotion';

const visual = (x = 0, y = 0, s = 1): MotionVisual => ({ x, y, scaleX: s, scaleY: s });
const snap = (v: MotionVisual) => ({ x: v.x, y: v.y, scaleX: v.scaleX, scaleY: v.scaleY });
const run = (m: SpeakerMotion, ms: number, step = 16): void => {
  for (let t = 0; t < ms; t += step) m.update(step);
};

describe('SpeakerMotion', () => {
  it('[AC-31] moves the visual while the line plays, within a subtle bound (no big jump, no big scale)', () => {
    const v = visual(0, 0, 0.8);
    const m = new SpeakerMotion([v], { bobPx: 6, pulse: 0.04 });
    m.start();
    let moved = false;
    for (let t = 0; t < 2000; t += 16) {
      m.update(16);
      if (v.y !== 0 || v.scaleX !== 0.8) moved = true;
      expect(Math.abs(v.y)).toBeLessThanOrEqual(6 + 1e-9);
      expect(v.scaleX).toBeGreaterThanOrEqual(0.8 - 1e-9);
      expect(v.scaleX).toBeLessThanOrEqual(0.8 * 1.04 + 1e-9);
    }
    expect(moved).toBe(true);
    expect(m.active).toBe(true);
  });

  it('[AC-31] release ramps down and restores the exact original transform, then goes inactive', () => {
    const a = visual(3, -7, 0.55);
    const b = visual(0, 0, 1);
    const before = [snap(a), snap(b)];
    const m = new SpeakerMotion([a, b], { bobPx: 5, pulse: 0.05, minMs: 0 });
    m.start();
    run(m, 700);
    m.release();
    run(m, 600);
    expect(m.active).toBe(false);
    expect([snap(a), snap(b)]).toEqual(before);
  });

  it('[AC-31] cancel restores the exact original transform at once, mid-motion', () => {
    const v = visual(10, 20, 1.2);
    const before = snap(v);
    const m = new SpeakerMotion([v], { bobPx: 6, pulse: 0.04 });
    m.start();
    run(m, 333);
    expect(snap(v)).not.toEqual(before);
    m.cancel();
    expect(snap(v)).toEqual(before);
    expect(m.active).toBe(false);
    run(m, 100);
    expect(snap(v)).toEqual(before);
  });

  it('[AC-31] a very short line (a missing-file chime) still moves for the minimum time before it settles', () => {
    const v = visual();
    const m = new SpeakerMotion([v], { bobPx: 6, pulse: 0.04, minMs: 700 });
    m.start();
    m.release();
    run(m, 300);
    expect(m.speaking).toBe(true);
    run(m, 1000);
    expect(m.active).toBe(false);
    expect(snap(v)).toEqual(snap(visual()));
  });

  it('[AC-31] a new line starting while it winds down keeps the same motion going and still restores exactly at the end', () => {
    const v = visual(5, 5, 1);
    const before = snap(v);
    const m = new SpeakerMotion([v], { bobPx: 6, pulse: 0.04, minMs: 0 });
    m.start();
    run(m, 400);
    m.release();
    run(m, 40);
    m.start();
    expect(m.speaking).toBe(true);
    run(m, 400);
    m.release();
    run(m, 800);
    expect(m.active).toBe(false);
    expect(snap(v)).toEqual(before);
  });

  it('[AC-31] a destroyed visual (scene restart) is skipped and never throws', () => {
    const alive = visual();
    const dead = visual() as MotionVisual & { scene?: unknown };
    const m = new SpeakerMotion([alive, dead], { bobPx: 6, pulse: 0.04, isAlive: (v) => v !== dead });
    m.start();
    expect(() => run(m, 200)).not.toThrow();
    m.cancel();
    expect(snap(dead)).toEqual(snap(visual()));
  });
});
