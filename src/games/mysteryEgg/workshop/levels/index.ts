// Workshop level defs by level number. Pure data, no Phaser. P1 ships L20 only; later packs add their defs here.
// Every entry is validated at module load (engine/loadDef.ts): unknown part kind / factory params / hook / VO key / art id fail at import.
import { validateLevelDef } from '../engine/loadDef';
import type { LevelDef } from '../engine/levelDef';
import './l20.hooks'; // registers the l20-* hook ids the L20 def names, before validation
import { l20Def } from './l20';

const DEFS: readonly LevelDef[] = [l20Def];

export const LEVELS: Record<number, LevelDef> = Object.fromEntries(DEFS.map((def) => [def.id, validateLevelDef(def)]));
