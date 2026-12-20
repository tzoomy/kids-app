// The generic Workshop level scene (data-driven levels, Maor's 30-level plan): one scene class for every level config in
// src/content/workshop-levels/lNN.json (physics in the LevelDef, scene-only bits in `decor.scene`, see levelScene.ts). createGame adds
// one instance per config under the key `WorkshopL<n>Scene`. Born as the L2-L4 pack scene (docs/specs/workshop-l2-l4.md).
// The level art is the shared library (bg-moustache-* / bg-bruno-*, the sleepers, the props); the machine's fixtures are drawn in code
// from the def (floor, boxes, chute, slide, shelf) so the board always matches the physics. Kid parts are static once placed. Every other
// unsocketed part (seesaw, dominoRow, catapult, ...) gets generic body views (art `ws-<kind>` or a placeholder card) that follow its bodies in a run; the body-less rope and pulley parts get link views (cords, the wheel). Hints
// come from `pack-fail-plan` (`short-2`) or `full6-fail-plan` (`full-6`); the finale wakes the sleeper and offers Continue.
import Phaser from 'phaser';
import { allAssetsManifest, anchorOf, displaySize, WORKSHOP_FEATURE_ICON_IDS } from '../assets';
import { eggArt } from '../art';
import { playEggSfx } from '../eggSound';
import { BALL_ART_SCALE } from '../layout';
import { isReducedMotion } from '../../../anim/motion';
import { showContinueAfterVoice } from '../successTiming';
import { MISSIONS } from '../progress';
import type { WorkshopLevelInfo } from '../types';
import { BUTTON, makeButton, type EggButton } from '../ui';
import { FINALE_GAP_MS, GIFT_CAP_MS, GIFT_DELAY_MS, GIFT_FLIGHT_MS, giftLandingOf } from './finaleTiming';
import type { BaseFailInput, SceneFailPlan } from './engine/hooks/sceneHooks';
import type { LevelDef } from './engine/levelDef';
import { BALL_KINDS, BELL } from './engine/materials';
import type { WorkshopBody, WorkshopMatter } from './engine/matter';
import type { WorldEvent } from './engine/partTypes';
import type { Point } from './engine/placement/sockets';
import { WorkshopWorld } from './engine/world';
import { full6FailInputFor } from './levels/full6.hooks';
import { packFailInputFor } from './levels/pack.hooks';
import { PACK_KEEP_OUTS, PACK_LAYOUT } from './packLayout';
import { sleeperKeepOuts, boardPoseOf, CORD_ART, levelSceneConfig, linkArtIds, linkSegments, linkSpecs, partViewArtIds, partViewParts, PULLEY_ART, sleeperPose, trayViewsOf, viewPin, viewPoint, catapultSlices, wheelTurn, WHEEL_DISC_Y, WHEEL_RADIUS, WHEEL_SIZE, type CordSegment, type LevelSceneConfig, type LinkSpec, type StartArt } from './levelScene';
import { LEVELS, levelSceneKey } from './levels';
import { catapultFactory } from './parts/catapult';
import type { PulleyHandle } from './parts/pulley';
import type { Placed } from './freePlacement/geometry';
import { VO_REGISTRY } from './voice/voRegistry';
import type { Speaker } from './voice/speakerOf';
import type { SpeakerTarget } from '../../../anim/speakerAnimator';
import { basketFactory } from './parts/basket';
import { rampFactory } from './parts/ramp';
import { WorkshopScene, type TrayPartDef, type WorkshopLayout } from './WorkshopScene';

type FixtureEntry = Extract<LevelDef['build'][number], { fixture: unknown }>['fixture'];
type PartEntry = Extract<LevelDef['build'][number], { part: unknown }>['part'];
type SleeperState = WorkshopLevelInfo['sleeper'];

/** The props drawn over a basket part (the paint pot in L2 / L3, Bruno's basket in L4). */
const BASKET_ART: Record<string, string> = { pot: 'prop-paint-pot', basket: 'prop-basket' };
/** Code-drawn fixtures in the style A pastels (Glossy Plastic): colours only, the geometry is the level def's. */
const FIXTURE = { fill: 0x8fdcc8, edge: 0x4fa892, floor: 0xb9a0dc };
const WALL = '#f1dcc2';
const matterLib = (): WorkshopMatter => (Phaser.Physics.Matter as unknown as { Matter: WorkshopMatter }).Matter;

/** One generic view per body of an unsocketed part: art `ws-<kind>` (or a rounded placeholder card) that follows the body. */
interface PartBodyView {
  partId: string;
  body: string;
  view: Phaser.GameObjects.Container;
  rest: { x: number; y: number; angle: number };
  /** The hinge point in the body's frame (viewPin): the art's anchor is drawn on it; {0,0} (the centre of mass) for an unhinged part. */
  pin: Point;
}

/** A rope's cord, or a pulley's wheel and two cords: drawn from the part's live cord segments (rope / pulley have no body). */
interface LinkView {
  spec: LinkSpec;
  cords: Phaser.GameObjects.Container[];
  /** The rest cords (the throwaway world's poses), put back by restViews. */
  rest: CordSegment[];
  /** The pulley wheel's turning marks (a pulley only): turned by the cord travel of the lift. */
  wheel: Phaser.GameObjects.Container | null;
}

/** The cord's drawn thickness and colour when the rope art is missing. */
const CORD_FALLBACK = { w: 6, color: 0x8a5a33 };

/** A body's size in its own frame (its vertices un-rotated about its position); 60x60 when Matter gives no vertices. */
function bodySize(body: WorkshopBody): { w: number; h: number } {
  const verts = (body as unknown as { vertices?: ReadonlyArray<{ x: number; y: number }> }).vertices ?? [];
  if (verts.length === 0) return { w: 60, h: 60 };
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  let hw = 0;
  let hh = 0;
  for (const v of verts) {
    const dx = v.x - body.position.x;
    const dy = v.y - body.position.y;
    hw = Math.max(hw, Math.abs(dx * c - dy * s));
    hh = Math.max(hh, Math.abs(dx * s + dy * c));
  }
  return { w: hw * 2, h: hh * 2 };
}

/** The manifest id of a VoRegistry key's own-language line. */
function voiceIdOf(key: string): string | null {
  const line = VO_REGISTRY.lines.get(key);
  const own = line?.slots[line.lang];
  return own && 'assetId' in own ? own.assetId : null;
}

/** The scale of each start object's art (levelScene.ts START_ARTS), sized to the start body. A new START_ARTS entry needs a row here. */
const START_VIEW_SCALE: Readonly<Record<StartArt, () => number>> = {
  'part-ball': () => BALL_ART_SCALE,
  'prop-parcel': () => (BALL_KINDS.std.r * 2) / displaySize('prop-parcel').w,
};

export class WorkshopLevelScene extends WorkshopScene {
  protected readonly level: number;
  private readonly cfg: LevelSceneConfig;
  private ballView!: Phaser.GameObjects.Container;
  private partBodyViews: PartBodyView[] = [];
  private linkViews: LinkView[] = [];
  private bellView: Phaser.GameObjects.Container | null = null;
  private sleeperView!: Phaser.GameObjects.Container;
  private sleeperState: SleeperState = 'asleep';
  private reward = false;
  private continueBtn: EggButton | null = null;
  private cancelContinue: (() => void) | null = null;
  /** Settles the gift's landing promise (idempotent); null when no flight is pending. Called by a restart, a shutdown and the next flight. */
  private settleGift: (() => void) | null = null;

  constructor(level: number) {
    const def = LEVELS[level];
    if (!def) throw new Error(`Workshop level ${String(level)} has no config`);
    super({ key: levelSceneKey(level), def });
    this.level = level;
    this.cfg = levelSceneConfig(def);
  }

  // ---------------------------------------------------------------- template methods: setup

  protected artIds(): string[] {
    const sleeper = this.cfg.sleeper.who;
    return [
      'part-ramp',
      'part-ball',
      'part-bell',
      'robot',
      'robot-blink',
      ...this.def.art.bg,
      `bg-${sleeper}-fg`,
      ...this.def.art.extras,
      ...partViewArtIds(this.def),
      ...linkArtIds(this.def),
      // The rotate / flip handle art (B1 of the #251 QA review): without these ids the handle drew its code-drawn cream disc.
      ...WORKSHOP_FEATURE_ICON_IDS,
    ];
  }

  protected boardColor(): string {
    return WALL;
  }

  protected layout(): WorkshopLayout {
    return PACK_LAYOUT;
  }

  protected partViews(): readonly TrayPartDef[] {
    return trayViewsOf(this.def);
  }

  protected boardPose(def: TrayPartDef, socketId: string, at: Point): { x: number; y: number; angle: number } {
    return boardPoseOf(this.def, def.kind, socketId, at);
  }

  protected freeKeepOuts(): readonly Placed[] {
    return [...PACK_KEEP_OUTS, ...sleeperKeepOuts(this.def)];
  }

  protected resetLevelState(): void {
    this.bellView = null;
    this.partBodyViews = [];
    this.sleeperState = 'asleep';
    this.reward = false;
    this.settleGift?.();
    this.continueBtn = null;
    this.cancelContinue?.();
    this.cancelContinue = null;
  }

  protected onShutdown(): void {
    this.settleGift?.();
    this.cancelContinue?.();
    this.cancelContinue = null;
  }

  // ---------------------------------------------------------------- build

  /** The wall, the library background layers, then the fixtures drawn from the def (static bodies are invisible otherwise). */
  protected drawBackdrop(): void {
    const wall = this.add.graphics().setDepth(-1);
    wall.fillStyle(0xf1dcc2, 1);
    wall.fillRect(-400, -400, 1280 + 800, 800 + 800);
    this.def.art.bg.forEach((id, i) => eggArt(this, id, 640, 400).setDepth(i * 0.1));
    const g = this.add.graphics().setDepth(5);
    for (const entry of this.def.build) {
      if ('fixture' in entry) this.drawFixture(g, entry.fixture);
      else if (entry.part.socket === undefined) this.drawStaticPart(entry.part);
    }
  }

  private drawFixture(g: Phaser.GameObjects.Graphics, f: FixtureEntry): void {
    const block = (x0: number, y0: number, x1: number, y1: number): void => {
      g.fillStyle(FIXTURE.fill, 1);
      g.fillRoundedRect(x0, y0, x1 - x0, y1 - y0, 4);
      g.lineStyle(3, FIXTURE.edge, 1);
      g.strokeRoundedRect(x0, y0, x1 - x0, y1 - y0, 4);
    };
    switch (f.kind) {
      case 'floor':
        g.fillStyle(FIXTURE.floor, 1);
        g.fillRect(0, f.y, 1280, 8);
        return;
      case 'box':
        block(f.x0, f.y0, f.x1, f.y1);
        return;
      case 'chute':
        // The physics walls are 6 px thick (x +-42..48); drawn a little wider so the chute reads as one.
        block(f.x - 52, f.top, f.x - 42, f.bottom);
        block(f.x + 42, f.top, f.x + 52, f.bottom);
        return;
      case 'seg': {
        const dx = f.b.x - f.a.x;
        const dy = f.b.y - f.a.y;
        const len = Math.hypot(dx, dy) || 1;
        const n = { x: (-dy / len) * f.thickness, y: (dx / len) * f.thickness };
        const pts = [f.a, f.b, { x: f.b.x + n.x, y: f.b.y + n.y }, { x: f.a.x + n.x, y: f.a.y + n.y }];
        g.fillStyle(FIXTURE.fill, 1);
        g.fillPoints(pts as never, true);
        g.lineStyle(3, FIXTURE.edge, 1);
        g.strokePoints(pts as never, true);
        return;
      }
      case 'rect': {
        const c = Math.cos(f.angle);
        const s = Math.sin(f.angle);
        const corner = (x: number, y: number) => ({ x: f.at.x + x * c - y * s, y: f.at.y + x * s + y * c });
        const pts = [corner(-f.w / 2, -f.h / 2), corner(f.w / 2, -f.h / 2), corner(f.w / 2, f.h / 2), corner(-f.w / 2, f.h / 2)];
        g.fillStyle(FIXTURE.fill, 1);
        g.fillPoints(pts as never, true);
        g.lineStyle(3, FIXTURE.edge, 1);
        g.strokePoints(pts as never, true);
        return;
      }
    }
  }

  /** An unsocketed part: a basket (the paint pot, Bruno's basket) drawn with its prop art, or the fixed ramp (L3 ramp B). */
  private drawStaticPart(part: PartEntry): void {
    if (part.kind === 'basket') {
      const { x0, x1, top, bottom } = basketFactory.params.parse(part.params);
      const art = BASKET_ART[part.id] ?? 'prop-basket';
      const view = eggArt(this, art, (x0 + x1) / 2, (top + bottom) / 2).setDepth(8);
      const size = displaySize(art);
      view.setScale((x1 - x0 + 24) / size.w, (bottom - top) / size.h);
      return;
    }
    if (part.kind === 'ramp') {
      const { x, y, flip } = rampFactory.params.parse(part.params);
      eggArt(this, 'part-ramp', x, y).setDepth(8).setScale(flip ? -1 : 1, 1);
    }
  }

  protected drawLevel(): void {
    const sensor = this.def.sensors[0];
    if (sensor) this.bellView = eggArt(this, 'part-bell', sensor.at.x, sensor.at.y).setDepth(12).setScale((BELL.r * 2 + 8) / displaySize('part-bell').w);
    const s = sleeperPose(this.def);
    this.sleeperView = eggArt(this, `char-${s.who}-asleep`, s.x, s.y).setDepth(9).setScale(s.scale);
    this.tweens.add({ targets: this.sleeperView, scaleY: s.scale * 1.03, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.ballView = this.makeBallView();
    this.partBodyViews = this.makePartBodyViews();
    this.linkViews = this.makeLinkViews();
    // The foreground frame sits under the ghost (13) and the placed parts (14): a part parked near the edge is never hidden by it.
    eggArt(this, `bg-${s.who}-fg`, 640, 400).setDepth(12.5);
  }

  /**
   * The generic part views: every body of every unsocketed part the scene does not draw
   * itself (STATIC_VIEW_KINDS; kid parts are the tray views) gets art `ws-<kind>` when the manifest has it, else a rounded placeholder
   * card the size of the body. A `params.flip === true` mirrors the art. The art's manifest `anchor` (display px, default the image centre) is the point drawn on the body's centre of mass, or on the hinge for a PIVOT_ART_KINDS part (seesaw, catapult: the anchor is the knob / ring). The rest poses come from a throwaway world
   * built with an empty placement (the run's world builds the same unsocketed bodies); syncViews then follows the bodies.
   */
  private makePartBodyViews(): PartBodyView[] {
    const parts = partViewParts(this.def);
    if (parts.length === 0) return [];
    const manifest = allAssetsManifest();
    const w = new WorkshopWorld(matterLib(), this.def, {});
    try {
      return parts.flatMap((part) => Object.entries(w.handle(part.id).bodies).map(([name, body]): PartBodyView => {
        const rest = { x: body.position.x, y: body.position.y, angle: body.angle };
        const art = `ws-${part.kind}`;
        let view: Phaser.GameObjects.Container;
        if (art in manifest) {
          view = eggArt(this, art, 0, 0).setScale((part.params as { flip?: unknown }).flip === true ? -1 : 1, 1);
          // The manifest `anchor` is the art's point that sits on the view's point (the hinge for PIVOT_ART_KINDS, else the centre of mass; default: the image centre).
          const { w: aw, h: ah } = displaySize(art);
          const [ax, ay] = anchorOf(manifest[art]);
          for (const child of view.list) (child as Phaser.GameObjects.Image).setPosition(aw / 2 - ax, ah / 2 - ay);
          if (part.kind === 'catapult') view = this.sliceCatapult(view, part.params, ax, ay) ?? view;
        } else {
          const { w: bw, h: bh } = bodySize(body);
          const g = this.add.graphics();
          g.fillStyle(FIXTURE.fill, 1);
          g.fillRoundedRect(-bw / 2, -bh / 2, bw, bh, 8);
          g.lineStyle(3, FIXTURE.edge, 1);
          g.strokeRoundedRect(-bw / 2, -bh / 2, bw, bh, 8);
          view = this.add.container(0, 0, [g]);
        }
        const pin = viewPin(part, body);
        const at = viewPoint(pin, rest, rest.angle);
        view.setPosition(at.x, at.y).setRotation(rest.angle).setDepth(8);
        return { partId: part.id, body: name, view, rest, pin };
      }));
    } finally {
      w.destroy();
    }
  }

  /**
   * Redraws the catapult art as slices of the same texture, stretched so the drawn arm ends and cup match the body for any arms (catapultSlices):
   * the ring stays on the pivot (the view's origin) and the end cap and ring keep their size. Returns null when the art is not loaded (the placeholder stays).
   */
  private sliceCatapult(base: Phaser.GameObjects.Container, params: unknown, ax: number, ay: number): Phaser.GameObjects.Container | null {
    const img = base.list[0] as Phaser.GameObjects.Image | undefined;
    if (!img || base.getData('placeholder') === true || !('texture' in img)) return null;
    const { armLeft, armRight, cupW } = catapultFactory.params.parse(params);
    const { w: aw, h: ah } = displaySize('ws-catapult');
    const k = img.frame.width / aw; // texture px per display px
    const slices = catapultSlices({ armLeft, armRight, cupW }, ax).map((sl) => {
      const sx = (sl.t1 - sl.t0) / (sl.u1 - sl.u0); // stretch of this slice
      return this.add
        .image(sl.t0 - sl.u0 * sx, -ay, img.texture.key)
        .setOrigin(0, 0)
        .setCrop(sl.u0 * k, 0, (sl.u1 - sl.u0) * k, img.frame.height)
        .setScale(sx / k, ah / img.frame.height);
    });
    const flip = base.scaleX;
    base.destroy();
    return this.add.container(0, 0, slices).setScale(flip, 1);
  }

  /**
   * The link views: one cord per rope part, a wheel and two cords per pulley part (both have no body, so makePartBodyViews skips them).
   * A cord is the `ws-rope` tile stretched between two points (a plain line when the art is missing); the wheel is the library's
   * `prop-pulley` (a plain drawn wheel when it is missing). The rest cords come from a throwaway world, like the body views.
   */
  private makeLinkViews(): LinkView[] {
    const specs = linkSpecs(this.def);
    if (specs.length === 0) return [];
    const w = new WorkshopWorld(matterLib(), this.def, {});
    try {
      return specs.map((spec): LinkView => {
        const rest = linkSegments(w, spec);
        const wheel = spec.kind === 'pulley' ? this.drawWheel(spec.plan.wheel) : null;
        const cords = rest.map(() => this.makeCordView());
        const view: LinkView = { spec, cords, rest, wheel };
        this.poseCords(view, rest);
        return view;
      });
    } finally {
      w.destroy();
    }
  }

  private makeCordView(): Phaser.GameObjects.Container {
    const manifest = allAssetsManifest();
    if (CORD_ART in manifest) return eggArt(this, CORD_ART, 0, 0).setDepth(7);
    return this.add.container(0, 0, [this.add.rectangle(0, 0, CORD_FALLBACK.w, 1, CORD_FALLBACK.color)]).setDepth(7);
  }

  /**
   * The pulley wheel, its disc centred on `at`: the library art, else a drawn teal wheel. Over the cords (depth 7), under the part views.
   * Returns the wheel's turning marks (three small yellow studs on the rim at `at`), which the lift turns: the art itself is one picture
   * with its bracket, so it cannot turn.
   */
  private drawWheel(at: Point): Phaser.GameObjects.Container {
    if (PULLEY_ART in allAssetsManifest()) {
      const scale = WHEEL_SIZE / displaySize(PULLEY_ART).h;
      eggArt(this, PULLEY_ART, at.x, at.y - (WHEEL_DISC_Y - 0.5) * WHEEL_SIZE).setDepth(7.5).setScale(scale);
    } else {
      const g = this.add.graphics().setDepth(7.5);
      g.fillStyle(0x8fdcc8, 1);
      g.fillCircle(at.x, at.y, 30);
      g.lineStyle(4, 0x4fa892, 1);
      g.strokeCircle(at.x, at.y, 30);
      g.fillStyle(0xf2b632, 1);
      g.fillCircle(at.x, at.y, 7);
      g.lineBetween(at.x, at.y - 30, at.x, 40);
    }
    const studs = this.add.graphics();
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * Math.PI) / 3 - Math.PI / 2;
      const x = Math.cos(a) * WHEEL_RADIUS * 0.68;
      const y = Math.sin(a) * WHEEL_RADIUS * 0.68;
      studs.fillStyle(0xf2b632, 1);
      studs.fillCircle(x, y, 4.5);
      studs.lineStyle(1.5, 0x8a5a33, 1);
      studs.strokeCircle(x, y, 4.5);
    }
    return this.add.container(at.x, at.y, [studs]).setDepth(7.6);
  }

  /** Lays each cord of the link on its segment (the art is vertical, stretched to the length and turned); a missing segment hides the cord (a cut rope). */
  private poseCords(link: LinkView, segs: readonly CordSegment[]): void {
    const art = CORD_ART in allAssetsManifest();
    const artH = art ? displaySize(CORD_ART).h : 1;
    link.cords.forEach((cord, i) => {
      const seg = segs[i];
      cord.setVisible(seg !== undefined);
      if (!seg) return;
      const dx = seg.b.x - seg.a.x;
      const dy = seg.b.y - seg.a.y;
      cord.setPosition((seg.a.x + seg.b.x) / 2, (seg.a.y + seg.b.y) / 2).setRotation(Math.atan2(dy, dx) - Math.PI / 2).setScale(1, Math.hypot(dx, dy) / artH);
    });
  }

  /** The start object's view (`decor.scene.startArt`: the ball, Bruno's parcel), sized to its body. */
  private makeBallView(): Phaser.GameObjects.Container {
    const { x, y } = this.startPos();
    const art = this.cfg.startArt;
    return eggArt(this, art, x, y).setDepth(30).setScale(START_VIEW_SCALE[art]());
  }

  private startPos(): Point {
    const p = this.def.start.part.params as { x: number; y: number };
    return { x: p.x, y: p.y };
  }

  // ---------------------------------------------------------------- voice

  /** The level's cast: Bip (the hints) and the sleeper the config names (`decor.scene.sleeper.who`), whose reaction line it speaks (the sleeper view is the current one, asleep or awake). */
  protected speakerTargets(who: Speaker): readonly SpeakerTarget[] {
    if (who === 'bip') return [this.robotView];
    if (who === this.cfg.sleeper.who) return this.sleeperView ? [this.sleeperView] : [];
    return [];
  }

  protected startAmbient(): void {
    this.time.addEvent({
      delay: 7000,
      loop: true,
      callback: () => {
        if (this.alive && this.sleeperState === 'asleep' && this.phase !== 'success') playEggSfx('sfx-ws-snore', { volume: 0.2 });
      },
    });
  }

  // ---------------------------------------------------------------- run

  protected restViews(): void {
    const { x, y } = this.startPos();
    this.ballView.setPosition(x, y).setRotation(0).setVisible(true);
    for (const p of this.partBodyViews) {
      const at = viewPoint(p.pin, p.rest, p.rest.angle);
      p.view.setPosition(at.x, at.y).setRotation(p.rest.angle);
    }
    for (const l of this.linkViews) {
      this.poseCords(l, l.rest);
      l.wheel?.setRotation(0);
    }
    this.bellView?.setAngle(0);
    if (this.phase !== 'success') this.setSleeper('asleep');
  }

  private ballBody(w: WorkshopWorld): WorkshopBody | null {
    if (w.run.state === 'idle') return null;
    return w.handle(this.def.start.part.id).bodies.ball ?? null;
  }

  protected syncViews(w: WorkshopWorld): void {
    const ball = this.ballBody(w);
    if (ball) this.ballView.setPosition(ball.position.x, ball.position.y).setRotation(ball.angle);
    for (const p of this.partBodyViews) {
      const body = w.handle(p.partId).bodies[p.body];
      if (!body) continue;
      const at = viewPoint(p.pin, body.position, body.angle);
      p.view.setPosition(at.x, at.y).setRotation(body.angle);
    }
    for (const l of this.linkViews) {
      this.poseCords(l, linkSegments(w, l.spec));
      if (l.wheel && l.spec.kind === 'pulley') l.wheel.setRotation(wheelTurn(w.handle(l.spec.partId) as PulleyHandle, w.stepCount));
    }
  }

  protected onRelease(): void {
    playEggSfx(this.cfg.releaseSfx);
  }

  protected onWorldEvent(e: WorldEvent): void {
    if (e.id.startsWith('bell:')) {
      playEggSfx('sfx-bell');
      if (this.bellView) this.tweens.add({ targets: this.bellView, angle: { from: -12, to: 12 }, duration: 110, yoyo: true, repeat: 3, onComplete: () => this.bellView?.setAngle(0) });
      this.setSleeper('stir');
    } else if (e.id.startsWith('basket:pot:')) {
      // Plouf: no dedicated sound yet (docs/specs/workshop-l2-l4.md), a soft pop and a code-drawn paint splash over the pot.
      playEggSfx('sfx-pop');
      this.paintSplash();
    } else if (e.id.startsWith('basket:basket:')) {
      playEggSfx('sfx-ws-sandbag-thump');
      this.setSleeper('stir');
    }
  }

  /** A few paint drops jumping out of the pot (the ball fell in). */
  private paintSplash(): void {
    const pot = this.def.build.find((b) => 'part' in b && b.part.id === 'pot');
    if (!pot || !('part' in pot)) return;
    const q = pot.part.params as { x0: number; x1: number; top: number };
    const cx = (q.x0 + q.x1) / 2;
    for (let i = 0; i < 6; i++) {
      const drop = this.add.circle(cx, q.top, 7, 0x5b9bd5).setDepth(31);
      this.tweens.add({ targets: drop, x: cx + (i - 2.5) * 22, y: q.top - 40 - (i % 3) * 18, alpha: 0, duration: 520, ease: 'Quad.easeOut', onComplete: () => drop.destroy() });
    }
  }

  private setSleeper(state: SleeperState): void {
    if (state === this.sleeperState || !this.sleeperView) return;
    this.sleeperState = state;
    const s = sleeperPose(this.def);
    const old = this.sleeperView;
    this.tweens.killTweensOf(old);
    this.sleeperView = eggArt(this, `char-${s.who}-${state}`, s.x, s.y).setDepth(9).setScale(s.scale);
    old.destroy();
    if (state === 'asleep') this.tweens.add({ targets: this.sleeperView, scaleY: s.scale * 1.03, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  // ---------------------------------------------------------------- failure

  /** The ladder's facts for this failure: `short-2` -> `pack-fail-plan`, `full-6` -> `full6-fail-plan` (levels/index.ts pins the pair). */
  protected failInput(_w: WorkshopWorld, base: BaseFailInput): unknown {
    return this.def.hints.ladder === 'full-6' ? full6FailInputFor(this.def, base, this.bipPlaced.length > 0) : packFailInputFor(this.def, base);
  }

  /** The sleeper stirs, then falls asleep again (no sound: the yawn sfx is muted); Bip speaks the plan's lines (the base scene plays them). */
  protected onFailFeedback(_plan: SceneFailPlan): void {
    this.setSleeper('stir');
    const token = this.runToken;
    this.time.delayedCall(900, () => {
      if (!this.alive || token !== this.runToken || this.phase === 'success') return;
      this.setSleeper('asleep');
    });
  }

  // ---------------------------------------------------------------- win

  protected playFinale(token: number): void {
    this.setSleeper('awake');
    this.robot.cheer();
    playEggSfx('sfx-success');
    const landed = this.cfg.reward ? this.flyReward(this.cfg.reward.art, token) : Promise.resolve();
    const voices = this.def.vo.win.map(voiceIdOf).filter((id): id is string => id !== null);
    const voicesDone = this.playFinaleVoices({ voices, voiceGapMs: FINALE_GAP_MS }, token);
    // Continue waits for the win voices AND the gift landing on Bip (docs/specs/workshop-l2-l4.md AC-17); a level without a gift is unchanged.
    const done = Promise.all([voicesDone, landed]);
    this.cancelContinue?.();
    this.cancelContinue = showContinueAfterVoice(done, () => {
      this.cancelContinue = null;
      if (this.alive && token === this.runToken) this.addContinue();
    });
  }

  /**
   * The sleeper hands Bip a gift (L3 the whisk, L6/12/18/24/30 the group gifts; cosmetic, not saved). Returns a promise that settles when
   * the gift has landed, OR the flight was cancelled (a restart, the scene shutting down, the next flight), OR the cap fired: it never
   * hangs and never rejects. `reward` becomes true only when the gift really lands on Bip (the tween's end, or the snap under reduced
   * motion / a hidden tab / the cap), never from a cancel.
   */
  private flyReward(art: string, token: number): Promise<void> {
    this.settleGift?.(); // a stale flight never leaves its Continue waiting
    const s = sleeperPose(this.def);
    const land = giftLandingOf(art);
    const gift = eggArt(this, art, s.x + 40, s.y - 60).setDepth(40).setScale(land.startScale);
    const target = { x: this.robotView.x + land.dx, y: this.robotView.y + land.dy };
    return new Promise<void>((resolve) => {
      let settled = false;
      let cap: ReturnType<typeof setTimeout> | undefined;
      const settle = (): void => {
        if (settled) return;
        settled = true;
        clearTimeout(cap);
        if (this.settleGift === settle) this.settleGift = null;
        resolve();
      };
      this.settleGift = settle;
      // The gift is on Bip (the tween's end or a snap). Only a live scene on the same run counts it.
      const landed = (): void => {
        if (settled) return;
        if (this.alive && token === this.runToken) this.reward = true;
        settle();
      };
      const snap = (): void => {
        if (settled) return;
        this.tweens.killTweensOf(gift);
        if (this.alive && token === this.runToken && gift.scene) gift.setPosition(target.x, target.y).setAngle(0).setScale(land.scale);
        landed();
      };
      if (isReducedMotion() || (typeof document !== 'undefined' && document.hidden)) {
        snap();
        return;
      }
      // A real timer, not a scene timer: a hidden or throttled game loop still lets the cap fire.
      cap = setTimeout(snap, GIFT_CAP_MS);
      this.tweens.add({
        targets: gift,
        x: target.x,
        y: target.y,
        angle: 360,
        scale: land.scale,
        duration: GIFT_FLIGHT_MS,
        delay: GIFT_DELAY_MS,
        ease: 'Sine.easeInOut',
        onComplete: landed,
      });
    });
  }

  private addContinue(): void {
    if (!this.alive || this.continueBtn) return;
    const btn = makeButton(this, 640, 400, 180, 112, BUTTON.continue, () => this.goHub());
    btn.container.setDepth(1000);
    this.tweens.add({ targets: btn.container, scale: 1.08, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.continueBtn = btn;
    this.registerControl('continueBtn', btn);
  }

  /** The mission this level records on a win (mission 1.1 = Workshop level 1; progress.ts MISSIONS). */
  protected missionId(): string | null {
    return MISSIONS.find((m) => m.world === 'workshop' && m.level === this.level)?.id ?? null;
  }

  // ---------------------------------------------------------------- e2e read hook

  /** ?e2e=1 read hook (docs/specs/workshop-l2-l4.md): state and page-px rectangles of everything the child taps or drags. Reads only. */
  getWorkshopLevelInfo(): WorkshopLevelInfo {
    const rects: WorkshopLevelInfo['rects'] = this.buttonRects();
    const showMarkers = this.socketMarkersVisible();
    const parts: WorkshopLevelInfo['parts'] = this.partSnapshots().map(({ part, rect, inTray }) => {
      const c = part.container;
      rects[`part-${part.def.id}`] = rect;
      return { id: part.def.id, kind: part.def.kind, x: c.x, y: c.y, angle: c.angle, socketId: part.socketId, inTray, flipped: part.flipped, rect };
    });
    const sockets: WorkshopLevelInfo['sockets'] = this.socketSnapshots().map(({ socket: s, occupiedBy, glowing, rect }) => {
      rects[`socket-${s.id}`] = rect;
      return { id: s.id, type: s.type, x: s.at.x, y: s.at.y, occupiedBy, glowing, markerVisible: showMarkers && s.type !== 'free' && occupiedBy === null, rect };
    });
    const { run, events } = this.runSnapshot();
    return {
      scene: levelSceneKey(this.level) as WorkshopLevelInfo['scene'],
      level: this.level,
      phase: this.phase,
      ready: this.ready,
      failedRuns: this.failedRuns,
      speaking: this.speakingNow(),
      markersVisible: showMarkers,
      hintRung: this.hintRung,
      hintGlow: this.hintGlow,
      ghost: this.ghost ? { part: this.ghost.partId, socketId: this.ghost.socketId, orientation: this.ghost.orientation } : null,
      breakPoint: this.breakPoint ? { ...this.breakPoint } : null,
      sockets,
      parts,
      placement: structuredClone(this.placement),
      lastDrop: this.lastDrop,
      run,
      events,
      sleeper: this.sleeperState,
      reward: this.reward,
      profileId: this.profileId,
      snapMagnet: this.snapMagnet,
      flipHandle: this.flipHandleInfo(),
      rotateHandle: this.rotateHandleInfo(),
      rects,
      drawnRects: this.drawnRects(),
    };
  }
}
