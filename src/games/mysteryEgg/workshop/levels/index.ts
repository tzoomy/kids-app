// Workshop level defs by level number. Pure data, no Phaser. L1 and L20 are registered; later packs add their defs here.
// Every entry is validated at module load (engine/loadDef.ts): unknown part kind / factory params / hook / VO key / art id fail at import.
import { validateLevelDef } from '../engine/loadDef';
import type { LevelDef } from '../engine/levelDef';
import './l1.hooks'; // registers the l1-* hook ids the L1 def names, before validation
import './l20.hooks'; // registers the l20-* hook ids the L20 def names, before validation
import { l1Def } from './l1';
import { l20Def } from './l20';

const DEFS: readonly LevelDef[] = [l1Def, l20Def];

export const LEVELS: Record<number, LevelDef> = Object.fromEntries(DEFS.map((def) => [def.id, validateLevelDef(def)]));
