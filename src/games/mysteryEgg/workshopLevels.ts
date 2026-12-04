// Workshop level progression per profile (docs/specs/home-workshop.md AC-13..AC-16). Pure TS, no Phaser.
// The Workshop world opens the level the child resumes at: the next AVAILABLE level after the last won one. Availability comes
// from the level configs (src/content/workshop-levels/lNN.json, one generic scene per config), so a new level is only a JSON file.
// A win of the LAST level moves the resume point past it: the hub then opens the "you finished" end screen instead of replaying the
// last level, and a level config added later is where that child resumes.
import { WORKSHOP_LEVEL_SCENES } from '../../game/previewRoute';
import type { StorageDriver } from '../../core/storage/store';
import { loadProgress, saveProgress, type MysteryEggProgress } from './progress';

/** The scene the hub opens once every available level is won. */
export const FINISHED_SCENE = 'WorkshopFinishedScene';

/** level number -> scene key of every progression level (one per level config). */
export function workshopLevelScenes(levelScenes: Readonly<Record<number, string>> = WORKSHOP_LEVEL_SCENES): Record<number, string> {
  return { ...levelScenes };
}

/** Available level numbers, ascending. */
export function availableWorkshopLevels(scenes: Readonly<Record<number, string>> = workshopLevelScenes()): number[] {
  return Object.keys(scenes)
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= 1)
    .sort((a, b) => a - b);
}

/** The smallest available level above `level`; past the last level, the number after it (the "finished" mark; never wraps to the first). */
export function nextAvailableLevel(level: number, available: readonly number[]): number {
  const next = available.find((l) => l > level);
  if (next !== undefined) return next;
  const last = available[available.length - 1];
  return last === undefined ? level + 1 : Math.max(level, last) + 1;
}

/** Every available level is won: the stored resume point is past the last available level. */
export function workshopFinished(progress: MysteryEggProgress, available: readonly number[] = availableWorkshopLevels()): boolean {
  const last = available[available.length - 1];
  return last !== undefined && progress.workshopLevel !== undefined && progress.workshopLevel > last;
}

/**
 * The level the Workshop world plays: the stored one when available, else the largest available below it, else the first. Past the
 * last level (finished) this is the last level; the hub shows the end screen instead (`workshopHubScene`).
 */
export function resumeLevel(progress: MysteryEggProgress, available: readonly number[] = availableWorkshopLevels()): number {
  const first = available[0] ?? 1;
  const stored = progress.workshopLevel;
  if (stored === undefined) return first;
  if (available.includes(stored)) return stored;
  return [...available].reverse().find((l) => l <= stored) ?? first;
}

/**
 * A win of the resume level moves the resume point on (past the last level: finished); a win of any other level, or a replay once
 * finished, changes nothing.
 */
export function advanceAfterWin(progress: MysteryEggProgress, wonLevel: number, available: readonly number[] = availableWorkshopLevels()): MysteryEggProgress {
  if (workshopFinished(progress, available) || wonLevel !== resumeLevel(progress, available)) return progress;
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

/** The scene key of a level; an unknown level opens the first level. */
export function workshopSceneFor(level: number, scenes: Readonly<Record<number, string>> = workshopLevelScenes()): string {
  const first = availableWorkshopLevels(scenes)[0];
  return scenes[level] ?? (first === undefined ? FINISHED_SCENE : scenes[first]);
}

/** The scene the hub's Workshop entry opens: the end screen once every level is won, else the resume level's scene. */
export function workshopHubScene(progress: MysteryEggProgress, scenes: Readonly<Record<number, string>> = workshopLevelScenes()): string {
  const available = availableWorkshopLevels(scenes);
  return workshopFinished(progress, available) ? FINISHED_SCENE : workshopSceneFor(resumeLevel(progress, available), scenes);
}
