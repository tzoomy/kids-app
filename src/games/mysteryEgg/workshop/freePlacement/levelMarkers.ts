// Free placement: the headless controller a Workshop level uses for its markers: band by level number + attempt counter +
// the parent switch + the reveal latch. No Phaser. Spec: docs/specs/workshop-free-placement.md (AC-13).
import { createAttemptCounter, markerBand, markersVisible, type PlayRecord } from './markers';

export interface LevelMarkers {
  readonly levelNo: number;
  readonly failed: number;
  /** Are the slot / socket markers drawn right now? Once revealed they stay for the rest of the visit. */
  visible(): boolean;
  recordPlay(play: PlayRecord): boolean;
  /** The kid left the level: the counter and the latch are cleared. */
  leaveLevel(): void;
}

/** `alwaysShow` is the parent switch, read once per visit. Throws for a level number outside 1-23. */
export function createLevelMarkers(args: { levelNo: number; alwaysShow: boolean }): LevelMarkers {
  markerBand(args.levelNo);
  const counter = createAttemptCounter();
  let revealed = false;
  const visible = (): boolean => {
    if (markersVisible({ levelNo: args.levelNo, failed: counter.failed, alwaysShow: args.alwaysShow })) revealed = true;
    return revealed;
  };
  return {
    levelNo: args.levelNo,
    get failed() {
      return counter.failed;
    },
    visible,
    recordPlay(play) {
      const counted = counter.recordPlay(play);
      visible();
      return counted;
    },
    leaveLevel() {
      counter.leaveLevel();
      revealed = false;
    },
  };
}
