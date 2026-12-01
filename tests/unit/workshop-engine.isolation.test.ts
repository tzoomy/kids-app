// Workshop engine P1 [AC-09]: a trajectory preview world built and stepped during a live run must not change the live run.
// The only shared state between two Matter engines is the module-level Resolver constants (physicsConfig.ts pins them around each
// Engine.update and restores the caller's values); everything else is per engine.
import { describe, expect, it } from 'vitest';
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import { clearTrajectoryCache, trajectoryFor } from '../../src/games/mysteryEgg/workshop/engine/trajectory';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import { WorkshopWorld } from '../../src/games/mysteryEgg/workshop/engine/world';
import { l20Def, placementFrom } from '../../src/games/mysteryEgg/workshop/levels/l20';

const M = MatterModule as unknown as WorkshopMatter;
const LIVE = placementFrom({ ramp: 'down-right', slots: [460, 620], scissors: 'A' });
const OTHER = placementFrom({ ramp: 'down-left', slots: [500, 580], scissors: 'B' });
const OPTS = { seed: 1, jitter: 2 };

function finish(world: WorkshopWorld): void {
  while (world.step()) {
    // stepping
  }
}

describe('workshop engine resolver isolation', () => {
  // Honest scope: the world pins the resolver constants around every Engine.update and restores them, so a preview world cannot leak
  // them into the live one even without the check below. This test guards EVENT isolation (two worlds share no mutable state: the
  // live run equals the uninterrupted one); the next test guards the global resolver restore.
  it('[AC-09] stepping a trajectory world mid-run leaves the live run unchanged', () => {
    // Reference: an uninterrupted run.
    const ref = new WorkshopWorld(M, l20Def, LIVE, OPTS);
    ref.release();
    finish(ref);

    clearTrajectoryCache();
    const live = new WorkshopWorld(M, l20Def, LIVE, OPTS);
    live.release();
    for (let i = 0; i < 100; i++) live.step();
    const pins = { ...M.Resolver };
    const other = trajectoryFor(M, l20Def, OTHER);
    const same = trajectoryFor(M, l20Def, LIVE);
    // Non-vacuous: the preview worlds really ran (a full path each), and the placements differ.
    expect(other.length).toBeGreaterThan(5);
    expect(same.length).toBeGreaterThan(5);
    expect(other).not.toEqual(same);
    // The global resolver constants are what they were before the preview.
    expect({ ...M.Resolver }).toEqual(pins);
    finish(live);

    expect(live.events).toEqual(ref.events);
    expect(live.run).toEqual(ref.run);
    expect(live.run.result).toBe('win');
  });

  it('[AC-09] the resolver globals are restored after trajectoryFor, even from non-default values', () => {
    clearTrajectoryCache();
    const R = M.Resolver as Record<string, number>;
    const keys = ['_restingThresh', '_restingThreshTangent', '_positionDampen', '_positionWarming', '_frictionNormalMultiplier'];
    const saved = Object.fromEntries(keys.map((k) => [k, R[k]]));
    // Odd values the pin would overwrite: they must come back after the call.
    keys.forEach((k, i) => { R[k] = 0.5 + i; });
    const odd = { ...R };
    try {
      expect(trajectoryFor(M, l20Def, OTHER).length).toBeGreaterThan(5);
      expect({ ...R }).toEqual(odd);
    } finally {
      Object.assign(R, saved);
    }
  });
});
