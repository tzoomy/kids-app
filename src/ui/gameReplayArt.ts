// Games-room replay art slots (docs/specs/game-shell.md AC-34). Each game has one image-model WebP under
// `public/art/ui/replay-<game>.webp` (texture key `ui-replay-<game>`). Files ship at 512 px (orchestra is 511×512) and display at 88 game px,
// at most 60 KB, and precached with the other `art/ui/*.webp` icons. A missing file is not an error: the button falls
// back to a plain coloured disc (no code-drawn icon). This file is Phaser-free; `queueReplayArt` lives next to the loader.
import { REPLAY_GAME_IDS, type ReplayGameId } from './gameReplayStyle';

/** Hard cap for each replay WebP (the owner's rule). */
export const REPLAY_ART_MAX_BYTES = 60 * 1024;

/** On-screen size of the button in game px. */
export const REPLAY_ART_DISPLAY_PX = 88;
/** Source size of the shipped WebP (orchestra is 511×512). */
export const REPLAY_ART_FILE_PX = 512;

export interface ReplayArtSlot {
  game: ReplayGameId;
  /** Phaser texture key. */
  key: string;
  /** Path relative to `public/` (and to the built site root). */
  path: string;
}

export function replayArtKey(game: ReplayGameId): string {
  return `ui-replay-${game}`;
}

export function replayArtPath(game: ReplayGameId): string {
  return `art/ui/replay-${game}.webp`;
}

export const REPLAY_ART_SLOTS: readonly ReplayArtSlot[] = REPLAY_GAME_IDS.map((game) => ({
  game,
  key: replayArtKey(game),
  path: replayArtPath(game),
}));

/** Games whose WebP is in this build. Queue only these, so a missing file never becomes a Phaser console.error at boot. */
export const REPLAY_ART_SHIPPED: readonly ReplayGameId[] = (__REPLAY_ART_SHIPPED__ as ReplayGameId[]).filter((id) =>
  (REPLAY_GAME_IDS as readonly string[]).includes(id),
);

export const REPLAY_ART_TO_QUEUE: readonly ReplayArtSlot[] = REPLAY_ART_SLOTS.filter((s) => REPLAY_ART_SHIPPED.includes(s.game));
