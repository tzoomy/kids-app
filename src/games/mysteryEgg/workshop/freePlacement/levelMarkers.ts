// Free placement: the headless controller a Workshop level uses for its markers: band from the level config + attempt counter +
// the parent switch + the reveal latch. No Phaser. Spec: docs/specs/workshop-free-placement.md (AC-13).
import { createAttemptCounter, markersVisible, type MarkerBand, type PlayRecord } from './markers';

export interface LevelMarkers {
  /** The level config's `markerBand`. */
  readonly band: MarkerBand;
  readonly failed: number;
  /** Are the slot / socket markers drawn right now? Once revealed they stay for the rest of the visit. */
  visible(): boolean;
  recordPlay(play: PlayRecord): boolean;
  /** The kid left the level: the counter and the latch are cleared. */
  leaveLevel(): void;
}

/** `band` is the level config's `def.markerBand`; `alwaysShow` is the parent switch, read once per visit. */
export function createLevelMarkers(args: { band: MarkerBand; alwaysShow: boolean }): LevelMarkers {
  const counter = createAttemptCounter();
  let revealed = false;
  const visible = (): boolean => {
    if (markersVisible({ band: args.band, failed: counter.failed, alwaysShow: args.alwaysShow })) revealed = true;
    return revealed;
  };
  return {
    band: args.band,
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
