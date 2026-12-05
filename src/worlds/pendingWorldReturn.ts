/**
 * One-shot "reopen this overlay" marker for the games room (docs/specs/station-trail.md "Leaving",
 * docs/specs/home-workshop.md AC-07). When `MapScene` launches a game from a house's station trail or from the
 * leisure picker it records where the game came from; the next `MapScene.create` (the game's back) takes it and
 * reopens that trail or picker. Module scope, so it survives the scene restart; read-and-clear, so it fires once.
 */

/** The pending target for the Leisure Corner picker (world ids name a house's station trail). */
export const LEISURE_PENDING_RETURN = 'leisure';

/** A world id (station trail) or `'leisure'` (the leisure picker). */
export type PendingWorldReturn = string;

/** Where a game launch from the games room came from. */
export type LaunchSource = 'trail' | 'leisure' | 'direct' | 'wardrobe' | 'egg';

let pending: PendingWorldReturn | null = null;

/**
 * Pure rule: what a launch leaves pending. A pick on a house trail returns to that world's trail, a pick on the
 * leisure picker returns to the leisure picker; a direct single-game world, the Wardrobe and the egg button leave
 * the bare games room (null).
 */
export function pendingReturnForLaunch(source: LaunchSource, worldId?: string): PendingWorldReturn | null {
  switch (source) {
    case 'trail':
      return worldId ?? null;
    case 'leisure':
      return LEISURE_PENDING_RETURN;
    case 'direct':
    case 'wardrobe':
    case 'egg':
      return null;
  }
}

/** Records the overlay to reopen on the next games room visit (null clears it). */
export function setPendingWorldReturn(target: PendingWorldReturn | null): void {
  pending = target;
}

/** Returns the pending overlay and clears it (one-shot: a second take is null). */
export function takePendingWorldReturn(): PendingWorldReturn | null {
  const target = pending;
  pending = null;
  return target;
}
