// Workshop engine LevelDef: the frozen zod schema (design §4.2) and the load-time cross-checks. Pure TS, no Phaser.
// A bad def fails at module load and in unit tests, never silently at runtime. `settings` is deliberately not part of a def
// (magnet / game speed come from storage).
import { z } from 'zod';

const pt = z.object({ x: z.number(), y: z.number() });
const box = z.object({ x0: z.number(), y0: z.number(), x1: z.number(), y1: z.number() });
/**
 * Event pattern: literal, or a trailing '*' glob on the last segment only ('bell:coco:dom*', 'snip:*'). Segments after the first may
 * hold capitals: L20's event ids are 'snip:A' / 'snip:B' (engine/rules.ts matchEvent).
 */
const eventPattern = z.string().regex(/^[a-z0-9-]+(:[A-Za-z0-9-]+)*(:[A-Za-z0-9-]*\*)?$/);
/** A literal event id (no glob): what a part emits, and what `params.event` may override it with (P1.1, Grok review #6). */
export const literalEventId = z.string().regex(/^[a-z0-9-]+(:[A-Za-z0-9-]+)*$/);
/** The instance-id charset of the kinds whose event id embeds it (`bounce:<id>`, `lift:<id>`, `tipped:<id>`): one pattern segment. */
export const EVENT_INSTANCE_ID = /^[A-Za-z0-9-]+$/;
/** Kinds that put their instance id into their event id. */
export const EVENT_ID_KINDS: ReadonlySet<string> = new Set(['spring', 'pulley', 'tippingTray']);
const assetId = z.string().regex(/^[a-z0-9-]+$/);
const hookId = z.string().regex(/^[a-z0-9-]+$/); // must resolve in engine/hooks/registry.ts at load

export const materialId = z.enum(['staticWood', 'ball', 'domino', 'seesaw', 'lever', 'hanging', 'balloon', 'book', 'tray']);
export const partKind = z.enum([
  // P1 batch A (L20)
  // (no 'domino' / 'bell': the dominoes are `dominoRow`, the bells are `def.sensors`; a kind must have a factory in parts/index.ts, AC-12)
  'ramp', 'ball', 'dominoRow', 'seesaw', 'heavyBall', 'rope', 'lever',
  // P1 batch B (notes-sim ports; no live level yet)
  'basket', 'zone', 'spring', 'balloon', 'catapult', 'plankAt', 'plankFoot', 'plankHinge', 'book', 'pulley', 'tippingTray', 'peg',
]);

export const fixture = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('box'), id: z.string().optional(), ...box.shape, material: materialId.default('staticWood') }),
  z.object({ kind: z.literal('floor'), y: z.number().default(700) }), // box(-200,y,1500,y+40)
  z.object({ kind: z.literal('chute'), x: z.number(), top: z.number().default(40), bottom: z.number().default(150) }), // walls x±42..48
  z.object({ kind: z.literal('seg'), a: pt, b: pt, thickness: z.number().default(24) }), // lib4 seg(): top surface on a→b
  z.object({ kind: z.literal('rect'), at: pt, w: z.number(), h: z.number(), angle: z.number().default(0) }),
]);

/** A part instance. `params` is validated by the part's own zod schema in parts/<kind>.ts. */
export const partInst = z.object({
  kind: partKind,
  id: z.string(), // instance id; also the Matter label unless params.label
  params: z.record(z.unknown()).default({}),
  /** Present → the kid fills it: built only when the placement puts a part here (empty → no body, no jitter draw). */
  socket: z.string().optional(),
  /** With `socket`: build this entry only when the Placement puts THIS tray part there (several entries may share a socket: L4 P1 plank or ramp). */
  socketPart: z.string().optional(),
});

export const buildEntry = z.union([z.object({ fixture }), z.object({ part: partInst })]);

export const socketDef = z.object({
  id: z.string(),
  type: z.enum(['ramp', 'strip', 'string', 'plank', 'spring', 'free']),
  at: pt,
  accepts: z.array(z.string()).min(1), // tray part kinds
  snapRadius: z.number().positive(), // world px (L20: ramp 150, strip 60, string 110)
  snapAngles: z.array(z.string()).optional(), // per-level snap set ('0','15R','15L',…,'90')
});

export const trayItem = z.object({
  part: z.string(), // tray kind: 'ramp' | 'domino' | 'scissors' | 'plank' | …
  count: z.number().int().positive(),
  variants: z.array(z.string()).optional(), // ramp: ['down-right','down-left']
  flip: z.enum(['tap', 'none']).default('none'), // L3+ teaches tap-to-flip; L2 = 'none'
  /**
   * Free rotation (default off): the child turns the placed part with the rotate handle through `snapAngles` (degrees, clockwise, the
   * absolute body / view angle; the FIRST entry is the arrival angle, so author the designed angle first). One entry = a fixed angle,
   * no handle. Free mode only (sockets mode never writes an angle). Absent = the part's own params, exactly as before.
   * `free: true` (default off, AC-32): the handle turns the part freely (drag in 1 degree steps, a tap = +15 degrees clockwise), also
   * with one entry (`[0]` = arrives unturned); `snapAngles[0]` stays the arrival / designed angle.
   */
  rotation: z.object({ snapAngles: z.array(z.number().finite()).min(1), free: z.boolean().optional() }).optional(),
});

// socketId → part. `at` / `angle` (degrees, clockwise) are a free pose: ramp (angle about the art), plank and spring (absolute angle) read them;
// absent = the part's own params, exactly as before.
export const placementSchema = z.record(z.object({ part: z.string(), variant: z.string().optional(), at: z.object({ x: z.number().finite(), y: z.number().finite() }).optional(), angle: z.number().finite().optional() }));

export const winRule = z.object({
  all: z.array(eventPattern).min(1),
  order: z.array(z.tuple([eventPattern, z.enum(['<', '<=']), eventPattern])).default([]), // first-occurrence steps
});
export const goalEmit = z.object({ id: eventPattern, when: eventPattern, requires: z.array(eventPattern).default([]) });
export const failRule = z.object({
  reason: z.string(),
  ifNot: eventPattern.optional(), // fires when this event never happened
  if: eventPattern.optional(), // fires when it happened
  ifSocketsEmpty: z.array(z.string()).optional(),
});

export const levelDef = z.object({
  id: z.number().int().min(1).max(30),
  title: z.object({ fr: z.string(), he: z.string().optional(), en: z.string().optional() }),
  markerBand: z.enum(['early', 'advanced']), // source of truth for the markers; authoring rule: early L1-L12, advanced L13-L30 (markers.ts markerBandForLevel)
  theme: z.string(), // §8.3 vocabulary
  world: z.object({ width: z.literal(1280), height: z.literal(800) }),
  run: z.object({
    settleSteps: z.number().int().min(0),
    restSteps: z.number().int().default(60), restSpeed: z.number().default(0.05), restAngular: z.number().default(0.005),
    restGraceSteps: z.number().int().default(60),
    timeoutSteps: z.number().int().positive(), // real-time 60/s
    jitterDefault: z.number().default(0),
    // Run-end options for single-goal levels (L1; all default off, so L20 is unchanged). `endOnGoal`: the run ends in the step that emits
    // def.goal.id. `bounds`: the run ends when a start-object body's centre has x < minX, x > maxX or y > maxY. `endEvents`: the world
    // emits `run:out-of-bounds`, `run:at-rest` or `run:timeout` (the cause) before the result is evaluated, so failReasons can name it.
    endOnGoal: z.boolean().default(false),
    bounds: z.object({ minX: z.number(), maxX: z.number(), maxY: z.number() }).optional(),
    endEvents: z.boolean().default(false),
  }),
  build: z.array(buildEntry).min(1), // ORDER IS PHYSICS (§4.1)
  // `buildBefore` (default off: the start object is built at release): the id of a `build` part; the start object is then built at construction,
  // in the Composite order right before that entry (L1: Machine created the ball before the ramp, and that order is physics). Release only pushes it.
  // Not combinable with `run.settleSteps > 0` (rejected at load: settling would move the early ball before release). A start object with jitter
  // draws its jitter at construction, so it shifts the draws of every part built after it (the order of the build list, not of release).
  start: z.object({ part: partInst, velocity: pt.default({ x: 0, y: 0 }), buildBefore: z.string().optional() }),
  // Goal-order contract: sensors are checked IN THIS ORDER each step, and `goal.requires` is evaluated against events already emitted,
  // so list a required bell BEFORE the goal sensor (L20 lists coco before morning). Reordering changes the goal emission when both ring on the same step.
  sensors: z.array(z.object({ id: z.string(), at: pt, r: z.number().default(44), minSpeed: z.number().default(0.2), minAngular: z.number().default(0.01),
    // Default off: 'overlap' (Collision.collides against the circle). 'distance': a body whose centre is closer than `reach` px (L1, RunWatcher's rule).
    mode: z.enum(['overlap', 'distance']).optional(), reach: z.number().positive().optional() })),
  goal: goalEmit,
  winWhen: winRule,
  failReasons: z.array(failRule).min(1), // first match wins; last rule should be unconditional
  // 'sockets': a drop snaps to a socket (resolveSocketDrop). 'free': a drop rests where it is legal (resolveFreeDropForDef); declare one
  // type 'free' socket per tray part copy, the Placement stays keyed by socket id (AC-18; the world build at a free point is the first free pack's job).
  // `magnet` (free mode only, default absent = on; AC-32): false = no slot snap whatever the parent switch; the typed sockets stay hint slots.
  placement: z.object({ mode: z.enum(['sockets', 'free']), sockets: z.array(socketDef), magnet: z.boolean().optional() }),
  tray: z.array(trayItem),
  solutions: z.array(placementSchema).min(1), // official 50/50 rows; also drive next-needed
  wrongRows: z.array(z.object({ name: z.string(), placement: placementSchema })).default([]),
  timeBudget: z.object({ p95Factor: z.literal(1.5), roundTo: z.literal(0.5), maxSec: z.number() }).optional(),
  hints: z.object({
    ladder: z.enum(['short-2', 'full-6']), // L1 = short-2, L20 = full-6
    glowOrder: z.array(z.string()), // socket ids / groups, in next-needed order
    breakPoint: z.object({ resolver: z.string(), params: z.record(z.unknown()).default({}) }).optional(),
  }),
  vo: z.object({
    intro: z.array(z.string()).default([]), // VoRegistry logical keys
    help: z.array(z.string()).default([]), // French help rungs for a tap on Bip (1st, 2nd); `ear` (Hebrew) plays from the 3rd tap. Empty: `ear` at once
    ear: z.string(),
    win: z.array(z.string()).default([]),
    failByReason: z.record(z.array(z.string())).default({}),
  }),
  art: z.object({ bg: z.array(assetId).default([]), extras: z.array(assetId).default([]) }),
  decor: z.record(z.unknown()).default({}), // scene-only positions (sleepers, nest, capybara); never physics
  hooks: z.object({ failPlan: hookId.optional(), onWin: hookId.optional(), info: hookId.optional(), nextNeeded: hookId.optional(), intro: hookId.optional() }).default({}),
});
export type LevelDef = z.infer<typeof levelDef>;
export type Placement = z.infer<typeof placementSchema>;

/** What a def's references must resolve against at load: hook registry ids, VoRegistry logical keys, merged art manifest ids. */
export interface LevelDefDeps {
  hooks: ReadonlySet<string>;
  voKeys: ReadonlySet<string>;
  artIds: ReadonlySet<string>;
}

function checkPlacement(where: string, placement: Placement, accepts: ReadonlyMap<string, readonly string[]>): void {
  for (const [socketId, put] of Object.entries(placement)) {
    const ok = accepts.get(socketId);
    if (ok === undefined) throw new Error(`${where}: socket "${socketId}" is not declared in placement.sockets`);
    if (!ok.includes(put.part)) throw new Error(`${where}: socket "${socketId}" does not accept part "${put.part}" (accepts: ${ok.join(', ')})`);
  }
}

/** Parses a def with zod, then runs the load-time cross-checks. Throws an Error naming the offending id. */
export function parseLevelDef(input: unknown, deps: LevelDefDeps): LevelDef {
  const def = levelDef.parse(input);
  const tag = `LevelDef ${String(def.id)}`;

  const accepts = new Map<string, readonly string[]>(def.placement.sockets.map((s) => [s.id, s.accepts]));

  for (const entry of def.build) {
    if ('part' in entry && entry.part.socket !== undefined && !accepts.has(entry.part.socket)) {
      throw new Error(`${tag}: build part "${entry.part.id}" names socket "${entry.part.socket}" that is not declared in placement.sockets`);
    }
  }

  if (def.placement.mode === 'free') {
    // Free mode registers every drop under a `type: 'free'` socket: a tray part no free socket accepts could never be placed (AC-18).
    for (const item of def.tray) {
      if (!def.placement.sockets.some((s) => s.type === 'free' && s.accepts.includes(item.part))) {
        throw new Error(`${tag}: placement.mode is "free" but no socket of type "free" accepts tray part "${item.part}"`);
      }
    }
  }
  for (const item of def.tray) {
    if (item.rotation && def.placement.mode !== 'free') throw new Error(`${tag}: tray part "${item.part}" has rotation but placement.mode is not "free"`);
  }
  if (def.placement.magnet !== undefined && def.placement.mode !== 'free') throw new Error(`${tag}: placement.magnet is set but placement.mode is not "free"`);

  if (def.start.buildBefore !== undefined) {
    const named = def.build.some((entry) => 'part' in entry && entry.part.id === def.start.buildBefore);
    if (!named) throw new Error(`${tag}: start.buildBefore "${def.start.buildBefore}" is not the id of a build part`);
    if (def.run.settleSteps > 0) throw new Error(`${tag}: start.buildBefore needs run.settleSteps 0 (the early start object would move during settling)`);
  }

  for (const sensor of def.sensors) {
    if (sensor.mode === 'distance' && sensor.reach === undefined) throw new Error(`${tag}: sensor "${sensor.id}" has mode "distance" but no reach`);
  }

  const parts = [...def.build.flatMap((entry) => ('part' in entry ? [entry.part] : [])), def.start.part];
  for (const part of parts) {
    if (EVENT_ID_KINDS.has(part.kind) && !EVENT_INSTANCE_ID.test(part.id)) {
      throw new Error(`${tag}: ${part.kind} part "${part.id}": its id becomes an event segment and must match ${String(EVENT_INSTANCE_ID)}`);
    }
  }

  for (const [slot, id] of Object.entries(def.hooks)) {
    if (!deps.hooks.has(id)) throw new Error(`${tag}: hooks.${slot} "${id}" is not a registered hook id`);
  }

  const voKeys = [...def.vo.intro, ...def.vo.help, def.vo.ear, ...def.vo.win, ...Object.values(def.vo.failByReason).flat()];
  for (const key of voKeys) {
    if (!deps.voKeys.has(key)) throw new Error(`${tag}: VO key "${key}" is not in the VoRegistry`);
  }

  for (const id of [...def.art.bg, ...def.art.extras]) {
    if (!deps.artIds.has(id)) throw new Error(`${tag}: art id "${id}" is not in the art manifest`);
  }

  def.solutions.forEach((placement, i) => { checkPlacement(`${tag} solutions[${String(i)}]`, placement, accepts); });
  def.wrongRows.forEach((row) => { checkPlacement(`${tag} wrongRows "${row.name}"`, row.placement, accepts); });

  return def;
}
