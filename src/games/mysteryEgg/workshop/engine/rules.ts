// Workshop engine rules: the data predicates of a LevelDef (design §4.2 winRule / goalEmit / failRule), evaluated over the world's
// event list. Pure TS, no Phaser, no Matter.
//
// Event patterns (levelDef.ts `eventPattern`): a literal id, or a trailing '*' glob on the LAST segment only. 'bell:coco:dom*' matches
// 'bell:coco:dom940' but not 'bell:coco:lever'; 'snip:*' matches 'snip:A' and 'snip:B' but not 'snip' or 'snip:A:x'.
// A bell records only its first hit, so "the pattern happened" and "its first occurrence" coincide for bell events (the former
// L20World.won, l20World.ts @ fc03542).
import type { LevelDef, Placement } from './levelDef';
import type { WorldEvent } from './partTypes';

type WinRule = LevelDef['winWhen'];
type GoalEmit = LevelDef['goal'];
type FailRule = LevelDef['failReasons'][number];

/** True when the event id matches the pattern (literal, or a trailing '*' on the last segment). */
export function matchEvent(pattern: string, id: string): boolean {
  if (!pattern.endsWith('*')) return pattern === id;
  const p = pattern.split(':');
  const s = id.split(':');
  if (p.length !== s.length) return false;
  for (let i = 0; i < p.length - 1; i++) if (p[i] !== s[i]) return false;
  const last = p[p.length - 1];
  return s[s.length - 1].startsWith(last.slice(0, -1));
}

/** Step of the first event matching the pattern, or null when none did. Events are appended in step order, so the first match is the earliest. */
export function firstStep(events: readonly WorldEvent[], pattern: string): number | null {
  for (const e of events) if (matchEvent(pattern, e.id)) return e.step;
  return null;
}

/** True when some event matches the pattern. */
export function happened(events: readonly WorldEvent[], pattern: string): boolean {
  return firstStep(events, pattern) !== null;
}

/** The win: every `all` pattern happened, and each `order` constraint holds on first-occurrence steps (`<` strict, `<=` same step ok). */
export function evaluateWin(rule: WinRule, events: readonly WorldEvent[]): boolean {
  if (!rule.all.every((p) => happened(events, p))) return false;
  for (const [a, op, b] of rule.order) {
    const sa = firstStep(events, a);
    const sb = firstStep(events, b);
    if (sa === null || sb === null) return false;
    if (op === '<' ? !(sa < sb) : !(sa <= sb)) return false;
  }
  return true;
}

/** True when the rule's conditions all hold (a rule with no condition always matches). */
function failMatches(rule: FailRule, events: readonly WorldEvent[], placement: Placement): boolean {
  if (rule.ifNot !== undefined && happened(events, rule.ifNot)) return false;
  if (rule.if !== undefined && !happened(events, rule.if)) return false;
  if (rule.ifSocketsEmpty !== undefined && rule.ifSocketsEmpty.some((s) => placement[s] !== undefined)) return false;
  return true;
}

/** The reason of the first matching fail rule (def order). Throws when none matches: the last rule should be unconditional. */
export function evaluateFail(rules: readonly FailRule[], events: readonly WorldEvent[], placement: Placement): string {
  for (const r of rules) if (failMatches(r, events, placement)) return r.reason;
  throw new Error('evaluateFail: no fail rule matched (the last failReasons rule should be unconditional)');
}

/**
 * Whether the goal event fires now: `fired` (an event just emitted) matches `goal.when` and every `requires` pattern already happened
 * (events emitted earlier in the same step count, e.g. the coco bell before the morning bell, or the lever's snip in phase a).
 * The goal fires at most once.
 */
export function shouldEmitGoal(goal: GoalEmit, fired: string, events: readonly WorldEvent[]): boolean {
  if (!matchEvent(goal.when, fired)) return false;
  if (happened(events, goal.id)) return false;
  return goal.requires.every((p) => happened(events, p));
}

/** The run's result and reason at the end of a run: win → 'goal', else the first matching fail rule. */
export function evaluateRun(def: Pick<LevelDef, 'winWhen' | 'failReasons'>, events: readonly WorldEvent[], placement: Placement): { result: 'win' | 'fail'; reason: string } {
  if (evaluateWin(def.winWhen, events)) return { result: 'win', reason: 'goal' };
  return { result: 'fail', reason: evaluateFail(def.failReasons, events, placement) };
}

/**
 * The live-path variant of `evaluateRun` (review #9): a fail-rule gap (the last rule is not unconditional and nothing matched) must not
 * throw out of the step loop, which would leave the scene in a running state that never ends. It reports the gap once (`console.error`
 * and the optional `onGap`) and falls back to the LAST rule's reason. `evaluateRun` stays strict for the sim and the def tests.
 */
export function evaluateRunSafe(
  def: Pick<LevelDef, 'winWhen' | 'failReasons'>,
  events: readonly WorldEvent[],
  placement: Placement,
  onGap?: (message: string) => void,
): { result: 'win' | 'fail'; reason: string } {
  if (evaluateWin(def.winWhen, events)) return { result: 'win', reason: 'goal' };
  for (const r of def.failReasons) if (failMatches(r, events, placement)) return { result: 'fail', reason: r.reason };
  const reason = def.failReasons[def.failReasons.length - 1].reason;
  const message = `evaluateRunSafe: no fail rule matched (the last failReasons rule should be unconditional); falling back to "${reason}"`;
  console.error(message);
  onGap?.(message);
  return { result: 'fail', reason };
}
