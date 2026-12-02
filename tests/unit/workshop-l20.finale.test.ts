// Workshop L20 win finale (docs/specs/workshop-l20.md AC-24..AC-26; tablet feedback 2026-12-02): the town wakes on the morning bell,
// the finale sounds finish before the first voice line, and ONE voice queue plays the chorus and one bravo, never overlapping.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import { WorkshopWorld } from '../../src/games/mysteryEgg/workshop/engine/world';
import { l20Def, placementFrom } from '../../src/games/mysteryEgg/workshop/levels/l20';
import { finaleTimeline, l20WinFinale, planFailure, RUNG_GHOST_LINE } from '../../src/games/mysteryEgg/workshop/levels/l20.hooks';
import { SLEEPERS, type L20Config } from '../../src/games/mysteryEgg/workshop/levels/l20.constants';
import { playFinaleQueue } from '../../src/games/mysteryEgg/workshop/voice/voiceChain';
import { VO_REGISTRY } from '../../src/games/mysteryEgg/workshop/voice/voRegistry';
import { allAssetsManifest } from '../../src/games/mysteryEgg/assets';
import { STEP_MS } from '../../src/games/mysteryEgg/workshop/engine/world';

const EM = MatterModule as unknown as WorkshopMatter;
const sol = (slots: number[]): L20Config => ({ ramp: 'down-right', slots, scissors: 'A' });

function runToEnd(config: L20Config, opts: { seed?: number; jitter: number } = { jitter: 0 }): WorkshopWorld {
  const w = new WorkshopWorld(EM, l20Def, placementFrom(config), opts);
  w.release();
  while (w.step()) {
    /* run to the end */
  }
  return w;
}

/** An Ogg Opus file's duration in ms: the last page's granule position minus the OpusHead pre-skip, at 48 kHz. */
function oggOpusMs(path: string): number {
  const buf = readFileSync(path);
  const preSkip = buf.readUInt16LE(buf.indexOf('OpusHead') + 10);
  const last = buf.lastIndexOf('OggS');
  const granule = Number(buf.readBigUInt64LE(last + 6));
  return ((granule - preSkip) / 48_000) * 1000;
}

describe('workshop-l20 finale: the town wakes on the morning bell', () => {
  it('[AC-24] the L20 def ends a run on its goal (run.endOnGoal), so a win ends on the morning-bell step, not after 1 s of rest', () => {
    expect(l20Def.run.endOnGoal).toBe(true);
    for (const config of [sol([460, 620]), sol([500, 620])]) {
      for (const seed of [1, 2, 3]) {
        const w = runToEnd(config, { seed, jitter: 2 });
        const goal = w.events.find((e) => e.id === 'goal:morning');
        expect(w.run).toMatchObject({ result: 'win', reason: 'goal' });
        expect(goal, JSON.stringify(w.events.map((e) => e.id))).toBeDefined();
        const bell = w.events.find((e) => e.id === 'bell:morning:seesaw');
        expect(bell?.step).toBe(goal?.step);
        // The run (and so onWin, the wake and the save) ends on the very step the bell rang.
        expect(w.run.endStep).toBe(goal?.step);
        expect(w.events.at(-1)?.id).toBe('goal:morning');
      }
    }
  });

  it('[AC-24] the fail paths still end on rest or the timeout, with the same reasons', () => {
    const cases: Array<[L20Config, string]> = [
      [{ ramp: 'down-right', slots: [460, 620], scissors: 'B' }, 'wrong-string'],
      [{ ramp: 'down-right', slots: [460, 620], scissors: 'none' }, 'empty-hook'],
      [sol([460, 500]), 'lever-not-hit'],
      [{ ramp: 'none', slots: [], scissors: 'none' }, 'lever-not-hit'],
    ];
    for (const [config, reason] of cases) {
      const w = runToEnd(config);
      expect(w.run, JSON.stringify(config)).toMatchObject({ result: 'fail', reason });
      expect(w.events.some((e) => e.id.startsWith('goal:'))).toBe(false);
      // The run waits for rest (60 steps) or the timeout: it never ends on the last event.
      const lastEvent = w.events.at(-1)?.step ?? 0;
      expect(w.run.endStep! - lastEvent).toBeGreaterThanOrEqual(l20Def.run.restSteps);
    }
  });

  it('[AC-24] every friend shows awake within 1000 ms of the bell (the win starts the finale on the bell step)', () => {
    const t = finaleTimeline(l20WinFinale);
    expect(t.wakeAtMs).toHaveLength(SLEEPERS.length);
    expect(t.wakeAtMs[0]).toBe(0);
    // The run ends on the bell step: at most one fixed step between the bell and the finale.
    expect(STEP_MS + t.awakeByMs).toBeLessThanOrEqual(1000);
    for (const at of t.wakeAtMs) expect(at + l20WinFinale.wakePopMs).toBeLessThanOrEqual(t.awakeByMs);
  });
});

describe('workshop-l20 finale: sounds first, then ONE voice queue', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('[AC-25] the finale sound lengths are the files\' own (ogg duration, ms, rounded up)', () => {
    const manifest = allAssetsManifest();
    for (const [id, ms] of Object.entries(l20WinFinale.sfxMs)) {
      const entry = manifest[id];
      expect(entry, id).toBeDefined();
      expect(ms, id).toBe(Math.ceil(oggOpusMs(resolve(__dirname, '../../public', entry.path))));
    }
  });

  it('[AC-25] the first voice line starts only after every finale sound has ended (bell, town wake, confetti pop, the egg-piece success)', () => {
    const t = finaleTimeline(l20WinFinale);
    const ends = t.sfx.map((s) => s.atMs + s.ms);
    expect(t.sfx.map((s) => s.id).sort()).toEqual(['sfx-pop', 'sfx-success', 'sfx-ws-bell-morning', 'sfx-ws-town-wake']);
    expect(t.sfx.find((s) => s.id === 'sfx-success')?.atMs).toBe(t.eggPiece.landAtMs);
    expect(t.eggPiece.landAtMs).toBe(l20WinFinale.eggPieceAtMs + l20WinFinale.eggFlightMs);
    expect(t.voiceStartMs).toBe(Math.max(...ends) + l20WinFinale.voiceGapMs);
    for (const end of ends) expect(t.voiceStartMs).toBeGreaterThan(end);
  });

  it('[AC-25] playFinaleQueue waits the lead-in, then plays the lines one at a time, each a gap after the previous clip ended', async () => {
    vi.useFakeTimers();
    const CLIP_MS: Record<string, number> = { a: 1470, b: 1310, c: 900 };
    const log: Array<{ id: string; start: number; end: number }> = [];
    const t0 = Date.now();
    const speak = (id: string): Promise<boolean> => {
      const start = Date.now() - t0;
      return new Promise((r) =>
        setTimeout(() => {
          log.push({ id, start, end: Date.now() - t0 });
          r(true);
        }, CLIP_MS[id]),
      );
    };
    const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
    const done = playFinaleQueue(['a', 'b', 'c'], { leadInMs: 3307, gapMs: 300 }, speak, wait, () => true);
    await vi.runAllTimersAsync();
    await done;
    expect(log.map((l) => l.id)).toEqual(['a', 'b', 'c']);
    expect(log[0].start).toBe(3307);
    for (let i = 1; i < log.length; i++) {
      expect(log[i].start, `line ${i} overlaps the previous one`).toBeGreaterThanOrEqual(log[i - 1].end + 300);
    }
  });

  it('[AC-25] playFinaleQueue stops when the finale is no longer current (Continue, a restart, leaving), also during the lead-in', async () => {
    vi.useFakeTimers();
    const spoken: string[] = [];
    let current = true;
    const speak = (id: string): Promise<boolean> => {
      spoken.push(id);
      return new Promise((r) => setTimeout(() => r(true), 1000));
    };
    const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
    const done = playFinaleQueue(['a', 'b'], { leadInMs: 2000, gapMs: 300 }, speak, wait, () => current);
    await vi.advanceTimersByTimeAsync(1000);
    current = false;
    await vi.runAllTimersAsync();
    await done;
    expect(spoken).toEqual([]);
    // A failing clip does not break the queue.
    const failing = playFinaleQueue(['x', 'y'], { leadInMs: 0, gapMs: 0 }, (id) => (spoken.push(id), Promise.reject(new Error('no file'))), wait, () => true);
    await vi.runAllTimersAsync();
    await failing;
    expect(spoken).toEqual(['x', 'y']);
  });

  it('[AC-26] the finale says the chorus and ONE bravo (the shared Hebrew bravo); the egg-piece line is gone', () => {
    expect(l20WinFinale.voices).toEqual(['vo-fr-ws-l20-bonjour', 'vo-he-win-bravo']);
    expect(l20Def.vo.win).toEqual(['l20-bonjour', 'win-bravo-he']);
    // The def's keys resolve to exactly the hook's ids through the shared registry.
    const ids = l20Def.vo.win.map((k) => {
      const line = VO_REGISTRY.lines.get(k)!;
      const slot = line.slots[line.lang];
      return slot && 'assetId' in slot ? slot.assetId : null;
    });
    expect(ids).toEqual(l20WinFinale.voices);
    expect(JSON.stringify(l20WinFinale)).not.toContain('egg-piece');
  });

  it('[AC-26] the step-5 ghost says the shared Hebrew "look here" (vo-he-hint-look), not the French one', () => {
    expect(RUNG_GHOST_LINE).toBe('vo-he-hint-look');
    const plan = planFailure({ failedRuns: 5, oneBellFails: 0, cocoRang: false, reason: 'lever-not-hit', dominoRowStopped: false, config: { ramp: 'none', slots: [], scissors: 'none' } });
    expect(plan.ghost).not.toBeNull();
    expect(plan.voices).toContain('vo-he-hint-look');
    expect(plan.voices).not.toContain('vo-fr-robot-regarde');
  });
});
