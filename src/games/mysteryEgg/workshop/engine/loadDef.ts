// Workshop engine load-time def validation (P1.1, Grok review #3). Runs `parseLevelDef` against the REAL registries (hooks, VO keys,
// art manifest) and checks that every part names a registered factory whose zod accepts its params. `levels/index.ts` builds LEVELS
// through it, so a bad def fails at import, in the app and in tests. Pure TS, no Phaser. May import parts; levelDef.ts must not.
import { allAssetsManifest } from '../../assets';
import { hookIds } from './hooks/registry';
import { parseLevelDef, type LevelDef, type LevelDefDeps } from './levelDef';
import { partFactory } from '../parts';
import { VO_REGISTRY, voKeys } from '../voice/voRegistry';

/** Textures the scene makes in code (not manifest ids); a def may name them. */
const PURE_CODE_ART = ['egg-confetti-px'];

/** The real registries: the hook ids registered so far (a level's hooks module must be imported first), the VO keys, the art manifest. */
export function defaultLevelDefDeps(): LevelDefDeps {
  return {
    hooks: hookIds(),
    voKeys: voKeys(VO_REGISTRY),
    artIds: new Set([...Object.keys(allAssetsManifest()), ...PURE_CODE_ART]),
  };
}

/**
 * Validates a def and returns it unchanged (same object). Throws an Error naming `LevelDef <id>` (and the part id) for: any
 * `parseLevelDef` failure, a `build` / `start` part whose kind has no registered factory, or params the factory's zod rejects.
 */
export function validateLevelDef(def: LevelDef, deps: LevelDefDeps = defaultLevelDefDeps()): LevelDef {
  parseLevelDef(def, deps);
  const tag = `LevelDef ${String(def.id)}`;
  const parts = [...def.build.flatMap((entry) => ('part' in entry ? [entry.part] : [])), def.start.part];
  for (const part of parts) {
    const factory = partFactory(part.kind);
    if (factory === undefined) throw new Error(`${tag}: part "${part.id}" has kind "${part.kind}" with no factory`);
    const parsed = factory.params.safeParse(part.params);
    if (!parsed.success) throw new Error(`${tag}: part "${part.id}" (${part.kind}) has invalid params: ${parsed.error.message}`);
  }
  return def;
}
