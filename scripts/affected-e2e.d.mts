export interface GameRule {
  id: string;
  /** Repo-relative path patterns (matched against forward-slash paths). */
  match: RegExp[];
  specs: string[];
}
export interface WorldPath {
  id: string;
  /** src/games/<game>/** */
  game?: string;
  /** src/worlds/<world>* */
  world?: string;
  /** src/content/games/<content>.json */
  content?: string;
  /** tests/e2e/<specPrefix>*.spec.ts */
  specPrefix: string | string[];
  extraSpecs?: string[];
  extraMatch?: RegExp[];
}
export declare const SMOKE_SPECS: string[];
export declare const PICKER_SPECS: string[];
export declare const PICKER_HINTS: RegExp;
export declare const GAMES_ROOM_REPLAY_SPEC: string;
export declare const GAMES_ROOM_REPLAY_GAMES: Set<string>;
export declare const WORLD_PATHS: WorldPath[];
export declare const CORE_PATHS: RegExp[];
export declare const GAME_RULES: GameRule[];
export declare function parseChangedFiles(text: string): string[];
export declare function listSpecs(root: string): string[];
export declare function selectAffectedE2eOrFullOnDiffFailure(opts: {
  base?: string;
  head?: string;
  /** Returns `git diff --name-only <range>` output; may throw. */
  diff: (range: string) => string;
  existingSpecs?: string[];
}): { changed: string[]; specs: string[]; warning: string | null };
/** @deprecated Use selectAffectedE2eOrFullOnDiffFailure. */
export declare const selectAffectedE2eOrSmokeOnDiffFailure: typeof selectAffectedE2eOrFullOnDiffFailure;
export declare function selectAffectedE2e(changedFiles: string[], existingSpecs?: string[]): string[];
export declare function parseArgs(argv: string[]): {
  base: string | null;
  head: string;
  files: string[] | null;
  githubOutput: boolean;
};
