// Free placement: which levels show their slot / socket markers, and the failed-attempt counter.
// Pure TS, no Phaser. Spec: docs/specs/workshop-free-placement.md (AC-06, AC-07).

export type MarkerBand = 'early' | 'advanced';

/** First level of the advanced band (decided by the owner 2026-11-29: L13-L20; the bonus levels L21-L23 follow the early rule). */
export const ADVANCED_FIRST = 13;
export const ADVANCED_LAST = 20;
export const LAST_LEVEL = 23;
/** The advanced band reveals its markers from this many failed attempts. */
export const REVEAL_AFTER_FAILED = 2;
/** A Reset or Stop within this long after Play is not an attempt. */
export const CANCEL_WINDOW_MS = 2000;
/** An attempt that repeats the previous failed one: every part within this many board px, same states. */
export const REPEAT_TOLERANCE = 8;

export function markerBand(levelNo: number): MarkerBand {
  if (!Number.isInteger(levelNo) || levelNo < 1 || levelNo > LAST_LEVEL) throw new RangeError(`Workshop level ${String(levelNo)} is not between 1 and ${LAST_LEVEL}`);
  return levelNo >= ADVANCED_FIRST && levelNo <= ADVANCED_LAST ? 'advanced' : 'early';
}

export function markersVisible(args: { levelNo: number; failed: number; alwaysShow: boolean }): boolean {
  if (args.alwaysShow) return true;
  return markerBand(args.levelNo) === 'early' || args.failed >= REVEAL_AFTER_FAILED;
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
