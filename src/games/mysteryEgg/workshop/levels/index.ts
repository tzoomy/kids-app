// Workshop levels, data-driven (Maor's 30-level plan): every level is one JSON config in src/content/workshop-levels/lNN.json, read
// here and played by the one generic level scene (WorkshopLevelScene). Adding a level = adding a JSON file; no scene, no route line.
// Every config is parsed and validated at module load (engine/loadDef.ts): unknown part kind / factory params / hook / VO key / art id
// fail at import, in the app and in tests, and so does a bad `decor.scene` or two configs with one id. Pure data, no Phaser.
import { validateLevelDef } from '../engine/loadDef';
import { levelDef, type LevelDef } from '../engine/levelDef';
import { levelSceneConfig } from '../levelScene';
import { firstHintSocket } from './pack.hooks'; // also registers the pack-* hook ids the configs name, before validation
import './full6.hooks'; // registers full6-fail-plan (the generic `full-6` ladder)

/** The fail plan each hint ladder needs: the generic scene builds that hook's input (WorkshopLevelScene.failInput). */
const LADDER_HOOK: Record<LevelDef['hints']['ladder'], string> = { 'short-2': 'pack-fail-plan', 'full-6': 'full6-fail-plan' };

const FILES = import.meta.glob<{ default: unknown }>('../../../../content/workshop-levels/l*.json', { eager: true });

function load(path: string, raw: unknown): LevelDef {
  const def = validateLevelDef(levelDef.parse(raw));
  const fromName = Number(/l(\d+)\.json$/.exec(path)?.[1]);
  if (def.id !== fromName) throw new Error(`${path}: the file name says level ${String(fromName)}, the config says ${String(def.id)}`);
  // The schema keeps `hooks.failPlan` optional (engine test defs have none); a playable level needs one, else its first failed run throws.
  if (!def.hooks.failPlan) throw new Error(`${path}: hooks.failPlan is required for a level config`);
  const want = LADDER_HOOK[def.hints.ladder];
  if (def.hooks.failPlan !== want) throw new Error(`${path}: hints.ladder "${def.hints.ladder}" needs hooks.failPlan "${want}", not "${def.hooks.failPlan}"`);
  firstHintSocket(def, path); // a glowOrder that hints no solution socket fails at import, not on the first failed run
  levelSceneConfig(def); // a bad `decor.scene` fails at import, not when createGame builds the scene
  return def;
}

const DEFS: readonly LevelDef[] = Object.entries(FILES)
  .map(([path, mod]) => load(path, mod.default))
  .sort((a, b) => a.id - b.id);
for (let i = 1; i < DEFS.length; i++) {
  if (DEFS[i].id === DEFS[i - 1].id) throw new Error(`workshop-levels: two configs for level ${String(DEFS[i].id)} (e.g. l2.json and l02.json)`);
}

export const LEVELS: Record<number, LevelDef> = Object.fromEntries(DEFS.map((def) => [def.id, def]));

/** The level numbers that have a config, ascending (the Workshop progression). */
export const LEVEL_NUMBERS: readonly number[] = DEFS.map((def) => def.id);

/** The scene key of a level's generic scene instance. */
export function levelSceneKey(level: number): string {
  return `WorkshopL${String(level)}Scene`;
}
