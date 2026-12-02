// Workshop level progression per profile (docs/specs/home-workshop.md AC-13..AC-16). Pure TS, no Phaser.
// The Workshop world opens the level the child resumes at: the next AVAILABLE level after the last won one. Availability
// comes from the level->scene map (Workshop L1 plus WORKSHOP_PACK_SCENES), so a level pack only adds a line there. L20 keeps its
// `?level=20` preview route but is not a progression level until levels 5-19 exist (docs/specs/workshop-l2-l4.md).
import { WORKSHOP_PACK_SCENES } from '../../game/previewRoute';
import type { StorageDriver } from '../../core/storage/store';
import { loadProgress, saveProgress, type MysteryEggProgress } from './progress';

export const L1_SCENE = 'MysteryEggBuildScene';

/** level number -> scene key: Workshop level 1 plus every progression level scene. */
export function workshopLevelScenes(levelScenes: Readonly<Record<number, string>> = WORKSHOP_PACK_SCENES): Record<number, string> {
  return { 1: L1_SCENE, ...levelScenes };
}

/** Available level numbers, ascending. */
export function availableWorkshopLevels(scenes: Readonly<Record<number, string>> = workshopLevelScenes()): number[] {
  return Object.keys(scenes)
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= 1)
    .sort((a, b) => a - b);
}

/** The smallest available level above `level`; on the last level, stay (never wrap to the first). */
export function nextAvailableLevel(level: number, available: readonly number[]): number {
  const next = available.find((l) => l > level);
  if (next !== undefined) return next;
  const stay = [...available].reverse().find((l) => l <= level);
  return stay ?? available[0] ?? 1;
}

/** The level the Workshop world opens: the stored one when available, else the largest available below it, else the first. */
export function resumeLevel(progress: MysteryEggProgress, available: readonly number[] = availableWorkshopLevels()): number {
  const first = available[0] ?? 1;
  const stored = progress.workshopLevel;
  if (stored === undefined) return first;
  if (available.includes(stored)) return stored;
  return [...available].reverse().find((l) => l <= stored) ?? first;
}

/** A win of the resume level moves the resume point on; a win of any other level (a `?level=N` preview) changes nothing. */
export function advanceAfterWin(progress: MysteryEggProgress, wonLevel: number, available: readonly number[] = availableWorkshopLevels()): MysteryEggProgress {
  if (wonLevel !== resumeLevel(progress, available)) return progress;
  return { ...progress, workshopLevel: nextAvailableLevel(wonLevel, available) };
}

/** Loads, advances, saves (only when it changed), returns the result. */
export function recordWorkshopWinAndSave(
  storage: Pick<StorageDriver, 'getItem' | 'setItem'>,
  profileId: string,
  wonLevel: number,
  available: readonly number[] = availableWorkshopLevels(),
): MysteryEggProgress {
  const before = loadProgress(storage, profileId);
  const after = advanceAfterWin(before, wonLevel, available);
  if (after.workshopLevel !== before.workshopLevel) saveProgress(storage, profileId, after);
  return after;
}

/** The scene key of a level; an unknown level opens Workshop level 1. */
export function workshopSceneFor(level: number, scenes: Readonly<Record<number, string>> = workshopLevelScenes()): string {
  return scenes[level] ?? L1_SCENE;
}
