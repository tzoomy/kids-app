// Workshop L2-L4 pack hint ladder (docs/specs/workshop-l2-l4.md AC-08): `pack-fail-plan`. 1st failure: the level's hint line, no glow;
// 2nd and later: the solution socket glows and a ghost of the solution part (in its facing) pulses there, with « תראי לכאן! »; the 3rd
// adds Bip's breathe once. Never a trajectory, never a Bip placement. The Bip tap (def.vo.ear) is the base scene's, checked by source.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lookup } from '../../src/games/mysteryEgg/workshop/engine/hooks/registry';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';
import { packFailInputFor, planPackFailure, type PackFailInput } from '../../src/games/mysteryEgg/workshop/levels/pack.hooks';
import type { PartState } from '../../src/games/mysteryEgg/workshop/engine/hints';

const HINT: Record<number, string> = { 2: 'vo-he-ws-l02-hint', 3: 'vo-he-ws-l03-hint', 4: 'vo-he-ws-l04-hint' };
const TRAY: Record<number, PartState[]> = {
  2: [{ id: 'ramp1', kind: 'ramp', socketId: null, variant: 'down-right' }, { id: 'ramp2', kind: 'ramp', socketId: 'S1', variant: 'down-left' }],
  3: [{ id: 'ramp', kind: 'ramp', socketId: 'A', variant: 'down-left' }],
  4: [{ id: 'plank', kind: 'plank', socketId: 'P2' }, { id: 'ramp', kind: 'ramp', socketId: null, variant: 'down-left' }],
};
const GHOST: Record<number, { partId: string; socketId: string; orientation: string }> = {
  2: { partId: 'ramp1', socketId: 'S1', orientation: 'down-right' }, // the ↘ copy (L2 ramps never flip), not the ↙ one already in S1
  3: { partId: 'ramp', socketId: 'A', orientation: 'down-right' }, // the same ramp, flipped
  4: { partId: 'plank', socketId: 'P1', orientation: 'upright' },
};
const input = (level: number, failedRuns: number): PackFailInput => packFailInputFor(LEVELS[level], { failedRuns, reason: 'no-goal', parts: TRAY[level] });

describe('workshop L2-L4 pack hint ladder', () => {
  it('[AC-08] the three defs name pack-fail-plan, and it is registered', () => {
    for (const n of [2, 3, 4]) expect(LEVELS[n].hooks?.failPlan).toBe('pack-fail-plan');
    expect(lookup('pack-fail-plan')).toBeDefined();
  });

  for (const n of [2, 3, 4]) {
    it(`[AC-08] L${String(n)}: 1st failure = the hint line only (rung 1, no glow, no ghost)`, () => {
      const plan = planPackFailure(input(n, 1));
      expect(plan.rung).toBe(1);
      expect(plan.hint).toEqual({ lineId: HINT[n], glow: null });
      expect(plan.ghost).toBeNull();
      expect(plan.voices).toEqual([HINT[n]]);
    });

    it(`[AC-08] L${String(n)}: 2nd failure = glow + ghost of the solution part in its socket and facing, « תראי לכאן! » (rung 2)`, () => {
      const plan = planPackFailure(input(n, 2));
      expect(plan.rung).toBe(2);
      expect(plan.hint).toEqual({ lineId: 'vo-he-hint-look', glow: GHOST[n].socketId });
      expect(plan.ghost).toEqual(GHOST[n]);
      expect(plan.voices).toEqual(['vo-he-hint-look']);
    });

    it(`[AC-08] L${String(n)}: 3rd failure adds the breathe line once; the 4th and 5th keep the glow and ghost without it`, () => {
      expect(planPackFailure(input(n, 3)).voices).toEqual(['vo-he-hint-look', 'vo-he-robot-breathe']);
      for (const f of [4, 5, 9]) {
        const plan = planPackFailure(input(n, f));
        expect(plan.rung).toBe(2);
        expect(plan.ghost).toEqual(GHOST[n]);
        expect(plan.voices).toEqual(['vo-he-hint-look']);
      }
    });

    it(`[AC-08] L${String(n)}: never a trajectory, never a Bip placement, no buzzer`, () => {
      for (let f = 1; f <= 8; f++) {
        const plan = planPackFailure(input(n, f));
        expect(plan.trajectory).toBe(false);
        expect(plan.trajectorySfx).toBeNull();
        expect(plan.bip).toBeNull();
        expect(plan.bipSfx).toBeNull();
        expect(plan.feedback.sfx).toBeNull();
      }
    });
  }

  it('[AC-08] once the solution part sits right, the 2nd+ failure has no ghost (only the look line and the glow)', () => {
    const plan = planPackFailure(packFailInputFor(LEVELS[2], { failedRuns: 2, reason: 'no-goal', parts: [{ id: 'ramp1', kind: 'ramp', socketId: 'S1', variant: 'down-right' }, { id: 'ramp2', kind: 'ramp', socketId: null, variant: 'down-left' }] }));
    expect(plan.ghost).toBeNull();
    expect(plan.hint).toEqual({ lineId: 'vo-he-hint-look', glow: 'S1' });
  });

  it('[AC-08] a tap on Bip plays def.vo.ear (the level hint key) through the base scene', () => {
    for (const n of [2, 3, 4]) expect(LEVELS[n].vo.ear).toBe(`l${String(n)}-hint`);
    const PATH = 'src/games/mysteryEgg/workshop/WorkshopScene.ts';
    const source = existsSync(PATH) ? readFileSync(PATH, 'utf8') : '';
    expect(source).toMatch(/protected onRobotTap\(\): void \{[\s\S]*?this\.voice\.onEar\(this\.def\.vo\.ear\)/);
  });
});

// Tablet feedback (Maor, 2026-12-02): sfx-ws-yawn sounds like a horse neigh, so no failed run plays it (pack and L20 share the base
// scene). No substitute until the owner picks one; the sleeper's stir and fall back asleep and Bip's lines stay.
describe('workshop L2-L4 fail feedback: no yawn sound', () => {
  it('[AC-08] the pack fail plan plays no sfx, on every rung', () => {
    for (const failedRuns of [1, 2, 3]) {
      expect(planPackFailure(packFailInputFor(LEVELS[2], { failedRuns, reason: 'run:at-rest', parts: [] })).feedback.sfx).toBeNull();
    }
  });

  it('[AC-08] no fail path (base scene, pack scene, L20 scene, fail hooks) names sfx-ws-yawn', () => {
    const sources = ['WorkshopScene.ts', 'WorkshopPackScene.ts', 'WorkshopL20Scene.ts', 'levels/l20.hooks.ts', 'levels/pack.hooks.ts'];
    for (const f of sources) expect(readFileSync(`src/games/mysteryEgg/workshop/${f}`, 'utf8'), f).not.toMatch(/sfx-ws-yawn/);
  });
});
