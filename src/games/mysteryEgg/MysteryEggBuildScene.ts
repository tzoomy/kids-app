// Mystery Egg mission 1.1 = Workshop level L1 (docs/specs/mystery-egg.md, docs/specs/workshop-engine.md AC-28): a thin subclass of the generic
// WorkshopScene driven by `LEVELS[1]`. The ball and the ramp live in a WorkshopWorld built fresh for every Play from the Placement
// `{ 'ramp-slot': { part: 'ramp', at, angle } }`; outside a run the ball view is parked on the shelf. The base class's socket/free pipeline
// is not used for drags: L1 keeps its own pointer handling (grab pads, one-finger guard, drop-time restore on rejection) and its own drop
// rules (`resolveL1Drop`, through the `resolveDrop` override), and writes the ramp's placement entry on every commit.
// This file holds what is L1 story and input: the intro overlay, the help ladder's scene half, the near-miss line, the success sequence
// (`l1-win-finale` timings), the e2e read hook. Drawing lives in workshop/l1Views.ts and workshop/l1Success.ts.
import Phaser from 'phaser';
import { floatIdle } from '../../anim/tweens';
import { displaySize } from './assets';
import { eggArt } from './art';
import { boardRectToPage } from './boardView';
import { playEggSfx, type EggSfx } from './eggSound';
import { eggAvailability } from './voiceProvider';
import { BALL, BALL_ART_SCALE, BELL, RAMP_SLOT, TRAY } from './layout';
import { eggLevel, litHearts, recordMissionAndSave, saveProgress } from './progress';
import { advanceAfterWin } from './workshopLevels';
import { ROBOT_TAP_LINE_ID, isNearMiss } from './run';
import type { PartKind } from './snap';
import type { EggTarget, MysteryEggInfo } from './types';
import { IntroVoice, type VoiceAction } from './introVoice';
import { eggSpeechRequest, voicePlayMode } from './speech';
import { showContinueAfterVoice } from './successTiming';
import { armReadyFlag, resetReadyFlag } from './readyFlag';
import { drawArrowIcon, goalCard, makeButton, speechCue, type EggButton } from './ui';
import type { BaseFailInput, FailPlanHook, IntroHook } from './workshop/engine/hooks/sceneHooks';
import type { Point, SocketDrop } from './workshop/engine/placement/sockets';
import type { WorkshopWorld } from './workshop/engine/world';
import { REJECT_HALO, REJECT_SHAKE, dropFeedback, type RejectCue } from './workshop/freePlacement/dropFeedback';
import { padsFor, pickPart, robotPressAction } from './workshop/freePlacement/grabPad';
import { floatingRampShadow, resolveL1Drop, type L1DropResult } from './workshop/freePlacement/l1Board';
import { createLevelMarkers, type LevelMarkers } from './workshop/freePlacement/levelMarkers';
import { alwaysShowMarkers } from './workshop/freePlacement/markerSetting';
import { createPointerGuard } from './workshop/freePlacement/pointerGuard';
import { restoreAfterRejection } from './workshop/freePlacement/restore';
import { BOARD_WIDTH, displayScale, magnetRadiusBoard } from './workshop/freePlacement/scale';
import { L1Rotate } from './workshop/l1Rotate';
import { CAT_POS, CAT_SCALE, buildIntroLayer, drawHalo, drawL1Board, makeHintPointer, makeSlotGlow, playRejectCue } from './workshop/l1Views';
import { celebrate, showSuccessPanel, wakeCat } from './workshop/l1Success';
import { LEVELS } from './workshop/levels';
import { L1_RAMP_SOCKET, l1Placement } from './workshop/levels/l1';
import type { L1FailPlan, L1WinFinale } from './workshop/levels/l1.hooks';
import { WorkshopScene, type PartView, type TrayPartDef, type WorkshopLayout } from './workshop/WorkshopScene';

const MISSION_ID = '1.1';
/** Mission 1.1 is Workshop level L1 (the marker band and the attempt counter are per level number). */
const LEVEL_NO = 1;
const RAMP_STATE = 'down-right';
/** The ball and the bell are decoys (they return to the tray); the ramp is the one part the child places. Manifest sizes: ball 64, ramp 240x140, bell 96x110; tray parts are drawn larger (big touch targets). */
const PARTS: readonly TrayPartDef[] = [
  { id: 'ball', kind: 'ball', art: 'part-ball', home: { x: 340, y: 722 }, trayScale: 1.6, minHit: 48 },
  { id: 'ramp', kind: 'ramp', art: 'part-ramp', home: { x: 540, y: 722 }, trayScale: 0.95, minHit: 48 },
  { id: 'bell', kind: 'bell', art: 'part-bell', home: { x: 740, y: 722 }, trayScale: 1.1, minHit: 48 },
];
const BALL_SCALE = BALL_ART_SCALE;
const BELL_SCALE = (BELL.radius * 2 + 8) / displaySize('part-bell').w;
const ROBOT_POS = { x: 1170, y: 660 } as const;
const PLAY_POS = { x: 955, y: 725, w: 210, h: 120 } as const;
const HOME_POS = { x: 1218, y: 68, w: 96, h: 96 } as const;
const LAYOUT: WorkshopLayout = { tray: TRAY, play: PLAY_POS, home: HOME_POS, robot: ROBOT_POS };
/** A failed run: the ball goes back to the shelf and Play comes back after this long. */
const RESET_AFTER_FAIL_MS = 350;

/** The pointer a Phaser input event carries (pointerup), or null (gameout passes a time, not a pointer). */
function pointerIdOf(arg: unknown): number | null {
  if (typeof arg === 'object' && arg !== null && typeof (arg as { id?: unknown }).id === 'number') return (arg as { id: number }).id;
  return null;
}

export class MysteryEggBuildScene extends WorkshopScene<L1FailPlan> {
  private introVoice = new IntroVoice();
  private catView!: Phaser.GameObjects.Container;
  private bellView!: Phaser.GameObjects.Container;
  private ballView!: Phaser.GameObjects.Container;
  private bunnyView!: Phaser.GameObjects.Container;
  private slotGlow!: Phaser.GameObjects.Container;
  private hintPointer: Phaser.GameObjects.Container | null = null;
  private hintActive = false;
  /** Free placement (docs/specs/workshop-free-placement.md): the shared marker policy + attempt counter for this level. */
  private levelMarkers!: LevelMarkers;
  /** Where the ramp stands (art centre, board px) while it is placed on the board; null while it is in the tray. */
  private rampPose: { x: number; y: number } | null = null;
  /** The ramp's committed angle (degrees, clockwise): the model (the placement entry carries it); the container's rotation follows it (a tween is cosmetic). */
  private rampAngle = 0;
  /** The ramp's rotate handle (workshop/l1Rotate.ts): only shown when the e2e fixture seeds snap angles; the real L1 ramp cannot turn. */
  private readonly rotate: L1Rotate = new L1Rotate({
    scene: this,
    isReady: () => this.ready,
    cssPerBoard: () => this.cssPerBoard(),
    pose: () => this.rampPose,
    angle: () => this.rampAngle,
    canTurn: () => this.phase === 'build' && !this.dragging,
    rampView: () => this.parts.get('ramp')?.container,
    commitAngle: (angle) => this.commitAngle(angle),
    showRejectCue: (cue) => this.showRejectCue(cue),
  });
  /** Where the dragged ramp was lifted from (its last legal spot), for the drop-time restore. */
  private dragOrigin: { x: number; y: number; slotId: string | null } | null = null;
  private rampShadow!: Phaser.GameObjects.Graphics;
  /** The halo shown around the ramp while it is held over a spot that would be rejected (a placeholder of `fx-reject-halo`). */
  private rampIllegal!: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
  private haloPulse: Phaser.Tweens.Tween | null = null;
  /** The delivered `shadow-ramp-float` art under a floating ramp (null while the art is missing: the code-drawn ellipse is used). */
  private shadowArt: Phaser.GameObjects.Image | null = null;
  private shadowShown = false;
  private puffsRequested = 0;
  /** One drag belongs to the pointer that started it (a second finger is ignored). */
  private readonly pointerGuard = createPointerGuard();
  private introLayer: Phaser.GameObjects.Container | null = null;
  private continueBtn: EggButton | null = null;
  /** Cancels the pending Continue timers (successTiming.ts); cleared on shutdown so nothing fires after leaving. */
  private cancelContinue: (() => void) | null = null;
  private featherArrived = false;
  /** The egg level the success panel starts from (this run's level before the save). */
  private panelLevel = 0;
  /** Closest the ball centre came to the bell centre in this run (the near-miss line). */
  private minBellDistance = Infinity;

  constructor() {
    super({ key: 'MysteryEggBuildScene', def: LEVELS[1] });
  }

  // ---------------------------------------------------------------- template methods: setup

  /** The prototype's art (the loader's default list for mission 1.1). */
  protected artIds(): undefined {
    return undefined;
  }

  protected boardColor(): string {
    return '#f1dcc2';
  }

  protected layout(): WorkshopLayout {
    return LAYOUT;
  }

  protected partViews(): readonly TrayPartDef[] {
    return PARTS;
  }

  protected startPhase(): 'intro' {
    return 'intro';
  }

  /** L1 draws its own slot glow (the wedge) and hint pointer, not the generic socket markers. */
  protected drawsSocketMarkers(): boolean {
    return false;
  }

  /** Ready means tappable: Phaser adds a new interactive object to the hit-test list at the scene's next update, and the buttons built
   * above flip their own `ready` on that same event (registered first, so it runs first). When the art loads asynchronously (the loader's DOM
   * callback) a hook poll could otherwise see `ready` one frame before the Go button. The listener goes away if the scene shuts down or is
   * destroyed before that update (armReadyFlag). */
  protected markReady(): void {
    armReadyFlag(this.events, { update: Phaser.Scenes.Events.UPDATE, shutdown: Phaser.Scenes.Events.SHUTDOWN, destroy: Phaser.Scenes.Events.DESTROY }, () => {
      if (!this.alive) return;
      this.ready = true;
      window.__GAME_READY__ = true;
    });
  }

  /** L1's buttons and Bip keep the sizes they always had (no 48 CSS px growth). */
  protected growsHitTargets(): boolean {
    return false;
  }

  /** A request line that is still playing keeps playing through Play (as before the migration). */
  protected cancelVoiceOnPlay(): boolean {
    return false;
  }

  /** The ball is launched in the Play handler itself. */
  protected releaseDelayMs(): number {
    return 0;
  }

  protected resetLevelState(): void {
    resetReadyFlag(window);
    this.levelMarkers = createLevelMarkers({ levelNo: LEVEL_NO, alwaysShow: alwaysShowMarkers(this.context.store.getState().settings) });
    this.hintPointer = null;
    this.hintActive = false;
    this.rampPose = null;
    this.rotate.reset(this.game.registry.get('seedRampAngles') as number[] | null | undefined);
    this.rampAngle = this.rotate.arrivalAngle();
    this.dragOrigin = null;
    this.haloPulse = null;
    this.shadowArt = null;
    this.shadowShown = false;
    this.puffsRequested = 0;
    this.pointerGuard.endAny();
    this.introVoice = new IntroVoice();
    this.introLayer = null;
    this.cancelContinue?.();
    this.cancelContinue = null;
    this.continueBtn = null;
    this.featherArrived = false;
    this.panelLevel = 0;
    this.minBellDistance = Infinity;
  }

  protected onShutdown(): void {
    this.cancelContinue?.();
    this.cancelContinue = null;
    this.levelMarkers.leaveLevel();
    this.rotate.destroy();
    this.input.off('pointerdown', this.onPointerDown, this);
    this.pointerGuard.endAny();
    this.context.audio.stopAll();
  }

  // ---------------------------------------------------------------- build

  protected drawBackdrop(): void {
    drawL1Board(this);
  }

  protected drawLevel(): void {
    // Cat, bell, ball (the ball is parked on the shelf; during a run it follows the world's ball body).
    this.catView = eggArt(this, 'cat-asleep', CAT_POS.x, CAT_POS.y).setDepth(10).setScale(CAT_SCALE);
    this.tweens.add({ targets: this.catView, scaleY: CAT_SCALE * 1.025, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.bellView = eggArt(this, 'part-bell', BELL.x, BELL.y).setDepth(12).setScale(BELL_SCALE);
    this.ballView = eggArt(this, 'part-ball', BALL.x, BALL.y).setDepth(30).setScale(BALL_SCALE);
    this.slotGlow = makeSlotGlow(this);
    // Goal card (top-left); the bunny replays the French request at any time (it sits above the intro overlay while the intro is up).
    goalCard(this, 310, 85).setDepth(40);
    this.bunnyView = eggArt(this, 'bunny', 120, 640).setDepth(10).setScale(0.9).setInteractive({ useHandCursor: true });
    this.bunnyView.on('pointerdown', () => this.onBunny());
    this.input.on('pointerdown', this.onPointerDown, this);
  }

  /** Bip at L1's size and place, floating; his tap rectangle is his art (L1 never grew it: far over 48 CSS px). */
  protected drawRobot(): void {
    super.drawRobot();
    this.robotView.setDepth(10).setScale(1.2);
    floatIdle(this, this.robotView, 6, 1600);
  }

  /** A tray part: no per-part hit area (the scene picks by the invisible grab pads, onPointerDown). The ramp carries the reject halo. */
  protected makePart(def: TrayPartDef): void {
    const { w, h } = displaySize(def.art);
    const container = eggArt(this, def.art, def.home.x, def.home.y).setDepth(50).setScale(def.trayScale);
    this.parts.set(def.id, { def, container, socketId: null, flipped: false, artW: w, artH: h });
    if (def.kind !== 'ramp') return;
    // Halo shown while the ramp is held over a spot that would be rejected (overlap); a shape and a pulse, not only a colour. Gemini's
    // `fx-reject-halo` art is the first child of the ramp container; the code-drawn outline is the fallback while it is missing.
    this.rampIllegal = this.hasArt('fx-reject-halo')
      ? this.add.image(0, 0, 'fx-reject-halo').setDisplaySize(REJECT_HALO.w, REJECT_HALO.h)
      : drawHalo(this.add.graphics(), 0, 0);
    this.rampIllegal.setVisible(false);
    container.addAt(this.rampIllegal, 0);
    this.haloPulse = this.tweens.add({ targets: this.rampIllegal, alpha: 0.55, duration: 260, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', paused: true });
    this.rampShadow = this.add.graphics().setDepth(6);
    this.tweens.add({ targets: container, angle: 3, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /** Parts have no hit areas in L1 (see makePart). */
  protected applyHit(_part: PartView, _scale: number): void {}

  /** The ball is parked on the shelf (a fresh board: at the start, before a run and after a failed run). */
  protected restViews(): void {
    this.ballView?.setPosition(BALL.x, BALL.y).setRotation(0);
  }

  /** The ball view follows the world's ball body. */
  protected syncViews(world: WorkshopWorld): void {
    const { position, angle } = world.handle('ball').bodies.ball;
    this.ballView.setPosition(position.x, position.y).setRotation(angle);
  }

  /** Every frame, before the run steps: the rotate handle follows the model. */
  protected onFrame(): void {
    this.rotate.sync(this.phase, this.dragging !== null);
  }

  protected onWorldEvent(): void {}

  protected failInput(_world: WorkshopWorld, base: BaseFailInput): unknown {
    return base;
  }

  /** Unused: `onFail` is L1's own (its reactions are the ball reset and the hint). */
  protected onFailFeedback(): void {}

  protected speechCueFor(lineId: string): void {
    const request = eggSpeechRequest(lineId, 'game', this.speed.gameSpeed);
    if (request?.lang === 'he' || lineId.startsWith('vo-fr-robot')) speechCue(this, this.robotView.x - 90, this.robotView.y - 190);
    else speechCue(this, this.catView.x - 210, this.catView.y - 110);
  }

  // ---------------------------------------------------------------- intro

  protected startIntro(): void {
    this.refreshHintPointer();
    this.showIntro();
  }

  private showIntro(): void {
    this.phase = 'intro';
    const { layer, go } = buildIntroLayer(this, () => this.endIntro());
    this.buttons.set('goBtn', go);
    this.introLayer = layer;
    // The story line first; when it ends the request follows, once (introVoice.ts). Go before that cuts the story and
    // plays the request at build start. The bunny and the robot rise above the dim so they can be tapped during the intro.
    this.bunnyView.setDepth(650);
    this.robotView.setDepth(651);
    this.runVoice(this.introVoice.start());
  }

  /** Turns the sequencer's actions into audio calls. A speak of the story chains `storyEnded` when its promise settles. */
  private runVoice(actions: VoiceAction[]): void {
    const intro = this.hook<IntroHook>('intro');
    for (const action of actions) {
      if (action.type === 'stop') {
        this.context.audio.stopAll();
      } else if (action.lineId === intro.story) {
        void this.speak(intro.story).then(() => {
          if (this.alive) this.runVoice(this.introVoice.storyEnded());
        });
      } else {
        void this.speak(action.lineId);
      }
    }
  }

  /** The bunny: replays the French request at any time, cutting whatever line is playing first. */
  private onBunny(): void {
    if (!this.alive || this.phase === 'success') return;
    this.tweens.add({ targets: this.bunnyView, angle: { from: -4, to: 4 }, duration: 90, yoyo: true, repeat: 2, onComplete: () => this.bunnyView.setAngle(0) });
    this.runVoice(this.introVoice.bunnyTapped());
  }

  private endIntro(): void {
    if (this.phase !== 'intro') return;
    this.context.sfx.tap();
    this.buttons.get('goBtn')?.container.destroy();
    this.buttons.delete('goBtn');
    this.introLayer?.destroy();
    this.introLayer = null;
    this.bunnyView.setDepth(10);
    this.robotView.setDepth(10);
    this.phase = 'build';
    // The request must be heard by the time the build starts, even when Go was tapped before the story ended.
    this.runVoice(this.introVoice.goTapped());
  }

  // ---------------------------------------------------------------- voice and help

  /**
   * Requests a manifest voice line (file if it exists, otherwise a chime) at the in-game rate and shows a speech cue by the
   * speaker. A line interrupts the current clip, except the success line, which queues behind the cat's line (speech.ts).
   */
  protected speak(lineId: string, _rate?: number): Promise<boolean> {
    const request = eggSpeechRequest(lineId, 'game', this.speed.gameSpeed);
    if (!request) return Promise.resolve(false);
    // Any voice other than the intro's own French lines takes the floor: the story must not chain the request after it.
    const intro = this.hook<IntroHook>('intro');
    if (lineId !== intro.story && lineId !== intro.request) this.introVoice.otherVoice();
    const cue = (): void => {
      if (this.alive) this.speechCueFor(lineId);
    };
    if (voicePlayMode(lineId) === 'queue') return this.context.audio.playQueued(request, cue).catch(() => false);
    const done = this.context.audio.play(request).catch(() => false);
    cue();
    return done;
  }

  /** A tap on the robot (replaced the ear button, decided by Maor 2026-12-01): Hebrew help (the goal hint, `vo-he-robot-help-1`) at any time; not a ladder step. */
  protected onRobotTap(): void {
    if (!this.alive) return;
    playEggSfx('sfx-robot-beep-2');
    this.wiggleRobot();
    void this.speak(ROBOT_TAP_LINE_ID);
  }

  /** One rung of the help ladder (the `l1-fail-plan` hook): the goal hint says it in Hebrew; the slot hint adds the pulsing pointer. */
  private showHint(plan: L1FailPlan): void {
    if (!plan.hint) return;
    if (plan.hint.glow) this.hintActive = true;
    if (plan.feedback.sfx) playEggSfx(plan.feedback.sfx as EggSfx);
    void this.speak(plan.hint.lineId);
    this.refreshHintPointer();
  }

  private slotTaken(): boolean {
    return this.parts.get('ramp')?.socketId === L1_RAMP_SOCKET;
  }

  /** A bobbing arrow pulsing at the empty slot; shown only while the slot is empty. */
  private refreshHintPointer(): void {
    // The glow marks the EMPTY slot: it goes away once the ramp sits in it (and comes back if the ramp is lifted).
    // The glow is the marker: drawn per the shared policy (L1 is an early level: always) while the slot is empty.
    this.slotGlow.setVisible(this.levelMarkers.visible() && !this.slotTaken());
    const show = this.hintActive && !this.slotTaken() && this.phase !== 'success';
    if (show && !this.hintPointer) {
      this.hintPointer = makeHintPointer(this);
    } else if (!show && this.hintPointer) {
      this.tweens.killTweensOf(this.hintPointer);
      this.hintPointer.destroy();
      this.hintPointer = null;
    }
  }

  // ---------------------------------------------------------------- dragging

  /** CSS px per board px right now (canvas display scale times the camera zoom); 0.8 when unknown (scale.ts). */
  private cssPerBoard(): number {
    const box = this.game.canvas.getBoundingClientRect();
    return displayScale((box.width / this.scale.width) * BOARD_WIDTH, this.cameras.main.zoom);
  }

  /** The part under the pointer: the invisible grab pads (>= 48 CSS px) that contain it; own box first, then the nearest box edge. */
  private partUnder(pointer: Phaser.Input.Pointer): PartView | undefined {
    const pads = padsFor(
      [...this.parts.values()].map((v) => ({ id: v.def.id, x: v.container.x, y: v.container.y, w: v.container.width * v.container.scaleX, h: v.container.height * v.container.scaleY })),
      this.cssPerBoard(),
    );
    const hit = pickPart(this.worldPoint(pointer), pads);
    return hit ? this.parts.get(hit.id) : undefined;
  }

  /**
   * A press on Bip owns the whole press (the global pointerdown bails when any object is under it): a part lying over him is dragged, as
   * the pad pick would have done, and he stays silent; a bare press, a second finger or any other phase gets the Hebrew goal hint.
   */
  protected onRobotPress(pointer: Phaser.Input.Pointer): void {
    const part = this.partUnder(pointer);
    const action = robotPressAction({ phase: this.phase, dragging: this.dragging !== null, partUnderId: part?.def.id ?? null });
    if (action === 'drag' && part) {
      if (this.pointerGuard.start(pointer.id)) this.startDrag(part, this.worldPoint(pointer));
      return;
    }
    this.onRobotTap();
  }

  private onPointerDown(pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]): void {
    // A press on any interactive object (the buttons, the bunny, Bip) is that object's: Bip's own handler drags a part lying over him.
    if (this.phase !== 'build' || this.dragging || over.length > 0) return;
    const p = this.worldPoint(pointer);
    const part = this.partUnder(pointer);
    // The guard decides first: it refuses a second finger, and only the finger it accepted may lift a part (startDrag has side effects:
    // it removes a placed ramp's pose). startDrag itself cannot refuse, so a started guard always has a drag behind it; the guard is
    // released by onPointerUp (pointerup and gameout) / endAny.
    if (part && this.pointerGuard.start(pointer.id)) this.startDrag(part, p);
  }

  private startDrag(part: PartView, p: Phaser.Math.Vector2): void {
    const isRamp = part.def.kind === 'ramp';
    this.dragOrigin = isRamp && this.rampPose ? { ...this.rampPose, slotId: part.socketId } : null;
    this.dragging = { part, dx: part.container.x - p.x, dy: part.container.y - p.y, startX: p.x, startY: p.y, moved: true };
    if (isRamp && this.rampPose) {
      // Lifting the placed ramp takes its entry out of the placement and opens the slot again.
      part.socketId = null;
      this.rampPose = null;
      this.placement = l1Placement(null, 0);
      this.refreshRampShadow();
      this.refreshHintPointer();
    }
    this.tweens.killTweensOf(part.container);
    part.container.setDepth(400).setAngle(isRamp ? this.rampAngle : 0).setScale(part.def.trayScale * 1.1);
  }

  protected onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.dragging || !this.pointerGuard.owns(pointer.id)) return;
    const p = this.worldPoint(pointer);
    const { part, dx, dy } = this.dragging;
    part.container.setPosition(p.x + dx, p.y + dy);
    if (part.def.kind !== 'ramp') return;
    // Red while the spot would be rejected for an overlap (the tray, outside the playfield, is neutral).
    const would = this.landing('ramp', { x: part.container.x, y: part.container.y });
    this.setHalo(would.kind === 'return' && would.reason !== 'bounds' && would.reason !== 'wrong-part');
  }

  /** Shows or hides the rejection halo; its pulse runs only while it is shown (a hidden halo costs no tween updates). */
  private setHalo(show: boolean): void {
    this.rampIllegal.setVisible(show);
    if (show) this.haloPulse?.resume();
    else {
      this.haloPulse?.pause();
      this.rampIllegal.setAlpha(1);
    }
  }

  /** Only the pointer that holds the drag can end it (pointerup); the pointer leaving the canvas (gameout) ends the drag where the part is. */
  protected onPointerUp(arg?: unknown): void {
    const id = pointerIdOf(arg);
    if (id === null ? this.pointerGuard.endAny() : this.pointerGuard.end(id)) this.finishDrag();
  }

  /**
   * Where a part released at `at` lands: `resolveL1Drop` (the ramp stays where it is legal, the magnet moves it to the slot, an overlap is
   * rejected; the ball and the bell are decoys that return). The full verdict drives the feedback and the restore.
   */
  private landing(kind: PartKind, at: Point): L1DropResult {
    return resolveL1Drop(kind, at, magnetRadiusBoard(this.cssPerBoard()), { magnet: this.snapMagnet, angle: this.rampAngle });
  }

  /**
   * The base's drop seam, answered with the same verdict in the base's coarser `SocketDrop` terms (the base's own pointer-up is replaced
   * by `onPointerUp` / `finishDrag`, which use the full `landing` verdict): the ramp is accepted at its landing point under its one
   * socket; a decoy is `wrong-part`, any illegal spot `too-far` (what the free resolver of the base calls every illegal spot).
   */
  protected resolveDrop(part: PartView, at: Point): SocketDrop {
    const drop = resolveL1Drop(part.def.kind as PartKind, at, magnetRadiusBoard(this.cssPerBoard()), { magnet: this.snapMagnet, angle: this.rampAngle });
    if (drop.kind === 'return') return { accepted: false, reason: drop.reason === 'wrong-part' ? 'wrong-part' : 'too-far' };
    return { accepted: true, socketId: L1_RAMP_SOCKET, x: drop.x, y: drop.y };
  }

  private finishDrag(): void {
    const drag = this.dragging;
    if (!drag) return;
    this.dragging = null;
    const { part } = drag;
    this.setHalo(false);
    const at = { x: part.container.x, y: part.container.y };
    const drop = this.landing(part.def.kind as PartKind, at);
    part.container.setDepth(50);
    const feedback = dropFeedback(drop, at);
    if (feedback.sfx) playEggSfx(feedback.sfx);
    if (drop.kind === 'snap' || drop.kind === 'free') {
      // The ramp stays where it is released (legal), or the magnet moved it to the slot centre.
      if (drop.kind === 'snap') part.socketId = drop.slotId;
      this.placeRamp(part, { x: drop.x, y: drop.y });
      return;
    }
    // Rejected (overlap, out of bounds) or a decoy. The MODEL is restored right now: the ramp is back at its last legal spot (its
    // placement entry again, the slot taken again), or in the tray when it has none. The shake and the slide are cosmetic only, so a
    // re-grab or a Play inside the shake sees the restored state (docs/specs/workshop-free-placement.md AC-15).
    const back = restoreAfterRejection(part.def.kind, this.dragOrigin);
    if (back) {
      if (back.slotId) part.socketId = back.slotId;
      this.commitRamp({ x: back.x, y: back.y });
    }
    const slideBack = (): void => {
      if (back) this.glideRamp(part, { x: back.x, y: back.y });
      else this.slideHome(part, drop.reason === 'wrong-part');
    };
    if (feedback.reject) {
      this.showRejectCue(feedback.reject);
      // A short shake at the rejection point, then the slide back. A re-grab or Play kills this tween (its onComplete never runs).
      this.tweens.add({ targets: part.container, x: at.x + REJECT_SHAKE.px, duration: REJECT_SHAKE.ms / 4, yoyo: true, repeat: 1, ease: 'Sine.easeInOut', onComplete: () => { part.container.x = at.x; slideBack(); } });
      return;
    }
    slideBack();
  }

  /** Is the delivered art `id` loaded (not missing)? Otherwise the code-drawn fallback is used. */
  private hasArt(id: string): boolean {
    return eggAvailability.isReady(id) && this.textures.exists(id);
  }

  private showRejectCue(cue: RejectCue): void {
    this.puffsRequested++;
    playRejectCue(this, cue, this.hasArt('fx-reject-halo'), () => this.alive);
  }

  /** Puts the ramp on the board at `pose` (its placement entry from now on) and eases the view there. */
  private placeRamp(part: PartView, pose: { x: number; y: number }): void {
    this.commitRamp(pose);
    this.glideRamp(part, pose);
  }

  /** The model half of placing the ramp: its pose, its placement entry, its shadow and the hint. Synchronous; the view is `glideRamp`. */
  private commitRamp(pose: { x: number; y: number }): void {
    this.rampPose = pose;
    this.placement = l1Placement(pose, this.rampAngle);
    this.rotate.placed();
    this.refreshRampShadow();
    this.refreshHintPointer();
  }

  /** A legal turn of the placed ramp: the model first (the angle and the world's placement entry, so a Play right after builds it turned). */
  private commitAngle(angle: number): void {
    this.rampAngle = angle;
    if (this.rampPose) this.placement = l1Placement(this.rampPose, angle);
  }

  /** The view half: eases the ramp's container to `pose`. */
  private glideRamp(part: PartView, pose: { x: number; y: number }): void {
    this.tweens.add({ targets: part.container, x: pose.x, y: pose.y, rotation: (this.rampAngle * Math.PI) / 180, scale: RAMP_SLOT.w / part.container.width, duration: 160, ease: 'Back.easeOut' });
  }

  /**
   * The soft shadow under a ramp that floats away from the slot: Gemini's `shadow-ramp-float` art (display 200 x 40, depth 6)
   * centred under it, or the code-drawn ellipse of the same size while the art is missing. Hidden while the ramp is held and
   * when it sits at the slot.
   */
  private refreshRampShadow(): void {
    this.rampShadow.clear();
    this.shadowArt?.setVisible(false);
    this.shadowShown = false;
    const e = this.rampPose ? floatingRampShadow(this.rampPose) : null;
    if (!e) return;
    this.shadowShown = true;
    if (this.hasArt('shadow-ramp-float')) {
      this.shadowArt ??= this.add.image(0, 0, 'shadow-ramp-float').setDisplaySize(e.w, e.h).setDepth(6);
      this.shadowArt.setPosition(e.cx, e.cy).setVisible(true);
      return;
    }
    this.rampShadow.fillStyle(0x3b2a22, e.alpha);
    this.rampShadow.fillEllipse(e.cx, e.cy, e.w, e.h);
  }

  private slideHome(part: PartView, shake: boolean): void {
    const { home, trayScale } = part.def;
    if (part.def.kind === 'ramp') this.rampAngle = this.rotate.arrivalAngle();
    this.tweens.add({
      targets: part.container,
      x: home.x,
      y: home.y,
      scale: trayScale,
      angle: 0,
      duration: shake ? 320 : 220,
      ease: shake ? 'Bounce.easeOut' : 'Back.easeOut',
    });
  }

  // ---------------------------------------------------------------- play

  /** Play: the world is built and the ball released (by the base); finish any shake or slide at once and start the ball's sound. */
  protected onRunStart(): void {
    this.settleParts();
    this.minBellDistance = Infinity;
    playEggSfx('sfx-ball-roll');
  }

  /** Finishes any shake or slide at once: every part sits where the model says (a Play inside the shake window). */
  private settleParts(): void {
    for (const part of this.parts.values()) {
      const c = part.container;
      this.tweens.killTweensOf(c);
      if (part.def.kind === 'ramp' && this.rampPose) c.setPosition(this.rampPose.x, this.rampPose.y).setRotation((this.rampAngle * Math.PI) / 180).setScale(RAMP_SLOT.w / c.width);
      else c.setPosition(part.def.home.x, part.def.home.y).setAngle(0).setScale(part.def.trayScale);
    }
  }

  /** Every step: how close the ball came to the bell (the near-miss line after a failed run). */
  protected onStep(world: WorkshopWorld): void {
    const { position } = world.handle('ball').bodies.ball;
    this.minBellDistance = Math.min(this.minBellDistance, Math.hypot(position.x - BELL.x, position.y - BELL.y));
  }

  /** Records a finished Play in the attempt counter (docs/specs/workshop-free-placement.md AC-07): the ramp is the only kid part. */
  private recordAttempt(goal: boolean): void {
    const pose = this.rampPose;
    this.levelMarkers.recordPlay({
      goal,
      partsOnBoard: pose ? 1 : 0,
      layout: pose ? [{ id: 'ramp', x: pose.x, y: pose.y, state: `${RAMP_STATE}@${this.rampAngle}` }] : [],
    });
    this.refreshHintPointer();
  }

  /**
   * A failed run: no buzzer, no "wrong". The ladder hint (the `l1-fail-plan` hook: 2nd failure the goal hint, 3rd and later the slot hint
   * with the pointer) or the gentle "Presque !"; the parts stay, the ball goes back to the shelf after a short beat and Play comes back.
   */
  protected onFail(w: WorkshopWorld): void {
    this.recordAttempt(false);
    this.failedRuns++;
    const reason = w.run.reason ?? this.def.failReasons[0].reason;
    const plan = this.hook<FailPlanHook<BaseFailInput, L1FailPlan>>('failPlan').planFailure({ failedRuns: this.failedRuns, reason, parts: [] });
    if (plan.hint) this.hintsGiven++;
    this.phase = 'build';
    this.time.delayedCall(RESET_AFTER_FAIL_MS, () => {
      if (!this.alive || this.phase !== 'build') return;
      this.restViews();
      this.world?.destroy();
      this.world = null;
      this.playBtn.setEnabled(true);
    });
    this.playBtn.setEnabled(false);
    if (plan.hint) this.showHint(plan);
    else if (isNearMiss(this.minBellDistance, BALL.radius + BELL.radius)) void this.speak('vo-fr-presque');
  }

  // ---------------------------------------------------------------- success

  /** The L1 win: progress is saved (`onLevelWon`), then the finale. The Play button stays (disabled) under the panel, as before. */
  protected onWin(): void {
    this.recordAttempt(true);
    this.phase = 'success';
    const token = ++this.runToken;
    const before = eggLevel(this.progress);
    const newlyCompleted = this.onLevelWon();
    this.panelLevel = newlyCompleted ? before : eggLevel(this.progress);
    this.refreshHintPointer();
    this.playFinale(token);
  }

  /**
   * The seam where a won level is saved: mission 1.1 is recorded for the profile, then `advanceAfterWin(..., 1)` moves the Workshop
   * resume point to the next available level (L20 today; docs/specs/home-workshop.md AC-15), then the scene announces it with `level-won`.
   * Returns whether the mission was newly completed. Routing stays as before: Continue goes `goHub()` through the hub scene.
   */
  protected onLevelWon(): boolean {
    const saved = recordMissionAndSave(window.localStorage, this.profileId, MISSION_ID);
    // Workshop level 1 won: the Workshop world now resumes at the next available level (docs/specs/home-workshop.md AC-15). Built on the
    // in-memory result, so a blocked storage still shows the earned heart on the success panel.
    this.progress = advanceAfterWin(saved.progress, 1);
    if (this.progress !== saved.progress) saveProgress(window.localStorage, this.profileId, this.progress);
    this.events.emit('level-won', { level: 1 });
    return saved.newlyCompleted;
  }

  /** The `l1-win-finale` script: the bell, the cat wakes, croissants and confetti, the cheer; the success panel at `panelAtMs`. */
  protected playFinale(token: number): void {
    const finale = this.hook<L1WinFinale>('onWin');
    playEggSfx('sfx-bell');
    this.tweens.add({ targets: this.bellView, angle: { from: -14, to: 14 }, duration: 110, yoyo: true, repeat: 5, onComplete: () => this.bellView.setAngle(0) });
    this.time.delayedCall(finale.bellSfxMs, () => playEggSfx('sfx-success'));
    void wakeCat(this, this.catView, () => this.alive, (awake) => {
      this.catView = awake;
    });
    void this.speak(finale.cheerLine);
    this.robot.cheer();
    celebrate(this);
    this.time.delayedCall(finale.panelAtMs, () => {
      if (!this.alive || token !== this.runToken) return;
      showSuccessPanel(this, this.progress, this.panelLevel, {
        alive: () => this.alive,
        onFeatherArrived: () => {
          this.featherArrived = true;
        },
        continueAfterBravo: () => this.continueAfterBravo(finale.bravoLine),
      });
    });
  }

  /** Speaks the Bravo line and shows Continue once it has finished (a missing clip chimes at once; capped, see successTiming.ts). */
  private continueAfterBravo(line: string): void {
    const token = this.runToken;
    this.cancelContinue?.();
    this.cancelContinue = showContinueAfterVoice(this.speak(line), () => {
      this.cancelContinue = null;
      if (this.alive && token === this.runToken) this.addContinue();
    });
  }

  private addContinue(): void {
    if (!this.alive || this.continueBtn) return;
    const btn = makeButton(this, 640, 700, 180, 112, drawArrowIcon, () => this.goHub());
    btn.container.setDepth(1000);
    this.tweens.add({ targets: btn.container, scale: 1.08, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.continueBtn = btn;
    this.buttons.set('continueBtn', btn);
  }

  // ---------------------------------------------------------------- leaving

  protected goHub(): void {
    this.levelMarkers.leaveLevel();
    super.goHub();
  }

  protected goBack(): void {
    this.levelMarkers.leaveLevel();
    super.goBack();
  }

  // ---------------------------------------------------------------- e2e seed (config only)

  /** ?e2e=1 seed: gives the ramp a snap-angle list (the rotate-handle fixture); null restores the fixed ramp. */
  seedRampAngles(angles: number[] | null): void {
    this.rotate.seed(angles);
    if (!this.rampPose) this.rampAngle = this.rotate.arrivalAngle();
  }

  // ---------------------------------------------------------------- e2e read hook

  /** ?e2e=1 read hook: state and page-px rectangles of everything the child can tap or drag. */
  getMysteryEggInfo(): MysteryEggInfo {
    const rects: MysteryEggInfo['rects'] = { ...this.buttonRects() };
    const sized = (c: Phaser.GameObjects.Container): ReturnType<typeof boardRectToPage> => boardRectToPage(this, c.x, c.y, c.width * c.scaleX, c.height * c.scaleY);
    rects.bunny = sized(this.bunnyView);
    rects.slot = boardRectToPage(this, RAMP_SLOT.x, RAMP_SLOT.y, RAMP_SLOT.w, 120);
    const partTarget: Record<string, EggTarget> = { ball: 'partBall', ramp: 'partRamp', bell: 'partBell' };
    const inTray: PartKind[] = [];
    for (const { part, rect, inTray: home } of this.partSnapshots()) {
      rects[partTarget[part.def.kind]] = rect;
      if (home) inTray.push(part.def.kind as PartKind);
    }
    const ballStart = Math.hypot(this.ballView.x - BALL.x, this.ballView.y - BALL.y) < 3;
    return {
      scene: 'MysteryEggBuildScene',
      phase: this.phase,
      ready: this.ready,
      heartsLit: litHearts(this.progress),
      eggLevel: eggLevel(this.progress),
      featherInNest: this.featherArrived,
      failedRuns: this.failedRuns,
      hintsGiven: this.hintsGiven,
      hintVisible: this.hintPointer !== null,
      slotFilled: this.slotTaken(),
      fx: {
        haloVisible: this.rampIllegal?.visible ?? false,
        shadowVisible: this.shadowShown,
        puffs: this.puffsRequested,
        haloArt: this.rampIllegal instanceof Phaser.GameObjects.Image,
        haloPulsing: Boolean(this.rampIllegal?.visible && this.haloPulse?.isPlaying()),
        shadowArt: this.hasArt('shadow-ramp-float'),
      },
      rotate: this.rotate.info(),
      markersVisible: this.levelMarkers.visible(),
      snapMagnet: this.snapMagnet,
      speed: this.speed,
      failedAttempts: this.levelMarkers.failed,
      ramp: this.rampPose ? { x: this.rampPose.x, y: this.rampPose.y, snapped: this.slotTaken() } : null,
      ballAtStart: this.phase !== 'playing' && ballStart,
      partsInTray: inTray,
      rects,
    };
  }
}
