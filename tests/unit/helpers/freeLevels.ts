// L01-L03 as they shipped in free placement mode (main before PR #237, which moved them to sockets / early). The free-mode engine
// tests (free sweep, magnet, Bip pose, free-socket mapping, the sleeper keep-out) keep these frozen copies as fixtures, validated
// against the real registries exactly like the live levels. The live L1-L3 are sockets levels; L14-L30 are the shipped free levels.
import { levelDef, type LevelDef } from '../../../src/games/mysteryEgg/workshop/engine/levelDef';
import { validateLevelDef } from '../../../src/games/mysteryEgg/workshop/engine/loadDef';
import '../../../src/games/mysteryEgg/workshop/levels';
import l01 from '../fixtures/workshop-free-l01.json';
import l02 from '../fixtures/workshop-free-l02.json';
import l03 from '../fixtures/workshop-free-l03.json';

export const FREE_L1_L3: Readonly<Record<1 | 2 | 3, LevelDef>> = {
  1: validateLevelDef(levelDef.parse(l01)),
  2: validateLevelDef(levelDef.parse(l02)),
  3: validateLevelDef(levelDef.parse(l03)),
};
