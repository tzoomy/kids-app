// Workshop levels, data-driven (Maor's 30-level plan): every level is one JSON config in src/content/workshop-levels/lNN.json, read
// here and played by the one generic level scene (WorkshopLevelScene). Adding a level = adding a JSON file; no scene, no route line.
// Every config is parsed and validated at module load (engine/loadDef.ts): unknown part kind / factory params / hook / VO key / art id
// fail at import, in the app and in tests. Pure data, no Phaser.
import { validateLevelDef } from '../engine/loadDef';
import { levelDef, type LevelDef } from '../engine/levelDef';
import './pack.hooks'; // registers the pack-* hook ids the configs name, before validation

const FILES = import.meta.glob<{ default: unknown }>('../../../../content/workshop-levels/l*.json', { eager: true });

function load(path: string, raw: unknown): LevelDef {
  const def = validateLevelDef(levelDef.parse(raw));
  const fromName = Number(/l(\d+)\.json$/.exec(path)?.[1]);
  if (def.id !== fromName) throw new Error(`${path}: the file name says level ${String(fromName)}, the config says ${String(def.id)}`);
  return def;
}

const DEFS: readonly LevelDef[] = Object.entries(FILES)
  .map(([path, mod]) => load(path, mod.default))
  .sort((a, b) => a.id - b.id);

export const LEVELS: Record<number, LevelDef> = Object.fromEntries(DEFS.map((def) => [def.id, def]));

/** The level numbers that have a config, ascending (the Workshop progression). */
export const LEVEL_NUMBERS: readonly number[] = DEFS.map((def) => def.id);

/** The scene key of a level's generic scene instance. */
export function levelSceneKey(level: number): string {
  return `WorkshopL${String(level)}Scene`;
}
