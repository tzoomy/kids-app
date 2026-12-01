// Workshop level defs by level number. Pure data, no Phaser. P1 ships L20 only; later packs add their defs here.
import type { LevelDef } from '../engine/levelDef';
import { l20Def } from './l20';

export const LEVELS: Record<number, LevelDef> = { 20: l20Def };
