// The pure part of a Workshop level win (docs/specs/workshop-engine.md AC-28), used by the base `WorkshopScene.onLevelWon`. No Phaser.
// ONE load and at most ONE save per win: the optional mission (L1: '1.1') is recorded and `advanceAfterWin` moves the Workshop resume
// level (only when the won level IS the resume level; docs/specs/home-workshop.md AC-15) in memory, then the result is saved once, and
// only when the mission was newly recorded or the resume level changed. The child's panel reads the in-memory result, so a blocked
// storage still shows the earned heart.
import type { StorageDriver } from '../../../core/storage/store';
import { completeMission, loadProgress, saveProgress, type MysteryEggProgress } from '../progress';
import { recordWorkshopWin } from '../entryTrace';
import { advanceAfterWin, availableWorkshopLevels, resumeLevel } from '../workshopLevels';

export interface LevelWinResult {
  /** The progress after the win (in memory; also what was saved, when anything changed). */
  progress: MysteryEggProgress;
  /** Whether the mission was newly completed by this win (always false without a mission). */
  newlyCompleted: boolean;
}

export function applyLevelWin(
  storage: Pick<StorageDriver, 'getItem' | 'setItem'>,
  profileId: string,
  levelId: number,
  missionId: string | null = null,
  available: readonly number[] = availableWorkshopLevels(),
  /** False for a preview launch (`?level=N`, `#/workshop/N`): such a win never moves the resume level, even when the level equals it. */
  advance = true,
): LevelWinResult {
  const before = loadProgress(storage, profileId);
  const mission = missionId === null ? null : completeMission(before, missionId);
  const newlyCompleted = mission?.newlyCompleted ?? false;
  const afterMission = mission ? mission.progress : before;
  const progress = advance ? advanceAfterWin(afterMission, levelId, available) : afterMission;
  recordWorkshopWin({ level: levelId, resumeBefore: resumeLevel(before, available), resumeAfter: resumeLevel(progress, available) });
  if (newlyCompleted || progress.workshopLevel !== before.workshopLevel) saveProgress(storage, profileId, progress);
  return { progress, newlyCompleted };
}
