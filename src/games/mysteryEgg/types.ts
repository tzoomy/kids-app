// Mystery Egg: shapes shared by the scenes and the ?e2e=1 read hook. Types only.
import type { PartKind } from './snap';
import type { ProgressSeed } from './progress';
import type { FriendId, WorldId } from './worlds';
import type { L20Config, L20PartKind, SleeperId } from './workshop/levels/l20.constants';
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
 * a nest piece is flying into the nest on the return from a game (input locked). Build scene phases: `intro` (the Workshop goal card), `build`, `playing`, `success`.
 * Workshop L20 phases: `build`, `playing`, `feedback` (a failed run is being shown, input locked, then the board resets to `build`), `success`.
 */
export type EggPhase = 'hub' | 'map' | 'walking' | 'entry' | 'intro' | 'build' | 'playing' | 'feedback' | 'success';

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
  | 'gamesDoor';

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
}

/** Read-only snapshot for the e2e hook `getMysteryEggInfo` (page CSS px rectangles; a target that is not on screen is absent). */
export interface MysteryEggInfo {
  scene: 'MysteryEggScene' | 'MysteryEggBuildScene';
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

/** Read-only snapshot of the Workshop L20 scene (`getMysteryEggInfo()` returns it while `WorkshopL20Scene` is active). Rectangles are page CSS px. */
export interface WorkshopL20Info {
  scene: 'WorkshopL20Scene';
  level: 20;
  phase: EggPhase;
  ready: boolean;
  /** The intro voice (story, then the goal hint) finished or was cut. */
  introDone: boolean;
  failedRuns: number;
  hintsGiven: number;
  /** The voice line a drawn character is speaking right now (its speaker animates while it plays; docs/specs/game-shell.md AC-31), or null: a narrator line with no one on screen, or silence. */
  speaking: { lineId: string; character: string; targets: number } | null;
  /** Persisted: the final shell piece is earned. */
  eggPiece: boolean;
  eggLevel: number;
  /** The profile playing this level (read-only; locks in that a hash launch keeps the selected profile). */
  profileId: string;
  /** Parent switches read when the level started (docs/specs/workshop-features.md). */
  snapMagnet: boolean;
  speed: { gameSpeed: 'slow' | 'normal' | 'fast'; stepRate: number; timeScale: number };
  /** What the placements make right now (the physics config the next Play uses). */
  config: L20Config;
  /** The L20 ramp's flip handle (AC-15): shown only while the ramp sits in its socket; `rect` is its page rectangle (CSS px). */
  flipHandle: { visible: boolean; rect: EggPageRect | null; artInUse: boolean };
  /** Every typed socket: its type, what it accepts, centre (world px), what sits in it, and its page rectangle. */
  sockets: Array<{ id: string; type: 'ramp' | 'strip' | 'string'; accepts: L20PartKind; x: number; y: number; occupiedBy: string | null; glowing: boolean; rect: EggPageRect }>;
  /** Every tray part: where it is (world px), which socket holds it, the ramp's direction. */
  parts: Array<{ id: string; kind: L20PartKind; x: number; y: number; socketId: string | null; inTray: boolean; flipped: boolean; /** The container's x scale (negative = facing left; the scissors are negative on the board and while dragged). */ scaleX: number; rect: EggPageRect }>;
  /** The last drop result: `{accepted, reason}` for a part that did not snap. */
  lastDrop: { part: string; accepted: boolean; reason: string | null; socketId: string | null } | null;
  /** The engine's WorldRun (L20 reasons: goal, lever-not-hit, empty-hook, wrong-string, no-goal). */
  run: WorldRun;
  /** Events of the current/last run (v4 §1.9): snip:A|B, domino:<x>:fallen, bell:coco:<body>, bell:morning:<body>, ... */
  events: WorldEvent[];
  /** Each friend's window state and the states it went through. */
  sleepers: Record<SleeperId, { state: 'asleep' | 'awake'; history: string[] }>;
  /** Which background shows: `morning` once the town woke. */
  background: 'dawn' | 'morning';
  capybara: 'idle' | 'ring' | 'facepalm' | 'cheer';
  /** The last failed run's feedback (null before any): the friends who woke and fell asleep again, the mime, the voice lines. */
  feedback: { kind: 'one-bell' | 'no-bell'; sleepersFallAsleep: SleeperId[]; capybara: string; sfx: string | null; voices: string[] } | null;
  /** The glowing socket of the hint ladder (rung 3), or null. */
  hintGlow: string | null;
  /** The ladder step reached (the failed-run count up to 6): 3 glowing socket, 4 trajectory, 5 ghost part, 6 Bip places one part. */
  hintRung: number;
  /** Step 5: the translucent ghost of the next needed part (part id, socket, orientation) until it is placed, or null. */
  ghost: { part: string; socketId: string; orientation: 'down-right' | 'down-left' | 'upright' } | null;
  /**
   * Step 4 and later: the dotted trajectory of the current setup (read-only). `points` = the sampled ball positions of the headless
   * run, `visible` = the dots are on screen (false while a run plays), `first`/`last` = the release point and the final resting
   * position. null until the 4th failure.
   */
  trajectory: { points: number; visible: boolean; first: { x: number; y: number }; last: { x: number; y: number } } | null;
  /** Step 6: the parts Bip placed, one per step-6 failure (`run` = the failed-run count that triggered it). */
  bipPlaced: Array<{ part: string; socketId: string; run: number }>;
  /** The pulsing circle where the chain first stopped after a failed run (hidden once the board is touched or Play is tapped). */
  breakPoint: { x: number; y: number; kind: BreakKind } | null;
  /** v5.1 one chain: the lever tripped (the cord link fired) in the current or last run. */
  leverTripped: boolean;
  /** v5.1: the scissors closed (only when the lever trips with scissors on a string). */
  scissorsClosed: boolean;
  /** The egg piece flew to the nest and the egg glows (the win finale reached its end). */
  eggPieceInNest: boolean;
  partsInTrayCount: number;
  rects: Partial<Record<EggTarget, EggPageRect>>;
  /** In-level Workshop scenes: page rect of the DRAWN home disc (`rects.backBtn` is its larger invisible hit; workshop-features AC-20). */
  drawnRects?: { backBtn?: EggPageRect };
}

/** Read-only snapshot of a Workshop pack level scene, L2-L4 (`getMysteryEggInfo()` while `WorkshopL2Scene`..`WorkshopL4Scene` is active; docs/specs/workshop-l2-l4.md). Rectangles are page CSS px. */
export interface WorkshopLevelInfo {
  scene: 'WorkshopL2Scene' | 'WorkshopL3Scene' | 'WorkshopL4Scene';
  level: 2 | 3 | 4;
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
  rects: Partial<Record<EggTarget, EggPageRect>>;
  /** In-level Workshop scenes: page rect of the DRAWN home disc (`rects.backBtn` is its larger invisible hit; workshop-features AC-20). */
  drawnRects?: { backBtn?: EggPageRect };
}

/** Seed for `seedMysteryEggProgress`: a v1 save (mission ids) or a v2 save (all fields optional; repaired on write). */
export type MysteryEggSeed = ProgressSeed;
