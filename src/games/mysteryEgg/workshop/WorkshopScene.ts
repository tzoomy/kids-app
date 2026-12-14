// The generic Workshop scene (design §4): everything driven by a LevelDef and the shared engine. Typed sockets (engine/placement/sockets.ts)
// take the drags, the tray comes from `def.tray` and the subclass's part-view table, Play builds a FRESH WorkshopWorld (never in create)
// stepped at a fixed 1/60 s through the parent's speed accumulator, the world's events are dispatched to the subclass, and the run's end
// goes to the win (subclass finale) or the fail flow (the def's `hooks.failPlan` through engine/hooks/registry.ts, then the hint ladder:
// glow, trajectory, break point, ghost, Bip). Voice: the keyed intro / goal hint (a tap on Bip) through the shared VO registry's chain player, the fail
// lines and the finale through the id-based chain. Also the flip handle, the snap magnet and game speed, the HUD buttons, the ready
// flag, shutdown cleanup and the read-hook plumbing. A level subclass (WorkshopLevelScene, one instance per level config) only draws its art and tells its story.
// Media (art, sfx, voice) may be missing: every key has a code-drawn / synth / chime placeholder (art.ts, eggSound.ts, voiceProvider.ts).
import Phaser from 'phaser';
import type { AppContext } from '../../../game/appContext';
import { setAppScreen } from '../../../pwa';
import { transitionTo } from '../../../anim/transitions';
import { displaySize } from '../assets';
import { createRobot, eggArt, panel, type RobotView } from '../art';
import { boardRectToPage, fitBoard } from '../boardView';
import { loadEggAssets } from '../eggAssetLoader';
import { playEggSfx, type EggSfx } from '../eggSound';
import { RAMP_POLY } from '../layout';
import { followOrientation } from '../orientation';
import { loadProgress, type MysteryEggProgress } from '../progress';
import { applyLevelWin } from './levelWin';
import { eggSpeechRequest, gameSpeechRate } from '../speech';
import type { EggPageRect, EggPhase, EggTarget } from '../types';
import { BUTTON, makeButton, type EggButton } from '../ui';
import { chooseBreakPoint, type BreakPoint } from './engine/breakPoint';
import { solutionPose, type PartState, type SolutionPose } from './engine/hints';
import { lookup } from './engine/hooks/registry';
import type { BaseFailInput, FailPlanHook, SceneFailPlan, WinFinaleHook } from './engine/hooks/sceneHooks';
import type { LevelDef, Placement } from './engine/levelDef';
import type { WorkshopMatter } from './engine/matter';
import type { WorldEvent, WorldRun } from './engine/partTypes';
import { facingOf, flipToggle, pickFlipPart } from './engine/placement/facing';
import { bodyShapeFor, canonicalFreePlacement, freeLegalityContext, freeSocketTargets, notePlacedPose, resolveFreeDropForDef } from './engine/placement/free';
import { configFromPlacements, flippedFor, placedPartsOf, resolveSocketDrop, socketMarkerKind, socketZoneSize, variantOf, type Point, type SocketDef, type SocketDrop } from './engine/placement/sockets';
import { clearTrajectoryCache, dotsAlong, trajectoryFor, trajectoryInfoOf, type TrajectoryPoint } from './engine/trajectory';
import { STEP_MS, WorkshopWorld } from './engine/world';
import { boundingBox, rectShape, type Placed, type Shape } from './freePlacement/geometry';
import { angleWhenPlaced, createDragAngleTracker, freeStepAngle, nextAngle, normaliseAngle, poseKeptOnTrayReturn, rotatePolygonShape, trayRotation, type DragAngleTracker } from './freePlacement/rotation';
import { checkPlacement } from './freePlacement/legality';
import { markersVisible } from './freePlacement/markers';
import { magnetRadiusBoard } from './freePlacement/scale';
import { handleLayout, pointInHandle, type HandleLayout } from './freePlacement/rotateLayout';
import { hitSide, minHitWorld, minControlHitWorld, nearestHit, robotHitSize } from './engine/placement/touch';
import { robotTapYieldsToPart } from './freePlacement/grabPad';
import { BOARD_BOX, clampCenteredBoxIn, hudHomePlacement, playButtonPlacement } from './hud';
import { RotateHandleView } from './rotateHandleView';
import { createVoiceChainPlayer, helpKeyFor, playChain, playFinaleQueue, VoiceEpoch, type VoiceChainPlayer } from './voice/voiceChain';
import { VO_REGISTRY } from './voice/voRegistry';
import { createPartNameVoice, type PartNameVoice } from './voice/partName';
import { speakerOfLine, type Speaker } from './voice/speakerOf';
import { SpeakerAnimator, type SpeakerResolution, type SpeakerSnapshot, type SpeakerTarget } from '../../../anim/speakerAnimator';
import type { SpeechRequest } from '../../../core/audio/types';
import { frameAccumulate, maxStepsPerFrame, speedInfo, type SpeedInfo } from '../gameSpeed';
import { isAlwaysShowMarkers, isSnapMagnet } from '../../../core/storage/schema';
import { bindSceneBack } from '../../../game/backNav';

/** One tray part as the level draws it (the def's `tray` says how many of each kind; the subclass gives each one its art and home). */
export interface TrayPartDef {
  id: string;
  /** The tray kind (`def.tray[].part`, what a socket `accepts`). */
  kind: string;
  art: string;
  home: { x: number; y: number };
  /** Display scale in the tray; on the board every part is drawn at scale 1 (world px = art px). */
  trayScale: number;
  /** Smallest tap target (board px) in the tray. */
  minHit: number;
  /** A fixed x facing on the board (the L20 scissors face left, -1); without it the facing follows the flip (flipped = -1). */
  boardScaleX?: number;
  /** A slow sway while the part waits in the tray (the L20 ramp). */
  traySway?: boolean;
  /** The part waits in the tray flipped when it is first created (a ramp that arrives ↙: the L2 second ramp, the L3 ramp). A return to the tray keeps the current flip. */
  startFlipped?: boolean;
}

export interface PartView {
  def: TrayPartDef;
  container: Phaser.GameObjects.Container;
  socketId: string | null;
  flipped: boolean;
  artW: number;
  artH: number;
}

interface MarkerView {
  socket: SocketDef;
  /** The drawn marker (outline / dot / dashed circle), or on a magnet-off level the part's own tray art at the solution pose (AC-37). */
  marker: Phaser.GameObjects.Graphics | Phaser.GameObjects.Container;
  glow: Phaser.GameObjects.Graphics;
}

export interface ButtonSpot {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where the level puts the shared HUD: the tray panel, Play, home and Bip (a tap on Bip is the goal hint; there is no ear button). */
export interface WorkshopLayout {
  tray: { x: number; y: number; w: number; h: number };
  play: ButtonSpot;
  home: ButtonSpot;
  robot: { x: number; y: number };
  /** Where Bip's invisible hit may sit (board px); default the whole board. L20 / pack keep it left of the lever cord (`BIP_HIT_BOUNDS`). */
  robotHitBounds?: { x0: number; y0: number; x1: number; y1: number };
}

export interface LastDrop {
  part: string;
  accepted: boolean;
  reason: string | null;
  socketId: string | null;
}

/** A finished run, kept for the read hook after the board resets. */
export interface RunSnapshot {
  run: WorldRun;
  events: WorldEvent[];
}

/** A drag counts once the finger moved this far (board px); less is a tap (a tap on a placed flippable part flips it). */
const DRAG_THRESHOLD = 8;
/** The start object is released this long after Play (the world's settle steps already ran inside the new engine). Nothing is cut at Play. */
const RELEASE_MS = 120;
/** A failed run is shown this long before the board resets. */
const FEEDBACK_MS = 2800;
/** Bip's step-6 placement tween, and the break-point circle radius (board px). */
const BIP_PLACE_MS = 700;
const BREAK_RADIUS = 46;
/** Trajectory dots (board px): spacing along the path, radius, the debounce after the last board change, the depth (behind the parts). */
const TRAJ_SPACING = 30;
const TRAJ_DOT = 6.5;
const TRAJ_DEBOUNCE_MS = 200;
const TRAJ_DEPTH = 12.5;
const TRAJ_COLOR = 0x5b6fd6;

/** Phaser's bundled Matter build (untyped), seen through the engine's narrow Matter interface. */
const matterLib = (): WorkshopMatter => (Phaser.Physics.Matter as unknown as { Matter: WorkshopMatter }).Matter;

const delay = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** The VoRegistry key of the rotate handle's first-show instruction (French, delivered by the voice lane; silent until it exists). */
export const ROTATE_HANDLE_INTRO_KEY = 'rotate-handle-intro';

/** The manifest id of a VoRegistry key's own-language line, or null when the key or its clip is missing (never throws). */
function lineIdOf(key: string): string | null {
  const line = VO_REGISTRY.lines.get(key);
  const own = line?.slots[line.lang];
  return own && 'assetId' in own ? own.assetId : null;
}

/** A dashed circle centred on the graphics' origin (socket markers). */
function drawDashedCircle(g: Phaser.GameObjects.Graphics, r: number, color: number, alpha: number, width = 4): void {
  const dashes = Math.max(10, Math.round((2 * Math.PI * r) / 18));
  g.lineStyle(width, color, alpha);
  for (let i = 0; i < dashes; i++) {
    const a0 = (i / dashes) * Math.PI * 2;
    g.beginPath();
    g.arc(0, 0, r, a0, a0 + (Math.PI * 2) / dashes / 2);
    g.strokePath();
  }
}

export abstract class WorkshopScene<P extends SceneFailPlan = SceneFailPlan> extends Phaser.Scene {
  protected readonly def: LevelDef;
  protected context!: AppContext;
  protected profileId = '';
  /** True only when the Workshop hub opened this level (`{ fromHub: true }`): a `?level=N` / `#/workshop/N` launch is a preview and never moves the resume level (AC-16). */
  private fromHub = false;
  protected progress!: MysteryEggProgress;
  protected phase: EggPhase = 'build';
  protected ready = false;
  protected alive = false;
  /** The level art is drawn (refreshTouch waits for it; like the hit areas it sizes, it stays set across a restart until redrawn). */
  private drawn = false;

  protected world: WorkshopWorld | null = null;
  /** The last finished run (kept for the read hook after the board resets). */
  protected lastRun: RunSnapshot | null = null;
  private accumulator = 0;
  /** Parent settings, read once when the level starts (docs/specs/workshop-features.md): the snap magnet and the game speed. */
  protected snapMagnet = true;
  protected speed: SpeedInfo = speedInfo('normal');
  private eventsSeen = 0;
  /** What the placed parts make right now: the Placement the next Play and the trajectory preview build. */
  protected placement: Placement = {};
  /** `placement.mode: 'free'` only: where each placed part landed, by the `free` socket it took (the Placement stays keyed by socket id). */
  protected readonly freeAt = new Map<string, { x: number; y: number }>();

  private partDefs: readonly TrayPartDef[] = [];
  protected readonly parts = new Map<string, PartView>();
  private readonly markers = new Map<string, MarkerView>();
  protected readonly buttons = new Map<EggTarget, EggButton>();
  /** Bip's hit centre relative to his art (board px): only the invisible hit is nudged on screen, never the art. */
  private robotHitOffset = { x: 0, y: 0 };
  protected dragging: { part: PartView; dx: number; dy: number; startX: number; startY: number; moved: boolean } | null = null;
  protected lastDrop: LastDrop | null = null;
  protected playBtn!: EggButton;
  protected robot!: RobotView;
  protected robotView!: Phaser.GameObjects.Container;
  /** Bip's running wiggle (a tap or his placement): a second one never stacks on it. */
  private robotWiggle: Phaser.Tweens.Tween | null = null;
  /** Bip is in Phaser's hit-test list (from the frame after he was made), so the read hook may report his tap rectangle. */
  private robotReady = false;

  // State for the hook.
  protected failedRuns = 0;
  protected hintsGiven = 0;
  protected hintGlow: string | null = null;
  protected hintRung = 0;
  protected ghost: P['ghost'] = null;
  private ghostView: Phaser.GameObjects.Container | null = null;
  protected bipPlaced: Array<{ part: string; socketId: string; run: number }> = [];
  /** Bip's step-6 slide while it runs (stopped and finished at once by Play). */
  private bipSlide: { part: PartView; tween: Phaser.Tweens.Tween; x: number; y: number } | null = null;
  protected breakPoint: BreakPoint | null = null;
  private breakView: Phaser.GameObjects.Graphics | null = null;
  private trajectoryOn = false;
  private trajectoryPoints: readonly TrajectoryPoint[] = [];
  private trajectoryView: Phaser.GameObjects.Graphics | null = null;
  private trajectoryTimer: Phaser.Time.TimerEvent | null = null;
  protected introDone = false;
  protected runToken = 0;
  /** A tap on Bip cancels the running id-based voice chain (fail lines) without touching runToken. */
  private readonly voiceEpoch = new VoiceEpoch();
  /** Taps on Bip so far in this level visit: the help ladder is French, French, then Hebrew (`helpKeyFor`). Reset in create(). */
  private robotTaps = 0;
  /** The def's keyed lines (intro, ear) through the shared VO registry; made per create(), cancelled by Play, a tap on Bip and SHUTDOWN. */
  private voice!: VoiceChainPlayer;
  /** Part names on pickup (docs/specs/workshop-features.md AC-21): made per create(), queued behind the current line. */
  protected partNames!: PartNameVoice;
  /** The speaker bobs while its line plays (docs/specs/game-shell.md AC-31): made per create(), restores every speaker at SHUTDOWN. */
  protected speakers: SpeakerAnimator | null = null;
  /** Touch targets (AC-18): CSS px per world px of the letterboxed board, and the 48 CSS px minimum hit side in world px. */
  protected touchScale = 1;
  protected touchMin = minHitWorld(1);
  /** The flip handle (docs/specs/workshop-features.md AC-15): a visible, 48 CSS px target for the existing tap-to-flip. */
  private flipHandle: RotateHandleView | null = null;
  private flipLayout: HandleLayout | null = null;
  private flipHinted = false;
  private flipKey = '';
  /** The placed flippable part the flip handle serves: the one last pointed at or placed (falls back to the first placed one). */
  private flipOwnerId: string | null = null;
  /**
   * Free rotation (docs/specs/workshop-engine.md AC-31, default off): the child's angle per placed rotatable part (part id -> degrees,
   * clockwise), the rotate handle (top-left when the part also flips), its owner and a live handle drag. Written as Placement.angle.
   */
  private readonly partAngle = new Map<string, number>();
  /** Free mode (AC-31): free socket id -> the typed socket its part counts as (canonicalFreePlacement); empty in sockets mode and for L01-L03. */
  private freeTarget = new Map<string, string>();
  private rotateHandle: RotateHandleView | null = null;
  private rotateLayout: HandleLayout | null = null;
  private rotateKey = '';
  private rotateOwnerId: string | null = null;
  private rotateDrag: { part: PartView; tracker: DragAngleTracker } | null = null;
  /** The rotate handle's first appearance in this level visit spoke its instruction (`ROTATE_HANDLE_INTRO_KEY`). Reset in create(). */
  private rotateHinted = false;
  /**
   * Free mode, a part without `rotation` that rests on a `type: 'free'` socket (a far drop, AC-36): the decor angle of the typed socket it
   * maps to, so the view and the body agree (written as Placement.angle through `placedAngle`). Cleared when the part is lifted.
   */
  private readonly fixedAngle = new Map<string, number>();
  private touchTick = 0;

  constructor(config: { key: string; def: LevelDef }) {
    // No Matter plugin here: the world builds its own engine from Phaser's bundled library, fresh for every Play.
    super({ key: config.key });
    this.def = config.def;
    // Every hook the def names must be registered by the level module (fail fast, as parseLevelDef does at load).
    for (const slot of Object.keys(config.def.hooks) as Array<keyof LevelDef['hooks']>) this.hook(slot);
  }

  // ---------------------------------------------------------------- the level's part (template methods)

  /** Every art id the level loads (the egg asset loader's list). */
  protected abstract artIds(): string[] | undefined;
  /** The board's wall colour (the letterbox around the 1280x800 board). */
  protected abstract boardColor(): string;
  /** Where the shared HUD goes. */
  protected abstract layout(): WorkshopLayout;
  /** The tray parts: one view per tray item instance (`def.tray` counts per kind). */
  protected abstract partViews(): readonly TrayPartDef[];
  /** Resets the level's own state at create() (the scene object is reused on restart). */
  protected abstract resetLevelState(): void;
  /** Drawn first, under the socket markers: the background and static fixtures. */
  protected abstract drawBackdrop(): void;
  /** Drawn over the socket markers, under Bip and the tray: the machine, the decor and the characters. */
  protected abstract drawLevel(): void;
  /** Every moving thing at its rest pose: a fresh board, as at the start, before a run and after a failed run. */
  protected abstract restViews(): void;
  /** Draws what the world's bodies say (every stepped frame, at Play and at release). */
  protected abstract syncViews(world: WorkshopWorld): void;
  /** A new world event: sound and tweens only, nothing here touches a body. */
  protected abstract onWorldEvent(e: WorldEvent): void;
  /** The level's fail-plan hook input: the generic fields plus whatever the level's plan reads from the run. */
  protected abstract failInput(world: WorkshopWorld, base: BaseFailInput): unknown;
  /** The level's reactions to a failed run (mimes, friends falling asleep) and its feedback record for the read hook. */
  protected abstract onFailFeedback(plan: P): void;
  /** The win finale (the Play button is already hidden, the markers cleared); `token` is current until the scene restarts or leaves. */
  protected abstract playFinale(token: number): void;
  /**
   * The drawn characters (containers of art) that are `who` right now; none when that speaker is not on screen (a narrator, an unknown
   * speaker): the line then plays without animation. Called when a line starts, so a view the scene swapped meanwhile is the current one.
   */
  protected abstract speakerTargets(who: Speaker): readonly SpeakerTarget[];

  /** The level is built: flag it ready for the read hook and `window.__GAME_READY__` (default: at once; L1 waits for the first update so `ready` means tappable). */
  protected markReady(): void {
    this.ready = true;
    window.__GAME_READY__ = true;
  }
  /** The buttons and Bip are grown invisibly to 48 CSS px at the live board scale (default; L1 keeps its own sizes). */
  protected growsHitTargets(): boolean {
    return true;
  }
  /** The phase the scene starts in (default 'build'; L1 starts in its intro overlay, 'intro'). */
  protected startPhase(): EggPhase {
    return 'build';
  }
  /** Draw the socket markers and glows (default). A free-placement level with its own slot glow (L1) turns them off. */
  protected drawsSocketMarkers(): boolean {
    return true;
  }
  /** Slot / socket markers follow the level's `markerBand` and the failed-run count (the same policy the e2e hook reports). */
  protected socketMarkersVisible(): boolean {
    return markersVisible({
      band: this.def.markerBand,
      failed: this.failedRuns,
      alwaysShow: isAlwaysShowMarkers(this.context.store.getState().settings),
    });
  }
  /** Play cuts the keyed intro chain and silences the voice (default). L1 keeps its voice lines playing through a run. */
  protected cancelVoiceOnPlay(): boolean {
    return true;
  }
  /** How long after Play the start object is released (default RELEASE_MS; 0 = at once, inside the Play handler). */
  protected releaseDelayMs(): number {
    return RELEASE_MS;
  }
  /** After every world step of the run loop and its events (the level's per-step sampling, e.g. L1's closest bell distance). */
  protected onStep(_world: WorkshopWorld): void {}
  /** Every frame, before anything else (the level's own per-frame drawing). */
  protected onFrame(): void {}
  /** Ambient life once the board is built (snoring, ...). */
  protected startAmbient(): void {}
  /** Grows the level's own touch targets (beyond the parts and buttons) to `touchMin`. */
  protected refreshLevelTouch(): void {}
  /** SHUTDOWN: the level's own cleanup (pending callbacks). */
  protected onShutdown(): void {}
  /** Play: the world is built and drawn, the start object not yet released. */
  protected onRunStart(): void {}
  /** The start object was just released. */
  protected onRelease(): void {}
  /** The Placement the placed parts make, in the level's canonical form (default: as made). */
  protected normalizePlacement(placement: Placement): Placement {
    return placement;
  }
  /** Free mode: the angle (degrees clockwise) a placed part is written into its Placement entry with. The base scene parts do not turn, so none (the pose `at` alone is written). */
  protected placedAngle(part: PartView): number | undefined {
    // The child's angle of a rotatable part (AC-31); a far-dropped part's decor angle (AC-36); undefined for every other part, so their Placement entries are unchanged.
    return this.partAngle.get(part.def.id) ?? this.fixedAngle.get(part.def.id);
  }
  /** Where a part placed in `socketId` (dropped at `at`) sits on the board and its angle (degrees clockwise). Default: the drop pose, unturned. */
  protected boardPose(_def: TrayPartDef, _socketId: string, at: Point): { x: number; y: number; angle: number } {
    return { x: at.x, y: at.y, angle: 0 };
  }
  /** Where a strip socket's dot marker sits (the glow is on the socket centre). */
  protected stripMarkerY(socket: SocketDef): number {
    return socket.at.y;
  }

  /** The hook module the def names for `slot`, from the registry; a missing one is a bug. */
  protected hook<T>(slot: keyof LevelDef['hooks']): T {
    const id = this.def.hooks[slot];
    const module = id === undefined ? undefined : lookup(id);
    if (module === undefined) throw new Error(`Workshop level ${String(this.def.id)}: hooks.${slot} ${id === undefined ? 'is not set' : `"${id}" is not registered`}`);
    return module as T;
  }

  // ---------------------------------------------------------------- lifecycle

  init(data?: { fromHub?: boolean }): void {
    this.fromHub = data?.fromHub === true;
  }

  create(): void {
    setAppScreen('mystery-egg-build');
    this.context = this.game.registry.get('appContext') as AppContext;
    this.profileId = this.context.requireProfileId();
    this.progress = loadProgress(window.localStorage, this.profileId);
    this.phase = this.startPhase();
    this.ready = false;
    this.alive = true;
    this.world?.destroy();
    this.world = null;
    this.lastRun = null;
    this.flipHandle?.destroy();
    this.flipHandle = null;
    this.flipLayout = null;
    this.flipHinted = false;
    this.flipKey = '';
    this.flipOwnerId = null;
    this.rotateHandle?.destroy();
    this.rotateHandle = null;
    this.rotateLayout = null;
    this.rotateKey = '';
    this.rotateOwnerId = null;
    this.rotateDrag = null;
    this.rotateHinted = false;
    this.partAngle.clear();
    this.fixedAngle.clear();
    this.freeTarget = new Map();
    this.freeAt.clear();
    this.accumulator = 0;
    const settings = this.context.store.getState().settings;
    this.snapMagnet = isSnapMagnet(settings);
    this.speed = speedInfo(settings.gameSpeed);
    this.eventsSeen = 0;
    this.placement = {};
    this.parts.clear();
    this.markers.clear();
    this.buttons.clear();
    this.dragging = null;
    this.lastDrop = null;
    this.failedRuns = 0;
    this.hintsGiven = 0;
    this.hintGlow = null;
    this.hintRung = 0;
    this.ghost = null;
    this.ghostView = null;
    this.bipPlaced = [];
    this.bipSlide = null;
    this.breakPoint = null;
    this.breakView = null;
    this.trajectoryOn = false;
    this.trajectoryPoints = [];
    this.trajectoryView = null;
    this.trajectoryTimer = null;
    this.introDone = false;
    this.robotTaps = 0;
    this.resetLevelState();
    this.runToken++;
    const voice = createVoiceChainPlayer({
      registry: VO_REGISTRY,
      speak: (assetId, rate) => this.speak(assetId, rate),
      stopAll: () => this.context.audio.stopAll(),
      rate: () => gameSpeechRate(this.speed.gameSpeed),
    });
    this.voice = voice;
    this.partNames = createPartNameVoice({ setting: () => this.context.languageSetting(), now: () => Date.now(), speakQueued: (id, shouldStart) => this.speakQueued(id, shouldStart) });
    this.speakers?.destroy();
    this.speakers = new SpeakerAnimator(this, this.context.audio, (request) => this.resolveSpeaker(request));
    this.context.shell.clearChrome();
    // System Back = the in-level home button (back to the hub; docs/specs/home-workshop.md AC-21).
    bindSceneBack(this, this.context.shell.back, 'level-home', () => this.goBack());
    followOrientation(this);
    fitBoard(this, this.boardColor());
    const refit = (): void => {
      if (!this.alive) return;
      fitBoard(this, this.boardColor());
      this.refreshTouch();
      // The page may lay the canvas out a moment after the resize event (rotation): measure again.
      this.time.delayedCall(120, () => this.refreshTouch());
      this.time.delayedCall(500, () => this.refreshTouch());
    };
    this.scale.on('resize', refit);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', refit);
      this.alive = false;
      this.speakers?.destroy();
      this.speakers = null;
      this.world?.destroy();
      this.world = null;
      clearTrajectoryCache();
      this.flipHandle?.destroy();
      this.flipHandle = null;
      this.rotateHandle?.destroy();
      this.rotateHandle = null;
      this.onShutdown();
      this.input.off('pointermove', this.onPointerMove, this);
      this.input.off('pointerup', this.onPointerUp, this);
      this.input.off('gameout', this.onPointerUp, this);
      this.trajectoryTimer?.remove(false);
      this.trajectoryTimer = null;
      // Drop a queued part-name so it cannot start after we leave, then silence the voice.
      this.partNames?.drop();
      // Ends the keyed chain (epoch bump) and silences the voice (stopAll).
      voice.cancel();
    });
    loadEggAssets(
      this,
      import.meta.env.BASE_URL,
      () => {
        if (!this.alive) return;
        this.build();
        this.refreshTouch(true);
        this.markReady();
      },
      this.artIds(),
    );
  }

  update(_time: number, delta: number): void {
    this.onFrame();
    if (++this.touchTick % 30 === 0) this.refreshTouch();
    this.syncFlipHandle();
    this.syncRotateHandle();
    if (this.phase !== 'playing' || !this.world) return;
    // A world that is already 'ended' (e.g. a frame that did not reach onRunEnd) goes straight to onRunEnd: its phase guard makes that once.
    if (this.world.run.state === 'running') {
      // A level hook or reaction that throws must not freeze Phaser's frame loop: log once, back to a playable build phase.
      try {
        // The parent's game speed is a playback rate over the certified physics (gameSpeed.ts): same steps, same outcome, other pace.
        this.accumulator = frameAccumulate(this.accumulator, delta, this.speed.stepRate);
        const maxSteps = maxStepsPerFrame(this.speed.stepRate);
        let steps = 0;
        while (this.accumulator >= STEP_MS && steps < maxSteps && this.world.run.state === 'running') {
          this.accumulator -= STEP_MS;
          steps++;
          this.world.step();
          this.consumeEvents();
          this.onStep(this.world);
        }
        this.syncViews(this.world);
      } catch (error) {
        this.recoverToBuild('the step loop', error);
        return;
      }
    }
    if ((this.world.run.state as string) === 'ended') this.onRunEnd();
  }

  // ---------------------------------------------------------------- flip handle

  /** A part the child flips with a tap (its tray item says `flip: 'tap'`). */
  private isFlippable(part: PartView): boolean {
    return this.def.tray.find((t) => t.part === part.def.kind)?.flip === 'tap';
  }

  /** The placed flippable part the flip handle serves: the one last pointed at or placed, else the first placed one. */
  private flipTarget(): PartView | undefined {
    return pickFlipPart([...this.parts.values()].filter((p) => p.socketId && this.isFlippable(p)), (p) => p.def.id, this.flipOwnerId);
  }

  /** Shows the flip handle while the flippable part sits in its socket and the child builds; re-applied when the pose, phase or live scale changes. */
  private syncFlipHandle(): void {
    if (!this.ready || !this.alive) return;
    const part = this.flipTarget();
    // The handle sits on the corner of the part SPRITE's art size (`artW` x `artH`; the container's own size is the enlarged hit area, which would
    // move the handle off a short sprite). Not the live bounds: those collapse while the flip tween passes through scale 0.
    const art = part ? `${Math.round(part.artW)}x${Math.round(part.artH)}` : '';
    // A turned part (AC-33: a free ramp) moves the corner, so the angle is part of the key.
    const angle = part ? (this.viewAngle(part) ?? 0) : 0;
    // A free part may re-land on the same free socket at another spot (magnet-off levels), so the rest pose is part of the key too.
    const rest = part?.socketId ? this.restAt(part) : null;
    const key = `${part?.def.id},${part?.socketId},${part?.flipped},${angle},${rest?.x},${rest?.y},${this.phase},${this.dragging ? 1 : 0},${this.touchScale.toFixed(3)},${art}`;
    if (key === this.flipKey) return;
    this.flipKey = key;
    const socket = part?.socketId ? this.def.placement.sockets.find((s) => s.id === part.socketId) : undefined;
    const show = Boolean(part && socket && this.phase === 'build' && !this.dragging);
    this.flipLayout =
      show && socket && part
        ? handleLayout({
            rotation: { mode: 'flip' },
            placed: true,
            // Free mode: the part rests where it was dropped (its pose), not on the socket centre; the box is the art box turned to its angle.
            box: boundingBox({ shape: this.placedShape(part), at: this.freeAt.get(socket.id) ?? { x: socket.at.x, y: socket.at.y } }),
            cssPerBoard: this.touchScale,
          })
        : null;
    if (!this.flipLayout || !part) {
      this.flipHandle?.hide();
      return;
    }
    this.flipHandle ??= new RotateHandleView(this, 'flip', {
      onStep: () => {
        const target = this.flipTarget();
        if (target && target.socketId && this.phase === 'build') this.flipPlaced(target);
      },
      onLift: (down, pointer) => this.liftFromHandle(down, pointer),
    });
    const wasShown = this.flipHandle.visible;
    this.flipHandle.show(this.flipLayout);
    if (!wasShown && !this.flipHinted) {
      this.flipHinted = true;
      this.flipHandle.pulseOnce();
    }
  }

  // ---------------------------------------------------------------- rotate handle (free rotation, AC-31)

  /** The snap angles of a part that has a rotate handle in a free level: `rotation.snapAngles` with 2+ entries, or any list with `rotation.free` (AC-33); else none. */
  private rotationAngles(part: PartView): readonly number[] | null {
    if (this.def.placement.mode !== 'free') return null;
    const r = trayRotation(this.def, part.def.kind);
    return r.mode === 'angles' || r.mode === 'free' ? r.snapAngles : null;
  }

  /** The part turns freely (AC-33: `rotation.free`): the handle drags in whole degrees and a tap turns it `FREE_TAP_STEP` clockwise. */
  private rotatesFreely(part: PartView): boolean {
    return this.def.placement.mode === 'free' && trayRotation(this.def, part.def.kind).mode === 'free';
  }

  /** The snap angles a part's Placement entry is written with: its tray item's `rotation.snapAngles` (1 entry = a fixed arrival angle) in a free level, else none. */
  private arrivalSnapAngles(part: PartView): readonly number[] | null {
    if (this.def.placement.mode !== 'free') return null;
    const snapAngles = this.def.tray.find((t) => t.part === part.def.kind)?.rotation?.snapAngles;
    return snapAngles && snapAngles.length > 0 ? snapAngles : null;
  }

  /** The placed rotatable part the rotate handle serves: the one last pointed at or placed, else the first placed one. */
  private rotateTarget(): PartView | undefined {
    return pickFlipPart([...this.parts.values()].filter((p) => p.socketId && this.rotationAngles(p)), (p) => p.def.id, this.rotateOwnerId);
  }

  /** Where a placed part rests (its free pose, else its socket centre). */
  private restAt(part: PartView): Point {
    const socket = part.socketId ? this.def.placement.sockets.find((s) => s.id === part.socketId) : undefined;
    return (part.socketId ? this.freeAt.get(part.socketId) : undefined) ?? (socket ? { x: socket.at.x, y: socket.at.y } : { x: part.container.x, y: part.container.y });
  }

  /** A part's ART box at its child angle (unturned when it has none): the handle layout only (legality uses `legalShape`, the body). */
  private placedShape(part: PartView, angle = this.viewAngle(part)): Shape {
    const shape = rectShape(part.artW, part.artH);
    return angle ? rotatePolygonShape(shape, angle) : shape;
  }

  /** The angle a placed part is drawn and built at: the child's angle, else a far drop's decor angle (AC-36), else none. */
  private viewAngle(part: PartView): number | undefined {
    return this.partAngle.get(part.def.id) ?? this.fixedAngle.get(part.def.id);
  }

  /**
   * A part's legality shape at `at` (AC-35, bug (a) of #237): its PHYSICS body (`bodyShapeFor`: the ramp polygon mirrored when flipped and
   * turned, the plank's `len` x `thickness` rect turned, the spring's axis-aligned base), built from the entry it maps to; the art box
   * only for a kind without a known body. `taken`: the sockets already filled (a dragged part maps to the nearest free typed entry).
   */
  private legalShape(part: PartView, at: Point, angle = this.viewAngle(part), flipped = part.flipped, taken?: ReadonlySet<string>): Shape {
    const socketId = part.socketId === null ? null : (this.freeTarget.get(part.socketId) ?? part.socketId);
    return bodyShapeFor(this.def, part.def.kind, at, { socketId, taken, flipped, angle }) ?? this.placedShape(part, angle);
  }

  /** The other placed parts as legality obstacles: their bodies where they rest (the dragged / turned / flipped part left out). */
  private placedOthers(except: PartView): Placed[] {
    return [...this.parts.values()]
      .filter((o) => o !== except && o.socketId !== null)
      .map((o) => {
        const at = this.restAt(o);
        return { shape: this.legalShape(o, at), at };
      });
  }

  /** Is `shape` (a pose of `part`) legal at `at`: bounds, fixtures, bells, keep-outs and the other placed parts. */
  private legalAt(part: PartView, at: Point, shape: Shape): boolean {
    return checkPlacement(freeLegalityContext(this.def, shape, this.placedOthers(part), this.freeKeepOuts()), at).ok;
  }

  /** Is `part` legal turned to `angle` where it rests? Its body is checked (AC-35), never its art box. */
  private rotationLegal(part: PartView, angle: number): boolean {
    const at = this.restAt(part);
    return this.legalAt(part, at, this.legalShape(part, at, angle));
  }

  /** Commits a new angle (already legal): the view turns, the Placement is rewritten. */
  private setPartAngle(part: PartView, angle: number): void {
    this.partAngle.set(part.def.id, angle);
    this.tweens.add({ targets: part.container, angle, duration: 140, ease: 'Back.easeOut' });
    playEggSfx('sfx-pop');
    this.syncPlacement();
  }

  /**
   * A tap on the rotate handle: the next snap angle, or on a free part (AC-33) `FREE_TAP_STEP` degrees clockwise (never `nextAngle`: a
   * `[0]` list would never move), if it is legal; else the soft no and the part keeps its angle.
   */
  private stepRotation(): void {
    const part = this.rotateTarget();
    const angles = part ? this.rotationAngles(part) : null;
    if (!part || !angles || this.phase !== 'build' || this.dragging) return;
    const current = this.partAngle.get(part.def.id) ?? angles[0];
    const next = this.rotatesFreely(part) ? freeStepAngle(current) : nextAngle(angles, current);
    if (this.rotationLegal(part, next)) this.setPartAngle(part, next);
    else playEggSfx('sfx-ws-nope');
  }

  /** Shows the rotate handle while a rotatable part is placed and the child builds; re-applied when the pose, angle, phase or scale changes. */
  private syncRotateHandle(): void {
    if (!this.ready || !this.alive) return;
    const part = this.rotateTarget();
    const angle = part ? (this.partAngle.get(part.def.id) ?? 0) : 0;
    const at = part ? this.restAt(part) : null;
    const key = `${part?.def.id},${part?.socketId},${angle},${at?.x},${at?.y},${this.phase},${this.dragging ? 1 : 0},${this.touchScale.toFixed(3)},${part?.artW},${part?.artH}`;
    if (key === this.rotateKey || this.rotateDrag) return;
    this.rotateKey = key;
    const show = Boolean(part && at && this.phase === 'build' && !this.dragging);
    this.rotateLayout =
      show && part && at
        ? handleLayout({
            rotation: { mode: 'angles', snapAngles: this.rotationAngles(part) ?? [] },
            placed: true,
            box: boundingBox({ shape: this.placedShape(part), at }),
            cssPerBoard: this.touchScale,
            corner: this.isFlippable(part) ? 'left' : 'right',
          })
        : null;
    if (!this.rotateLayout || !part) {
      this.rotateHandle?.hide();
      return;
    }
    this.rotateHandle ??= new RotateHandleView(this, 'rotate', {
      onStep: () => this.stepRotation(),
      onDragStart: (p) => {
        const target = this.rotateTarget();
        const angles = target ? this.rotationAngles(target) : null;
        if (!target || !angles || this.phase !== 'build' || this.dragging) return;
        const startAngle = this.partAngle.get(target.def.id) ?? angles[0];
        this.rotateDrag = {
          part: target,
          tracker: createDragAngleTracker({
            angles,
            startAngle,
            center: this.restAt(target),
            startPointer: p,
            isLegal: (a) => this.rotationLegal(target, a),
            free: this.rotatesFreely(target),
          }),
        };
      },
      onDrag: (p) => {
        const drag = this.rotateDrag;
        if (drag) drag.part.container.setAngle(drag.tracker.move(p));
      },
      onDragEnd: () => this.endRotateDrag(),
      onDragLeave: () => this.endRotateDrag(),
    });
    const wasShown = this.rotateHandle.visible;
    this.rotateHandle.show(this.rotateLayout);
    if (!wasShown && !this.rotateHinted) {
      // The handle's first appearance in this level visit (mirrors the flip handle's `flipHinted`): Bip's French instruction, once.
      this.rotateHinted = true;
      this.speakRotateHandleIntro();
    }
  }

  /**
   * Bip's rotate-handle instruction (`ROTATE_HANDLE_INTRO_KEY`, French only), looked up without throwing: silent while the voice lane has
   * not delivered the key or its clip. Queued behind the current clip so it never cuts a word (the part name said at pickup).
   */
  private speakRotateHandleIntro(): void {
    const id = lineIdOf(ROTATE_HANDLE_INTRO_KEY);
    if (id) void this.speakQueued(id, () => this.alive && this.phase === 'build');
  }

  /** The end of a handle drag: the last legal snap angle is kept (the start angle when none was). */
  private endRotateDrag(): void {
    const drag = this.rotateDrag;
    this.rotateDrag = null;
    if (!drag || drag.part.socketId === null) return;
    const angle = drag.tracker.lastLegal();
    if (angle !== this.partAngle.get(drag.part.def.id)) this.setPartAngle(drag.part, angle);
    else drag.part.container.setAngle(angle);
    this.rotateKey = '';
  }

  // ---------------------------------------------------------------- build

  private build(): void {
    this.drawBackdrop();
    if (this.drawsSocketMarkers()) this.drawSockets();
    this.drawLevel();
    this.drawRobot();
    this.drawTrayAndButtons();
    this.drawn = true;
    this.input.on('pointermove', this.onPointerMove, this);
    this.input.on('pointerup', this.onPointerUp, this);
    this.input.on('gameout', this.onPointerUp, this);
    this.restViews();
    this.refreshMarkers();
    this.startAmbient();
    this.startIntro();
  }

  /** Socket markers: a faint ramp outline, dots on the strip slots, dashed circles on the strings; plus the hint glow. */
  private drawSockets(): void {
    for (const socket of this.def.placement.sockets) {
      const kind = socketMarkerKind(socket.type);
      if (kind === 'none') continue; // a free socket has no fixed spot to mark
      const { x, y } = socket.at;
      const outline = this.add.graphics().setDepth(6);
      const glow = this.add.graphics().setDepth(7).setVisible(false);
      if (kind === 'ramp') {
        const pts = RAMP_POLY.map((p) => ({ x: x + p.x, y: y + p.y }));
        outline.lineStyle(4, 0x5b6fd6, 0.55);
        outline.strokePoints(pts as never, true);
        glow.fillStyle(0xfff176, 0.45);
        glow.fillPoints(pts as never, true);
        glow.lineStyle(6, 0xffc400, 1);
        glow.strokePoints(pts as never, true);
      } else if (kind === 'string') {
        outline.setPosition(x, y);
        drawDashedCircle(outline, 26, 0x6b4a2e, 0.9);
        glow.setPosition(x, y);
        glow.fillStyle(0xfff176, 0.5);
        glow.fillCircle(0, 0, 44);
        drawDashedCircle(glow, 34, 0xffc400, 1, 6);
        this.tweens.add({ targets: outline, alpha: 0.45, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      } else {
        outline.setPosition(x, this.stripMarkerY(socket));
        drawDashedCircle(outline, 12, 0x6b4a2e, 0.7, 3);
        glow.setPosition(x, y);
        glow.fillStyle(0xfff176, 0.5);
        glow.fillRoundedRect(-22, -64, 44, 128, 12);
        glow.lineStyle(5, 0xffc400, 1);
        glow.strokeRoundedRect(-22, -64, 44, 128, 12);
      }
      this.tweens.add({ targets: glow, alpha: 0.4, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      // A magnet-off level (AC-37) marks the slot with the part's own tray art at the solution pose instead of the drawn outline.
      const guide = this.guideMarker(socket);
      if (guide) {
        this.tweens.killTweensOf(outline);
        outline.destroy();
      }
      const marker = guide ?? outline;
      marker.setVisible(this.socketMarkersVisible());
      this.markers.set(socket.id, { socket, marker, glow });
    }
  }

  /**
   * Where the hint guide draws a socket's part (AC-37): the solution's pose (`solutionPose`: `at`, `angle`, the variant's flip); without a
   * solution `at` the decor pose (`boardPose`) at the socket centre, as before (L1-L13, L30 until its poses are written).
   */
  private guidePose(view: TrayPartDef, socket: SocketDef, sp: SolutionPose | null): { x: number; y: number; angle: number } {
    if (sp?.at) return { x: sp.at.x, y: sp.at.y, angle: sp.angle ?? 0 };
    const pose = this.boardPose(view, socket.id, socket.at);
    return { x: pose.x, y: pose.y, angle: sp?.angle ?? pose.angle };
  }

  /**
   * A magnet-off level's slot marker (`placement.magnet: false`, AC-37): the solution part's own tray art (already loaded; the art comes
   * from the level data, `partViews()`, because the tray is drawn after the markers) at alpha 0.3 at the solution pose. null elsewhere.
   */
  private guideMarker(socket: SocketDef): Phaser.GameObjects.Container | null {
    if (this.def.placement.magnet !== false) return null;
    const sp = solutionPose(this.def, socket.id);
    const view = sp ? this.partViews().find((d) => d.kind === sp.part) : undefined;
    if (!sp || !view) return null;
    const pose = this.guidePose(view, socket, sp);
    return eggArt(this, view.art, pose.x, pose.y).setDepth(6).setAlpha(0.3).setAngle(pose.angle).setScale(facingOf(view, sp.flipped), 1);
  }

  /** Bip, the robot: the speaker of the goal hint (a tap on him, at any time) and the hint ladder's helper. */
  protected drawRobot(): void {
    const { robot } = this.layout();
    this.robot = createRobot(this, robot.x, robot.y);
    this.robotView = this.robot.container.setDepth(25).setScale(0.55);
    this.robot.startIdleBlinks();
    this.robotWiggle = null;
    this.robotReady = false;
    // The hit area is the container's (invisible, sized by fitRobotHit); a press on Bip never reaches a part (parts have their own pointerdown).
    this.robotView.setInteractive({ useHandCursor: true });
    this.robotView.on('pointerdown', (pointer: Phaser.Input.Pointer) => this.onRobotPress(pointer));
    this.fitRobotHit();
    // Phaser lists a new interactive object for hit tests only at the next pre-update; the read hook reports the rect from then on.
    this.events.once(Phaser.Scenes.Events.UPDATE, () => {
      this.robotReady = true;
    });
  }

  /** Bip's tap target: the art grown invisibly to at least 72 CSS px at the live board scale (in the container's local px), kept on the board. */
  protected fitRobotHit(): void {
    if (!this.robotView?.input?.hitArea) return;
    const art = displaySize('robot');
    const minWorld = minControlHitWorld(this.touchScale);
    const size = robotHitSize(art.w, art.h, this.robotView.scaleX, minWorld);
    this.robotView.setSize(size.w, size.h);
    (this.robotView.input.hitArea as Phaser.Geom.Rectangle).setSize(size.w, size.h);
    // Only the invisible hit is nudged inside the bounds (from Bip's nominal spot, so a resize restores it); his art never moves.
    const sx = Math.abs(this.robotView.scaleX) || 1;
    const sy = Math.abs(this.robotView.scaleY) || 1;
    const { robot, robotHitBounds } = this.layout();
    const at = clampCenteredBoxIn(robot.x, robot.y, size.w * sx, size.h * sy, robotHitBounds ?? BOARD_BOX);
    this.robotHitOffset = { x: at.x - robot.x, y: at.y - robot.y };
    (this.robotView.input.hitArea as Phaser.Geom.Rectangle).setTo(this.robotHitOffset.x / sx, this.robotHitOffset.y / sy, size.w, size.h);
  }

  /** Bip's tap rectangle in page px (the read hook), once he can be tapped. */
  private robotRect(): EggPageRect | null {
    if (!this.robotReady || !this.robotView?.visible) return null;
    const v = this.robotView;
    return boardRectToPage(this, v.x + this.robotHitOffset.x, v.y + this.robotHitOffset.y, v.width * Math.abs(v.scaleX), v.height * Math.abs(v.scaleY));
  }

  /** A short +-5 degree wiggle of Bip; one already running is left alone (taps and Bip's placement never stack tweens). */
  protected wiggleRobot(): void {
    if (this.robotWiggle?.isPlaying()) return;
    this.robotWiggle = this.tweens.add({ targets: this.robotView, angle: { from: -5, to: 5 }, duration: 90, yoyo: true, repeat: 2, onComplete: () => this.robotView.setAngle(0) });
  }

  private drawTrayAndButtons(): void {
    const { tray } = this.layout();
    const play = playButtonPlacement(this.touchScale);
    panel(this, tray.x, tray.y, tray.w, tray.h).setDepth(20);
    this.partDefs = this.partViews();
    for (const item of this.def.tray) {
      const n = this.partDefs.filter((d) => d.kind === item.part).length;
      if (n !== item.count) throw new Error(`Workshop level ${String(this.def.id)}: tray "${item.part}" has ${String(item.count)} in the def but ${String(n)} part views`);
    }
    for (const def of this.partDefs) this.makePart(def);
    this.playBtn = makeButton(this, play.x, play.y, play.w, play.h, BUTTON.play, () => this.onPlay());
    this.playBtn.container.setDepth(60);
    this.tweens.add({ targets: this.playBtn.container, scale: 1.05, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.registerControl('playBtn', this.playBtn);
    // Play's grown 72 CSS px hit can reach into the board's free area at small scales: a press that lands on a part is that part's.
    this.playBtn.setTapGuard((pointer) => this.pressYieldsToPart(pointer));
    // The in-level home button (docs/specs/workshop-features.md AC-19): a 58 CSS px disc with a hit of at least 72 CSS px, re-fitted by refreshTouch.
    const hud = hudHomePlacement(this.touchScale);
    const back = makeButton(this, hud.x, hud.y, hud.disc, hud.disc, BUTTON.home, () => this.goBack(), 0);
    back.container.setDepth(700);
    this.buttons.set('backBtn', back);
  }

  protected makePart(def: TrayPartDef): void {
    const { w, h } = displaySize(def.art);
    const container = eggArt(this, def.art, def.home.x, def.home.y).setDepth(50);
    const part: PartView = { def, container, socketId: null, flipped: def.startFlipped === true, artW: w, artH: h };
    container.setScale(this.traySign(part) * def.trayScale, def.trayScale);
    this.parts.set(def.id, part);
    this.applyHit(part, def.trayScale);
    container.on('pointerdown', (pointer: Phaser.Input.Pointer) => this.onPartDown(part, pointer));
    if (def.traySway) this.tweens.add({ targets: container, angle: 3, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /**
   * Hit area at least `minHit` board px at the current scale (thin parts like the domino get a wider target), and never under
   * 48 CSS px (`touchMin`, world px, from the live board scale). The art keeps its size; the hit is invisible.
   */
  protected applyHit(part: PartView, scale: number): void {
    const c = part.container;
    const k = Math.max(0.1, Math.abs(scale));
    const floor = Math.max(part.def.minHit, this.touchMin);
    c.setSize(hitSide(part.artW, floor / k, 0), hitSide(part.artH, floor / k, 0));
    // Resize the existing hit area in place: removeInteractive + setInteractive in one frame loses the interactive (Phaser
    // queues the removal and nulls the new input on the next pre-update).
    if (c.input?.hitArea) (c.input.hitArea as Phaser.Geom.Rectangle).setSize(c.width, c.height);
    else c.setInteractive({ useHandCursor: true });
  }

  // ---------------------------------------------------------------- touch targets (AC-18)

  /** The scale a part is drawn at right now (tray scale, or 1 on the board and while held). */
  private partScale(part: PartView): number {
    return part.socketId || this.dragging?.part === part ? 1 : part.def.trayScale;
  }

  /**
   * Re-computes the board scale (CSS px per world px: the board is letterboxed, in portrait one world px is fewer CSS px) and
   * grows every invisible hit area to 48 CSS px: tray and placed parts, the buttons and the level's own targets. Called after the
   * build, on every resize (and shortly after, the page lays the canvas out late) and about twice a second as a safety net.
   */
  private refreshTouch(force = false): void {
    // update() ticks this from the first frame; the level's targets only exist once build() drew them (not gated on `ready`: build() runs first).
    if (!this.drawn) return;
    if (!this.alive || !this.game.canvas) return;
    const unit = boardRectToPage(this, 0, 0, 1, 1);
    const s = unit.width;
    if (!Number.isFinite(s) || s <= 0) return;
    if (!force && Math.abs(s - this.touchScale) < 0.002) return;
    this.touchScale = s;
    this.touchMin = minHitWorld(s);
    for (const part of this.parts.values()) this.applyHit(part, this.partScale(part));
    this.fitPlayButton();
    this.fitControlButtons();
    this.fitHomeButton();
    this.fitRobotHit();
    this.refreshLevelTouch();
  }

  /** Registers Play / Continue (any in-level control except home) and fits its hit now, so it is 72 CSS px from its first frame. */
  protected registerControl(key: EggTarget, b: EggButton): void {
    this.buttons.set(key, b);
    b.fitHit(minControlHitWorld(this.touchScale), BOARD_BOX);
  }

  /** Play at the live board scale: at least 60 CSS px tall in portrait, aspect from ui-play.webp, clear of the tray and Bip. */
  private fitPlayButton(): void {
    if (!this.playBtn) return;
    const play = playButtonPlacement(this.touchScale);
    this.playBtn.setArtSize(play.w, play.h);
    this.playBtn.container.setPosition(play.x, play.y);
  }

  /** Play / Continue: invisible hit at least 72 CSS px, its centre nudged so the hit stays fully on the board. The art stays where it is drawn. */
  private fitControlButtons(): void {
    const minWorld = minControlHitWorld(this.touchScale);
    for (const [key, b] of this.buttons) if (key !== 'backBtn') b.fitHit(minWorld, BOARD_BOX);
  }

  /** The in-level home button at the live board scale (AC-19): 58 CSS px disc, hit matches the disc, fully on the board. */
  private fitHomeButton(): void {
    const back = this.buttons.get('backBtn');
    if (!back) return;
    const home = hudHomePlacement(this.touchScale);
    back.setArtSize(home.disc, home.disc);
    back.fitHit(home.hit);
    back.container.setPosition(home.x, home.y);
  }

  /**
   * A press on Bip: a part under it wins (placed parts sit at depth 14, below Bip's 25, so Phaser hands the press to Bip; he picks the
   * part up through `onPartDown` instead), else the goal hint.
   */
  protected onRobotPress(pointer: Phaser.Input.Pointer): void {
    const p = this.worldPoint(pointer);
    const id = this.partIdAt(p.x, p.y);
    if (robotTapYieldsToPart(id, this.phase === 'build' && !this.dragging)) {
      const part = id === null ? undefined : this.parts.get(id);
      if (part) this.onPartDown(part, pointer);
      return;
    }
    this.onRobotTap();
  }

  /**
   * A press on Play whose hit overlaps a part (the same rule as Bip): the part wins, picked up through `onPartDown`,
   * and Play stays silent. True when the press was handed to a part.
   */
  protected pressYieldsToPart(pointer: Phaser.Input.Pointer): boolean {
    const p = this.worldPoint(pointer);
    const id = this.partIdAt(p.x, p.y);
    if (!robotTapYieldsToPart(id, this.phase === 'build' && !this.dragging)) return false;
    const part = id === null ? undefined : this.parts.get(id);
    if (part) this.onPartDown(part, pointer);
    return true;
  }

  /** The part under a press: overlapping hit areas (placed dominoes are 40 px apart) resolve to the nearest CENTRE. */
  private partAt(x: number, y: number, fallback: PartView): PartView {
    const id = this.partIdAt(x, y);
    return (id ? this.parts.get(id) : undefined) ?? fallback;
  }

  /** The id of the part whose hit rect holds the point (nearest centre wins), or null. */
  private partIdAt(x: number, y: number): string | null {
    const cands = [...this.parts.values()].map((p) => ({ id: p.def.id, x: p.container.x, y: p.container.y, ...this.hitExtent(p.container) }));
    return nearestHit(cands, { x, y });
  }

  /** A part's hit rectangle on the board (unrotated box): width and height swap for a part standing at +-90° (the L4 plank). */
  private hitExtent(c: Phaser.GameObjects.Container): { w: number; h: number } {
    const w = c.width * Math.abs(c.scaleX);
    const h = c.height * Math.abs(c.scaleY);
    return Math.abs(Math.round(c.angle)) % 180 === 90 ? { w: h, h: w } : { w, h };
  }

  // ---------------------------------------------------------------- voice

  /**
   * Requests a manifest voice line (the file, else a chime) at the in-game rate; the speaker animates while it plays (SpeakerAnimator). The voice-chain
   * player passes its own `rate` (gameSpeechRate of the same speed), which overrides the request's.
   */
  protected speak(lineId: string, rate?: number): Promise<boolean> {
    const built = eggSpeechRequest(lineId, 'game', this.speed.gameSpeed);
    if (!built) return Promise.resolve(false);
    const request = rate === undefined ? built : { ...built, rate };
    return this.context.audio.play(request).catch(() => false);
  }

  /** Who is speaking `request` and which drawn characters show it (the speaker animation); null for a narrator or an unknown speaker. */
  private resolveSpeaker(request: SpeechRequest): SpeakerResolution | null {
    if (!this.alive) return null;
    const who = speakerOfLine(request.lineId);
    const targets = this.speakerTargets(who).filter((t) => t.scene !== undefined);
    return targets.length > 0 ? { character: who, targets } : null;
  }

  /** The line a drawn character is speaking right now (the read hook), or null. */
  protected speakingNow(): SpeakerSnapshot | null {
    return this.speakers?.speaking() ?? null;
  }

  /** A manifest voice line queued behind the current clip and the lines queued before it (AudioManager.playQueued): it never cuts or overlaps a line, and an interrupt (Play, a tap on Bip, leaving) drops it. */
  protected speakQueued(lineId: string, shouldStart?: () => boolean): Promise<boolean> {
    const request = eggSpeechRequest(lineId, 'game', this.speed.gameSpeed);
    if (!request) return Promise.resolve(false);
    return this.context.audio.playQueued(request, undefined, shouldStart).catch(() => false);
  }

  /** The intro (def.vo.intro; never cut by a drag; Play and a tap on Bip cut it, so does leaving). */
  protected startIntro(): void {
    void this.voice
      .play(this.def.vo.intro)
      .catch(() => undefined)
      .then(() => {
        this.introDone = true;
      });
  }

  /** The intro is over for the hook; its chain itself is cut by the player's epoch (Play: `voice.cancel()`, a tap on Bip: `voice.onEar`). */
  private cutIntro(): void {
    this.introDone = true;
  }

  /**
   * A tap on Bip (the ear button's replacement, decided by Maor 2026-12-01): he wiggles and helps, at any time. The help ladder is French,
   * French (`def.vo.help`), then Hebrew (`def.vo.ear`) from the 3rd tap (French-first, Maor 2026-12-05). Not a failed-run ladder step: the
   * failed-run counter and the ladder pointer are untouched.
   */
  protected onRobotTap(): void {
    if (!this.alive || this.phase === 'success') return;
    playEggSfx('sfx-robot-beep-2');
    this.wiggleRobot();
    this.cutIntro();
    // Stale every running chain BEFORE the goal line cuts its clip: the cut clip settles, and the chain must not ask for its next line.
    // The id-based fail chain through the scene's epoch; the keyed intro chain through the player, which then plays only the goal line.
    this.voiceEpoch.bump();
    void this.voice.onEar(helpKeyFor(this.def.vo, this.robotTaps++)).catch(() => undefined);
  }

  /** Plays the lines one after another, each on the previous clip's end; a new Play (stopAll) or leaving the scene ends the chain. */
  private playVoices(ids: string[]): Promise<void> {
    const token = this.runToken;
    const sameEpoch = this.voiceEpoch.capture();
    return playChain(ids, (id) => this.speak(id), () => this.alive && token === this.runToken && sameEpoch());
  }

  /**
   * The finale's lines (manifest ids) through the one finale queue: after `leadInMs` (the level's finale sounds), each line
   * `voiceGapMs` after the previous clip ended; stops when the scene restarts or leaves.
   */
  protected playFinaleVoices(finale: WinFinaleHook, token: number, leadInMs = 0): Promise<void> {
    return playFinaleQueue(finale.voices, { leadInMs, gapMs: finale.voiceGapMs }, (id) => this.speak(id), delay, () => this.alive && token === this.runToken);
  }

  // ---------------------------------------------------------------- dragging

  protected worldPoint(pointer: Phaser.Input.Pointer): Phaser.Math.Vector2 {
    return this.cameras.main.getWorldPoint(pointer.x, pointer.y);
  }

  /** The shown handle whose hit square holds `p` (board px): the rotate handle first, then the flip handle; null when none. */
  private handleAt(p: Point): RotateHandleView | null {
    if (this.rotateHandle?.visible && pointInHandle(this.rotateLayout, p)) return this.rotateHandle;
    if (this.flipHandle?.visible && pointInHandle(this.flipLayout, p)) return this.flipHandle;
    return null;
  }

  private onPartDown(part: PartView, pointer: Phaser.Input.Pointer): void {
    if (this.phase !== 'build' || this.dragging) return;
    const p = this.worldPoint(pointer);
    // Bug (c) guard: a press inside a shown handle's hit square is the handle's (rotate first, then flip), whatever Phaser's hit order.
    const handle = this.handleAt(p);
    if (handle) return handle.pressFrom(pointer);
    this.hideBreakPoint();
    part = this.partAt(p.x, p.y, part);
    this.partNames.onPickup(part.def.id, part.def.kind);
    if (part.socketId && this.isFlippable(part)) this.flipOwnerId = part.def.id;
    if (part.socketId && this.rotationAngles(part)) this.rotateOwnerId = part.def.id;
    this.dragging = { part, dx: part.container.x - p.x, dy: part.container.y - p.y, startX: p.x, startY: p.y, moved: false };
    part.container.setDepth(400);
  }

  /**
   * The flip handle sits on the part's corner, so a press there that turns into a drag must lift the part like any other grab of it:
   * the drag starts at the point where the press began (the part keeps its offset) and follows the live pointer from now on.
   */
  private liftFromHandle(down: { x: number; y: number }, pointer: Phaser.Input.Pointer): void {
    const part = this.flipTarget();
    if (!part || this.phase !== 'build' || this.dragging) return;
    this.hideBreakPoint();
    this.dragging = { part, dx: part.container.x - down.x, dy: part.container.y - down.y, startX: down.x, startY: down.y, moved: false };
    part.container.setDepth(400);
    this.onPointerMove(pointer);
  }

  protected onPointerMove(pointer: Phaser.Input.Pointer): void {
    const drag = this.dragging;
    if (!drag) return;
    const p = this.worldPoint(pointer);
    if (!drag.moved && Math.hypot(p.x - drag.startX, p.y - drag.startY) > DRAG_THRESHOLD) {
      drag.moved = true;
      const { part } = drag;
      // Lifting a placed part opens its socket again; every lifted part is drawn at board size (1:1 with the physics).
      if (part.socketId) this.release(part);
      this.tweens.killTweensOf(part.container);
      // A lifted rotatable part keeps its child angle (AC-31): re-placing it does not reset it to the arrival angle.
      part.container.setAngle(this.partAngle.get(part.def.id) ?? 0).setScale(1.04 * Math.sign(this.boardScaleX(part)), 1.04);
      this.applyHit(part, 1);
    }
    if (drag.moved) drag.part.container.setPosition(p.x + drag.dx, p.y + drag.dy);
  }

  protected onPointerUp(_pointer?: unknown): void {
    const drag = this.dragging;
    if (!drag) return;
    this.dragging = null;
    const { part } = drag;
    if (!drag.moved) {
      // A tap: a placed flippable part (the ramp) flips; any other part just settles.
      part.container.setDepth(part.socketId ? 14 : 50);
      if (part.socketId && this.isFlippable(part)) this.flipPlaced(part);
      return;
    }
    const occupied = new Set(this.occupiedSockets());
    const drop = this.resolveDrop(part, { x: part.container.x, y: part.container.y }, occupied);
    if (drop.accepted) {
      this.lastDrop = { part: part.def.id, accepted: true, reason: null, socketId: drop.socketId };
      if (this.def.placement.mode === 'free') this.freeAt.set(drop.socketId, { x: drop.x, y: drop.y });
      this.place(part, drop.socketId, drop.x, drop.y);
    } else {
      this.lastDrop = { part: part.def.id, accepted: false, reason: drop.reason, socketId: null };
      this.returnToTray(part, drop.reason === 'wrong-part');
    }
  }

  /**
   * Where a released part lands: the one seam between the pointer-up handler and the placement rules (Grok review #2 of PR #127).
   * `placement.mode === 'sockets'` is `resolveSocketDrop` (L20, unchanged); `'free'` is `resolveFreeDropForDef` and never touches the
   * socket resolver. A free-mode def declares one `type: 'free'` socket per tray part copy, the drop is registered under the first free one
   * and its landing point is kept in `freeAt`; `syncPlacement` writes it as the Placement entry's `at` (and `placedAngle(part)` as `angle`),
   * so the world builds the part at the dropped pose (docs/specs/workshop-engine.md AC-29). A free socket draws no marker.
   */
  protected resolveDrop(part: PartView, at: Point, occupied: ReadonlySet<string>): SocketDrop {
    if (this.def.placement.mode === 'free') {
      // Every part is checked with its physics body (AC-35) at its own angle; the dropped part with the angle it arrives at.
      const others = this.placedOthers(part);
      const snaps = this.arrivalSnapAngles(part);
      const arrive = snaps ? angleWhenPlaced(this.partAngle.get(part.def.id), snaps) : undefined;
      // The typed sockets are hint slots with the parent's soft magnet (48 CSS px, magnetRadiusBoard); a def with only free sockets (L1) has
      // none, and `placement.magnet: false` (AC-32) turns it off whatever the parent switch.
      const magnet = { radiusBoard: magnetRadiusBoard(this.touchScale), magnet: this.snapMagnet };
      // The slots the other parts already map to are taken too, so the shape is built from the entry the dropped part will map to (AC-34).
      const shape = this.legalShape(part, at, arrive, part.flipped, new Set([...occupied, ...this.freeTarget.values()]));
      return resolveFreeDropForDef(this.def, { kind: part.def.kind, shape, pose: { angle: arrive, flipped: part.flipped } }, at, occupied, others, this.freeKeepOuts(), magnet);
    }
    return resolveSocketDrop(part.def.kind, { x: at.x, y: at.y }, occupied, this.def.placement.sockets, this.touchMin, {
      magnet: this.snapMagnet,
      cssPerWorld: this.touchScale,
    });
  }

  /** `free` mode: zones where nothing may rest beyond the fixtures and bells (the start object, mechanism envelopes). A level pack overrides it. */
  protected freeKeepOuts(): readonly Placed[] {
    return [];
  }

  /** The sockets taken: where a part sits, plus the typed socket a free-socket part counts as (AC-31; no extra in sockets mode and L01-L03). */
  private occupiedSockets(): string[] {
    const own = [...this.parts.values()].map((p) => p.socketId).filter((s): s is string => s !== null);
    return this.freeTarget.size === 0 ? own : [...own, ...this.freeTarget.values()];
  }

  private release(part: PartView): void {
    if (part.socketId) this.freeAt.delete(part.socketId);
    this.fixedAngle.delete(part.def.id);
    part.socketId = null;
    this.syncPlacement();
  }

  private place(part: PartView, socketId: string, x: number, y: number, duration = 160, ease = 'Back.easeOut'): Phaser.Tweens.Tween {
    part.socketId = socketId;
    if (this.isFlippable(part)) this.flipOwnerId = part.def.id;
    // The arrival angle: any declared `rotation.snapAngles`, also a single entry (a fixed angle, no handle).
    const snaps = this.arrivalSnapAngles(part);
    if (snaps) this.partAngle.set(part.def.id, angleWhenPlaced(this.partAngle.get(part.def.id), snaps));
    if (this.rotationAngles(part)) this.rotateOwnerId = part.def.id;
    part.container.setDepth(14);
    playEggSfx('sfx-pop');
    // Turn to the board facing at once (a flip tween would pass through scale 0 and shrink the hit rect for a moment).
    const facing = this.boardScaleX(part);
    part.container.scaleX = Math.sign(facing) * Math.abs(part.container.scaleX);
    const pose = this.farDropPose(part, socketId, { x, y }) ?? this.boardPose(part.def, socketId, { x, y });
    const tween = this.tweens.add({ targets: part.container, x: pose.x, y: pose.y, angle: this.partAngle.get(part.def.id) ?? pose.angle, scaleX: facing, scaleY: 1, duration, ease });
    this.syncPlacement();
    return tween;
  }

  /**
   * A far drop's rest pose (AC-36): a free-mode part without `rotation` on a `type: 'free'` socket stays EXACTLY where it was dropped and
   * takes the decor angle of the typed socket it maps to (`freeSocketTargets`), kept in `fixedAngle` so the Placement writes it and the
   * body matches the view. null for every other placement (the caller then uses the level's board pose, `boardPose`).
   */
  private farDropPose(part: PartView, socketId: string, at: Point): { x: number; y: number; angle: number } | null {
    this.fixedAngle.delete(part.def.id);
    const socket = this.def.placement.sockets.find((s) => s.id === socketId);
    if (this.def.placement.mode !== 'free' || socket?.type !== 'free' || this.arrivalSnapAngles(part)) return null;
    const typed = freeSocketTargets(this.def, this.madePlacement()).get(socketId);
    const decor = this.boardPose(part.def, typed ?? socketId, at);
    if (decor.angle !== 0) this.fixedAngle.set(part.def.id, decor.angle);
    return { x: at.x, y: at.y, angle: decor.angle };
  }

  /** The sign of a part's x scale on the board: its fixed facing (the L20 scissors face left), else the flip (a flipped ramp points down-left). */
  protected boardScaleX(part: PartView): number {
    return facingOf(part.def, part.flipped);
  }

  /** The x-scale sign of a part waiting in the tray: mirrored when it waits flipped (`startFlipped`). */
  private traySign(part: PartView): number {
    return part.flipped ? -1 : 1;
  }

  private returnToTray(part: PartView, shake: boolean): void {
    const { def } = part;
    // Back in the tray the part KEEPS its child angle and its flip (lead decision, follow-ups to the #251 QA review): the next placement
    // arrives at the same angle and flip. Only Bip's own placement (bipPlace) goes back to the designed angle and flip.
    const kept = poseKeptOnTrayReturn({ flipped: part.flipped, angle: this.partAngle.get(def.id) });
    part.flipped = kept.flipped;
    part.container.setDepth(50);
    this.applyHit(part, def.trayScale);
    this.tweens.add({
      targets: part.container,
      x: def.home.x,
      y: def.home.y,
      scaleX: this.traySign(part) * def.trayScale,
      scaleY: def.trayScale,
      angle: kept.angle,
      duration: shake ? 320 : 220,
      ease: shake ? 'Bounce.easeOut' : 'Back.easeOut',
    });
    this.syncPlacement();
  }

  /**
   * A flip (a tap on the placed part or on the flip handle). A turned part flips as a WORLD mirror (AC-33, lead decision 2026-12-13): its
   * angle is negated, so a turned ramp keeps its steepness. In free mode the mirrored body is checked first (the ramp polygon is not
   * symmetric): an illegal flip plays the soft no and nothing changes. Sockets mode flips as before.
   */
  private flipPlaced(part: PartView): void {
    const next = flipToggle(part.def, part.flipped);
    // The child's angle, else a far drop's decor angle (AC-36): whichever map holds the part's angle is the one negated.
    const angles = this.partAngle.has(part.def.id) ? this.partAngle : this.fixedAngle.has(part.def.id) ? this.fixedAngle : null;
    const angle = angles?.get(part.def.id);
    const turned = angle === undefined || angle === 0 ? angle : normaliseAngle(-angle);
    if (this.def.placement.mode === 'free' && part.socketId) {
      const at = this.restAt(part);
      if (!this.legalAt(part, at, this.legalShape(part, at, turned, next.flipped))) {
        playEggSfx('sfx-ws-nope');
        return;
      }
    }
    part.flipped = next.flipped;
    if (angles && turned !== undefined) angles.set(part.def.id, turned);
    playEggSfx('sfx-pop');
    this.tweens.add({ targets: part.container, scaleX: next.scaleX, ...(turned === undefined ? {} : { angle: turned }), duration: 160, ease: 'Back.easeOut' });
    this.syncPlacement();
  }

  /** Recomputes the Placement from the placed parts and refreshes the socket markers. */
  private syncPlacement(): void {
    const made = this.madePlacement();
    // A part on a free socket counts as its typed socket's part for the fail rules, hints, glow and Bip (AC-31); the same object when nothing maps.
    this.freeTarget = freeSocketTargets(this.def, made);
    this.placement = canonicalFreePlacement(this.def, made);
    this.refreshMarkers();
    this.scheduleTrajectory();
  }

  /** The Placement the placed parts make, before the free-socket mapping (keyed by the socket each part sits in). */
  private madePlacement(): Placement {
    const views = [...this.parts.values()].map((view) => ({ kind: view.def.kind, socketId: view.socketId, flipped: view.flipped, view }));
    const placed = placedPartsOf(this.def, views, this.freeAt, (p) => this.placedAngle(p.view));
    return this.normalizePlacement(configFromPlacements(placed));
  }

  /** A glowing / ghosted socket is satisfied once it holds what an official solution puts there (part and variant). */
  protected glowSatisfied(socketId: string): boolean {
    const put = this.placement[socketId];
    if (!put) return false;
    return this.def.solutions.some((s) => s[socketId]?.part === put.part && s[socketId]?.variant === put.variant);
  }

  private refreshMarkers(): void {
    const taken = new Set(this.occupiedSockets());
    const show = this.socketMarkersVisible();
    if (this.hintGlow && this.glowSatisfied(this.hintGlow)) this.hintGlow = null;
    if (this.ghost && this.glowSatisfied(this.ghost.socketId)) this.setGhost(null);
    for (const [id, m] of this.markers) {
      m.marker.setVisible(show && !taken.has(id));
      m.glow.setVisible(this.hintGlow === id);
    }
  }

  // ---------------------------------------------------------------- hint rungs 4-6 and the break-point marker

  /** Step 5: a translucent ghost of the right part, in the right orientation, pulsing in its socket until it is placed. */
  private setGhost(next: P['ghost']): void {
    if (this.ghostView) {
      this.tweens.killTweensOf(this.ghostView);
      this.ghostView.destroy();
      this.ghostView = null;
    }
    this.ghost = next;
    const socket = next ? this.def.placement.sockets.find((s) => s.id === next.socketId) : undefined;
    const def = next ? this.partDefs.find((d) => d.id === next.partId) : undefined;
    if (!next || !socket || !def) {
      this.ghost = null;
      return;
    }
    // The guide sits at the SOLUTION pose (AC-37: a free level's right pose), else the decor pose at the socket centre (as before).
    const pose = this.guidePose(def, socket, solutionPose(this.def, socket.id));
    const view = eggArt(this, def.art, pose.x, pose.y).setDepth(13).setAlpha(0.5).setAngle(pose.angle);
    view.setScale(facingOf(def, flippedFor(this.def, def.kind, next.orientation)), 1);
    this.tweens.add({ targets: view, alpha: 0.22, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.ghostView = view;
  }

  /** Step 6: Bip places ONE correct part, tweening it from the tray (or from the wrong socket it frees first) into the socket. */
  private bipPlace(next: NonNullable<P['bip']>, run: number): void {
    const part = this.parts.get(next.partId);
    const socket = this.def.placement.sockets.find((s) => s.id === next.socketId);
    if (!part || !socket) return;
    this.hideBreakPoint();
    // Snapshot the free-socket mapping BEFORE any release: a release recomputes it (syncPlacement), and a freed typed socket could
    // re-map another free-socket part, which would then be evicted although it was not on the target.
    const freeTarget = this.freeTarget;
    if (part.socketId) this.release(part);
    // Evict any other occupant of the target socket back to the tray so two parts never stack (a decoy, or a fixed-facing wrong variant nextNeeded skipped).
    for (const other of this.parts.values()) {
      if (other !== part && other.socketId !== null && (freeTarget.get(other.socketId) ?? other.socketId) === socket.id) {
        this.release(other);
        this.returnToTray(other, false);
      }
    }
    part.flipped = flippedFor(this.def, part.def.kind, next.orientation);
    this.partAngle.delete(part.def.id); // Bip places the designed (arrival) angle, never the child's turn
    this.tweens.killTweensOf(part.container);
    part.container.setAngle(0);
    this.applyHit(part, 1);
    const { x, y } = socket.at;
    // Free mode: the release above dropped the part's pose; the pose Bip chose must reach the Placement (place() -> syncPlacement).
    notePlacedPose(this.def.placement.mode, this.freeAt, socket.id, { x, y });
    this.bipSlide = { part, tween: this.place(part, socket.id, x, y, BIP_PLACE_MS, 'Sine.easeInOut'), x, y };
    this.bipPlaced.push({ part: part.def.id, socketId: socket.id, run });
    this.wiggleRobot();
  }

  /** Play stops Bip's slide: the part is put on its socket centre at once, so nothing is still moving into a socket during the run. */
  private finishBipSlide(): void {
    const slide = this.bipSlide;
    this.bipSlide = null;
    if (!slide?.tween.isPlaying()) return;
    slide.tween.stop();
    const pose = this.boardPose(slide.part.def, slide.part.socketId ?? '', { x: slide.x, y: slide.y });
    slide.part.container.setPosition(pose.x, pose.y).setAngle(this.partAngle.get(slide.part.def.id) ?? pose.angle).setScale(this.boardScaleX(slide.part), 1);
  }

  /** The pulsing circle where the chain first stopped; cosmetic. */
  private showBreakPoint(bp: BreakPoint | null): void {
    this.hideBreakPoint();
    if (!bp) return;
    this.breakPoint = bp;
    const g = this.add.graphics().setDepth(16).setPosition(bp.x, bp.y);
    g.fillStyle(0xff7043, 0.18);
    g.fillCircle(0, 0, BREAK_RADIUS);
    g.lineStyle(7, 0xff7043, 0.95);
    g.strokeCircle(0, 0, BREAK_RADIUS);
    this.tweens.add({ targets: g, scale: { from: 0.82, to: 1.12 }, alpha: { from: 1, to: 0.55 }, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.breakView = g;
  }

  private hideBreakPoint(): void {
    this.breakPoint = null;
    if (!this.breakView) return;
    this.tweens.killTweensOf(this.breakView);
    this.breakView.destroy();
    this.breakView = null;
  }

  // ---------------------------------------------------------------- trajectory preview (ladder step 4 and later)

  /** Turns the preview on (from the 4th failure) and draws the path of the current setup at once. */
  private enableTrajectory(): void {
    this.trajectoryOn = true;
    this.refreshTrajectory();
  }

  /** The board changed: redraw the path once she stops touching it (debounced, never every drag frame). */
  private scheduleTrajectory(): void {
    if (!this.trajectoryOn || !this.alive) return;
    this.trajectoryTimer?.remove(false);
    this.trajectoryTimer = this.time.delayedCall(TRAJ_DEBOUNCE_MS, () => {
      this.trajectoryTimer = null;
      if (!this.alive || !this.trajectoryOn) return;
      if (this.dragging) this.scheduleTrajectory();
      else if (this.phase === 'build') this.refreshTrajectory();
    });
  }

  /** The path of the CURRENT placements from a fresh headless world (the same code as Play; cached by config), drawn as soft dots. */
  private refreshTrajectory(): void {
    this.trajectoryTimer?.remove(false);
    this.trajectoryTimer = null;
    this.trajectoryPoints = trajectoryFor(matterLib(), this.def, this.placement);
    const dots = dotsAlong(this.trajectoryPoints, TRAJ_SPACING);
    const g = this.trajectoryView ?? this.add.graphics().setDepth(TRAJ_DEPTH);
    this.trajectoryView = g;
    g.clear();
    dots.forEach((d, i) => {
      const t = dots.length > 1 ? i / (dots.length - 1) : 0;
      const alpha = 0.95 - 0.5 * t;
      g.fillStyle(0xffffff, alpha * 0.6);
      g.fillCircle(d.x, d.y, TRAJ_DOT + 3);
      g.fillStyle(TRAJ_COLOR, alpha);
      g.fillCircle(d.x, d.y, TRAJ_DOT);
    });
    g.setVisible(this.phase === 'build');
  }

  private hideTrajectory(): void {
    this.trajectoryTimer?.remove(false);
    this.trajectoryTimer = null;
    this.trajectoryView?.setVisible(false);
  }

  // ---------------------------------------------------------------- play

  private onPlay(): void {
    if (this.phase !== 'build' || this.dragging || !this.alive) return;
    this.cutIntro();
    // A queued part-name must not start (and then get cut) after Play; drop it before the voice interrupt.
    this.partNames.drop();
    // Ends the keyed intro chain (epoch bump) and silences the voice (stopAll).
    if (this.cancelVoiceOnPlay()) this.voice.cancel();
    this.hideBreakPoint();
    this.hideTrajectory();
    this.finishBipSlide();
    this.ghostView?.setVisible(false);
    this.phase = 'playing';
    this.accumulator = 0;
    this.eventsSeen = 0;
    const token = ++this.runToken;
    this.playBtn.setEnabled(false);
    // A fresh engine for every Play; the settle steps run inside it (invisible: the objects only settle).
    this.restViews();
    this.world?.destroy();
    this.world = new WorkshopWorld(matterLib(), this.def, this.placement);
    this.syncViews(this.world);
    this.onRunStart();
    const releaseIn = this.releaseDelayMs();
    if (releaseIn <= 0) {
      this.releaseWorld();
      return;
    }
    this.time.delayedCall(releaseIn, () => {
      if (!this.alive || token !== this.runToken || !this.world) return;
      this.releaseWorld();
    });
  }

  /** The start object is released (the run is stepped by `update`). */
  private releaseWorld(): void {
    const w = this.world;
    if (!w) return;
    w.release();
    this.onRelease();
    this.consumeEvents();
    this.syncViews(w);
  }

  /** Hands the world's new events to the level, in order. */
  private consumeEvents(): void {
    const w = this.world;
    if (!w) return;
    while (this.eventsSeen < w.events.length) this.onWorldEvent(w.events[this.eventsSeen++]);
  }

  // ---------------------------------------------------------------- run end

  private onRunEnd(): void {
    const w = this.world;
    if (!w || this.phase !== 'playing') return;
    try {
      this.lastRun = { run: { ...w.run }, events: w.events.map((e) => ({ ...e })) };
      if (w.run.result === 'win') this.onWin();
      else this.onFail(w);
    } catch (error) {
      // A level hook or view threw while the run ended: the child must never be stuck (review #9).
      this.recoverToBuild('onRunEnd', error);
    }
  }

  /** A run-time error (step loop, run end): log it once, end the run's callbacks and put the scene back in a playable build phase. */
  private recoverToBuild(where: string, error: unknown): void {
    console.error(`WorkshopScene: ${where} failed; back to the build phase`, error);
    this.runToken++;
    this.resetToBuild(true);
  }

  /**
   * Back to the build phase with Play usable: the part shared by the failure reset and the error recovery. Phase and Play come first, so a
   * throw further down cannot leave the child without a Play button; the world is destroyed last, in its own try/catch. `clearOverlays`
   * (the error path only) also hides the break point and the dotted path; after a normal failure they stay until the next Play.
   */
  private resetToBuild(clearOverlays = false): void {
    this.phase = 'build';
    this.playBtn.container.setVisible(true);
    this.playBtn.setEnabled(true);
    this.restViews();
    if (clearOverlays) {
      this.hideBreakPoint();
      this.hideTrajectory();
    }
    this.ghostView?.setVisible(true);
    try {
      this.world?.destroy();
    } catch (error) {
      console.error('WorkshopScene: destroying the world failed', error);
    }
    this.world = null;
  }

  // ---------------------------------------------------------------- failure

  protected onFail(w: WorkshopWorld): void {
    this.phase = 'feedback';
    this.failedRuns++;
    const reason = w.run.reason ?? this.def.failReasons[0].reason;
    // Every tray part with its variant (the ramp: down-right unflipped, down-left flipped): the engine's next-needed compares variants.
    const parts: PartState[] = [...this.parts.values()].map((p) => {
      const variant = variantOf(this.def, p.def.kind, p.flipped);
      // A part on a free socket counts as sitting in its typed socket (AC-31), so next-needed does not ask for it again.
      const socketId = p.socketId === null ? null : (this.freeTarget.get(p.socketId) ?? p.socketId);
      return variant === undefined ? { id: p.def.id, kind: p.def.kind, socketId } : { id: p.def.id, kind: p.def.kind, socketId, variant };
    });
    const input = this.failInput(w, { failedRuns: this.failedRuns, reason, parts });
    const plan = this.hook<FailPlanHook<unknown, P>>('failPlan').planFailure(input);
    this.hintRung = plan.rung;
    this.setGhost(plan.ghost);
    if (plan.trajectory) this.trajectoryOn = true;
    this.showBreakPoint(chooseBreakPoint(this.def, { reason, events: w.events, placement: w.placement }));
    if (plan.hint) this.hintsGiven++;
    // No buzzer, ever: the level mimes (friends fall asleep again, the capybara), Bip speaks.
    this.onFailFeedback(plan);
    if (plan.feedback.sfx) playEggSfx(plan.feedback.sfx as EggSfx);
    void this.playVoices(plan.voices);
    this.hintGlow = plan.hint?.glow ?? null;
    this.refreshMarkers();
    const token = this.runToken;
    this.time.delayedCall(FEEDBACK_MS, () => {
      if (!this.alive || token !== this.runToken || this.phase !== 'feedback') return;
      this.resetToBuild();
      // Step 4+: the dotted path of the current setup comes back after the run (the 4th failure beeps once for the new dots).
      if (plan.trajectory) {
        this.enableTrajectory();
        if (plan.trajectorySfx) playEggSfx(plan.trajectorySfx as EggSfx);
      }
      // Step 6: Bip places ONE part (never presses Play); the rest stays hers.
      if (plan.bip) {
        if (plan.bipSfx) playEggSfx(plan.bipSfx as EggSfx);
        this.bipPlace(plan.bip, this.failedRuns);
      }
    });
    this.playBtn.setEnabled(false);
  }

  // ---------------------------------------------------------------- win

  /** The mission a win of this level also records (L1: '1.1'); none by default. Read by `onLevelWon`. */
  protected missionId(): string | null {
    return null;
  }

  /**
   * The win seam every level shares: the optional mission is recorded and the Workshop resume level moves to the next available level
   * (docs/specs/home-workshop.md AC-15) in memory and is saved ONCE (`applyLevelWin`), then the scene announces it with `level-won`.
   * `this.progress` becomes the in-memory result. Returns whether the mission was newly completed. A subclass that replaces `onWin` still
   * calls this; one that only needs a mission overrides `missionId`.
   */
  protected onLevelWon(): boolean {
    const won = applyLevelWin(window.localStorage, this.profileId, this.def.id, this.missionId(), undefined, this.fromHub);
    this.progress = won.progress;
    this.events.emit('level-won', { level: this.def.id });
    return won.newlyCompleted;
  }

  /** Cut the current VO chain (intro or Bip goal hint) and silence the voice channel. */
  protected cancelVoice(): void {
    this.voice.cancel();
  }

  protected onWin(): void {
    // Drop a queued part-name so it cannot start after the hint ends, then cut an in-flight Bip goal hint so it cannot overlap the bell / town-wake / finale VO.
    this.partNames.drop();
    this.cancelVoice();
    this.phase = 'success';
    this.onLevelWon();
    const token = ++this.runToken;
    // The win screen has no Play: hidden (not just dimmed), so Continue cannot be confused with it and no second run starts.
    this.playBtn.setEnabled(false);
    this.playBtn.container.setVisible(false);
    this.tweens.killTweensOf(this.playBtn.container);
    this.setGhost(null);
    this.hintGlow = null;
    this.refreshMarkers();
    this.playFinale(token);
  }

  // ---------------------------------------------------------------- leaving

  /** Re-read this profile's save (the parent's progress reset). */
  reloadProgressFromStorage(): void {
    if (!this.profileId) return;
    this.progress = loadProgress(window.localStorage, this.profileId);
  }

  protected goHub(): void {
    this.context.sfx.tap();
    transitionTo(this, 'MysteryEggScene', { style: 'fade' });
  }

  protected goBack(): void {
    this.context.sfx.tap();
    transitionTo(this, 'MysteryEggScene', { style: 'fade' });
  }

  // ---------------------------------------------------------------- read-hook plumbing (?e2e=1; reads only)

  /** Page-px rectangles of the visible, ready HUD buttons and Bip's tap target (`robot`). */
  protected buttonRects(): Partial<Record<EggTarget, EggPageRect>> {
    const rects: Partial<Record<EggTarget, EggPageRect>> = {};
    for (const [target, b] of this.buttons) {
      if (b.ready && b.container.visible) rects[target] = boardRectToPage(this, b.container.x + b.hitOffsetX, b.container.y + b.hitOffsetY, b.hitWidth, b.hitHeight);
    }
    const robot = this.robotRect();
    if (robot) rects.robot = robot;
    return rects;
  }

  /** Page rect of the DRAWN home disc (the hook's `drawnRects.backBtn`; `rects.backBtn` is its hit). Reads only. */
  protected drawnRects(): { backBtn?: EggPageRect } {
    const back = this.buttons.get('backBtn');
    return back?.ready && back.container.visible ? { backBtn: boardRectToPage(this, back.container.x, back.container.y, back.width, back.height) } : {};
  }

  /** Every tray part: its view, its page rectangle (hit area) and whether it waits at home in the tray. */
  protected partSnapshots(): Array<{ part: PartView; rect: EggPageRect; inTray: boolean }> {
    return [...this.parts.values()].map((part) => {
      const c = part.container;
      const { w, h } = this.hitExtent(c);
      const rect = boardRectToPage(this, c.x, c.y, w, h);
      const atHome = Math.abs(c.x - part.def.home.x) < 2 && Math.abs(c.y - part.def.home.y) < 2;
      return { part, rect, inTray: !part.socketId && this.dragging?.part !== part && atHome };
    });
  }

  /** Every socket of the def: what sits in it, whether it glows, and its drop zone's page rectangle. */
  protected socketSnapshots(): Array<{ socket: SocketDef; occupiedBy: string | null; glowing: boolean; rect: EggPageRect }> {
    const taken = new Map<string, string>();
    for (const part of this.parts.values()) if (part.socketId) taken.set(part.socketId, part.def.id);
    return this.def.placement.sockets.map((socket) => {
      const zone = socketZoneSize(socket.type, this.touchMin);
      const rect = boardRectToPage(this, socket.at.x, socket.at.y, zone.w, zone.h);
      return { socket, occupiedBy: taken.get(socket.id) ?? null, glowing: this.hintGlow === socket.id, rect };
    });
  }

  /** The current run (copied), else the last finished one, else an idle run. */
  protected runSnapshot(): RunSnapshot {
    const w = this.world;
    return {
      run: w ? { ...w.run } : (this.lastRun?.run ?? { state: 'idle', result: null, reason: null, endStep: null }),
      events: w ? w.events.map((e) => ({ ...e })) : (this.lastRun?.events ?? []),
    };
  }

  protected flipHandleInfo(): { visible: boolean; rect: EggPageRect | null; artInUse: boolean } {
    return {
      visible: this.flipHandle?.visible ?? false,
      rect: this.flipHandle?.visible && this.flipLayout ? boardRectToPage(this, this.flipLayout.x, this.flipLayout.y, this.flipLayout.w, this.flipLayout.h) : null,
      artInUse: this.flipHandle?.artInUse ?? false,
    };
  }

  /** The rotate handle for the read hook (AC-31): shown, its page rect (CSS px) and whether Gemini's art is drawn. */
  protected rotateHandleInfo(): { visible: boolean; rect: EggPageRect | null; artInUse: boolean } {
    return {
      visible: this.rotateHandle?.visible ?? false,
      rect: this.rotateHandle?.visible && this.rotateLayout ? boardRectToPage(this, this.rotateLayout.x, this.rotateLayout.y, this.rotateLayout.w, this.rotateLayout.h) : null,
      artInUse: this.rotateHandle?.artInUse ?? false,
    };
  }

  protected trajectoryInfo(): ReturnType<typeof trajectoryInfoOf> {
    return trajectoryInfoOf(this.trajectoryPoints, this.trajectoryView?.visible === true);
  }
}
