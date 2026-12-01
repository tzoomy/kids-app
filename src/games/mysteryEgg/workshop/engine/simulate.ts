// Workshop engine: one complete headless Play of a LevelDef (the generic form of the former simulateL20, l20World.ts @ fc03542). Pure
// TS, Matter injected.
import type { LevelDef, Placement } from './levelDef';
import type { WorkshopMatter } from './matter';
import type { WorldEvent, WorldRun } from './partTypes';
import { WorkshopWorld, type WorldOptions } from './world';

export interface SimulateOutcome {
  run: WorldRun;
  events: WorldEvent[];
}

/**
 * Validates the placement against the def's sockets (throws `unknown socket <id>` before anything is built), then runs a fresh world:
 * release, step until the run ends. The result and reason come from the def's rules (WorkshopWorld end of run).
 */
export function simulate(M: WorkshopMatter, def: LevelDef, placement: Placement, opts: WorldOptions = {}): SimulateOutcome {
  const known = new Set(def.placement.sockets.map((s) => s.id));
  for (const id of Object.keys(placement)) if (!known.has(id)) throw new Error(`unknown socket ${id}`);
  const world = new WorkshopWorld(M, def, placement, { ...opts, strictRules: true });
  try {
    world.release();
    while (world.step()) {
      // stepping
    }
    // Stable copies: destroy() below must not touch what the caller keeps.
    return { run: { ...world.run }, events: world.events.map((e) => ({ ...e })) };
  } finally {
    world.destroy();
  }
}
