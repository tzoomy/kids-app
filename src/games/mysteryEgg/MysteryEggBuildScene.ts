// Mystery Egg mission 1.1 (docs/specs/mystery-egg.md): intro, build, play, help and success on one Matter.js board.
// Physics (Matter) is enabled for THIS scene only, through the scene config below; other scenes are untouched.
// The simulation is stepped here at a fixed 60 Hz (autoUpdate off), so outcomes do not depend on frame times.
// Logic lives in pure modules: snap.ts (drops), run.ts (outcome, failed runs, hints), machine.ts (bodies), progress.ts.
import Phaser from 'phaser';
import type { AppContext } from '../../game/appContext';
import { setAppScreen } from '../../pwa';
import { transitionTo } from '../../anim/transitions';
import { floatIdle } from '../../anim/tweens';
import { displaySize } from './assets';
import { createRobot, ensureSpriteAnim, ensureSpriteFrames, eggArt, playSpriteOnce, panel, type RobotView } from './art';
import { boardRectToPage, fitBoard } from './boardView';
import { loadEggAssets } from './eggAssetLoader';
import { playEggSfx } from './eggSound';
import { eggAvailability } from './voiceProvider';
import { BALL, BALL_ART_SCALE, BELL, BOARD, FLOOR, TRAY, PIT_WALL, RAMP_POLY, RAMP_SLOT, RIGHT_WALL, SHELF, TABLE, BED, heartSlotCentres } from './layout';
import { Machine, RUN_WATCHER_CONFIG, type MatterLib, type MEngine } from './machine';
import { HEART_SLOT_COUNT, eggLevel, litHearts, loadProgress, recordMissionAndSave, saveProgress, type MysteryEggProgress } from './progress';
import { advanceAfterWin } from './workshopLevels';
import { ROBOT_TAP_LINE_ID, RunWatcher, STEP_MS, createRunTracker, isNearMiss, recordRun, type HintDue, type RunResult, type RunTrackerState } from './run';
import type { PartKind } from './snap';
import type { EggPhase, EggTarget, MysteryEggInfo } from './types';
import { IntroVoice, type VoiceAction } from './introVoice';
import { eggSpeechRequest, voicePlayMode } from './speech';
import { followOrientation } from './orientation';
import { showContinueAfterVoice } from './successTiming';
import { REJECT_HALO, REJECT_PUFF, REJECT_SHAKE, dropFeedback, type RejectCue } from './workshop/freePlacement/dropFeedback';
import { padsFor, pickPart, robotPressAction } from './workshop/freePlacement/grabPad';
import { RAMP_SHAPE, floatingRampShadow, l1RampContext, resolveL1Drop } from './workshop/freePlacement/l1Board';
import { createLevelMarkers, type LevelMarkers } from './workshop/freePlacement/levelMarkers';
import { alwaysShowMarkers } from './workshop/freePlacement/markerSetting';
import { RotateHandleView } from './workshop/rotateHandleView';
import { handleLayout, type HandleLayout } from './workshop/freePlacement/rotateLayout';
import { createDragAngleTracker, levelRotation, nextAngle, dragAngle, type DragAngleTracker, rotatePolygonShape, rotateTo, rotationOf, type PartRotation } from './workshop/freePlacement/rotation';
import { boundingBox } from './workshop/freePlacement/geometry';
import { frameAccumulate, maxStepsPerFrame, speedInfo, type SpeedInfo } from './gameSpeed';
import { isSnapMagnet } from '../../core/storage/schema';
import { createPointerGuard } from './workshop/freePlacement/pointerGuard';
import { restoreAfterRejection } from './workshop/freePlacement/restore';
import { armReadyFlag, resetReadyFlag } from './readyFlag';
import { BOARD_WIDTH, displayScale, magnetRadiusBoard } from './workshop/freePlacement/scale';
import { drawArrowIcon, drawHomeIcon, drawPlayIcon, goalCard, makeButton, speechCue, type EggButton } from './ui';

const MISSION_ID = '1.1';
/** Mission 1.1 is Workshop level L1 (the marker band and the attempt counter are per level number). */
const LEVEL_NO = 1;
const RAMP_STATE = 'down-right';
/** Display scale of each tray part, and its home in the tray (board px). */
// Manifest display sizes (half of the 2x files): ball 64, ramp 240x140, bell 96x110. Tray parts are drawn larger (big touch targets).
const PART_HOME: Record<PartKind, { x: number; y: number; scale: number }> = {
  ball: { x: 340, y: 722, scale: 1.6 },
  ramp: { x: 540, y: 722, scale: 0.95 },
  bell: { x: 740, y: 722, scale: 1.1 },
};
const BALL_SCALE = BALL_ART_SCALE;
const BELL_SCALE = (BELL.radius * 2 + 8) / displaySize('part-bell').w;
const CAT_POS = { x: BED.x + 20, y: 290 } as const;
/** The cat art is drawn at 1.15x; asleep and awake/wake art share the bed line (their bottoms line up). */
const CAT_SCALE = 1.15;
const CAT_BOTTOM = CAT_POS.y + (displaySize('cat-asleep').h * CAT_SCALE) / 2;
const CAT_AWAKE_Y = CAT_BOTTOM - (displaySize('cat-awake').h * CAT_SCALE) / 2;
/** The heart panel in the success view: 1.5x its 1x manifest size. */
const HEART_VIEW = { x: 640, y: 150, scale: 1.5 } as const;
/** The cat wake-up holds its last frame this long before swapping to the awake art. */
const CAT_WAKE_HOLD_MS = 500;
const ROBOT_POS = { x: 1170, y: 660 } as const;
const PLAY_POS = { x: 955, y: 725, w: 210, h: 120 } as const;

interface PartView {
  kind: PartKind;
  container: Phaser.GameObjects.Container;
  /** Slot the part sits in, if any. */
  slotId: string | null;
}

export class MysteryEggBuildScene extends Phaser.Scene {
  private context!: AppContext;
  private profileId = '';
  private progress!: MysteryEggProgress;
  private phase: EggPhase = 'intro';
  private ready = false;
  private alive = false;

  private machine!: Machine;
  private watcher = new RunWatcher(RUN_WATCHER_CONFIG);
  private tracker: RunTrackerState = createRunTracker();
  private accumulator = 0;
  /** Parent settings, read once when the level starts (docs/specs/workshop-features.md): the snap magnet and the game speed. */
  private snapMagnet = true;
  private speed: SpeedInfo = speedInfo('normal');

  private ballView!: Phaser.GameObjects.Container;
  private catView!: Phaser.GameObjects.Container;
  private bellView!: Phaser.GameObjects.Container;
  private robot!: RobotView;
  private robotView!: Phaser.GameObjects.Container;
  /** Bip's running wiggle (a tap): a second one never stacks on it. */
  private robotWiggle: Phaser.Tweens.Tween | null = null;
  /** Bip is in Phaser's hit-test list, so the read hook may report his tap rectangle. */
  private robotReady = false;
  private introVoice = new IntroVoice();
  private bunnyView!: Phaser.GameObjects.Container;
  private slotGlow!: Phaser.GameObjects.Container;
  private hintPointer: Phaser.GameObjects.Container | null = null;
  private hintActive = false;
  private readonly parts = new Map<PartKind, PartView>();
  private readonly occupied = new Set<string>();
  private dragging: { part: PartView; dx: number; dy: number; origin: { x: number; y: number; slotId: string | null } | null } | null = null;
  /** Free placement (docs/specs/workshop-free-placement.md): the shared marker policy + attempt counter for this level. */
  private levelMarkers!: LevelMarkers;
  /** Where the ramp stands (art centre, board px) while it is placed on the board; null while it is in the tray. */
  private rampPose: { x: number; y: number } | null = null;
  /** How the ramp may turn (docs/specs/workshop-features.md): fixed in the real L1, or the e2e fixture's seeded snap angles. */
  private rampRotation: PartRotation = levelRotation(LEVEL_NO, 'ramp');
  /** The ramp's committed angle (degrees, clockwise): the model; the container's rotation follows it (a tween is cosmetic). */
  private rampAngle = 0;
  private rotateHandle: RotateHandleView | null = null;
  private handleNow: HandleLayout | null = null;
  private handleHinted = false;
  /** The angle a tap was just refused at: the next tap moves on from it, so a refusal never traps the child on one angle. */
  private refusedAngle: number | null = null;
  private handleDrag: { startAngle: number; startPointer: { x: number; y: number }; tracker: DragAngleTracker } | null = null;
  private handleKey = '';
  private rampShadow!: Phaser.GameObjects.Graphics;
  /** The halo shown around the ramp while it is held over a spot that would be rejected (a placeholder of `fx-reject-halo`). */
  private rampIllegal!: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
  /** The halo's pulse; paused while the halo is hidden (it only runs while the halo is shown). */
  private haloPulse: Phaser.Tweens.Tween | null = null;
  /** The delivered `shadow-ramp-float` art under a floating ramp (null while the art is missing: the code-drawn ellipse is used). */
  private shadowArt: Phaser.GameObjects.Image | null = null;
  private shadowShown = false;
  /** Reject puffs requested this visit (read by the e2e hook). */
  private puffsRequested = 0;
  /** One drag belongs to the pointer that started it (a second finger is ignored). */
  private readonly pointerGuard = createPointerGuard();
  private playBtn!: EggButton;
  private readonly buttons = new Map<EggTarget, EggButton>();
  private introLayer: Phaser.GameObjects.Container | null = null;
  private continueBtn: EggButton | null = null;
  /** Cancels the pending Continue timers (successTiming.ts); cleared on shutdown so nothing fires after leaving. */
  private cancelContinue: (() => void) | null = null;
  private featherArrived = false;
  private successToken = 0;

  constructor() {
    super({
      key: 'MysteryEggBuildScene',
      // Matter for this scene only. autoUpdate is off: update() steps the engine at a fixed 60 Hz.
      physics: { default: 'matter', matter: { gravity: { x: 0, y: 1 }, autoUpdate: false, debug: false } },
    });
  }

  // ---------------------------------------------------------------- lifecycle

  create(): void {
    setAppScreen('mystery-egg-build');
    this.context = this.game.registry.get('appContext') as AppContext;
    this.profileId = this.context.requireProfileId();
    this.progress = loadProgress(window.localStorage, this.profileId);
    this.phase = 'intro';
    this.ready = false;
    resetReadyFlag(window);
    this.alive = true;
    this.watcher = new RunWatcher(RUN_WATCHER_CONFIG);
    this.tracker = createRunTracker();
    this.accumulator = 0;
    const settings = this.context.store.getState().settings;
    this.snapMagnet = isSnapMagnet(settings);
    this.speed = speedInfo(settings.gameSpeed);
    this.hintPointer = null;
    this.hintActive = false;
    this.levelMarkers = createLevelMarkers({ levelNo: LEVEL_NO, alwaysShow: alwaysShowMarkers(this.context.store.getState().settings) });
    this.rampPose = null;
    const seeded = this.game.registry.get('seedRampAngles') as number[] | null | undefined;
    this.rampRotation = seeded ? rotationOf(seeded) : levelRotation(LEVEL_NO, 'ramp');
    this.rampAngle = this.arrivalAngle();
    this.rotateHandle?.destroy();
    this.rotateHandle = null;
    this.handleNow = null;
    this.handleHinted = false;
    this.handleDrag = null;
    this.refusedAngle = null;
    this.handleKey = '';
    this.haloPulse = null;
    this.shadowArt = null;
    this.shadowShown = false;
    this.puffsRequested = 0;
    this.parts.clear();
    this.occupied.clear();
    this.buttons.clear();
    this.dragging = null;
    this.pointerGuard.endAny();
    this.introVoice = new IntroVoice();
    this.introLayer = null;
    this.cancelContinue?.();
    this.cancelContinue = null;
    this.continueBtn = null;
    this.featherArrived = false;
    this.successToken++;
    // The map's DOM chrome (top bar, world labels, egg button) must not stay on top of this canvas scene.
    this.context.shell.clearChrome();
    followOrientation(this);
    fitBoard(this, '#f1dcc2');
    const refit = (): void => {
      if (this.alive) fitBoard(this, '#f1dcc2');
    };
    this.scale.on('resize', refit);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', refit);
      this.alive = false;
      this.cancelContinue?.();
      this.cancelContinue = null;
      this.levelMarkers.leaveLevel();
      this.rotateHandle?.destroy();
      this.rotateHandle = null;
      this.input.off('pointerdown', this.onPointerDown, this);
      this.input.off('pointermove', this.onPointerMove, this);
      this.input.off('pointerup', this.onPointerUp, this);
      this.input.off('gameout', this.onGameOut, this);
      this.pointerGuard.endAny();
      this.context.audio.stopAll();
    });
    loadEggAssets(this, import.meta.env.BASE_URL, () => {
      if (!this.alive) return;
      this.build();
      // Ready means tappable: Phaser adds a new interactive object to the hit-test list at the scene's next update, and the
      // buttons built above flip their own `ready` on that same event (registered first, so it runs first). When the art loads
      // asynchronously (the loader's DOM callback) a hook poll could otherwise see `ready` one frame before the Go button.
      // The listener goes away if the scene shuts down or is destroyed before that update (armReadyFlag).
      armReadyFlag(this.events, { update: Phaser.Scenes.Events.UPDATE, shutdown: Phaser.Scenes.Events.SHUTDOWN, destroy: Phaser.Scenes.Events.DESTROY }, () => {
        if (!this.alive) return;
        this.ready = true;
        window.__GAME_READY__ = true;
      });
    });
  }

  update(_time: number, delta: number): void {
    this.syncRotateHandle();
    if (this.phase !== 'playing') return;
    // Fixed timestep: a slow frame runs more steps (capped), never a longer step.
    // The parent's game speed is a playback rate: it scales the real time fed to the accumulator, never the physics (gameSpeed.ts).
    this.accumulator = frameAccumulate(this.accumulator, delta, this.speed.stepRate);
    const maxSteps = maxStepsPerFrame(this.speed.stepRate);
    let steps = 0;
    while (this.accumulator >= STEP_MS && steps < maxSteps && this.phase === 'playing') {
      this.accumulator -= STEP_MS;
      steps++;
      const result = this.watcher.update(this.machine.step());
      if (result.status !== 'running') {
        this.syncBall();
        this.onRunEnd(result);
        return;
      }
    }
    this.syncBall();
  }

  // ---------------------------------------------------------------- build

  private build(): void {
    const matter = (Phaser.Physics.Matter as unknown as { Matter: MatterLib }).Matter;
    this.machine = new Machine(matter, this.matter.world.engine as unknown as MEngine);

    this.drawBoard();

    // Cat, bell, ball.
    this.catView = eggArt(this, 'cat-asleep', CAT_POS.x, CAT_POS.y).setDepth(10).setScale(CAT_SCALE);
    this.tweens.add({ targets: this.catView, scaleY: CAT_SCALE * 1.025, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.bellView = eggArt(this, 'part-bell', BELL.x, BELL.y).setDepth(12).setScale(BELL_SCALE);
    this.ballView = eggArt(this, 'part-ball', BALL.x, BALL.y).setDepth(30).setScale(BALL_SCALE);

    // The one glowing slot.
    // The glow is the wedge polygon itself (the same shape the physics body will have), a little grown.
    this.slotGlow = this.add.container(RAMP_SLOT.x, RAMP_SLOT.y).setDepth(8);
    const glow = this.add.graphics();
    const cx = RAMP_POLY.reduce((a, p) => a + p.x, 0) / RAMP_POLY.length;
    const cy = RAMP_POLY.reduce((a, p) => a + p.y, 0) / RAMP_POLY.length;
    const grown = RAMP_POLY.map((p) => new Phaser.Math.Vector2(cx + (p.x - cx) * 1.18, cy + (p.y - cy) * 1.18));
    glow.fillStyle(0xfff176, 0.35);
    glow.fillPoints(grown, true);
    glow.lineStyle(6, 0xffc400, 1);
    glow.strokePoints(grown, true);
    this.slotGlow.add(glow);
    this.tweens.add({ targets: this.slotGlow, alpha: 0.45, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // Goal card (top-left), friends, tray.
    goalCard(this, 310, 85).setDepth(40);
    // The bunny replays the French request at any time (it sits above the intro overlay while the intro is up).
    this.bunnyView = eggArt(this, 'bunny', 120, 640).setDepth(10).setScale(0.9).setInteractive({ useHandCursor: true });
    this.bunnyView.on('pointerdown', () => this.onBunny());
    this.robot = createRobot(this, ROBOT_POS.x, ROBOT_POS.y);
    this.robotView = this.robot.container.setDepth(10).setScale(1.2);
    floatIdle(this, this.robotView, 6, 1600);
    this.robot.startIdleBlinks();
    // A tap on Bip (any time, intro included) gives the Hebrew goal hint; the art is 168 x 216 board px, far over 48 CSS px, so no hit growth.
    // onRobotPress owns a press on him: a part lying over him is dragged (no hint), a bare tap plays the hint.
    this.robotWiggle = null;
    this.robotReady = false;
    this.robotView.setInteractive({ useHandCursor: true });
    this.robotView.on('pointerdown', (pointer: Phaser.Input.Pointer) => this.onRobotPress(pointer));
    this.events.once(Phaser.Scenes.Events.UPDATE, () => {
      this.robotReady = true;
    });
    panel(this, TRAY.x, TRAY.y, TRAY.w, TRAY.h).setDepth(20);
    for (const kind of ['ball', 'ramp', 'bell'] as const) this.makePart(kind);

    // Buttons: Play, back to the hub (a tap on the robot is the help).
    this.playBtn = makeButton(this, PLAY_POS.x, PLAY_POS.y, PLAY_POS.w, PLAY_POS.h, drawPlayIcon, () => this.onPlay());
    this.playBtn.container.setDepth(60);
    this.tweens.add({ targets: this.playBtn.container, scale: 1.05, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.buttons.set('playBtn', this.playBtn);
    const back = makeButton(this, 1218, 68, 96, 96, drawHomeIcon, () => this.goBack());
    back.container.setDepth(700);
    this.buttons.set('backBtn', back);

    this.input.on('pointerdown', this.onPointerDown, this);
    this.input.on('pointermove', this.onPointerMove, this);
    this.input.on('pointerup', this.onPointerUp, this);
    this.input.on('gameout', this.onGameOut, this);

    this.refreshHintPointer();
    this.showIntro();
  }

  /** Fixed scenery, drawn from the same layout numbers the physics uses. */
  private drawBoard(): void {
    const wall = this.add.graphics().setDepth(0);
    wall.fillStyle(0xf1dcc2, 1);
    wall.fillRect(-400, -400, BOARD.width + 800, BOARD.height + 800);
    wall.fillStyle(0xe6c9a6, 1);
    for (let x = -200; x < BOARD.width + 200; x += 160) wall.fillRect(x, -400, 6, BOARD.height + 800);

    const plank = (cx: number, cy: number, w: number, h: number, angle = 0, color = 0xb8814f): void => {
      const c = this.add.container(cx, cy).setDepth(5).setRotation(angle);
      const g = this.add.graphics();
      g.fillStyle(color, 1);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, 6);
      g.lineStyle(4, 0x3b2a22, 1);
      g.strokeRoundedRect(-w / 2, -h / 2, w, h, 6);
      c.add(g);
    };
    plank(SHELF.x, SHELF.y, SHELF.w, SHELF.h, SHELF.angle);
    plank(SHELF.x - 100, SHELF.y + 120, 24, 180, 0, 0x9a6b45);
    plank(TABLE.x, TABLE.y, TABLE.w, TABLE.h);
    plank(TABLE.x - 120, TABLE.y + 70, 22, 120, 0, 0x9a6b45);
    plank(RIGHT_WALL.x, RIGHT_WALL.y, RIGHT_WALL.w, RIGHT_WALL.h, 0, 0x9a6b45);
    plank(856, 372, 124, 14, 0, 0x9a6b45); // bracket the bell hangs from
    plank(FLOOR.x, FLOOR.y, FLOOR.w, FLOOR.h, 0, 0x8c6a47);
    plank(PIT_WALL.x, PIT_WALL.y, PIT_WALL.w, PIT_WALL.h, 0, 0x9a6b45);
    const rope = this.add.graphics().setDepth(11);
    rope.lineStyle(5, 0x3b2a22, 1);
    rope.lineBetween(BELL.x, 379, BELL.x, BELL.y - BELL.radius);
  }

  private makePart(kind: PartKind): void {
    const home = PART_HOME[kind];
    // No per-part hit area: the scene picks a part by its invisible grab pad (>= 48 CSS px, nearest centre; onPointerDown).
    const container = eggArt(this, `part-${kind}`, home.x, home.y).setDepth(50).setScale(home.scale);
    const part: PartView = { kind, container, slotId: null };
    this.parts.set(kind, part);
    if (kind === 'ramp') {
      // Halo shown while the ramp is held over a spot that would be rejected (overlap); no text. A shape and a pulse, not only a
      // colour. Gemini's `fx-reject-halo` art (display 260 x 160) is the first child of the ramp container, behind the ramp art;
      // the code-drawn outline is the fallback while the art is missing.
      this.rampIllegal = this.hasArt('fx-reject-halo')
        ? this.add.image(0, 0, 'fx-reject-halo').setDisplaySize(REJECT_HALO.w, REJECT_HALO.h)
        : this.drawHalo(this.add.graphics(), 0, 0);
      this.rampIllegal.setVisible(false);
      container.addAt(this.rampIllegal, 0);
      this.haloPulse = this.tweens.add({ targets: this.rampIllegal, alpha: 0.55, duration: 260, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', paused: true });
      this.rampShadow = this.add.graphics().setDepth(6);
    }
    if (kind === 'ramp') this.tweens.add({ targets: container, angle: 3, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  // ---------------------------------------------------------------- intro

  private showIntro(): void {
    this.phase = 'intro';
    const layer = this.add.container(0, 0).setDepth(500);
    const dim = this.add.rectangle(640, 400, BOARD.width + 800, BOARD.height + 800, 0x2b1d14, 0.6).setInteractive();
    layer.add(dim);
    layer.add(panel(this, 640, 400, 960, 600));
    const cat = eggArt(this, 'cat-asleep', 640, 300).setScale(1.7);
    this.tweens.add({ targets: cat, scaleY: 1.75, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    layer.add(cat);
    layer.add(goalCard(this, 640, 520).setScale(1.2));
    const go = makeButton(this, 640, 700, 160, 112, drawArrowIcon, () => this.endIntro());
    go.container.setDepth(600);
    this.tweens.add({ targets: go.container, scale: 1.08, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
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
    for (const action of actions) {
      if (action.type === 'stop') {
        this.context.audio.stopAll();
      } else if (action.lineId === 'vo-fr-story') {
        void this.speak('vo-fr-story').then(() => {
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
  private speak(lineId: string): Promise<boolean> {
    const request = eggSpeechRequest(lineId, 'game', this.speed.gameSpeed);
    if (!request) return Promise.resolve(false);
    // Any voice other than the intro's own French lines takes the floor: the story must not chain the request after it.
    if (lineId !== 'vo-fr-story' && lineId !== 'vo-fr-instruction') this.introVoice.otherVoice();
    const cue = (): void => {
      if (!this.alive) return;
      if (request.lang === 'he' || lineId.startsWith('vo-fr-robot')) speechCue(this, this.robotView.x - 90, this.robotView.y - 190);
      else speechCue(this, this.catView.x - 210, this.catView.y - 110);
    };
    if (voicePlayMode(lineId) === 'queue') return this.context.audio.playQueued(request, cue).catch(() => false);
    const done = this.context.audio.play(request).catch(() => false);
    cue();
    return done;
  }

  /** A tap on the robot (replaced the ear button, decided by Maor 2026-12-01): Hebrew help (the goal hint, `vo-he-robot-help-1`) at any time; not a ladder step. */
  private onRobotTap(): void {
    if (!this.alive) return;
    playEggSfx('sfx-robot-beep-2');
    this.wiggleRobot();
    void this.speak(ROBOT_TAP_LINE_ID);
  }

  /** A short +-5 degree wiggle of Bip; one already running is left alone. */
  private wiggleRobot(): void {
    if (this.robotWiggle?.isPlaying()) return;
    this.robotWiggle = this.tweens.add({ targets: this.robotView, angle: { from: -5, to: 5 }, duration: 90, yoyo: true, repeat: 2, onComplete: () => this.robotView.setAngle(0) });
  }

  /** One rung of the help ladder (run.ts): the goal hint says it in Hebrew; the slot hint adds the pulsing pointer. */
  private showHint(hint: HintDue): void {
    if (hint.pointer) this.hintActive = true;
    playEggSfx('sfx-robot-beep-1');
    void this.speak(hint.lineId);
    this.refreshHintPointer();
  }

  /** A bobbing arrow pulsing at the empty slot; shown only while the slot is empty. */
  private refreshHintPointer(): void {
    // The glow marks the EMPTY slot: it goes away once the ramp sits in it (and comes back if the ramp is lifted).
    // The glow is the marker: drawn per the shared policy (L1 is an early level: always) while the slot is empty.
    this.slotGlow.setVisible(this.levelMarkers.visible() && !this.occupied.has('ramp-slot'));
    const show = this.hintActive && !this.occupied.has('ramp-slot') && this.phase !== 'success';
    if (show && !this.hintPointer) {
      const c = this.add.container(RAMP_SLOT.x, RAMP_SLOT.y - 110).setDepth(300);
      const g = this.add.graphics();
      g.fillStyle(0xff5252, 1);
      g.fillTriangle(-34, -30, 34, -30, 0, 34);
      g.fillRoundedRect(-14, -90, 28, 64, 8);
      g.lineStyle(5, 0x3b2a22, 1);
      g.strokeTriangle(-34, -30, 34, -30, 0, 34);
      c.add(g);
      this.tweens.add({ targets: c, y: c.y + 26, scale: 1.15, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.hintPointer = c;
    } else if (!show && this.hintPointer) {
      this.tweens.killTweensOf(this.hintPointer);
      this.hintPointer.destroy();
      this.hintPointer = null;
    }
  }

  // ---------------------------------------------------------------- dragging

  private worldPoint(pointer: Phaser.Input.Pointer): Phaser.Math.Vector2 {
    return this.cameras.main.getWorldPoint(pointer.x, pointer.y);
  }

  /** CSS px per board px right now (canvas display scale times the camera zoom); 0.8 when unknown (scale.ts). */
  private cssPerBoard(): number {
    const box = this.game.canvas.getBoundingClientRect();
    return displayScale((box.width / this.scale.width) * BOARD_WIDTH, this.cameras.main.zoom);
  }

  /** The part under the pointer: the invisible grab pads (>= 48 CSS px) that contain it; own box first, then the nearest box edge. */
  private partUnder(pointer: Phaser.Input.Pointer): PartView | undefined {
    const pads = padsFor(
      [...this.parts.values()].map((v) => ({ id: v.kind, x: v.container.x, y: v.container.y, w: v.container.width * v.container.scaleX, h: v.container.height * v.container.scaleY })),
      this.cssPerBoard(),
    );
    const hit = pickPart(this.worldPoint(pointer), pads);
    return hit ? this.parts.get(hit.id as PartKind) : undefined;
  }

  /**
   * A press on Bip owns the whole press (the global pointerdown bails when any object is under it): a part lying over him is dragged, as
   * the pad pick would have done, and he stays silent; a bare press, a second finger or any other phase gets the Hebrew goal hint.
   */
  private onRobotPress(pointer: Phaser.Input.Pointer): void {
    const part = this.partUnder(pointer);
    const action = robotPressAction({ phase: this.phase, dragging: this.dragging !== null, partUnderId: part?.kind ?? null });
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
    // it removes a placed ramp's body). startDrag itself cannot refuse, so a started guard always has a drag behind it; the guard is
    // released by onPointerUp / onGameOut / endAny.
    if (part && this.pointerGuard.start(pointer.id)) this.startDrag(part, p);
  }

  private startDrag(part: PartView, p: Phaser.Math.Vector2): void {
    const origin = part.kind === 'ramp' && this.rampPose ? { ...this.rampPose, slotId: part.slotId } : null;
    this.dragging = { part, dx: part.container.x - p.x, dy: part.container.y - p.y, origin };
    if (part.kind === 'ramp' && this.rampPose) {
      // Lifting the placed ramp removes its body and opens the slot again.
      if (part.slotId) this.occupied.delete(part.slotId);
      part.slotId = null;
      this.rampPose = null;
      this.machine.removeRamp();
      this.refreshRampShadow();
      this.refreshHintPointer();
    }
    this.tweens.killTweensOf(part.container);
    part.container.setDepth(400).setAngle(part.kind === 'ramp' ? this.rampAngle : 0).setScale(PART_HOME[part.kind].scale * 1.1);
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.dragging || !this.pointerGuard.owns(pointer.id)) return;
    const p = this.worldPoint(pointer);
    const { part, dx, dy } = this.dragging;
    part.container.setPosition(p.x + dx, p.y + dy);
    if (part.kind !== 'ramp') return;
    // Red while the spot would be rejected for an overlap (the tray, outside the playfield, is neutral).
    const would = resolveL1Drop('ramp', { x: part.container.x, y: part.container.y }, magnetRadiusBoard(this.cssPerBoard()), { magnet: this.snapMagnet, angle: this.rampAngle });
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

  /** Only the pointer that holds the drag can end it; another finger lifting is ignored. */
  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (this.pointerGuard.end(pointer.id)) this.finishDrag();
  }

  /** The pointer left the canvas: the drag ends where the part is. */
  private onGameOut(): void {
    if (this.pointerGuard.endAny()) this.finishDrag();
  }

  private finishDrag(): void {
    const drag = this.dragging;
    if (!drag) return;
    this.dragging = null;
    const { part } = drag;
    this.setHalo(false);
    const at = { x: part.container.x, y: part.container.y };
    const drop = resolveL1Drop(part.kind, at, magnetRadiusBoard(this.cssPerBoard()), { magnet: this.snapMagnet, angle: this.rampAngle });
    part.container.setDepth(50);
    const feedback = dropFeedback(drop, at);
    if (feedback.sfx) playEggSfx(feedback.sfx);
    if (drop.kind === 'snap' || drop.kind === 'free') {
      // The ramp stays where it is released (legal), or the magnet moved it to the slot centre.
      const slotId = drop.kind === 'snap' ? drop.slotId : null;
      if (slotId) {
        this.occupied.add(slotId);
        part.slotId = slotId;
      }
      this.placeRamp(part, { x: drop.x, y: drop.y });
      return;
    }
    // Rejected (overlap, out of bounds) or a decoy. The MODEL is restored right now: the ramp is back at its last legal spot (a
    // static body again, the slot taken again), or in the tray when it has none. The shake and the slide are cosmetic only, so a
    // re-grab or a Play inside the shake sees the restored state (docs/specs/workshop-free-placement.md AC-15).
    const back = restoreAfterRejection(part.kind, drag.origin);
    if (back) {
      if (back.slotId) {
        this.occupied.add(back.slotId);
        part.slotId = back.slotId;
      }
      this.commitRamp({ x: back.x, y: back.y });
    }
    const slideBack = (): void => {
      if (back) this.glideRamp(part, { x: back.x, y: back.y });
      else this.returnToTray(part, drop.reason === 'wrong-part');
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

  /** The code-drawn halo outline of a rejected spot, centred on (cx, cy) in `g`'s space: 260 x 160. Fallback of `fx-reject-halo`. */
  private drawHalo(g: Phaser.GameObjects.Graphics, cx: number, cy: number): Phaser.GameObjects.Graphics {
    g.clear();
    g.fillStyle(0xff7043, 0.14);
    g.fillRoundedRect(cx - REJECT_HALO.w / 2, cy - REJECT_HALO.h / 2, REJECT_HALO.w, REJECT_HALO.h, 40);
    g.lineStyle(8, 0xff7043, 0.9);
    g.strokeRoundedRect(cx - REJECT_HALO.w / 2, cy - REJECT_HALO.h / 2, REJECT_HALO.w, REJECT_HALO.h, 40);
    return g;
  }

  /**
   * The non-colour cue of a rejected drop at the release point: the halo fades out and a small dust puff plays once. Gemini's
   * `fx-reject-halo` and `fx-reject-puff` (3 frames, 96 x 96, 6 fps) are used when loaded; code-drawn versions are the fallback.
   */
  private showRejectCue(cue: RejectCue): void {
    this.puffsRequested++;
    const halo = this.hasArt('fx-reject-halo')
      ? this.add.image(cue.halo.x, cue.halo.y, 'fx-reject-halo').setDisplaySize(REJECT_HALO.w, REJECT_HALO.h).setDepth(390)
      : this.drawHalo(this.add.graphics().setDepth(390), cue.halo.x, cue.halo.y);
    this.tweens.add({ targets: halo, alpha: 0, duration: 420, onComplete: () => halo.destroy() });
    void playSpriteOnce(this, 'fx-reject-puff', cue.puff.x, cue.puff.y, { depth: 420 }).then((sprite) => {
      if (sprite) sprite.destroy();
      else if (this.alive) this.drawPlaceholderPuff(cue);
    });
  }

  /** The code-drawn puff (3 frames at 6 fps), used only while the `fx-reject-puff` strip is missing. */
  private drawPlaceholderPuff(cue: RejectCue): void {
    const puff = this.add.graphics().setDepth(420);
    const radii = [REJECT_PUFF.w * 0.22, REJECT_PUFF.w * 0.34, REJECT_PUFF.w * 0.46];
    const alphas = [0.55, 0.38, 0.18];
    for (let i = 0; i < REJECT_PUFF.frames; i++) {
      this.time.delayedCall((i * 1000) / REJECT_PUFF.fps, () => {
        if (!puff.scene) return;
        puff.clear();
        puff.fillStyle(0x8d6e63, alphas[i]);
        puff.fillCircle(cue.puff.x, cue.puff.y, radii[i]);
        puff.fillCircle(cue.puff.x - radii[i] * 0.7, cue.puff.y + radii[i] * 0.3, radii[i] * 0.6);
        puff.fillCircle(cue.puff.x + radii[i] * 0.7, cue.puff.y + radii[i] * 0.3, radii[i] * 0.6);
      });
    }
    this.time.delayedCall(REJECT_PUFF.frames * (1000 / REJECT_PUFF.fps), () => puff.destroy());
  }

  /** Puts the ramp on the board at `pose` (a static body from now on) and eases the view there. */
  private placeRamp(part: PartView, pose: { x: number; y: number }): void {
    this.commitRamp(pose);
    this.glideRamp(part, pose);
  }

  /** The model half of placing the ramp: its pose, its static body, its shadow and the hint. Synchronous; the view is `glideRamp`. */
  private commitRamp(pose: { x: number; y: number }): void {
    this.rampPose = pose;
    this.refusedAngle = null;
    this.machine.placeRampAt(pose, this.rampAngle);
    this.refreshRampShadow();
    this.refreshHintPointer();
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

  private returnToTray(part: PartView, shake: boolean): void {
    const home = PART_HOME[part.kind];
    if (part.kind === 'ramp') this.rampAngle = this.arrivalAngle();
    this.tweens.add({
      targets: part.container,
      x: home.x,
      y: home.y,
      scale: home.scale,
      angle: 0,
      duration: shake ? 320 : 220,
      ease: shake ? 'Bounce.easeOut' : 'Back.easeOut',
    });
  }

  // ---------------------------------------------------------------- play

  private onPlay(): void {
    if (this.phase !== 'build' || this.dragging) return;
    this.settleParts();
    this.phase = 'playing';
    this.accumulator = 0;
    this.watcher = new RunWatcher(RUN_WATCHER_CONFIG);
    this.playBtn.setEnabled(false);
    this.machine.launch();
    playEggSfx('sfx-ball-roll');
  }

  /** Finishes any shake or slide at once: every part sits where the model says (a Play inside the shake window). */
  private settleParts(): void {
    for (const part of this.parts.values()) {
      const c = part.container;
      this.tweens.killTweensOf(c);
      if (part.kind === 'ramp' && this.rampPose) c.setPosition(this.rampPose.x, this.rampPose.y).setRotation((this.rampAngle * Math.PI) / 180).setScale(RAMP_SLOT.w / c.width);
      else {
        const home = PART_HOME[part.kind];
        c.setPosition(home.x, home.y).setAngle(0).setScale(home.scale);
      }
    }
  }

  private syncBall(): void {
    const { position, angle } = this.machine.ball;
    this.ballView.setPosition(position.x, position.y).setRotation(angle);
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

  private onRunEnd(result: RunResult): void {
    this.recordAttempt(result.status === 'success');
    if (result.status === 'success') {
      this.onSuccess();
      return;
    }
    // A failed run: no buzzer, no "wrong". The ball goes back, the parts stay where they are.
    const outcome = recordRun(this.tracker, 'fail');
    this.tracker = outcome.state;
    this.phase = 'build';
    this.time.delayedCall(350, () => {
      if (!this.alive || this.phase !== 'build') return;
      this.machine.resetBall();
      this.syncBall();
      this.playBtn.setEnabled(true);
    });
    // The ball is parked right away in the pure model; the view eases back with the delayed reset above.
    this.playBtn.setEnabled(false);
    if (outcome.hint) this.showHint(outcome.hint);
    else if (isNearMiss(this.watcher.minBellDistance, RUN_WATCHER_CONFIG.reach)) void this.speak('vo-fr-presque');
  }

  // ---------------------------------------------------------------- success

  private onSuccess(): void {
    this.phase = 'success';
    const token = ++this.successToken;
    this.tracker = recordRun(this.tracker, 'success').state;
    const before = eggLevel(this.progress);
    const saved = recordMissionAndSave(window.localStorage, this.profileId, MISSION_ID);
    // Workshop level 1 won: the Workshop world now resumes at the next available level (docs/specs/home-workshop.md AC-15). Built on the
    // in-memory result, so a blocked storage still shows the earned heart on the success panel.
    this.progress = advanceAfterWin(saved.progress, 1);
    if (this.progress !== saved.progress) saveProgress(window.localStorage, this.profileId, this.progress);
    this.refreshHintPointer();

    playEggSfx('sfx-bell');
    this.tweens.add({ targets: this.bellView, angle: { from: -14, to: 14 }, duration: 110, yoyo: true, repeat: 5, onComplete: () => this.bellView.setAngle(0) });
    this.time.delayedCall(600, () => playEggSfx('sfx-success'));
    void this.wakeCat();
    void this.speak('vo-fr-cat-croissants');
    this.robot.cheer();
    this.celebrate();
    this.time.delayedCall(2200, () => {
      if (this.alive && token === this.successToken) this.showSuccessPanel(saved.newlyCompleted ? before : eggLevel(this.progress));
    });
  }

  /**
   * The cat wakes: the `cat-wake` strip plays once (frames and fps from the manifest) and holds its last frame for
   * 0.5 s, then the awake art takes over. Without the strip: the awake art appears with a stretch tween.
   */
  private async wakeCat(): Promise<void> {
    let playedStrip = false;
    if (ensureSpriteAnim(this, 'cat-wake')) {
      this.catView.setVisible(false);
      const sprite = await playSpriteOnce(this, 'cat-wake', this.catView.x, CAT_AWAKE_Y, { scale: CAT_SCALE, holdMs: CAT_WAKE_HOLD_MS });
      if (!this.alive) return;
      sprite?.destroy();
      playedStrip = sprite !== null;
    }
    if (!this.alive) return;
    const awake = eggArt(this, 'cat-awake', this.catView.x, CAT_AWAKE_Y).setDepth(10).setScale(CAT_SCALE);
    this.catView.destroy();
    this.catView = awake;
    if (!playedStrip) {
      this.tweens.add({
        targets: awake,
        scaleY: { from: CAT_SCALE * 0.85, to: CAT_SCALE * 1.12 },
        scaleX: { from: CAT_SCALE * 1.1, to: CAT_SCALE * 0.95 },
        duration: 260,
        yoyo: true,
        ease: 'Sine.easeOut',
        onComplete: () => awake.setScale(CAT_SCALE),
      });
    }
  }

  /** Croissants and confetti, all drawn. */
  private celebrate(): void {
    const colors = [0xff5252, 0xffd93d, 0x4d96ff, 0x6bcb77, 0xff6fb5, 0x9b5de5];
    // Particle frames 0-5 of the `confetti` strip (pink rect, mint rect, lavender curl, star, dot, heart) when it loaded;
    // otherwise a generated square, tinted. The strip is not an animation (no fps).
    const strip = ensureSpriteFrames(this, 'confetti');
    const frameWidth = strip ? this.textures.getFrame('confetti', '0').width : 0;
    const drawn = strip && frameWidth > 0 ? (strip.w / frameWidth) : 1;
    const emitter = this.add.particles(CAT_POS.x, CAT_POS.y - 40, strip ? 'confetti' : this.confettiTexture(), {
      ...(strip ? { frame: Array.from({ length: strip.frames }, (_, i) => String(i)) } : { tint: colors }),
      speed: { min: 240, max: 620 },
      angle: { min: 205, max: 335 },
      gravityY: 800,
      lifespan: 2200,
      rotate: { min: 0, max: 360 },
      scale: { start: drawn, end: drawn * 0.6 },
      emitting: false,
    });
    playEggSfx('sfx-pop');
    emitter.setDepth(250);
    emitter.explode(70);
    this.time.delayedCall(2600, () => emitter.destroy());
    // Croissants pop up in a row in front of the bed (drawn; no croissant art exists), clear of the cat's face.
    for (let i = 0; i < 5; i++) {
      const c = this.add.container(CAT_POS.x - 190 + i * 72, CAT_BOTTOM - 30).setDepth(260);
      const g = this.add.graphics();
      g.fillStyle(0xd9902f, 1);
      g.fillEllipse(0, 0, 66, 34);
      g.fillStyle(0xe8a94a, 1);
      g.fillEllipse(-4, -4, 46, 20);
      g.lineStyle(3, 0x3b2a22, 1);
      g.strokeEllipse(0, 0, 66, 34);
      g.lineBetween(-12, -14, -6, 12);
      g.lineBetween(8, -14, 14, 10);
      c.add(g);
      c.setScale(0);
      const top = CAT_BOTTOM + 4 - (i % 2) * 20;
      this.tweens.add({ targets: c, scale: 1, y: top, duration: 420, delay: 200 + i * 90, ease: 'Back.easeOut' });
      this.tweens.add({ targets: c, y: top + 14, duration: 700, delay: 700 + i * 90, yoyo: true, repeat: 2, ease: 'Sine.easeInOut' });
    }
  }

  /** Fallback confetti piece (a white square, tinted by the emitter) while the `confetti` strip is missing. */
  private confettiTexture(): string {
    const key = 'egg-confetti-px';
    if (!this.textures.exists(key)) {
      const g = this.add.graphics();
      g.fillStyle(0xffffff, 1);
      g.fillRect(0, 0, 16, 10);
      g.generateTexture(key, 16, 10);
      g.destroy();
    }
    return key;
  }

  /**
   * The nest, the egg and the robot's hearts: the feather flies to the nest, the egg glows brighter, exactly one heart
   * lights up. `levelBefore` is the egg level to start from (the current level on a replay: nothing new changes).
   */
  private showSuccessPanel(levelBefore: number): void {
    const layer = this.add.container(0, 0).setDepth(800);
    layer.add(this.add.rectangle(640, 400, BOARD.width + 800, BOARD.height + 800, 0x2b1d14, 0.55).setInteractive());
    layer.add(panel(this, 640, 390, 1000, 640));
    const lit = new Set(litHearts(this.progress));
    const newLevel = eggLevel(this.progress);
    const newlyLit = levelBefore < newLevel;

    layer.add(eggArt(this, 'heart-panel', HEART_VIEW.x, HEART_VIEW.y).setScale(HEART_VIEW.scale));
    const sockets = heartSlotCentres(HEART_VIEW.x, HEART_VIEW.y, displaySize('heart-panel'), HEART_VIEW.scale);
    const slots: Phaser.GameObjects.Container[] = [];
    for (let i = 0; i < HEART_SLOT_COUNT; i++) {
      // Slots about to light start empty; they flip when the feather lands.
      const filled = lit.has(i) && !(newlyLit && i === 0);
      const s = eggArt(this, filled ? 'slot-filled' : 'slot-empty', sockets[i].x, sockets[i].y).setScale(HEART_VIEW.scale);
      slots.push(s);
      layer.add(s);
    }
    let egg = eggArt(this, `egg-nest-${levelBefore}`, 640, 400);
    layer.add(egg);
    const feather = eggArt(this, 'feather', CAT_POS.x, CAT_POS.y - 60).setDepth(900);
    if (newlyLit) {
      feather.setScale(1);
      this.tweens.add({
        targets: feather,
        x: 700,
        y: 450,
        angle: 720 - 35,
        scale: 0.7,
        duration: 1100,
        ease: 'Sine.easeInOut',
        onComplete: () => {
          if (!this.alive) return;
          this.featherArrived = true;
          const bigger = eggArt(this, `egg-nest-${newLevel}`, 640, 400);
          layer.add(bigger);
          egg.destroy();
          egg = bigger;
          this.tweens.add({ targets: bigger, scale: { from: 1.18, to: 1 }, duration: 420, ease: 'Back.easeOut' });
          const idx = [...lit][0] ?? 0;
          const filled = eggArt(this, 'slot-filled', sockets[idx].x, sockets[idx].y).setScale(HEART_VIEW.scale);
          layer.add(filled);
          slots[idx]?.destroy();
          this.tweens.add({ targets: filled, scale: { from: HEART_VIEW.scale * 0.2, to: HEART_VIEW.scale * 1.15 }, duration: 480, yoyo: true, ease: 'Back.easeOut', onComplete: () => filled.setScale(HEART_VIEW.scale) });
          playEggSfx('sfx-robot-beep-3');
          this.continueAfterBravo();
        },
      });
    } else {
      feather.destroy();
      this.featherArrived = true;
      this.continueAfterBravo();
    }
    this.tweens.add({ targets: egg, angle: 2, duration: 700, yoyo: true, repeat: -1 });
  }

  /** Speaks the Bravo line and shows Continue once it has finished (a missing clip chimes at once; capped, see successTiming.ts). */
  private continueAfterBravo(): void {
    const token = this.successToken;
    this.cancelContinue?.();
    this.cancelContinue = showContinueAfterVoice(this.speak('vo-fr-success'), () => {
      this.cancelContinue = null;
      if (this.alive && token === this.successToken) this.addContinue();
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

  private goHub(): void {
    this.levelMarkers.leaveLevel();
    this.context.sfx.tap();
    transitionTo(this, 'MysteryEggScene', { style: 'fade' });
  }

  private goBack(): void {
    this.levelMarkers.leaveLevel();
    this.context.sfx.tap();
    transitionTo(this, 'MysteryEggScene', { style: 'fade' });
  }

  // ---------------------------------------------------------------- rotation (docs/specs/workshop-features.md AC-11..AC-14)

  /** The angle a ramp arrives with (the first snap angle, 0 when it cannot turn). */
  private arrivalAngle(): number {
    return this.rampRotation.mode === 'angles' ? this.rampRotation.snapAngles[0] : 0;
  }

  private rampAngles(): readonly number[] {
    return this.rampRotation.mode === 'angles' ? this.rampRotation.snapAngles : [0];
  }

  /**
   * Shows, moves or hides the rotate handle from the model: visible only for a placed, rotatable ramp while the child builds (not
   * while the ramp is held, not during a run). Re-run when the pose, the angle, the phase or the live board scale changes, so a
   * resize or a device rotation re-applies the 48 CSS px hit size. The first time it appears in a visit it pulses (the hint).
   */
  private syncRotateHandle(): void {
    if (!this.ready) return;
    const scale = this.cssPerBoard();
    const key = `${this.rampPose?.x},${this.rampPose?.y},${this.rampAngle},${this.phase},${this.dragging ? 1 : 0},${scale.toFixed(3)}`;
    if (key === this.handleKey) return;
    this.handleKey = key;
    const pose = this.rampPose;
    const layout =
      pose && !this.dragging && this.phase === 'build'
        ? handleLayout({ rotation: this.rampRotation, placed: true, box: boundingBox({ shape: rotatePolygonShape(RAMP_SHAPE, this.rampAngle), at: pose }), cssPerBoard: scale })
        : null;
    this.handleNow = layout;
    if (!layout) {
      this.rotateHandle?.hide();
      return;
    }
    this.rotateHandle ??= new RotateHandleView(this, 'rotate', {
      onStep: () => this.tryRotateRamp(nextAngle(this.rampAngles(), this.refusedAngle ?? this.rampAngle), true),
      onDragStart: (p) => {
        const pose = this.rampPose;
        if (!pose) return;
        this.handleDrag = {
          startAngle: this.rampAngle,
          startPointer: p,
          tracker: createDragAngleTracker({
            angles: this.rampAngles(),
            startAngle: this.rampAngle,
            center: pose,
            startPointer: p,
            isLegal: (a) => rotateTo({ ctx: l1RampContext([], 0), at: pose, angle: a }).ok,
          }),
        };
      },
      onDrag: (p) => {
        if (this.handleDrag) this.container('ramp')?.setRotation((this.handleDrag.tracker.move(p) * Math.PI) / 180);
      },
      // The pointer left the canvas mid-drag: keep the last LEGAL snap angle the drag reached (the start angle when none), never snap back.
      onDragLeave: () => {
        const d = this.handleDrag;
        this.handleDrag = null;
        if (d) this.tryRotateRamp(d.tracker.lastLegal());
      },
      onDragEnd: (p) => {
        const d = this.handleDrag;
        this.handleDrag = null;
        if (d && this.rampPose) this.tryRotateRamp(dragAngle(this.rampAngles(), d.startAngle, this.rampPose, d.startPointer, p));
      },
    });
    const wasShown = this.rotateHandle.visible;
    this.rotateHandle.show(layout);
    if (!wasShown && !this.handleHinted) {
      this.handleHinted = true;
      this.rotateHandle.pulseOnce();
    }
  }

  private container(kind: PartKind): Phaser.GameObjects.Container | undefined {
    return this.parts.get(kind)?.container;
  }

  /**
   * Turns the placed ramp to `angle` if the rotated wedge is legal there: the MODEL (angle, static body) is committed at once and
   * the turn of the art is cosmetic (drop-time restore semantics). An illegal turn leaves the angle and the body alone and plays
   * the rejected-drop cue (soft no, halo, puff, a short wiggle). Returns whether it turned.
   */
  private tryRotateRamp(angle: number, byTap = false): boolean {
    const pose = this.rampPose;
    const c = this.container('ramp');
    if (!pose || !c || this.phase !== 'build' || this.dragging) return false;
    const target = (angle * Math.PI) / 180;
    const own = (this.rampAngle * Math.PI) / 180;
    if (angle === this.rampAngle) {
      this.refusedAngle = null;
      this.tweens.add({ targets: c, rotation: own, duration: 120 });
      return true;
    }
    const res = rotateTo({ ctx: l1RampContext([], 0), at: pose, angle });
    this.tweens.killTweensOf(c);
    if (!res.ok) {
      this.refusedAngle = byTap ? angle : null;
      playEggSfx('sfx-ws-nope');
      this.showRejectCue({
        halo: { ...REJECT_HALO, x: pose.x, y: pose.y },
        puff: { ...REJECT_PUFF, x: pose.x, y: pose.y },
        shakeMs: REJECT_SHAKE.ms,
      });
      this.tweens.add({ targets: c, rotation: own + 0.05, duration: REJECT_SHAKE.ms / 4, yoyo: true, repeat: 1, onComplete: () => c.setRotation(own) });
      return false;
    }
    this.refusedAngle = null;
    this.rampAngle = angle;
    this.machine.removeRamp();
    this.machine.placeRampAt(pose, angle);
    playEggSfx('sfx-pop');
    this.tweens.add({ targets: c, rotation: target, duration: 140, ease: 'Back.easeOut' });
    return true;
  }

  // ---------------------------------------------------------------- e2e seed (config only)

  /** ?e2e=1 seed: gives the ramp a snap-angle list (the rotate-handle fixture); null restores the fixed ramp. */
  seedRampAngles(angles: number[] | null): void {
    this.rampRotation = angles ? rotationOf(angles) : levelRotation(LEVEL_NO, 'ramp');
    if (!this.rampPose) this.rampAngle = this.arrivalAngle();
    this.handleKey = '';
  }

  // ---------------------------------------------------------------- e2e read hook

  /** ?e2e=1 read hook: state and page-px rectangles of everything the child can tap or drag. */
  getMysteryEggInfo(): MysteryEggInfo {
    const rects: MysteryEggInfo['rects'] = {};
    // A button is reported only once it is really tappable (see `EggButton.ready`).
    for (const [target, b] of this.buttons) {
      if (b.ready) rects[target] = boardRectToPage(this, b.container.x, b.container.y, b.width, b.height);
    }
    if (this.robotReady) rects.robot = boardRectToPage(this, this.robotView.x, this.robotView.y, this.robotView.width * this.robotView.scaleX, this.robotView.height * this.robotView.scaleY);
    rects.bunny = boardRectToPage(this, this.bunnyView.x, this.bunnyView.y, this.bunnyView.width * this.bunnyView.scaleX, this.bunnyView.height * this.bunnyView.scaleY);
    rects.slot = boardRectToPage(this, RAMP_SLOT.x, RAMP_SLOT.y, RAMP_SLOT.w, 120);
    const partTarget = { ball: 'partBall', ramp: 'partRamp', bell: 'partBell' } as const;
    const inTray: PartKind[] = [];
    for (const [kind, part] of this.parts) {
      const c = part.container;
      rects[partTarget[kind]] = boardRectToPage(this, c.x, c.y, c.width * c.scaleX, c.height * c.scaleY);
      const home = PART_HOME[kind];
      if (!part.slotId && this.dragging?.part !== part && Math.abs(c.x - home.x) < 2 && Math.abs(c.y - home.y) < 2) inTray.push(kind);
    }
    const ballStart = Math.hypot(this.machine?.ball.position.x - BALL.x, this.machine?.ball.position.y - BALL.y) < 3;
    return {
      scene: 'MysteryEggBuildScene',
      phase: this.phase,
      ready: this.ready,
      heartsLit: litHearts(this.progress),
      eggLevel: eggLevel(this.progress),
      featherInNest: this.featherArrived,
      failedRuns: this.tracker.failedRuns,
      hintsGiven: this.tracker.hintsGiven,
      hintVisible: this.hintPointer !== null,
      slotFilled: this.occupied.has('ramp-slot'),
      fx: {
        haloVisible: this.rampIllegal?.visible ?? false,
        shadowVisible: this.shadowShown,
        puffs: this.puffsRequested,
        haloArt: this.rampIllegal instanceof Phaser.GameObjects.Image,
        haloPulsing: Boolean(this.rampIllegal?.visible && this.haloPulse?.isPlaying()),
        shadowArt: this.hasArt('shadow-ramp-float'),
      },
      rotate: {
        visible: this.rotateHandle?.visible ?? false,
        angle: this.rampAngle,
        angles: [...this.rampAngles()],
        handle: this.rotateHandle?.visible && this.handleNow ? boardRectToPage(this, this.handleNow.x, this.handleNow.y, this.handleNow.w, this.handleNow.h) : null,
        hintShown: this.handleHinted,
        pulses: this.rotateHandle?.pulses ?? 0,
        artInUse: this.rotateHandle?.artInUse ?? false,
      },
      markersVisible: this.levelMarkers.visible(),
      snapMagnet: this.snapMagnet,
      speed: this.speed,
      failedAttempts: this.levelMarkers.failed,
      ramp: this.rampPose ? { x: this.rampPose.x, y: this.rampPose.y, snapped: this.occupied.has('ramp-slot') } : null,
      ballAtStart: this.phase !== 'playing' && ballStart,
      partsInTray: inTray,
      rects,
    };
  }
}
