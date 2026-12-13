// The scene-only part of a Workshop level config (`decor.scene` in src/content/workshop-levels/lNN.json): what the generic level scene
// draws (sleeper, tray views, start object art) and the board poses that differ from the drop pose. Never physics. Pure TS, no Phaser.
import { z } from 'zod';
import { allAssetsManifest, displaySize } from '../assets';
import type { LevelDef } from './engine/levelDef';
import type { PartHandle } from './engine/partTypes';
import type { Point } from './engine/placement/sockets';
import { LEVER } from './lever';
import { basketFactory } from './parts/basket';
import type { PulleyHandle } from './parts/pulley';
import type { RopeHandle } from './parts/rope';
import { tippingTrayFactory } from './parts/tippingTray';
import type { TrayPartDef } from './WorkshopScene';
import { type Box, PLAY_BOX, ROBOT_BOX, TRAY_PANEL } from './hud';
import { BELL } from './engine/materials';
import { rectShape, type Placed } from './freePlacement/geometry';
import { rampFactory } from './parts/ramp';
import type { VoLine } from './voice/voRegistry';

// The closed lists a level config picks from. Extending one is a one-line change here plus what the new value needs elsewhere:
/** Sleepers (`decor.scene.sleeper.who`): a new one also needs its art (`char-<who>-asleep|stir|awake`, `bg-<who>-fg`) and its VO lines
 * (voice/voRegistry.ts, whose cast must name it: the guard below fails tsc otherwise). The scene's speaker is whoever the config names. */
export const SLEEPERS = ['moustache', 'bruno'] as const;
export type SleeperId = (typeof SLEEPERS)[number];
/** Start-object art (`decor.scene.startArt`): a new one also needs its scale in WorkshopLevelScene's START_VIEW_SCALE (tsc enforces the row). */
export const START_ARTS = ['part-ball', 'prop-parcel'] as const;
export type StartArt = (typeof START_ARTS)[number];
/** Release sounds (`decor.scene.releaseSfx`), played by playEggSfx when the start object is released. */
export const RELEASE_SFX = ['sfx-ball-roll', 'sfx-ws-trapdoor'] as const;
export type ReleaseSfx = (typeof RELEASE_SFX)[number];

/** Every sleeper is a voiced character (compile-time guard). */
const SLEEPERS_ARE_VO_CAST: readonly VoLine['character'][] = SLEEPERS;
void SLEEPERS_ARE_VO_CAST;

const point = z.object({ x: z.number(), y: z.number() });

const trayPart = z.object({
  id: z.string(),
  kind: z.string(),
  art: z.string(),
  home: point,
  trayScale: z.number(),
  minHit: z.number(),
  boardScaleX: z.number().optional(),
  traySway: z.boolean().optional(),
  startFlipped: z.boolean().optional(),
});

const sceneConfig = z.object({
  /** Who sleeps in the level (art `char-<who>-asleep|stir|awake`, `bg-<who>-fg`), where and how big. */
  sleeper: z.object({ who: z.enum(SLEEPERS), x: z.number(), y: z.number(), scale: z.number() }),
  /** One view per def tray copy. */
  tray: z.array(trayPart).min(1),
  /** The start object's art (the ball, Bruno's parcel). */
  startArt: z.enum(START_ARTS).default('part-ball'),
  releaseSfx: z.enum(RELEASE_SFX).default('sfx-ball-roll'),
  /** A cosmetic reward the sleeper hands Bip on the win (L3: the whisk). */
  reward: z.object({ art: z.string() }).optional(),
  /** Board poses that are not the drop pose: by part kind, optionally only on one socket, a fixed point and/or an angle (degrees, clockwise). */
  poses: z.array(z.object({ kind: z.string(), socket: z.string().optional(), at: point.optional(), angle: z.number() })).default([]),
  /** A minimal config waiting for its real design (the new L1, until the Band 1 doc). */
  placeholder: z.boolean().default(false),
});

export type LevelSceneConfig = z.infer<typeof sceneConfig>;

const cache = new WeakMap<LevelDef, LevelSceneConfig>();

/** The scene config of a level def; throws naming the level when it is missing or malformed. */
export function levelSceneConfig(def: LevelDef): LevelSceneConfig {
  const hit = cache.get(def);
  if (hit) return hit;
  const parsed = sceneConfig.safeParse(def.decor.scene);
  if (!parsed.success) throw new Error(`LevelDef ${String(def.id)}: decor.scene is invalid: ${parsed.error.message}`);
  cache.set(def, parsed.data);
  return parsed.data;
}

/** Unsocketed part kinds the scene draws itself (`drawStaticPart`); every other unsocketed part gets the generic body views. */
export const STATIC_VIEW_KINDS: ReadonlySet<string> = new Set(['basket', 'ramp']);

/** The def's unsocketed parts that get the generic part view (kid parts are the tray views). */
export function partViewParts(def: LevelDef): Array<Extract<LevelDef['build'][number], { part: unknown }>['part']> {
  return def.build.flatMap((e) => ('part' in e && e.part.socket === undefined && !STATIC_VIEW_KINDS.has(e.part.kind) ? [e.part] : []));
}

/** The art the generic part view needs loaded for this level: `ws-<kind>` of each such part, when the manifest has that key (else the view draws a placeholder card). */
export function partViewArtIds(def: LevelDef): string[] {
  const manifest = allAssetsManifest();
  return [...new Set(partViewParts(def).map((p) => `ws-${p.kind}`))].filter((id) => id in manifest);
}

/**
 * Part kinds pinned on a hinge: the view draws the `ws-<kind>` manifest anchor (the art's pivot mark: the seesaw's knob, the lever's pin, the
 * catapult's ring) on the hinge's world point (the part's `params.pivot`, carried by the body), not on the body's centre of mass: the cup,
 * the counterweight and unequal arms shift the centre of mass off the pivot. A kind not listed keeps the old rule (anchor on the centre of mass).
 * A new hinged kind with art needs a row here and a manifest anchor on its pivot mark.
 */
export const PIVOT_ART_KINDS: ReadonlySet<string> = new Set(['seesaw', 'lever', 'catapult']);

/** The hinge point of a pivot-anchored part in its body's own frame (un-rotated, from the body's centre of mass); {0,0} for every other part. */
export function viewPin(part: { kind: string; params: unknown }, body: { position: Point; angle: number }): Point {
  const pivot = (part.params as { pivot?: Point }).pivot;
  if (!PIVOT_ART_KINDS.has(part.kind) || !pivot) return { x: 0, y: 0 };
  const dx = pivot.x - body.position.x;
  const dy = pivot.y - body.position.y;
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

/** Where the art's anchor is drawn for a body at `pos` turned by `angle`: the pin carried with the body (the pin is {0,0} for an unpinned part: the centre of mass). */
export function viewPoint(pin: Point, pos: Point, angle: number): Point {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: pos.x + pin.x * c - pin.y * s, y: pos.y + pin.x * s + pin.y * c };
}

/**
 * The catapult art is drawn in slices so its ends match the body for any arms: the art's ring (manifest anchor) sits on the pivot, the
 * rod left of it is stretched to `armLeft`, the rod right of it and the cup are stretched to `armRight` (the cup to the body's cup, cupW + the
 * 12 px of its walls), and the left end cap and the ring itself keep their size. All numbers are display px of `ws-catapult` (measured on the file).
 */
export const CATAPULT_ART = { left: 4.5, right: 363, cap: 12, ringHalf: 9.3, cupFrom: 287.5 } as const;
export interface CatapultSlice {
  /** The art columns [u0, u1] drawn ... */
  u0: number;
  u1: number;
  /** ... on this span along the arm axis, from the pivot (negative = left of it). */
  t0: number;
  t1: number;
}
export function catapultSlices(arms: { armLeft: number; armRight: number; cupW: number }, ringX: number): CatapultSlice[] {
  const { left, right, cap, ringHalf, cupFrom } = CATAPULT_ART;
  const a = arms.armLeft;
  const b = arms.armRight;
  const cup = arms.cupW + 12;
  return [
    { u0: left, u1: left + cap, t0: -a, t1: -a + cap },
    { u0: left + cap, u1: ringX - ringHalf, t0: -a + cap, t1: -ringHalf },
    { u0: ringX - ringHalf, u1: ringX + ringHalf, t0: -ringHalf, t1: ringHalf },
    { u0: ringX + ringHalf, u1: cupFrom, t0: ringHalf, t1: b - cup },
    { u0: cupFrom, u1: right, t0: b - cup, t1: b },
  ];
}

/** The art of a rope cord (a 10x64 twisted-rope tile, stretched along the cord); the pulley wheel reuses the library prop. */
export const CORD_ART = 'ws-rope';
export const PULLEY_ART = 'prop-pulley';

/** The pulley wheel art's disc centre as a fraction of its height (the bracket sits above it), and its drawn height (board px). */
export const WHEEL_DISC_Y = 0.65;
export const WHEEL_SIZE = 96;
/** The wheel disc's radius (board px): the cord travel over it is the wheel's turn. */
export const WHEEL_RADIUS = 28;
/** The beam's lower edge (board px): a wheel hung lower than its bracket reaches is tied up to it by a hanger cord. */
const CEILING_Y = 70;

/** The wheel's turn (rad) at step `n`: the cord travel of the Atwood lift (speedPx per step from the catch until the lift event) over the wheel's radius; the bucket side goes down, so it turns counter-clockwise. */
export function wheelTurn(h: Pick<PulleyHandle, 'startStep' | 'liftSteps' | 'speedPx'>, n: number): number {
  if (h.startStep === null || h.liftSteps === null || h.speedPx === null) return 0;
  return -(h.speedPx * Math.max(0, Math.min(n - h.startStep, h.liftSteps))) / WHEEL_RADIUS;
}

/** A straight cord between two board points. */
export interface CordSegment {
  a: Point;
  b: Point;
}

/**
 * Where a scripted pulley (no body, no position param) is drawn, derived from the machine around it: the wheel hangs from the ceiling
 * band, centred between the bucket's top and the tipping tray that names this pulley (`params.pulley`); one cord runs from the wheel
 * down to the bucket's top centre and one to the tray's hinge end (its top-left corner, turned with the live tray body: the loaded ball
 * rides on the middle of the tray and would hide a cord tied to its centre). Without a tray the wheel hangs straight above the bucket.
 */
export interface PulleyPlan {
  wheel: Point;
  bucket: Point;
  /** The tipping tray's part id, its cord point at rest and in its own frame (from the body's centre), or null when no tray names this pulley. */
  tray: { partId: string; rest: Point; local: Point } | null;
  /** A short cord from the beam down to the wheel's bracket, or null when the wheel already reaches the beam. */
  hanger: CordSegment | null;
}

/** The lowest the wheel hangs from (board px): the ceiling band sits at about y 40, the bracket of the wheel art reaches up from here. */
const PULLEY_MIN_Y = 100;
/** How far above the tray (or above the bucket, without a tray) the wheel hangs. */
const PULLEY_RISE = 140;
const PULLEY_NO_TRAY_RISE = 260;
/** How far in from the tray's hinge end the cord is tied (board px). */
const TRAY_CORD_INSET = 8;

type DefPart = Extract<LevelDef['build'][number], { part: unknown }>['part'];

/** Adds the hanger cord when the wheel's bracket top hangs more than a few px below the beam. */
function withHanger(plan: Omit<PulleyPlan, 'hanger'>): PulleyPlan {
  const top = plan.wheel.y - WHEEL_DISC_Y * WHEEL_SIZE;
  return { ...plan, hanger: top > CEILING_Y + 6 ? { a: { x: plan.wheel.x, y: CEILING_Y }, b: { x: plan.wheel.x, y: top } } : null };
}

/** The plan of one `pulley` part, or null when its `bucket` is not a basket of the def. */
export function pulleyPlan(def: LevelDef, pulley: DefPart): PulleyPlan | null {
  const parts = def.build.flatMap((e) => ('part' in e ? [e.part] : []));
  const bucketPart = parts.find((p) => p.kind === 'basket' && p.id === (pulley.params as { bucket?: unknown }).bucket);
  if (!bucketPart) return null;
  const b = basketFactory.params.parse(bucketPart.params);
  const bucket = { x: (b.x0 + b.x1) / 2, y: b.top };
  const trayPart = parts.find((p) => p.kind === 'tippingTray' && (p.params as { pulley?: unknown }).pulley === pulley.id);
  if (!trayPart) return withHanger({ wheel: { x: bucket.x, y: Math.max(PULLEY_MIN_Y, b.top - PULLEY_NO_TRAY_RISE) }, bucket, tray: null });
  const t = tippingTrayFactory.params.parse(trayPart.params);
  const local = { x: -t.length / 2 + TRAY_CORD_INSET, y: -t.thickness / 2 };
  const rest = { x: t.x0 + t.length / 2 + local.x, y: t.topY + t.startBelow + local.y };
  const centreX = t.x0 + t.length / 2;
  return withHanger({ wheel: { x: (bucket.x + centreX) / 2, y: Math.max(PULLEY_MIN_Y, t.topY - PULLEY_RISE) }, bucket, tray: { partId: trayPart.id, rest, local } });
}

/** What the level scene draws for a body-less rope or pulley part (no body, so the generic part view skips it). */
export type LinkSpec =
  | { kind: 'rope'; partId: string }
  | { kind: 'pulley'; partId: string; plan: PulleyPlan }
  /** A lever's cord: its `params.cord.polyline` (scene drawing data); the first point is replaced by the live right tip, the rest stay put. */
  | { kind: 'leverCord'; partId: string; pivot: Point; points: Point[] };

/** The def's unsocketed rope and pulley parts that get a link view (a pulley whose bucket is not a basket draws nothing). */
export function linkSpecs(def: LevelDef): LinkSpec[] {
  return partViewParts(def).flatMap((p): LinkSpec[] => {
    if (p.kind === 'rope') return [{ kind: 'rope', partId: p.id }];
    if (p.kind === 'lever') {
      const { pivot, cord } = p.params as { pivot: Point; cord?: { polyline?: Point[] } };
      const points = cord?.polyline ?? [];
      return points.length > 0 ? [{ kind: 'leverCord', partId: p.id, pivot, points }] : [];
    }
    if (p.kind !== 'pulley') return [];
    const plan = pulleyPlan(def, p);
    return plan ? [{ kind: 'pulley', partId: p.id, plan }] : [];
  });
}

/**
 * The cords of a link for the world's current poses. A rope is its live constraint (world anchor to the hung body's centre) and has no
 * cord once cut; a pulley is two cords from the wheel, the tray end following the live tray body.
 */
export function linkSegments(world: { handle(id: string): PartHandle }, spec: LinkSpec): CordSegment[] {
  if (spec.kind === 'rope') {
    const c = (world.handle(spec.partId) as RopeHandle).constraint;
    return c?.bodyB ? [{ a: { x: c.pointA.x, y: c.pointA.y }, b: { x: c.bodyB.position.x, y: c.bodyB.position.y } }] : [];
  }
  if (spec.kind === 'leverCord') {
    const body = world.handle(spec.partId).bodies.lever;
    const half = LEVER.length / 2;
    const tip = body ? { x: spec.pivot.x + half * Math.cos(body.angle), y: spec.pivot.y + half * Math.sin(body.angle) } : spec.points[0];
    const path = [tip, ...spec.points.slice(1)];
    return path.length === 1 ? [] : path.slice(1).map((b, i) => ({ a: path[i], b }));
  }
  const { wheel, bucket, tray } = spec.plan;
  const segs: CordSegment[] = [{ a: wheel, b: bucket }];
  if (tray) {
    const body = world.handle(tray.partId).bodies.tray;
    segs.push({ a: wheel, b: body ? viewPoint(tray.local, body.position, body.angle) : tray.rest });
  }
  if (spec.plan.hanger) segs.push(spec.plan.hanger);
  return segs;
}

/** The art the link views need loaded: the cord for any rope or pulley, the wheel for a pulley (when the manifest has them). */
export function linkArtIds(def: LevelDef): string[] {
  const manifest = allAssetsManifest();
  const specs = linkSpecs(def);
  const wanted = [...(specs.length > 0 ? [CORD_ART] : []), ...(specs.some((s) => s.kind === 'pulley') ? [PULLEY_ART] : [])];
  return wanted.filter((id) => id in manifest);
}

/** The smallest height (board px) a sleeper is drawn at: the config's scale is a floor on this, never a way to make the character tiny. */
export const SLEEPER_MIN_H = 180;
const SLEEPER_GAP = 4;
/** The floor line the sleeper stands on: just above the tray (the parts shelf, `TRAY_PANEL`); the art's bottom padding is 3-5%, so the feet touch it. */
const SLEEPER_FLOOR = TRAY_PANEL.y0 - SLEEPER_GAP;
const BOARD_W = 1280;

/** The axis-aligned box of a `w` x `h` rectangle centred on (x, y) and turned `angle` radians. */
function turnedBox(x: number, y: number, w: number, h: number, angle: number): Box {
  const c = Math.abs(Math.cos(angle));
  const s = Math.abs(Math.sin(angle));
  const hw = (w * c + h * s) / 2;
  const hh = (w * s + h * c) / 2;
  return { x0: x - hw, y0: y - hh, x1: x + hw, y1: y + hh };
}

/**
 * The boxes (board px) the level's machine is drawn in, from the level data: its walls and rails, its unsocketed baskets and ramps,
 * the bell, and every part a socket takes, as drawn once placed there (the tray art at `boardPoseOf`). `opts.baskets: false` leaves the
 * unsocketed baskets out (a sleeper may stand behind a pot: L1 / L2, #243 note).
 */
export function machineBoxes(def: LevelDef, opts: { baskets?: boolean } = {}): Box[] {
  const out: Box[] = [];
  const art = (id: string, x: number, y: number, scale = 1, angle = 0): void => {
    const { w, h } = displaySize(id);
    out.push(turnedBox(x, y, w * scale, h * scale, angle));
  };
  for (const entry of def.build) {
    if ('fixture' in entry) {
      const f = entry.fixture;
      if (f.kind === 'box') out.push({ x0: f.x0, y0: f.y0, x1: f.x1, y1: f.y1 });
      if (f.kind === 'chute') out.push({ x0: f.x - 52, y0: f.top, x1: f.x + 52, y1: f.bottom });
      if (f.kind === 'rect') out.push(turnedBox(f.at.x, f.at.y, f.w, f.h, f.angle));
      if (f.kind === 'seg') {
        // The top surface runs a→b; the thickness hangs on one side of it (as the level scene draws it).
        const len = Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y) || 1;
        const n = { x: (-(f.b.y - f.a.y) / len) * f.thickness, y: ((f.b.x - f.a.x) / len) * f.thickness };
        const pts = [f.a, f.b, { x: f.a.x + n.x, y: f.a.y + n.y }, { x: f.b.x + n.x, y: f.b.y + n.y }];
        const xs = pts.map((p) => p.x);
        const ys = pts.map((p) => p.y);
        out.push({ x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) });
      }
    } else if (entry.part.socket === undefined && entry.part.kind === 'basket' && opts.baskets !== false) {
      const { x0, x1, top, bottom } = basketFactory.params.parse(entry.part.params);
      out.push({ x0: x0 - 12, y0: top, x1: x1 + 12, y1: bottom }); // the prop art is drawn 12 px wider on each side
    } else if (entry.part.socket === undefined && entry.part.kind === 'ramp') {
      const { x, y } = rampFactory.params.parse(entry.part.params);
      art('part-ramp', x, y);
    }
  }
  for (const s of def.sensors) art('part-bell', s.at.x, s.at.y, (BELL.r * 2 + 8) / displaySize('part-bell').w);
  const tray = trayViewsOf(def);
  for (const socket of def.placement.sockets) {
    for (const kind of socket.accepts) {
      const part = tray.find((t) => t.kind === kind);
      if (!part) continue;
      const pose = boardPoseOf(def, kind, socket.id, socket.at);
      art(part.art, pose.x, pose.y, 1, (pose.angle * Math.PI) / 180);
    }
  }
  return out;
}

/** Free mode: the sleeper is pinned far left, never right of this x (the L14-L30 authoring value is 150; L1-L3 use 150-180). */
export const SLEEPER_FREE_MAX_X = 200;

/**
 * The spot (centre x) for a sleeper `dw` wide and `dh` tall standing on the floor, in [dw/2, max]: the one nearest `preferred` that
 * overlaps none of `boxes` (the machine boxes in its band). Candidates are just left / right of every box, `dw/2` and `max`. When no
 * spot is clear it returns the candidate that overlaps the machine least (ties: the nearest to `preferred`), never a blind "left of Play".
 */
export function clearSleeperX(preferred: number, dw: number, dh: number, boxes: readonly Box[], max: number): number {
  const inBand = boxes.filter((b) => b.y1 > SLEEPER_FLOOR - dh && b.y0 < SLEEPER_FLOOR);
  const overlap = (x: number): number => sleeperOverlap(x, dw, dh, inBand);
  const lo = dw / 2;
  const candidates = [max, lo, ...inBand.flatMap((b) => [b.x0 - SLEEPER_GAP - dw / 2, b.x1 + SLEEPER_GAP + dw / 2])]
    .filter((x) => x >= lo && x <= max)
    .sort((p, q) => Math.abs(p - preferred) - Math.abs(q - preferred) || q - p);
  let best = candidates[0] ?? max;
  for (const x of candidates) if (overlap(x) < overlap(best)) best = x;
  return best;
}

/** How far (px of width, summed over the boxes) a sleeper `dw` x `dh` standing on the floor at centre `x` reaches into `boxes` (those in its band). */
export function sleeperOverlap(x: number, dw: number, dh: number, boxes: readonly Box[]): number {
  return boxes
    .filter((b) => b.y1 > SLEEPER_FLOOR - dh && b.y0 < SLEEPER_FLOOR)
    .reduce((sum, b) => sum + Math.max(0, Math.min(x + dw / 2, b.x1) - Math.max(x - dw / 2, b.x0)), 0);
}

/** The board's left wall (x 20-40) is always beside a far-left sleeper; boxes ending at or left of this x do not count for the free-mode search. */
const FREE_SLEEPER_WALL_X1 = 40;

/**
 * Where and how big the sleeper is drawn: the config's x and scale (`decor.scene.sleeper`) with a floor on the size
 * (`SLEEPER_MIN_H`), standing on the floor line (`SLEEPER_FLOOR`, never floating or lifted: the config's y is not used), kept inside the
 * board, left of Bip and above the tray. Play never moves (hud.ts `playButtonPlacement`), so a sleeper that would reach into Play's
 * largest box (`PLAY_BOX`) moves left of it instead, on to the nearest spot clear of the machine (`machineBoxes`, `clearSleeperX`).
 * In `placement.mode: 'free'` the sleeper is pinned far left instead (never right of `SLEEPER_FREE_MAX_X`): the child may put a part
 * anywhere, so no spot computed from the level data can be trusted; the pinned box is also a free-mode keep-out (`sleeperKeepOuts`).
 * When the pinned spot overlaps the machine (AC-38, bug (b) of #237: the L27-L29 pulley post at x 155-175) it moves to the nearest
 * clear spot at or left of `SLEEPER_FREE_MAX_X`, else (none is clear) to the nearest clear spot left of Play (x about 310 on L27).
 * Every sleeper draw and `sleeperBox` read this.
 */
export function sleeperPose(def: LevelDef): { who: SleeperId; x: number; y: number; scale: number } {
  const cfg = levelSceneConfig(def).sleeper;
  const { w, h } = displaySize(`char-${cfg.who}-asleep`);
  const scale = Math.max(cfg.scale, SLEEPER_MIN_H / h);
  const dw = w * scale;
  const dh = h * scale;
  // Standing on the floor line it would meet Bip (bottom right): stay left of Bip's box.
  let x = Math.min(Math.max(cfg.x, dw / 2), BOARD_W - dw / 2, ROBOT_BOX.x0 - dw / 2);
  if (def.placement.mode === 'free') {
    x = Math.max(dw / 2, Math.min(x, SLEEPER_FREE_MAX_X));
    // The pot (an unsocketed basket) may stand in front of the sleeper by design (L1 / L2); the left wall's margin is not counted.
    const boxes = machineBoxes(def, { baskets: false }).filter((b) => b.x1 > FREE_SLEEPER_WALL_X1);
    if (sleeperOverlap(x, dw, dh, boxes) > 0) {
      const near = clearSleeperX(x, dw, dh, boxes, SLEEPER_FREE_MAX_X);
      x = sleeperOverlap(near, dw, dh, boxes) > 0 ? clearSleeperX(x, dw, dh, boxes, PLAY_BOX.x0 - SLEEPER_GAP - dw / 2) : near;
    }
  } else {
    const left = PLAY_BOX.x0 - SLEEPER_GAP - dw / 2; // the rightmost spot that stays clear of Play
    if (x > left) x = clearSleeperX(x, dw, dh, machineBoxes(def), left);
  }
  return { who: cfg.who, x, y: SLEEPER_FLOOR - dh / 2, scale };
}

/** Free mode: the sleeper's box as a keep-out (a part of any kind, at any pose, cannot rest on it); none in sockets mode. */
export function sleeperKeepOuts(def: LevelDef): Placed[] {
  if (def.placement.mode !== 'free') return [];
  const b = sleeperBox(def);
  return [{ shape: rectShape(b.x1 - b.x0, b.y1 - b.y0), at: { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 } }];
}

/** The board box (px) the asleep sleeper is drawn in: its art's display size times the pose's scale, centred on the pose's point. */
export function sleeperBox(def: LevelDef): Box {
  const { who, x, y, scale } = sleeperPose(def);
  const { w, h } = displaySize(`char-${who}-asleep`);
  return { x0: x - (w * scale) / 2, y0: y - (h * scale) / 2, x1: x + (w * scale) / 2, y1: y + (h * scale) / 2 };
}

export function trayViewsOf(def: LevelDef): readonly TrayPartDef[] {
  return levelSceneConfig(def).tray;
}

/** Where a part sits on the board once placed in `socketId` (dropped at `at`), and its angle in degrees clockwise. */
export function boardPoseOf(def: LevelDef, kind: string, socketId: string, at: { x: number; y: number }): { x: number; y: number; angle: number } {
  const pose = levelSceneConfig(def).poses.find((p) => p.kind === kind && (p.socket === undefined || p.socket === socketId));
  if (!pose) return { x: at.x, y: at.y, angle: 0 };
  return { x: pose.at?.x ?? at.x, y: pose.at?.y ?? at.y, angle: pose.angle };
}
