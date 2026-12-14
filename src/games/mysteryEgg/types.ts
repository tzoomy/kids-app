// Mystery Egg: shapes shared by the scenes and the ?e2e=1 read hook. Types only.
import type { PartKind } from './snap';
import type { ProgressSeed } from './progress';
import type { FriendId, WorldId } from './worlds';
import type { WorldEvent, WorldRun } from './workshop/engine/partTypes';
import type { BreakKind } from './workshop/engine/breakPoint';

export interface EggPageRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Map scene phases (game shell): `intro` = the intro slides, `map` = the interactive map, `walking` = the friends walk
 * to an open world (input locked), `entry` = the world's entry slides, `hub` = the map is not tappable yet: its assets are loading, or
 * a nest piece is flying into the nest on the return from a game (input locked), `picker` = the wordless Workshop level picker is open over the map
 * (map taps blocked; docs/specs/home-workshop.md AC-25..AC-28). Build scene phases: `intro` (the Workshop goal card), `build`, `playing`, `success`.
 * Workshop L20 phases: `build`, `playing`, `feedback` (a failed run is being shown, input locked, then the board resets to `build`), `success`.
 */
export type EggPhase = 'hub' | 'map' | 'walking' | 'entry' | 'intro' | 'picker' | 'build' | 'playing' | 'feedback' | 'success';

export type WorldTarget = `world-${WorldId}`;

export type EggTarget =
  | WorldTarget
  | 'skipBtn'
  | 'slideTap'
  | 'backBtn'
  | 'goBtn'
  | 'playBtn'
  /** Bip, the robot: the tap target of the Hebrew goal hint (replaced the ear button, 2026-12-01). */
  | 'robot'
  | 'bunny'
  | 'continueBtn'
  | 'slot'
  | 'partBall'
  | 'partRamp'
  | 'partBell'
  | 'partDomino1'
  | 'partDomino2'
  | 'partScissors'
  | `socket-${string}`
  /** A Workshop pack level's tray part by id (`part-ramp1`, `part-plank`, ...). */
  | `part-${string}`
  | 'gamesDoor'
  /** The Workshop level picker's card for a level, its home disc and its previous / next page arrows (page rects, only while it is open). */
  | `pickerLevel-${number}`
  | 'pickerHome'
  | 'pickerPrev'
  | 'pickerNext';

/** Per world, on the map (read hook). */
export interface WorldInfo {
  open: boolean;
  /** The level to play next. */
  level: number;
  completed: number[];
  /** Gear fill 0..1. */
  fill: number;
}

export interface SlideInfo {
  kind: 'intro' | 'entry';
  world: WorldId | null;
  index: number;
  count: number;
}

/** The wordless level picker, while open (map and end screen): the levels shown, the level to play next (null once finished), the 1-based page and the page count. */
export interface PickerInfo {
  levels: number[];
  resume: number | null;
  page: number;
  pages: number;
}

/** Map-only fields of the snapshot (absent in the build scene). */
export interface MapInfo {
  /** The Workshop level the Workshop world opens (the resume point of this profile). */
  workshopLevel: number;
  /** The workshop's door to the games room. */
  door: 'closed' | 'open';
  heartFill: number[];
  pieces: string[];
  readyToHatch: boolean;
  friends: FriendId[];
  /** Board px of each friend on screen (they move while walking). */
  friendPositions: Partial<Record<FriendId, { x: number; y: number }>>;
  /** Which way each friend faces: 1 = default (right), -1 = flipped while walking left; always 1 when not walking. */
  friendFacing: Partial<Record<FriendId, 1 | -1>>;
  worlds: Record<WorldId, WorldInfo>;
  /** Current rotation (degrees) of each world's tile art: 0 at rest, never accumulates over repeated taps. */
  worldAngles: Record<WorldId, number>;
  /**
   * Wiggle tweens still running (tiles, friends, nest). An angle of 0 does NOT mean at rest: a wiggle swings through 0 and
   * starts from 0 until its first frame. `wiggling === 0` together with angles of 0 means every wiggle has finished.
   */
  wiggling: number;
  slide: SlideInfo | null;
  /** The current intro was seen (`introSeenVersion >= INTRO_VERSION`). */
  introSeen: boolean;
  /** The intro version last seen (0 = never). */
  introSeenVersion: number;
  entrySeen: WorldId[];
  walkingTo: WorldId | null;
  /** Taps on a locked world so far in this scene. */
  lockedTaps: number;
  /** Pieces that flew into the nest in this scene (on the return from a game). */
  pieceFlights: string[];
  /** Taps on a friend / on the nest that counted (only in phase `map`) so far in this scene. */
  friendTaps: number;
  nestTaps: number;
  /** Present only while the Workshop level picker is open. */
  picker?: PickerInfo;
}

/** Read-only snapshot for the e2e hook `getMysteryEggInfo` (page CSS px rectangles; a target that is not on screen is absent). */
export interface MysteryEggInfo {
  scene: 'MysteryEggScene';
  phase: EggPhase;
  /** The scene finished loading its assets and drew its view. */
  ready: boolean;
  /** Persisted: lit robot heart slots, egg glow level. */
  heartsLit: number[];
  eggLevel: number;
  /** What the view shows right now (hub only; the build view shows the success state in `phase`). */
  featherInNest: boolean;
  failedRuns: number;
  hintsGiven: number;
  /** The voice line a drawn character is speaking right now (its speaker animates while it plays; docs/specs/game-shell.md AC-31), or null: a narrator line with no one on screen, or silence. */
  speaking: { lineId: string; character: string; targets: number } | null;
  /** A pointer is pulsing at the empty slot. */
  hintVisible: boolean;
  slotFilled: boolean;
  /** Free placement (docs/specs/workshop-free-placement.md): the slot marker (glow) is drawn right now. */
  markersVisible?: boolean;
  /** Parent switches read when the level started (docs/specs/workshop-features.md): the snap magnet and the game speed (rate over the unchanged engine timeScale). */
  snapMagnet?: boolean;
  speed?: { gameSpeed: 'slow' | 'normal' | 'fast'; stepRate: number; timeScale: number };
  /** The rotate handle (docs/specs/workshop-features.md AC-14): shown only for a placed, rotatable part; `handle` is its page rectangle (CSS px). */
  rotate?: { visible: boolean; angle: number; angles: number[]; handle: EggPageRect | null; hintShown: boolean; /** Gemini's handle texture is drawn (false = the code-drawn fallback). */ artInUse: boolean; /** Completed hint pulses of the handle (3 after the first appearance). */ pulses: number };
  /** Free placement: failed attempts counted by the shared attempt counter (not the help ladder's `failedRuns`). */
  failedAttempts?: number;
  /** Free placement: where the ramp stands on the board (art centre, board px; `snapped` = in the slot), or null in the tray. */
  ramp?: { x: number; y: number; snapped: boolean } | null;
  /** Free placement media wiring: the halo around the held ramp, the shadow under a floating ramp, how many reject puffs were requested this visit, and whether the art (not the code-drawn fallback) is in use. */
  fx?: { haloVisible: boolean; shadowVisible: boolean; puffs: number; haloArt: boolean; haloPulsing: boolean; shadowArt: boolean };
  /** Ball is parked on the shelf (not rolling). */
  ballAtStart: boolean;
  partsInTray: PartKind[];
  rects: Partial<Record<EggTarget, EggPageRect>>;
  /** In-level Workshop scenes: page rect of the DRAWN home disc (`rects.backBtn` is its larger invisible hit; workshop-features AC-20). */
  drawnRects?: { backBtn?: EggPageRect };
  /** Present on the map scene only. */
  map?: MapInfo;
}

/** Read-only snapshot of the Workshop "you finished" end screen (`getMysteryEggInfo()` while `WorkshopFinishedScene` is active). */
export interface WorkshopFinishedInfo {
  scene: 'WorkshopFinishedScene';
  ready: boolean;
  rects: { homeBtn?: EggPageRect; playBtn?: EggPageRect } & Partial<Record<EggTarget, EggPageRect>>;
  /** Present only while the level picker is open over the end screen. */
  picker?: PickerInfo;
}

/** Read-only snapshot of a Workshop level scene (`getMysteryEggInfo()` while a `WorkshopL<n>Scene` is active; one per level config). Rectangles are page CSS px. */
export interface WorkshopLevelInfo {
  scene: `WorkshopL${number}Scene`;
  level: number;
  phase: EggPhase;
  ready: boolean;
  failedRuns: number;
  /** The voice line a drawn character is speaking right now (its speaker animates while it plays; docs/specs/game-shell.md AC-31), or null: a narrator line with no one on screen, or silence. */
  speaking: { lineId: string; character: string; targets: number } | null;
  /** The level's sockets show their markers (early band: always). */
  markersVisible: boolean;
  /** The short ladder step reached: 0 none, 1 hint line, 2 glow + ghost. */
  hintRung: number;
  hintGlow: string | null;
  ghost: { part: string; socketId: string; orientation: string } | null;
  breakPoint: { x: number; y: number; kind: BreakKind } | null;
  /** Every socket: typed hint slots (ramp, plank) and free sockets (no marker); centre in board px, page rect of its drop zone. */
  sockets: Array<{ id: string; type: string; x: number; y: number; occupiedBy: string | null; glowing: boolean; markerVisible: boolean; rect: EggPageRect }>;
  /** Every tray part: board position, angle (degrees), socket, facing. */
  parts: Array<{ id: string; kind: string; x: number; y: number; angle: number; socketId: string | null; inTray: boolean; flipped: boolean; rect: EggPageRect }>;
  /** The Placement the next Play builds (free mode: `at` per entry). */
  placement: Record<string, { part: string; variant?: string; at?: { x: number; y: number }; angle?: number }>;
  lastDrop: { part: string; accepted: boolean; reason: string | null; socketId: string | null } | null;
  run: WorldRun;
  events: WorldEvent[];
  /** The level's sleeper (Moustache L2-L3, Bruno L4). */
  sleeper: 'asleep' | 'stir' | 'awake';
  /** L3: the whisk reached Bip in the finale. */
  reward: boolean;
  profileId: string;
  snapMagnet: boolean;
  flipHandle: { visible: boolean; rect: EggPageRect | null; artInUse: boolean };
  /** Free rotation (docs/specs/workshop-engine.md AC-31): the rotate handle of the placed rotatable part. */
  rotateHandle: { visible: boolean; rect: EggPageRect | null; artInUse: boolean };
  rects: Partial<Record<EggTarget, EggPageRect>>;
  /** In-level Workshop scenes: page rect of the DRAWN home disc (`rects.backBtn` is its larger invisible hit; workshop-features AC-20). */
  drawnRects?: { backBtn?: EggPageRect };
}

/** Seed for `seedMysteryEggProgress`: a v1 save (mission ids) or a v2 save (all fields optional; repaired on write). */
export type MysteryEggSeed = ProgressSeed;
