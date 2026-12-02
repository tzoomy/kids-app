// Workshop engine P1.1: the trajectory cache is bounded (LRU, MAX_TRAJECTORY_CACHE) and the preview world is torn down (Grok #4, #8).
import MatterModule from 'phaser/src/physics/matter-js/CustomMain.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Placement } from '../../src/games/mysteryEgg/workshop/engine/levelDef';
import type { WorkshopMatter } from '../../src/games/mysteryEgg/workshop/engine/matter';
import { MAX_TRAJECTORY_CACHE, clearTrajectoryCache, trajectoryCacheSize, trajectoryFor } from '../../src/games/mysteryEgg/workshop/engine/trajectory';
import { WorkshopWorld } from '../../src/games/mysteryEgg/workshop/engine/world';
import { l20Def } from '../../src/games/mysteryEgg/workshop/levels/l20';

const M = MatterModule as unknown as WorkshopMatter;

/** A distinct cache key per index: a socket the L20 def does not know (the world ignores it, so every run is the same cheap L20 run). */
const placementOf = (i: number): Placement => ({ [`spare-${String(i)}`]: { part: 'zone' } });

describe('workshop engine trajectory cache', () => {
  beforeEach(() => { clearTrajectoryCache(); });
  afterEach(() => { clearTrajectoryCache(); vi.restoreAllMocks(); });

  it('[AC-13] the cache holds at most MAX_TRAJECTORY_CACHE (64) entries however many placements are asked', () => {
    expect(MAX_TRAJECTORY_CACHE).toBe(64);
    for (let i = 0; i < 70; i++) {
      trajectoryFor(M, l20Def, placementOf(i));
      expect(trajectoryCacheSize()).toBeLessThanOrEqual(MAX_TRAJECTORY_CACHE);
    }
    expect(trajectoryCacheSize()).toBe(MAX_TRAJECTORY_CACHE);
  });

  it('[AC-13] eviction is least-recently-used: a hit keeps its key, the oldest untouched key goes', () => {
    const first = trajectoryFor(M, l20Def, placementOf(0));
    const second = trajectoryFor(M, l20Def, placementOf(1));
    for (let i = 2; i < MAX_TRAJECTORY_CACHE; i++) trajectoryFor(M, l20Def, placementOf(i));
    expect(trajectoryCacheSize()).toBe(MAX_TRAJECTORY_CACHE);
    expect(trajectoryFor(M, l20Def, placementOf(0))).toBe(first); // a hit: key 0 is now the newest
    trajectoryFor(M, l20Def, placementOf(MAX_TRAJECTORY_CACHE)); // one more: key 1 (the oldest) is evicted
    expect(trajectoryCacheSize()).toBe(MAX_TRAJECTORY_CACHE);
    expect(trajectoryFor(M, l20Def, placementOf(0))).toBe(first); // key 0 survived
    expect(trajectoryFor(M, l20Def, placementOf(1))).not.toBe(second); // key 1 was recomputed
  });

  it('[AC-13] clearTrajectoryCache() empties the cache', () => {
    trajectoryFor(M, l20Def, placementOf(0));
    expect(trajectoryCacheSize()).toBe(1);
    clearTrajectoryCache();
    expect(trajectoryCacheSize()).toBe(0);
  });

  it('[AC-13] trajectoryFor destroys the preview world it builds (once per miss, never on a hit)', () => {
    const destroy = vi.spyOn(WorkshopWorld.prototype, 'destroy');
    trajectoryFor(M, l20Def, placementOf(0));
    expect(destroy).toHaveBeenCalledTimes(1);
    trajectoryFor(M, l20Def, placementOf(0));
    expect(destroy).toHaveBeenCalledTimes(1);
  });
});
