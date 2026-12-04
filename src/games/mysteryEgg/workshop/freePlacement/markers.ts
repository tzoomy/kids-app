// Free placement: which levels show their slot / socket markers, and the failed-attempt counter.
// Pure TS, no Phaser. Spec: docs/specs/workshop-free-placement.md (AC-06, AC-07).

export type MarkerBand = 'early' | 'advanced';

/** The authoring rule for a new level's `markerBand` (owner, 2026-12-04): L1-L12 early, L13-L30 advanced. The level config's
 * `markerBand` is the source of truth at runtime; these numbers only feed the `markerBandForLevel` default. */
export const ADVANCED_FIRST = 13;
export const LAST_LEVEL = 30;
/** The advanced band reveals its markers from this many failed attempts. */
export const REVEAL_AFTER_FAILED = 2;
/** A Reset or Stop within this long after Play is not an attempt. */
export const CANCEL_WINDOW_MS = 2000;
/** An attempt that repeats the previous failed one: every part within this many board px, same states. */
export const REPEAT_TOLERANCE = 8;

/** Authoring aid / default only: the band the L1-L12 / L13-L30 rule gives a level number. A level config's own `markerBand`
 * wins (a config that disagrees is not rejected); use this only where no config exists. Throws outside 1-30. */
export function markerBandForLevel(levelNo: number): MarkerBand {
  if (!Number.isInteger(levelNo) || levelNo < 1 || levelNo > LAST_LEVEL) throw new RangeError(`Workshop level ${String(levelNo)} is not between 1 and ${LAST_LEVEL}`);
  return levelNo >= ADVANCED_FIRST ? 'advanced' : 'early';
}

/** `band` is the level config's `markerBand`: early always shows the markers, advanced from the 2nd failed attempt. */
export function markersVisible(args: { band: MarkerBand; failed: number; alwaysShow: boolean }): boolean {
  if (args.alwaysShow) return true;
  return args.band === 'early' || args.failed >= REVEAL_AFTER_FAILED;
}

/** One kid part as it stood when Play was pressed. */
export interface Placement {
  id: string;
  x: number;
  y: number;
  /** Facing / angle / flip state, compared exactly. */
  state: string;
}

export interface PlayRecord {
  /** The goal was reached. */
  goal: boolean;
  partsOnBoard: number;
  layout: readonly Placement[];
  /** Set when the kid pressed Reset or Stop; less than 2 s after Play it is not an attempt. */
  cancelledWithinMs?: number;
}

export interface AttemptCounter {
  readonly failed: number;
  /** Records one finished Play; returns true when it counted as a failed attempt. */
  recordPlay(play: PlayRecord): boolean;
  /** The kid left the level. */
  leaveLevel(): void;
}

function sameLayout(a: readonly Placement[], b: readonly Placement[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((p) => {
    const q = b.find((x) => x.id === p.id);
    return q !== undefined && q.state === p.state && Math.hypot(p.x - q.x, p.y - q.y) <= REPEAT_TOLERANCE;
  });
}

export function createAttemptCounter(): AttemptCounter {
  let failed = 0;
  let lastFailed: readonly Placement[] | null = null;
  const reset = (): void => {
    failed = 0;
    lastFailed = null;
  };
  return {
    get failed() {
      return failed;
    },
    recordPlay(play) {
      if (play.goal) {
        reset();
        return false;
      }
      if (play.partsOnBoard < 1) return false;
      if (play.cancelledWithinMs !== undefined && play.cancelledWithinMs < CANCEL_WINDOW_MS) return false;
      if (lastFailed && sameLayout(play.layout, lastFailed)) return false;
      failed++;
      lastFailed = play.layout.map((p) => ({ ...p }));
      return true;
    },
    leaveLevel: reset,
  };
}
