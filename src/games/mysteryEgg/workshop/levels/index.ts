// Workshop level defs by level number. Pure data, no Phaser. L1, the L2-L4 pack and L20 are registered; later packs add their defs here.
// Every entry is validated at module load (engine/loadDef.ts): unknown part kind / factory params / hook / VO key / art id fail at import.
import { validateLevelDef } from '../engine/loadDef';
import type { LevelDef } from '../engine/levelDef';
import './l1.hooks'; // registers the l1-* hook ids the L1 def names, before validation
import './l20.hooks'; // registers the l20-* hook ids the L20 def names, before validation
import './pack.hooks'; // registers the pack-* hook ids the L2-L4 defs name, before validation
import { l1Def } from './l1';
import { l20Def } from './l20';
import { l2Def } from './l2';
import { l3Def } from './l3';
import { l4Def } from './l4';

const DEFS: readonly LevelDef[] = [l1Def, l2Def, l3Def, l4Def, l20Def];

export const LEVELS: Record<number, LevelDef> = Object.fromEntries(DEFS.map((def) => [def.id, validateLevelDef(def)]));
