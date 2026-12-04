// Games-room replay control (docs/specs/game-shell.md AC-34): the Phaser-free part. The request bubble (DOM text) is gone; each
// game instead has one round replay button whose face is a Gemini WebP (`src/ui/gameReplayArt.ts`). This file holds the per-game
// palette (used as the brief for that WebP, and as the fill of the plain disc fallback when the file is missing), the shared
// spot and the state rule.
//
// Meant to be shared with the button restyle (fix/buttons-game-art): its palettes can be reused as they are.

export type ReplayGameId = 'restaurant' | 'hiding' | 'shadow' | 'balloon' | 'picnic' | 'sorting' | 'habitat' | 'orchestra';

export const REPLAY_GAME_IDS: readonly ReplayGameId[] = ['restaurant', 'hiding', 'shadow', 'balloon', 'picnic', 'sorting', 'habitat', 'orchestra'];

/** The outline colour every games-room art piece uses (the dark brown of the animals, signs and bushes). */
export const GAME_INK = 0x3b2a22;

export type ReplayShape = 'plate' | 'bush' | 'night' | 'balloon' | 'gingham' | 'sign' | 'leaf' | 'drum';

export interface ReplayStyle {
  shape: ReplayShape;
  /** Main body colour. */
  body: number;
  /** Darker accent of the body (rim, lobes, grain, shade). */
  shade: number;
  /** Light accent (highlight, checks, studs). */
  light: number;
  /** Accent used in the Gemini brief for the speaker mark that is *painted into* the WebP (never drawn in code). */
  icon: number;
}

/** Palettes are sampled from the delivered replay WebP disc. `body` is the plain-disc fallback when a file is missing. */
export const REPLAY_STYLES: Record<ReplayGameId, ReplayStyle> = {
  // Animal Restaurant: peach disc of the delivered replay WebP.
  restaurant: { shape: 'plate', body: 0xf5b688, shade: 0xe09868, light: 0xffe0cc, icon: 0x6b3f2a },
  // Who's Hiding?: pastel sage disc of the delivered replay WebP.
  hiding: { shape: 'bush', body: 0xa4d89a, shade: 0x78b870, light: 0xd8f0c8, icon: 0xfff8e1 },
  // Shadow Match: lavender disc of the delivered replay WebP.
  shadow: { shape: 'night', body: 0xb8b4cc, shade: 0x9088a8, light: 0xe8e4f0, icon: 0xfff3a0 },
  // Balloon Pop: sky-blue disc of the delivered replay WebP.
  balloon: { shape: 'balloon', body: 0x68c8f0, shade: 0x3aa8d0, light: 0xd8f4fc, icon: 0xfff8e1 },
  // Picnic Train: yellow disc of the delivered replay WebP.
  picnic: { shape: 'gingham', body: 0xf5d428, shade: 0xe0b818, light: 0xfff4a8, icon: 0xe84a3b },
  // Sorting Beds: apricot disc of the delivered replay WebP.
  sorting: { shape: 'sign', body: 0xf5a858, shade: 0xe08838, light: 0xffd0a0, icon: 0xfff5dc },
  // Who Lives Here?: mint disc of the delivered replay WebP.
  habitat: { shape: 'leaf', body: 0x80e8b8, shade: 0x58c898, light: 0xd0f8e4, icon: 0x2f5e3d },
  // Kitchen Orchestra: pink disc of the delivered replay WebP.
  orchestra: { shape: 'drum', body: 0xf090b0, shade: 0xd06888, light: 0xffd0dc, icon: 0xfff8e7 },
};

export interface ReplaySpot {
  x: number;
  y: number;
  radius: number;
}

/**
 * The one place of the replay button in the 800x1280 / 1280x800 game: the free sky band at the top right, just under the DOM top
 * bar (the layouts of Who's Hiding?, Shadow Match and Balloon Pop already used it for their round speaker button).
 */
export function replaySpot(width: number, height: number): ReplaySpot {
  return { x: width - 72, y: Math.round(height * 0.155), radius: 44 };
}

export interface ReplayGameState {
  /** A round / trial exists (the game has started one). */
  hasRound: boolean;
  /** The round is already won or being left. */
  done: boolean;
  /** The game is ready for the child (the round finished appearing). */
  ready: boolean;
  /** The help card is open: only the help line may speak. */
  helpOpen: boolean;
}

/** A replay is a voluntary re-ask: it works only in a live, ready round and never while the help card is open. */
export function canReplay(s: ReplayGameState): boolean {
  return s.hasRound && !s.done && s.ready && !s.helpOpen;
}
