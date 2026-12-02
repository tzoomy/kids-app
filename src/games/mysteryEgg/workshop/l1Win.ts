// The pure part of the L1 win (docs/specs/workshop-engine.md AC-28), used by `MysteryEggBuildScene.onLevelWon`. No Phaser.
// Mission 1.1 is recorded for the profile, then `advanceAfterWin` moves the Workshop resume level to the next available level (a win of
// any other level changes nothing; docs/specs/home-workshop.md AC-15), saved only when it changed. The base `WorkshopScene.onWin`
// (its own win-and-save helper) is NOT part of this path: calling it as well would be a second, redundant save.
import type { StorageDriver } from '../../../core/storage/store';
import { recordMissionAndSave, saveProgress, type MysteryEggProgress } from '../progress';
import { advanceAfterWin, availableWorkshopLevels } from '../workshopLevels';

/** Mission 1.1 is Workshop level L1. */
export const L1_MISSION_ID = '1.1';

export interface L1WinResult {
  /** The progress after the win, built on the in-memory result (a blocked storage still shows the earned heart). */
  progress: MysteryEggProgress;
  /** Whether mission 1.1 was newly completed by this win. */
  newlyCompleted: boolean;
}

export function applyL1Win(
  storage: Pick<StorageDriver, 'getItem' | 'setItem'>,
  profileId: string,
  levelId: number,
  available: readonly number[] = availableWorkshopLevels(),
): L1WinResult {
  const saved = recordMissionAndSave(storage, profileId, L1_MISSION_ID);
  const progress = advanceAfterWin(saved.progress, levelId, available);
  if (progress !== saved.progress) saveProgress(storage, profileId, progress);
  return { progress, newlyCompleted: saved.newlyCompleted };
}
