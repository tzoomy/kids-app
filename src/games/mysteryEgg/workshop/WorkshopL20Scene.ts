// Workshop level 20 "Bonjour, Ville des Surprises !" (docs/specs/workshop-l20.md): the finale board, a thin subclass of the generic
// WorkshopScene (WorkshopScene.ts: sockets, tray, Play, the engine world, hints, voice, HUD) driven by `LEVELS[20]` (levels/index.ts: the def validated at module load).
// This file holds only what is L20 art and story: the dawn town, the machine and the sleepers drawn from the world's bodies, the
// per-event reactions (bells, the cord tug, the snip), the capybara's mimes, the win finale (`l20-win-finale`: morning, egg piece,
// confetti, Continue) and the `l20-info` read-hook adapter `getWorkshopL20Info()`.
import Phaser from 'phaser';
import { WORKSHOP_FEATURE_ICON_IDS, displaySize, workshopManifest } from '../assets';
import { ensureSpriteAnim, ensureSpriteFrames, eggArt } from '../art';
import { boardRectToPage } from '../boardView';
import { playEggSfx } from '../eggSound';
import { BALL_ART_SCALE } from '../layout';
import { eggLevel, recordEggPieceAndSave } from '../progress';
import { showContinueAfterVoice } from '../successTiming';
import type { WorkshopL20Info } from '../types';
import { makeButton, type EggButton } from '../ui';
import { eggAvailability } from '../voiceProvider';
import type { Speaker } from './voice/speakerOf';
import type { SpeakerTarget } from '../../../anim/speakerAnimator';
import type { BaseFailInput } from './engine/hooks/sceneHooks';
import type { Placement } from './engine/levelDef';
import type { WorkshopBody } from './engine/matter';
import type { WorldEvent } from './engine/partTypes';
import type { SocketDef } from './engine/placement/sockets';
import type { WorkshopWorld } from './engine/world';
import { BELL_FRIENDS, finaleTimeline, type FailInput, type FailPlan, type L20InfoHook, type L20WinFinale } from './levels/l20.hooks';
import { LEVELS } from './levels';
import { configFromPlacement, placementFrom } from './levels/l20';
import { drawContinueIcon } from './l20Icons';
import { BIP_HIT_BOUNDS, HOME_BUTTON, PLAY_BUTTON, ROBOT_POS } from './l20Hud';
import { LEVER } from './lever';
import {
  BALL_START,
  BELL_RADIUS,
  CAPYBARA,
  COCO_BELL,
  CORD,
  DOMINO,
  DOMINO_Y,
  EGG_NEST,
  FIXED_DOMINOES,
  L20_WORLD,
  LANTERN,
  LEVER_PIVOT,
  MORNING_BELL,
  PIVOT,
  ROPE_A,
  ROPE_B,
  SANDBAG,
  SCISSORS_Y,
  SEESAW_REST_ANGLE,
  SLEEPERS,
  type L20Config,
  type L20PartKind,
  type SleeperId,
} from './levels/l20.constants';
import { hitSide } from './engine/placement/touch';
import { RopeView, SleeperView } from './l20Views';
import { WorkshopScene, type TrayPartDef, type WorkshopLayout } from './WorkshopScene';

const L20_DEF = LEVELS[20];

/** Art the L20 scene needs: the reused 1.1 keys and every Workshop art key. */
const REUSED_ART = ['part-ramp', 'part-bell', 'part-ball', 'capybara', 'bunny', 'robot', 'robot-blink', 'confetti', 'egg-nest-0', 'egg-nest-1', 'egg-nest-2', 'egg-nest-3', 'egg-nest-4', 'egg-nest-5'];
export function l20ArtIds(): string[] {
  const own = Object.entries(workshopManifest())
    .filter(([, e]) => e.kind === 'webp' || e.kind === 'sprite')
    .map(([id]) => id);
  return [...REUSED_ART, ...own, ...WORKSHOP_FEATURE_ICON_IDS];
}

/** The scissors face left on the board (flipX): the handle then anchors the cord at H (880,98). */
const SCISSORS_BOARD_SCALE_X = -1;
const TRAY_Y = 752;
const TRAY = { x: 530, y: 750, w: 600, h: 92 } as const;
const PARTS: readonly TrayPartDef[] = [
  { id: 'ramp', kind: 'ramp', art: 'part-ramp', home: { x: 290, y: TRAY_Y }, trayScale: 0.5, minHit: 80, traySway: true },
  { id: 'domino1', kind: 'domino', art: 'ws-domino', home: { x: 420, y: TRAY_Y }, trayScale: 0.78, minHit: 56 },
  { id: 'domino2', kind: 'domino', art: 'ws-domino', home: { x: 490, y: TRAY_Y }, trayScale: 0.78, minHit: 56 },
  { id: 'scissors', kind: 'scissors', art: 'ws-scissors', home: { x: 640, y: TRAY_Y }, trayScale: 0.9, minHit: 70, boardScaleX: SCISSORS_BOARD_SCALE_X },
];
const LAYOUT: WorkshopLayout = { tray: TRAY, play: PLAY_BUTTON, home: HOME_BUTTON, robot: ROBOT_POS, robotHitBounds: BIP_HIT_BOUNDS };
const BUNNY_POS = { x: 60, y: 748 } as const;
const BUNNY_SCALE = 0.38;
/** The bunny's hit size in its own (unscaled) pixels; grown by `refreshLevelTouch` to the 48 CSS px minimum. */
const BUNNY_HIT = { w: 120, h: 200 } as const;
/** The strip slots' dot marker sits on the table, just above its top. */
const STRIP_MARKER_Y = DOMINO.tableTop - 12;
/** The lever art: `ws-lever` (image centre = the pin), `ws-lever-base` (120x40, the pin at display (20,6) sits on the lever pin). */
const LEVER_REST_ANGLE = (LEVER.restDeg * Math.PI) / 180;
const LEVER_BASE_OFFSET = { x: 60 - 20, y: 20 - 6 } as const;
/** Vertical offsets from an image centre to the physics body centre (sandbag: image (42,56) of 84x96; lantern: (28,44) of 56x76). */
const SANDBAG_OFFSET = 8;
const LANTERN_OFFSET = 6;
/** Rope pieces below the cut (the cut is at the scissors, y 110). */
const PIECE_A = ROPE_A.bottom - SCISSORS_Y;
const PIECE_B = ROPE_B.bottom - SCISSORS_Y;
const STUB_FULL = SCISSORS_Y - ROPE_A.top;
const STUB_SHORT = 30;

const PALETTE = { wall: '#f1dcc2' } as const;

type CapyPose = 'idle' | 'ring' | 'facepalm' | 'cheer';

/** The moving bodies the scene draws, read through the world's part handles (ids from levels/l20.ts). */
interface LiveBodies {
  sandbag: WorkshopBody;
  lantern: WorkshopBody;
  seesaw: WorkshopBody;
  lever: WorkshopBody;
  /** `dom<x>` bodies, fixed and placed, in creation order. */
  dominoes: WorkshopBody[];
  /** The start object (`std`), once released. */
  ball: WorkshopBody | null;
}

/** Coco's small bell was rung by a domino (the former L20World.cocoRung, l20World.ts @ fc03542): the bell's first (only) hit event names a `dom<x>` body. */
function cocoRungIn(events: readonly WorldEvent[]): boolean {
  const hit = events.find((e) => e.id.startsWith('bell:coco:'));
  return hit !== undefined && hit.id.slice('bell:coco:'.length).startsWith('dom');
}

/** The domino row stopped (the former L20World.dominoRowStopped): some domino tipped but Coco's bell was not rung by a domino. */
function dominoRowStoppedIn(events: readonly WorldEvent[]): boolean {
  return !cocoRungIn(events) && events.some((e) => /^domino:\d+:fallen$/.test(e.id));
}

export class WorkshopL20Scene extends WorkshopScene<FailPlan> {
  private capyBob: Phaser.Tweens.Tween | null = null;
  private continueBtn: EggButton | null = null;
  private cancelContinue: (() => void) | null = null;

  // Views.
  private bgMorning!: Phaser.GameObjects.Container;
  private sleepers = new Map<SleeperId, SleeperView>();
  private dominoViews = new Map<string, Phaser.GameObjects.Container>();
  private seesawView!: Phaser.GameObjects.Container;
  private sandbagView!: Phaser.GameObjects.Container;
  private lanternView!: Phaser.GameObjects.Container;
  private ballView!: Phaser.GameObjects.Container;
  private ropeA!: RopeView;
  private ropeB!: RopeView;
  private leverView!: Phaser.GameObjects.Container;
  private cordLeg!: RopeView;
  private cordTug: Phaser.GameObjects.Graphics | null = null;
  private leverTripped = false;
  private scissorsClosed = false;
  private stubs: Partial<Record<'A' | 'B', RopeView>> = {};
  private pieces: Partial<Record<'A' | 'B', RopeView>> = {};
  private stubLength = { A: STUB_FULL, B: STUB_FULL };
  private cutDone: { A: boolean; B: boolean } = { A: false, B: false };
  private cocoBell!: Phaser.GameObjects.Container;
  private morningBell!: Phaser.GameObjects.Container;
  private morningBellRope!: RopeView;
  private snipSprite: Phaser.GameObjects.Sprite | null = null;
  private capy!: Phaser.GameObjects.Container;
  private capyPose: CapyPose = 'idle';
  private nest!: Phaser.GameObjects.Container;
  private bunny!: Phaser.GameObjects.Container;

  // L20 state for the hook.
  private oneBellFails = 0;
  private feedback: WorkshopL20Info['feedback'] = null;
  private eggPieceInNest = false;
  private morningShown = false;

  constructor() {
    super({ key: 'WorkshopL20Scene', def: L20_DEF });
  }

  /** What the placements make right now, in the L20 shape (the read hook's `config`, the fail plan's input). */
  private get config(): L20Config {
    return configFromPlacement(this.placement);
  }

  // ---------------------------------------------------------------- template methods: setup

  protected artIds(): string[] {
    return l20ArtIds();
  }

  protected boardColor(): string {
    return PALETTE.wall;
  }

  protected layout(): WorkshopLayout {
    return LAYOUT;
  }

  protected partViews(): readonly TrayPartDef[] {
    return PARTS;
  }

  /** The L20 placement in its canonical form: through L20Config and back (the slots sorted), as the world was always built. */
  protected normalizePlacement(placement: Placement): Placement {
    return placementFrom(configFromPlacement(placement));
  }

  protected stripMarkerY(_socket: SocketDef): number {
    return STRIP_MARKER_Y;
  }

  protected resetLevelState(): void {
    this.sleepers.clear();
    this.dominoViews.clear();
    this.stubs = {};
    this.pieces = {};
    this.stubLength = { A: STUB_FULL, B: STUB_FULL };
    this.cutDone = { A: false, B: false };
    this.leverTripped = false;
    this.scissorsClosed = false;
    this.cordTug = null;
    this.continueBtn = null;
    this.cancelContinue?.();
    this.cancelContinue = null;
    this.oneBellFails = 0;
    this.feedback = null;
    this.eggPieceInNest = false;
    this.morningShown = false;
    this.capyPose = 'idle';
  }

  protected onShutdown(): void {
    this.cancelContinue?.();
    this.cancelContinue = null;
  }

  // ---------------------------------------------------------------- build

  /** Background (dawn, with the morning one waiting on top at alpha 0), then the static fixtures layer. Static bodies are invisible. */
  protected drawBackdrop(): void {
    const wall = this.add.graphics().setDepth(-1);
    wall.fillStyle(0xf1dcc2, 1);
    wall.fillRect(-400, -400, L20_WORLD.width + 800, L20_WORLD.height + 800);
    eggArt(this, 'ws-l20-bg-dawn', 640, 400).setDepth(0);
    this.bgMorning = eggArt(this, 'ws-l20-bg-morning', 640, 400).setDepth(1).setAlpha(0);
    eggArt(this, 'ws-l20-fixtures', 640, 400).setDepth(5);
    // The static part of the cord (P0 -> P1 -> P2 -> the scissors handle) sits above the fixtures; the lever-tip -> P0 leg is live.
    eggArt(this, 'ws-l20-cord', 640, 400).setDepth(5.5);
  }

  protected drawLevel(): void {
    this.drawMachine();
    this.drawTown();
    this.drawCharacters();
  }

  /** Everything that moves in a run, drawn at its rest pose (restViews puts it there again after a failed run). */
  private drawMachine(): void {
    // Ropes, the hung objects, the seesaw, the dominoes, the ball, both bells.
    this.ropeA = new RopeView(this, 8);
    this.ropeB = new RopeView(this, 8);
    this.sandbagView = this.hangingObject('ws-sandbag', SANDBAG.x, SANDBAG.y, SANDBAG_OFFSET).setDepth(13);
    this.lanternView = this.hangingObject('ws-lantern', LANTERN.x, LANTERN.y, LANTERN_OFFSET).setDepth(13);
    this.tweens.add({ targets: this.lanternView.getAt(0), alpha: 0.8, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.seesawView = eggArt(this, 'ws-seesaw', PIVOT.x, PIVOT.y).setDepth(9);
    // The shared lever: its post and right stop are baked in `ws-lever-base` (it moves with the pin); the plank turns with the body.
    eggArt(this, 'ws-lever-base', LEVER_PIVOT.x + LEVER_BASE_OFFSET.x, LEVER_PIVOT.y + LEVER_BASE_OFFSET.y).setDepth(5.8);
    this.leverView = eggArt(this, 'ws-lever', LEVER_PIVOT.x, LEVER_PIVOT.y).setDepth(11).setRotation(LEVER_REST_ANGLE);
    this.cordLeg = new RopeView(this, 8);
    for (const x of [FIXED_DOMINOES[0], FIXED_DOMINOES[1], ...FIXED_DOMINOES.slice(2)]) {
      this.dominoViews.set(`dom${x}`, eggArt(this, 'ws-domino', x, DOMINO_Y).setDepth(12));
    }
    this.ballView = eggArt(this, 'part-ball', BALL_START.x, BALL_START.y).setDepth(30).setScale(BALL_ART_SCALE);

    // Coco's small bell hangs free (the fixtures art holds its painted bracket; the old code-drawn pedestal sat on the lever's left tip).
    this.cocoBell = eggArt(this, 'part-bell', COCO_BELL.x, COCO_BELL.y).setDepth(12).setScale((BELL_RADIUS * 2 + 8) / displaySize('part-bell').w);

    // The morning bell: its body centre (sensor) is the image centre; it swings about the hook at 8% of the image height.
    const { h: bh } = displaySize('ws-bell-morning');
    const imageTop = MORNING_BELL.y - bh / 2;
    const pivotY = imageTop + 0.08 * bh;
    this.morningBell = this.add.container(MORNING_BELL.x, pivotY).setDepth(12);
    const bellArt = eggArt(this, 'ws-bell-morning', 0, MORNING_BELL.y - pivotY);
    this.morningBell.add(bellArt);
    this.morningBellRope = new RopeView(this, 8);
    this.morningBellRope.set(MORNING_BELL.x, 60, MORNING_BELL.x, imageTop + 6);
  }

  /** A hung object: the container sits on the BODY centre; the art is offset up so its centre-of-mass point is the body centre. */
  private hangingObject(id: string, x: number, y: number, offset: number): Phaser.GameObjects.Container {
    const c = this.add.container(x, y);
    c.add(eggArt(this, id, 0, -offset));
    return c;
  }

  /** Six windows with their sleeping friends behind the machines, y 140-380. */
  private drawTown(): void {
    SLEEPERS.forEach((s, i) => {
      const view = new SleeperView(this, s.id, s.x, s.y, 2);
      view.startBreathing(i * 230);
      this.sleepers.set(s.id, view);
    });
  }

  /** The capybara, the nest and the bunny (the story teller); Bip is the shared scene's. */
  private drawCharacters(): void {
    this.capy = eggArt(this, 'capybara', CAPYBARA.x, CAPYBARA.y).setScale(CAPYBARA.scale).setDepth(10);
    this.capyBob = this.tweens.add({ targets: this.capy, y: CAPYBARA.y - 3, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.nest = eggArt(this, `egg-nest-${eggLevel(this.progress)}`, EGG_NEST.x, EGG_NEST.y).setScale(EGG_NEST.scale).setDepth(10);
    this.bunny = eggArt(this, 'bunny', BUNNY_POS.x, BUNNY_POS.y).setDepth(25).setScale(BUNNY_SCALE);
    this.bunny.setSize(BUNNY_HIT.w, BUNNY_HIT.h).setInteractive({ useHandCursor: true });
    this.bunny.on('pointerdown', () => {
      if (this.phase === 'build') void this.speak('vo-fr-ws-l20-story');
    });
  }

  /** The bunny's invisible hit area grows to 48 CSS px like the parts and buttons. */
  protected refreshLevelTouch(): void {
    const side = Math.max(this.touchMin / BUNNY_SCALE, 1);
    this.bunny.setSize(hitSide(BUNNY_HIT.w, 0, side), hitSide(BUNNY_HIT.h, 0, side));
    if (this.bunny.input?.hitArea) (this.bunny.input.hitArea as Phaser.Geom.Rectangle).setSize(this.bunny.width, this.bunny.height);
  }

  // ---------------------------------------------------------------- voice and ambience

  /** L20's cast: Bip, the bunny (the story teller: the narrator lines), the capybara, and the six friends of the town (one, or all of them for the chorus). */
  protected speakerTargets(who: Speaker): readonly SpeakerTarget[] {
    if (who === 'bip') return [this.robotView];
    if (who === 'narrator') return this.bunny ? [this.bunny] : [];
    if (who === 'capybara') return this.capy ? [this.capy] : [];
    if (who === 'everyone') return [...this.sleepers.values()].map((s) => s.container);
    const sleeper: SleeperId | null = who === 'coco' || who === 'pom' ? 'cocopom' : who === 'moustache' || who === 'bruno' || who === 'plume' || who === 'pip' || who === 'grandpere' ? who : null;
    const view = sleeper ? this.sleepers.get(sleeper) : undefined;
    return view ? [view.container] : [];
  }

  /** Soft snoring now and then while the town sleeps (low volume; stops on the win). */
  protected startAmbient(): void {
    this.time.addEvent({
      delay: 7000,
      loop: true,
      callback: () => {
        if (this.alive && this.phase !== 'success') playEggSfx('sfx-ws-snore', { volume: 0.2 });
      },
    });
  }

  // ---------------------------------------------------------------- rest pose and sync

  protected restViews(): void {
    this.sandbagView.setPosition(SANDBAG.x, SANDBAG.y).setRotation(0).setScale(1);
    this.lanternView.setPosition(LANTERN.x, LANTERN.y).setRotation(0);
    this.seesawView.setPosition(PIVOT.x, PIVOT.y).setRotation(SEESAW_REST_ANGLE);
    for (const [label, v] of this.dominoViews) v.setPosition(Number(label.slice(3)), DOMINO_Y).setRotation(0);
    for (const part of this.parts.values()) {
      if (part.def.kind === 'domino' && part.socketId) {
        const x = Number(part.socketId.slice(5));
        part.container.setPosition(x, DOMINO_Y).setRotation(0);
      }
    }
    this.ballView.setPosition(BALL_START.x, BALL_START.y).setRotation(0).setVisible(true);
    this.cutDone = { A: false, B: false };
    this.leverTripped = false;
    this.scissorsClosed = false;
    this.cordTug?.destroy();
    this.cordTug = null;
    this.leverView.setRotation(LEVER_REST_ANGLE);
    this.syncCordLeg(LEVER_REST_ANGLE);
    for (const k of ['A', 'B'] as const) {
      this.stubs[k]?.destroy();
      this.pieces[k]?.destroy();
      delete this.stubs[k];
      delete this.pieces[k];
      this.stubLength[k] = STUB_FULL;
    }
    this.ropeA.setVisible(true);
    this.ropeB.setVisible(true);
    this.syncRopes(null);
    this.morningBell.setRotation(0);
    this.cocoBell.setAngle(0);
    for (const part of this.parts.values()) {
      if (part.def.kind === 'scissors') part.container.setAlpha(1);
    }
    this.snipSprite?.destroy();
    this.snipSprite = null;
  }

  /** The rope end at the top of a hung object's image: 48 px above the image centre, which is `offset` above the body centre. */
  private imageTop(body: { position: { x: number; y: number }; angle: number }, offset: number, imageHalf: number): { x: number; y: number } {
    const up = offset + imageHalf;
    return { x: body.position.x + up * Math.sin(body.angle), y: body.position.y - up * Math.cos(body.angle) };
  }

  private syncRopes(bodies: LiveBodies | null): void {
    const a = bodies ? this.imageTop(bodies.sandbag, SANDBAG_OFFSET, displaySize('ws-sandbag').h / 2) : { x: SANDBAG.x, y: ROPE_A.bottom };
    const b = bodies ? this.imageTop(bodies.lantern, LANTERN_OFFSET, displaySize('ws-lantern').h / 2) : { x: LANTERN.x, y: ROPE_B.bottom };
    const aAngle = bodies ? bodies.sandbag.angle : 0;
    const bAngle = bodies ? bodies.lantern.angle : 0;
    for (const [key, rope, end, angle, piece] of [['A', this.ropeA, a, aAngle, PIECE_A], ['B', this.ropeB, b, bAngle, PIECE_B]] as const) {
      if (this.cutDone[key]) {
        // Below the cut: a short piece rides on the object. Above: the stub (updateRopeStubs).
        rope.setVisible(false);
        const top = { x: end.x + piece * Math.sin(angle), y: end.y - piece * Math.cos(angle) };
        let p = this.pieces[key];
        if (!p) {
          p = new RopeView(this, 8);
          this.pieces[key] = p;
        }
        p.set(top.x, top.y, end.x, end.y);
      } else {
        const x = key === 'A' ? SANDBAG.x : LANTERN.x;
        rope.set(x, 60, end.x, end.y);
      }
    }
  }

  /** The live leg of the cord: from the lever's right tip (it moves with the lever) to the fixed pulley P0, drawn with the rope tile. */
  private syncCordLeg(angle: number): void {
    const half = LEVER.length / 2;
    this.cordLeg.set(LEVER_PIVOT.x + half * Math.cos(angle), LEVER_PIVOT.y + half * Math.sin(angle), CORD.P0.x, CORD.P0.y);
  }

  /** Every frame: the cut strings' stubs follow their shrinking length. */
  protected onFrame(): void {
    for (const key of ['A', 'B'] as const) {
      const stub = this.stubs[key];
      if (stub) stub.set(key === 'A' ? SANDBAG.x : LANTERN.x, 60, key === 'A' ? SANDBAG.x : LANTERN.x, 60 + this.stubLength[key]);
    }
  }

  /** The bodies the scene draws, through the part handles (the start object only exists once the world released it). */
  private liveBodies(w: WorkshopWorld): LiveBodies {
    const body = (part: string, name: string): WorkshopBody => {
      const b = w.handle(part).bodies[name];
      if (!b) throw new Error(`WorkshopL20Scene: part "${part}" has no body "${name}"`);
      return b;
    };
    return {
      sandbag: body('sandbag', 'sandbag'),
      lantern: body('lantern', 'lantern'),
      seesaw: body('seesaw', 'seesaw'),
      lever: body('lever', 'lever'),
      dominoes: Object.values(w.handle('dominoRow').bodies),
      ball: w.run.state === 'idle' ? null : body(L20_DEF.start.part.id, 'ball'),
    };
  }

  protected syncViews(w: WorkshopWorld): void {
    const bodies = this.liveBodies(w);
    const put = (c: Phaser.GameObjects.Container, b: { position: { x: number; y: number }; angle: number }): void => {
      c.setPosition(b.position.x, b.position.y).setRotation(b.angle);
    };
    put(this.sandbagView, bodies.sandbag);
    put(this.lanternView, bodies.lantern);
    put(this.seesawView, bodies.seesaw);
    this.leverView.setRotation(bodies.lever.angle);
    this.syncCordLeg(bodies.lever.angle);
    for (const d of bodies.dominoes) {
      const view = this.dominoViewFor(d.label);
      if (view) put(view, d);
    }
    if (bodies.ball) put(this.ballView, bodies.ball);
    this.syncRopes(bodies);
  }

  /** A domino body's view: a fixed domino's own image, or the placed part sitting in that slot. */
  private dominoViewFor(label: string): Phaser.GameObjects.Container | undefined {
    const fixed = this.dominoViews.get(label);
    if (fixed) return fixed;
    const x = Number(label.slice(3));
    return [...this.parts.values()].find((p) => p.def.kind === 'domino' && p.socketId === `slot-${x}`)?.container;
  }

  // ---------------------------------------------------------------- run

  /** Play: the ball waits hidden in the chute until the release. NO snip at Play (v5.1 decision 5): only the lever's cord closes the scissors. */
  protected onRunStart(): void {
    this.ballView.setVisible(false);
  }

  /** The ball leaves the chute (the run is stepped by the shared scene); the cord link and the snip come later, from the lever. */
  protected onRelease(): void {
    playEggSfx('sfx-ws-trapdoor');
    playEggSfx('sfx-ball-roll');
    this.ballView.setVisible(true);
  }

  /** The scissors snip at the top of the string: the 2-frame strip (open, closed, open) or a scaleX squeeze. */
  private playSnip(part: { container: Phaser.GameObjects.Container } | undefined): void {
    if (!part) return;
    playEggSfx('sfx-ws-snip');
    const spec = ensureSpriteAnim(this, 'ws-scissors-snip');
    if (spec) {
      const sprite = this.add.sprite(part.container.x, part.container.y, 'ws-scissors-snip', '0').setDisplaySize(spec.w, spec.h).setFlipX(SCISSORS_BOARD_SCALE_X < 0).setDepth(15);
      this.snipSprite = sprite;
      part.container.setAlpha(0);
      if (!this.anims.exists('ws-scissors-snip-cycle')) {
        this.anims.create({ key: 'ws-scissors-snip-cycle', frames: [{ key: 'ws-scissors-snip', frame: '0' }, { key: 'ws-scissors-snip', frame: '1' }, { key: 'ws-scissors-snip', frame: '0' }], frameRate: spec.fps });
      }
      sprite.play('ws-scissors-snip-cycle');
    } else {
      this.tweens.add({ targets: part.container, scaleY: 0.6, duration: 80, yoyo: true, ease: 'Sine.easeInOut', onComplete: () => part.container.setScale(SCISSORS_BOARD_SCALE_X, 1) });
    }
  }

  /** The lever tripped: the cord tugs (a bright pulse along the drawn polyline). Only the scissors, if any, react to it. */
  private tugCord(): void {
    this.leverTripped = true;
    playEggSfx('sfx-ws-rope-swish');
    this.cordTug?.destroy();
    const g = this.add.graphics().setDepth(5.6);
    g.lineStyle(7, 0xfff1a8, 0.9);
    const pts = [CORD.P0, CORD.P1, CORD.P2, CORD.handle];
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (const p of pts.slice(1)) g.lineTo(p.x, p.y);
    g.strokePath();
    this.cordTug = g;
    this.tweens.add({ targets: g, alpha: 0, duration: 450, onComplete: () => g.destroy() });
  }

  /** The cord closed the scissors on string `which`: the snip animation, then the string's stub shrinks and its lower piece falls with its object. */
  private cutString(which: 'A' | 'B'): void {
    this.scissorsClosed = true;
    this.playSnip(this.parts.get('scissors'));
    this.cutDone[which] = true;
    this.stubLength[which] = STUB_FULL;
    this.stubs[which] = new RopeView(this, 8);
    this.tweens.add({ targets: this.stubLength, [which]: STUB_SHORT, duration: 300, ease: 'Sine.easeOut' });
  }

  /** Turns one world event into sound and tweens. Cosmetic only: nothing here touches a body. */
  protected onWorldEvent(e: WorldEvent): void {
    const [kind, a, b] = e.id.split(':');
    if (kind === 'domino' && b === 'fallen') {
      const pitch = 1 + (((Number(a) * 7) % 17) - 8) / 100;
      playEggSfx('sfx-ws-domino-clack', { pitch });
    } else if (e.id === 'lever:tripped') {
      this.tugCord();
    } else if (kind === 'snip' && (a === 'A' || a === 'B')) {
      this.cutString(a);
    } else if (e.id === 'sandbag:hit-seesaw') {
      playEggSfx('sfx-ws-sandbag-thump');
      this.tweens.add({ targets: this.sandbagView, scaleY: { from: 0.85, to: 1 }, duration: 150 });
      this.time.delayedCall(120, () => playEggSfx('sfx-ws-seesaw-creak'));
    } else if (kind === 'bell' && a === 'coco') {
      playEggSfx('sfx-bell');
      this.tweens.add({ targets: this.cocoBell, angle: { from: -14, to: 14 }, duration: 110, yoyo: true, repeat: 5, onComplete: () => this.cocoBell.setAngle(0) });
      this.twitchFriends('coco');
    } else if (kind === 'bell' && a === 'morning') {
      playEggSfx('sfx-ws-bell-morning');
      this.ringMorningBell();
      this.twitchFriends('morning');
    } else if (e.id === 'lantern:floor') {
      playEggSfx('sfx-ws-lantern-clonk');
    }
  }

  private twitchFriends(bell: 'coco' | 'morning'): void {
    for (const id of BELL_FRIENDS[bell]) this.sleepers.get(id)?.twitch();
  }

  /** Swing +-18 degrees about the hook, 3 swings in 1.2 s, plus two expanding sound arcs. */
  private ringMorningBell(): void {
    this.tweens.add({ targets: this.morningBell, angle: { from: -18, to: 18 }, duration: 200, yoyo: true, repeat: 5, onComplete: () => this.morningBell.setAngle(0) });
    for (let i = 0; i < 2; i++) {
      const arc = this.add.graphics().setDepth(11).setPosition(MORNING_BELL.x, MORNING_BELL.y);
      arc.lineStyle(5, 0xf2b632, 1);
      arc.strokeCircle(0, 0, BELL_RADIUS);
      this.tweens.add({ targets: arc, scale: 2.4, alpha: 0, duration: 900, delay: i * 250, ease: 'Sine.easeOut', onComplete: () => arc.destroy() });
    }
  }

  // ---------------------------------------------------------------- failure (the l20-fail-plan hook's input and the mimes)

  protected failInput(w: WorkshopWorld, base: BaseFailInput): FailInput {
    // Coco's small bell stirred its friends mid-chain (cosmetic): when the chain then failed they fall back asleep.
    const cocoRang = cocoRungIn(w.events);
    if (cocoRang) this.oneBellFails++;
    return {
      failedRuns: base.failedRuns,
      oneBellFails: cocoRang ? this.oneBellFails : 0,
      cocoRang,
      reason: base.reason,
      dominoRowStopped: dominoRowStoppedIn(w.events),
      config: this.config,
      parts: base.parts,
    };
  }

  protected onFailFeedback(plan: FailPlan): void {
    this.feedback = {
      kind: plan.feedback.kind,
      sleepersFallAsleep: plan.feedback.sleepersFallAsleep,
      capybara: plan.feedback.capybara,
      sfx: plan.feedback.sfx,
      voices: plan.voices,
    };
    // The friends who woke fall asleep again, the capybara mimes.
    for (const id of plan.feedback.sleepersFallAsleep) this.sleepers.get(id)?.wakeThenSleepAgain();
    this.capybaraPose(plan.feedback.capybara, 1500);
  }

  // ---------------------------------------------------------------- capybara

  /** The capybara's mime: the pose art when it loaded, else a tween on the base art. */
  private capybaraPose(pose: Exclude<CapyPose, 'idle'>, ms: number): void {
    this.capyPose = pose;
    this.capyBob?.pause();
    this.capy.y = CAPYBARA.y;
    this.time.delayedCall(ms, () => {
      if (!this.alive) return;
      this.capy.y = CAPYBARA.y;
      this.capyBob?.resume();
    });
    const key = `ws-capybara-${pose}`;
    const baseY = CAPYBARA.y;
    if (eggAvailability.isReady(key) && this.textures.exists(key)) {
      const art = eggArt(this, key, this.capy.x, this.capy.y).setScale(CAPYBARA.scale).setDepth(11);
      this.capy.setVisible(false);
      this.time.delayedCall(ms, () => {
        if (!this.alive) return;
        art.destroy();
        this.capy.setVisible(true);
        this.capyPose = 'idle';
      });
      if (pose === 'cheer') this.tweens.add({ targets: art, y: art.y - 26, duration: 180, yoyo: true, repeat: 3, ease: 'Sine.easeOut' });
      if (pose === 'ring') this.tweens.add({ targets: art, angle: { from: -8, to: 8 }, duration: 90, yoyo: true, repeat: 7, onComplete: () => art.setAngle(0) });
      return;
    }
    if (pose === 'ring') {
      this.tweens.add({ targets: this.capy, angle: { from: -8, to: 8 }, duration: 90, yoyo: true, repeat: 7, onComplete: () => this.capy.setAngle(0) });
    } else if (pose === 'cheer') {
      this.tweens.add({ targets: this.capy, y: baseY - 30, duration: 180, yoyo: true, repeat: 3, ease: 'Sine.easeOut' });
    } else {
      this.tweens.add({ targets: this.capy, scaleY: CAPYBARA.scale * 0.9, angle: -6, duration: 300, yoyo: true, hold: ms - 700, ease: 'Sine.easeInOut', onComplete: () => this.capy.setAngle(0).setScale(CAPYBARA.scale) });
    }
    this.time.delayedCall(ms, () => {
      if (this.alive) this.capyPose = 'idle';
    });
  }

  // ---------------------------------------------------------------- win finale (the l20-win-finale hook)

  protected playFinale(token: number): void {
    const finale = this.hook<L20WinFinale>('onWin');
    // Progress: the egg piece is the final shell piece, set once.
    const saved = recordEggPieceAndSave(window.localStorage, this.profileId);
    this.progress = saved.progress;

    // The run ended on the morning-bell step (endOnGoal), so this is the bell: sounds first, then the voice (finaleTimeline, AC-24/AC-25).
    const t = finaleTimeline(finale, SLEEPERS.length);
    // Everyone wakes, staggered; the town crossfades to morning; confetti; the capybara cheers.
    SLEEPERS.forEach((s, i) => this.sleepers.get(s.id)?.wakeUp(t.wakeAtMs[i], finale.wakePopMs));
    this.crossfadeToMorning();
    playEggSfx('sfx-ws-town-wake');
    this.confetti();
    this.capybaraPose('cheer', finale.cheerMs);
    this.robot.cheer();
    this.time.delayedCall(finale.glowNestAtMs, () => this.glowNest());
    this.time.delayedCall(t.eggPiece.flyAtMs, () => {
      if (this.alive && token === this.runToken) this.flyEggPiece(finale.eggFlightMs);
    });

    // Voice: ONE queue (the chorus, then the bravo), starting once every finale sound has ended; no sound starts under a line.
    const voices = this.playFinaleVoices(finale, token, t.voiceStartMs);
    this.cancelContinue?.();
    this.cancelContinue = showContinueAfterVoice(voices, () => {
      this.cancelContinue = null;
      if (this.alive && token === this.runToken) this.addContinue();
    });
  }

  private crossfadeToMorning(): void {
    this.morningShown = true;
    this.tweens.add({ targets: this.bgMorning, alpha: 1, duration: 1200, ease: 'Sine.easeInOut' });
  }

  private glowNest(): void {
    if (!this.alive) return;
    const halo = this.add.graphics().setDepth(9).setPosition(EGG_NEST.x, EGG_NEST.y - 6);
    for (let i = 0; i < 4; i++) {
      halo.fillStyle(0xfff2a8, 0.18);
      halo.fillCircle(0, 0, 40 + i * 18);
    }
    this.tweens.add({ targets: halo, alpha: 0.5, scale: 1.15, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: this.nest, angle: { from: -4, to: 4 }, duration: 160, yoyo: true, repeat: 5, onComplete: () => this.nest.setAngle(0) });
  }

  /** `ws-egg-piece` flies from the morning bell to the nest: an arc, 720 degrees of spin, scale 1.2 -> 0.6, `ms` long; `sfx-success` as it lands. */
  private flyEggPiece(ms: number): void {
    const piece = eggArt(this, 'ws-egg-piece', MORNING_BELL.x, MORNING_BELL.y).setDepth(900).setScale(1.2);
    const from = { x: MORNING_BELL.x, y: MORNING_BELL.y };
    const to = { x: EGG_NEST.x, y: EGG_NEST.y };
    const t = { v: 0 };
    this.tweens.add({
      targets: t,
      v: 1,
      duration: ms,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        piece.setPosition(from.x + (to.x - from.x) * t.v, from.y + (to.y - from.y) * t.v - Math.sin(Math.PI * t.v) * 120);
        piece.setAngle(720 * t.v);
        piece.setScale(1.2 - 0.6 * t.v);
      },
      onComplete: () => {
        piece.destroy();
        if (!this.alive) return;
        playEggSfx('sfx-success');
        // The egg is complete: the full-glow nest takes over with a pop.
        const bigger = eggArt(this, 'egg-nest-5', EGG_NEST.x, EGG_NEST.y).setScale(EGG_NEST.scale).setDepth(10);
        this.nest.destroy();
        this.nest = bigger;
        this.tweens.add({ targets: bigger, scale: { from: EGG_NEST.scale * 1.3, to: EGG_NEST.scale }, duration: 420, ease: 'Back.easeOut' });
        this.tweens.add({ targets: bigger, angle: { from: -5, to: 5 }, duration: 220, yoyo: true, repeat: 3, onComplete: () => bigger.setAngle(0) });
        this.eggPieceInNest = true;
      },
    });
  }

  /** Confetti from the `confetti` strip (a tinted square while it is missing), exploding from the morning bell's side. */
  private confetti(): void {
    const colors = [0xff5252, 0xffd93d, 0x4d96ff, 0x6bcb77, 0xff6fb5, 0x9b5de5];
    const strip = ensureSpriteFrames(this, 'confetti');
    const frameWidth = strip ? this.textures.getFrame('confetti', '0').width : 0;
    const drawn = strip && frameWidth > 0 ? strip.w / frameWidth : 1;
    const emitter = this.add.particles(640, 420, strip ? 'confetti' : this.confettiTexture(), {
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
    emitter.explode(80);
    this.time.delayedCall(2600, () => emitter.destroy());
  }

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

  private addContinue(): void {
    if (!this.alive || this.continueBtn) return;
    const btn = makeButton(this, 640, 640, 180, 112, drawContinueIcon, () => this.goHub());
    btn.container.setDepth(1000);
    this.tweens.add({ targets: btn.container, scale: 1.08, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.continueBtn = btn;
    this.registerControl('continueBtn', btn);
  }

  // ---------------------------------------------------------------- e2e read hook (the l20-info adapter)

  /** ?e2e=1 read hook: state and page-px rectangles of everything the child can tap or drag. Reads only. */
  getWorkshopL20Info(): WorkshopL20Info {
    const info = this.hook<L20InfoHook>('info');
    const rects: WorkshopL20Info['rects'] = this.buttonRects();
    // The hook can be read before build() has made the bunny (slow assets): a partial snapshot, never a throw.
    if (this.bunny) rects.bunny = boardRectToPage(this, this.bunny.x, this.bunny.y, this.bunny.width * BUNNY_SCALE, this.bunny.height * BUNNY_SCALE);
    const parts: WorkshopL20Info['parts'] = [];
    for (const { part, rect, inTray } of this.partSnapshots()) {
      const c = part.container;
      rects[info.partTargets[part.def.id as keyof L20InfoHook['partTargets']]] = rect;
      parts.push({ id: part.def.id, kind: part.def.kind as L20PartKind, x: c.x, y: c.y, socketId: part.socketId, inTray, flipped: part.flipped, scaleX: c.scaleX, rect });
    }
    const sockets: WorkshopL20Info['sockets'] = this.socketSnapshots().map(({ socket: s, occupiedBy, glowing, rect }) => {
      rects[`socket-${s.id}`] = rect;
      return { id: s.id, type: s.type as WorkshopL20Info['sockets'][number]['type'], accepts: s.accepts[0] as L20PartKind, x: s.at.x, y: s.at.y, occupiedBy, glowing, rect };
    });
    const sleepers = {} as WorkshopL20Info['sleepers'];
    for (const [id, v] of this.sleepers) sleepers[id] = { state: v.state, history: [...v.history] };
    const { run, events } = this.runSnapshot();
    const config = this.config;
    return {
      scene: info.scene,
      level: info.level,
      phase: this.phase,
      ready: this.ready,
      introDone: this.introDone,
      failedRuns: this.failedRuns,
      hintsGiven: this.hintsGiven,
      speaking: this.speakingNow(),
      eggPiece: this.progress?.eggPiece === true,
      eggLevel: this.progress ? eggLevel(this.progress) : 0,
      profileId: this.profileId,
      snapMagnet: this.snapMagnet,
      speed: this.speed,
      flipHandle: this.flipHandleInfo(),
      config: { ...config, slots: [...config.slots] },
      sockets,
      parts,
      lastDrop: this.lastDrop,
      run,
      events,
      sleepers,
      background: this.morningShown ? 'morning' : 'dawn',
      capybara: this.capyPose,
      feedback: this.feedback,
      hintGlow: this.hintGlow,
      hintRung: this.hintRung,
      ghost: this.ghost ? { part: this.ghost.partId, socketId: this.ghost.socketId, orientation: this.ghost.orientation } : null,
      trajectory: this.trajectoryInfo(),
      bipPlaced: this.bipPlaced.map((b) => ({ ...b })),
      breakPoint: this.breakPoint ? { ...this.breakPoint } : null,
      leverTripped: this.leverTripped,
      scissorsClosed: this.scissorsClosed,
      eggPieceInNest: this.eggPieceInNest,
      partsInTrayCount: parts.filter((p) => p.inTray).length,
      rects,
      drawnRects: this.drawnRects(),
    };
  }
}
