// Pure helpers for Travel Suitcase (docs/specs/travel-suitcase.md):
// level plans, request/case selection, adaptive trials, and voice lines.
import type {
  LevelDescriptor,
  SuitcaseColorVariant,
  SuitcaseItem,
  SuitcaseRequestKind as PlanRequestKind,
  TravelSuitcaseContent,
} from '../../content/schema';
import type { TrialResult } from '../../core/adaptive';
import type { SpeechRequest } from '../../core/audio/types';
import type { Lang } from '../templates/choiceServe';
import { baseChoiceId, COPY_SEP, type SuitcaseChoice, type SuitcaseEvent, type SuitcaseRequestKind } from './suitcaseMachine';

export interface SuitcasePlan {
  request: PlanRequestKind;
  choiceCount: number;
  /** Items per request: 1 for L1-L5, 3 for the packing-list levels (`extra.setSize`). */
  setSize: number;
  requestsPerCase: number;
  audioOnly: boolean;
  hintPulse: boolean;
  /** `count` levels: the [min, max] copies asked for (`extra.countMin` / `extra.countMax`). */
  countRange?: readonly [number, number];
  /** `list` levels: slots per curated list (`extra.listSize`). */
  listSize?: number;
  /** `list` levels: each pile holds one spare copy, so stopping at the right number is tested. */
  spare?: boolean;
}

export interface BuiltRequestSpec {
  readonly kind: SuitcaseRequestKind;
  readonly key: string;
  readonly itemId: string;
  readonly targets: readonly string[];
  /** One slot per item to pack; a slot is filled by any of its ids (negation slots list 2 colours). */
  readonly groups: readonly (readonly string[])[];
  readonly needed: number;
  readonly targetItemIds: readonly string[];
  readonly excludedColor?: string;
  /** Kind `'set'` only: the curated set and whether it is the colour or the negation wording. */
  readonly setId?: string;
  readonly setMode?: 'attribute' | 'negation';
  /** Kinds `'count'` / `'list'`: copies to pack per group. */
  readonly counts?: readonly number[];
  /** Kind `'list'` only: the curated list id. */
  readonly listId?: string;
}

/** What `requestLine` needs: a built request (the slot groups only matter to the machine). */
export type RequestLineSpec = Omit<BuiltRequestSpec, 'groups'> & Partial<Pick<BuiltRequestSpec, 'groups'>>;

export interface BuiltRequest {
  readonly choices: SuitcaseChoice[];
  readonly request: BuiltRequestSpec;
  readonly lineText: string;
}

export interface BuiltCase {
  readonly requests: BuiltRequest[];
  readonly requestsPerCase: number;
}

const DEFAULT_CHOICE_COUNT = 2;
const DEFAULT_REQUESTS_PER_CASE = 3;

/** Reads the game-specific levers of one level (`choiceCount`, `support`, `extra.*`). */
export function planForLevel(level: LevelDescriptor | undefined): SuitcasePlan {
  const rawReq = level?.extra?.request;
  const request: PlanRequestKind =
    rawReq === 'two' || rawReq === 'attribute' || rawReq === 'negation' || rawReq === 'count' || rawReq === 'list'
      ? rawReq
      : 'noun';
  const rawChoice = level?.choiceCount;
  const choiceCount =
    typeof rawChoice === 'number' && Number.isInteger(rawChoice) && rawChoice >= 2
      ? rawChoice
      : DEFAULT_CHOICE_COUNT;
  const rawPerCase = level?.extra?.requestsPerCase;
  const requestsPerCase =
    typeof rawPerCase === 'number' && Number.isInteger(rawPerCase) && rawPerCase >= 1
      ? rawPerCase
      : DEFAULT_REQUESTS_PER_CASE;
  const rawSetSize = level?.extra?.setSize;
  const setSize =
    typeof rawSetSize === 'number' && Number.isInteger(rawSetSize) && rawSetSize >= 1 ? rawSetSize : 1;
  const audioOnly = level?.support === 'audio-only';
  const plan: SuitcasePlan = {
    request,
    choiceCount,
    setSize,
    requestsPerCase,
    audioOnly,
    hintPulse: !audioOnly,
  };
  if (request === 'count') {
    const min = level?.extra?.countMin;
    const max = level?.extra?.countMax;
    const lo = typeof min === 'number' && Number.isInteger(min) && min >= 2 ? min : 2;
    const hi = typeof max === 'number' && Number.isInteger(max) && max >= lo ? max : lo;
    plan.countRange = [lo, hi];
  }
  if (request === 'list') {
    const size = level?.extra?.listSize;
    plan.listSize = typeof size === 'number' && Number.isInteger(size) && size >= 2 ? size : 2;
    plan.spare = level?.extra?.spare === true;
  }
  return plan;
}

function randIndex(length: number, rng: () => number): number {
  const raw = Math.floor(Math.max(0, Math.min(0.999999999999, rng())) * length);
  return Math.min(length - 1, raw);
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randIndex(i + 1, rng);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function lookupChoice(
  content: TravelSuitcaseContent,
  choiceId: string,
): { item: SuitcaseItem; variant: SuitcaseColorVariant | null } {
  choiceId = baseChoiceId(choiceId);
  const direct = content.items.find((i) => i.id === choiceId);
  if (direct) return { item: direct, variant: null };

  for (const item of content.items) {
    if (!item.colors) continue;
    for (const v of item.colors) {
      if (`${item.id}-${v.color}` === choiceId) {
        return { item, variant: v };
      }
    }
  }
  throw new Error(`Unknown travel-suitcase choice id: ${String(choiceId)}`);
}

/** Resolves the manifest art key for a choice id (e.g. "hat" or "hat-blue"). */
export function artKeyForChoice(content: TravelSuitcaseContent, choiceId: string): string {
  const { item, variant } = lookupChoice(content, choiceId);
  return variant ? variant.art : item.art;
}

/** Formats the learning-language request line (`suitcase.req.<kind>.<key>.<lang>`). */
export function requestLine(
  content: TravelSuitcaseContent,
  req: RequestLineSpec,
  lang: Lang,
): SpeechRequest {
  const lineId = `suitcase.req.${req.kind}.${req.key}.${lang}`;
  const f = content.frames[lang];

  if (req.kind === 'set') return setRequestLine(content, req, lang, lineId);
  if (req.kind === 'count' || req.kind === 'list') return quantityRequestLine(content, req);

  if (req.kind === 'noun') {
    const { item } = lookupChoice(content, req.targets[0]);
    return { lineId, lang, text: f.put.replace('{the}', item[lang].the) };
  }
  if (req.kind === 'two') {
    const a = lookupChoice(content, req.targets[0]).item;
    const b = lookupChoice(content, req.targets[1]).item;
    return {
      lineId,
      lang,
      text: f.two.replace('{a}', a[lang].the).replace('{b}', b[lang].the),
    };
  }
  if (req.kind === 'attribute') {
    const { variant } = lookupChoice(content, req.targets[0]);
    if (!variant) throw new Error(`Attribute request target "${req.targets[0]}" has no colour variant`);
    return { lineId, lang, text: f.put.replace('{the}', variant[lang]) };
  }

  const excludedId = req.key;
  const { item, variant } = lookupChoice(content, excludedId);
  if (!variant) throw new Error(`Negation request key "${excludedId}" has no colour variant`);
  const onePhrase = lang === 'en' ? variant.enOne : variant.frOne;
  return {
    lineId,
    lang,
    text: f.not.replace('{a}', item[lang].a).replace('{one}', onePhrase),
  };
}

function setRequestLine(
  content: TravelSuitcaseContent,
  req: RequestLineSpec,
  lang: Lang,
  lineId: string,
): SpeechRequest {
  const set = content.sets.find((x) => x.id === req.setId);
  if (!set || !req.setMode) throw new Error(`Unknown travel-suitcase set: ${String(req.setId)}`);
  const f = content.frames[lang];
  const item = (id: string) => {
    const found = content.items.find((i) => i.id === id);
    if (!found) throw new Error(`Unknown travel-suitcase item: ${id}`);
    return found;
  };
  if (req.setMode === 'attribute') {
    const phrases = set.attribute.map((slot) => {
      const it = item(slot.item);
      const variant = slot.color ? it.colors?.find((v) => v.color === slot.color) : undefined;
      return variant ? variant[lang] : it[lang].the;
    });
    return {
      lineId,
      lang,
      text: f.set.replace('{a}', phrases[0]).replace('{b}', phrases[1]).replace('{c}', phrases[2]),
    };
  }
  const negated = set.negation.find((slot) => slot.notColor !== undefined)!;
  const rest = set.negation.filter((slot) => slot !== negated).map((slot) => item(slot.item)[lang].the);
  const negItem = item(negated.item);
  const variant = negItem.colors!.find((v) => v.color === negated.notColor)!;
  return {
    lineId,
    lang,
    text: f.setNot
      .replace('{b}', rest[0])
      .replace('{c}', rest[1])
      .replace('{a}', negItem[lang].a)
      .replace('{one}', lang === 'en' ? variant.enOne : variant.frOne),
  };
}

function itemById(content: TravelSuitcaseContent, id: string): SuitcaseItem {
  const found = content.items.find((i) => i.id === id);
  if (!found) throw new Error(`Unknown travel-suitcase item: ${id}`);
  return found;
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function numberWord(content: TravelSuitcaseContent, n: number): string {
  const word = content.framesFr.numbers[n - 1];
  if (!word) throw new Error(`Travel Suitcase has no French number word for ${n}`);
  return word;
}

/** "trois serviettes" / "deux paires de chaussettes": a counted slot inside a request. */
function countedPhrase(content: TravelSuitcaseContent, itemId: string, n: number): string {
  const item = itemById(content, itemId);
  if (!item.fr.many) throw new Error(`Travel Suitcase item "${itemId}" is not countable`);
  return `${numberWord(content, n)} ${item.fr.many}`;
}

/**
 * Quantity requests are always French (age 5): `suitcase.req.count.<item>.<n>.fr`
 * ("Mets trois serviettes dans la valise !") and `suitcase.req.list.<listId>.fr`.
 */
function quantityRequestLine(content: TravelSuitcaseContent, req: RequestLineSpec): SpeechRequest {
  const ff = content.framesFr;
  if (req.kind === 'count') {
    const itemId = baseChoiceId(req.targets[0]);
    const n = req.counts?.[0];
    if (n === undefined) throw new Error('Count request needs counts');
    const item = itemById(content, itemId);
    if (!item.fr.many) throw new Error(`Travel Suitcase item "${itemId}" is not countable`);
    return {
      lineId: `suitcase.req.count.${itemId}.${n}.fr`,
      lang: 'fr',
      text: ff.count.replace('{n}', numberWord(content, n)).replace('{many}', item.fr.many),
    };
  }
  const list = content.lists.find((l) => l.id === req.listId);
  if (!list) throw new Error(`Unknown travel-suitcase list: ${String(req.listId)}`);
  const phrases = list.slots.map((slot) =>
    slot.count ? countedPhrase(content, slot.item, slot.count) : itemById(content, slot.item).fr.the,
  );
  const joined = `${phrases.slice(0, -1).join(', ')}${ff.and}${phrases[phrases.length - 1]}`;
  return { lineId: `suitcase.req.list.${list.id}.fr`, lang: 'fr', text: ff.list.replace('{items}', joined) };
}

/** Done line of a counted slot: `suitcase.count.<item>.<n>.fr` ("Trois serviettes !"). */
export function countedLine(content: TravelSuitcaseContent, itemId: string, n: number): SpeechRequest {
  const item = itemById(content, itemId);
  if (!item.fr.many) throw new Error(`Travel Suitcase item "${itemId}" is not countable`);
  return {
    lineId: `suitcase.count.${itemId}.${n}.fr`,
    lang: 'fr',
    text: content.framesFr.counted.replace('{N}', capitalise(numberWord(content, n))).replace('{many}', item.fr.many),
  };
}

/**
 * The French number spoken as copy `nth` of `itemId` lands: the shared recorded Picnic Train clip
 * `picnic.number.<n>.fr`, or `suitcase.num.une.fr` for the first copy of a feminine unit.
 */
export function numberLine(content: TravelSuitcaseContent, itemId: string, nth: number): SpeechRequest {
  if (nth === 1 && itemById(content, itemId).fr.g === 'f') {
    return { lineId: 'suitcase.num.une.fr', lang: 'fr', text: content.framesFr.une };
  }
  return { lineId: `picnic.number.${nth}.fr`, lang: 'fr', text: numberWord(content, nth) };
}

/** A full pile was tapped again: `suitcase.enough.fr` ("Ça suffit ! On en a assez."). */
export function enoughLine(content: TravelSuitcaseContent): SpeechRequest {
  return { lineId: 'suitcase.enough.fr', lang: 'fr', text: content.framesFr.enough };
}

/**
 * What is said when a pick packs: a counted copy says its number (and the slot's done line
 * when it completes the slot); a plain item is named in the round language.
 */
export function packedLines(
  content: TravelSuitcaseContent,
  req: Pick<BuiltRequestSpec, 'counts'>,
  event: Extract<SuitcaseEvent, { kind: 'packed' }>,
  lang: Lang,
): SpeechRequest[] {
  const count = req.counts?.[event.groupIndex] ?? 1;
  if (count < 2) return [nameLine(content, event.choiceId, lang)];
  const itemId = baseChoiceId(event.choiceId);
  const lines = [numberLine(content, itemId, event.nth)];
  if (event.groupDone) lines.push(countedLine(content, itemId, count));
  return lines;
}

/** Capitalises the first character and builds `suitcase.name.<choiceId>.<lang>`. */
export function nameLine(content: TravelSuitcaseContent, choiceId: string, lang: Lang): SpeechRequest {
  const { item, variant } = lookupChoice(content, choiceId);
  const thePhrase = variant ? variant[lang] : item[lang].the;
  const capitalised = thePhrase.charAt(0).toUpperCase() + thePhrase.slice(1);
  return {
    lineId: `suitcase.name.${baseChoiceId(choiceId)}.${lang}`,
    lang,
    text: content.frames[lang].name.replace('{The}', capitalised),
  };
}

/** Gentle redirect in the learning language: `suitcase.other.<choiceId>.<lang>`. */
export function otherLine(content: TravelSuitcaseContent, choiceId: string, lang: Lang): SpeechRequest {
  const { item, variant } = lookupChoice(content, choiceId);
  const thePhrase = variant ? variant[lang] : item[lang].the;
  return {
    lineId: `suitcase.other.${baseChoiceId(choiceId)}.${lang}`,
    lang,
    text: content.frames[lang].other.replace('{the}', thePhrase),
  };
}

/** Hebrew intro line for the start of a visit: `suitcase.intro.he`. */
export function introLine(content: TravelSuitcaseContent): SpeechRequest {
  return { lineId: 'suitcase.intro.he', lang: 'he', text: content.linesHe.intro };
}

/** Hebrew celebration line when the suitcase is full: `suitcase.closed.he`. */
export function closedLine(content: TravelSuitcaseContent): SpeechRequest {
  return { lineId: 'suitcase.closed.he', lang: 'he', text: content.linesHe.closed };
}

/**
 * Adaptive trial result for one completed request.
 * Clean only with zero `other` picks (`tries === 0`) and no idle hint (`!hinted`).
 */
export function trialForRequest(tries: number, hinted: boolean, itemId = 'request'): TrialResult {
  return {
    itemId,
    firstTryCorrect: tries === 0,
    hinted,
  };
}

function uncoloredChoice(item: SuitcaseItem): SuitcaseChoice {
  return { id: item.id, itemId: item.id, color: null };
}

/** The copies of one pile: `<itemId>~1` .. `<itemId>~<n>`. */
function pileChoices(item: SuitcaseItem, n: number): SuitcaseChoice[] {
  return Array.from({ length: n }, (_, k) => ({ id: `${item.id}${COPY_SEP}${k + 1}`, itemId: item.id, color: null }));
}

/** The request spec of a single counted pile (`count` levels; also enumerated by the voice catalogue). */
export function countRequestSpec(content: TravelSuitcaseContent, itemId: string, n: number): BuiltRequestSpec {
  const item = itemById(content, itemId);
  const ids = pileChoices(item, n).map((c) => c.id);
  return {
    kind: 'count',
    key: `${item.id}.${n}`,
    itemId: `count:${item.id}.${n}`,
    targets: ids,
    groups: [ids],
    counts: [n],
    needed: n,
    targetItemIds: [item.id],
  };
}

/** The request spec of one curated list; `spare` adds one extra copy to every pile. */
export function listRequestSpec(content: TravelSuitcaseContent, listId: string, spare = false): BuiltRequestSpec {
  const list = content.lists.find((l) => l.id === listId);
  if (!list) throw new Error(`Unknown travel-suitcase list: ${listId}`);
  const groups = list.slots.map((slot) => {
    const item = itemById(content, slot.item);
    return slot.count ? pileChoices(item, slot.count + (spare ? 1 : 0)).map((c) => c.id) : [item.id];
  });
  const counts = list.slots.map((slot) => slot.count ?? 1);
  return {
    kind: 'list',
    key: list.id,
    itemId: `list:${list.id}`,
    targets: groups.flat(),
    groups,
    counts,
    needed: counts.reduce((a, b) => a + b, 0),
    targetItemIds: list.slots.map((slot) => slot.item),
    listId: list.id,
  };
}

/** Shelf cells -> choices, keeping the copies of each pile next to each other. */
function cellsToChoices(cells: readonly SuitcaseChoice[][]): SuitcaseChoice[] {
  return cells.flat();
}

function buildCountRequest(
  content: TravelSuitcaseContent,
  plan: SuitcasePlan,
  previousKey: string | null,
  rng: () => number,
  floorItems: readonly SuitcaseItem[],
): { choices: SuitcaseChoice[]; request: BuiltRequestSpec } {
  const pool = floorItems.length >= plan.choiceCount ? floorItems : content.items;
  const countables = pool.filter((i) => i.fr.many !== undefined);
  const prevItem = previousKey ? previousKey.split('.')[0] : null;
  const fresh = countables.filter((i) => i.id !== prevItem);
  const targetPool = fresh.length > 0 ? fresh : countables;
  if (targetPool.length === 0) throw new Error('Travel Suitcase count level has no countable item left');
  const target = targetPool[randIndex(targetPool.length, rng)];
  const [lo, hi] = plan.countRange ?? [2, 2];
  const n = lo + randIndex(hi - lo + 1, rng);
  const request = countRequestSpec(content, target.id, n);
  const fillers = shuffle(
    pool.filter((i) => i.id !== target.id),
    rng,
  )
    .slice(0, plan.choiceCount - 1)
    .map((i) => [uncoloredChoice(i)]);
  const cells = shuffle([pileChoices(target, n), ...fillers], rng);
  return { choices: cellsToChoices(cells), request };
}

function buildListRequest(
  content: TravelSuitcaseContent,
  plan: SuitcasePlan,
  previousKey: string | null,
  rng: () => number,
  excluded: ReadonlySet<string>,
  floorItems: readonly SuitcaseItem[],
): { choices: SuitcaseChoice[]; request: BuiltRequestSpec } {
  const fits = content.lists.filter(
    (l) => l.slots.length === plan.listSize && l.slots.every((slot) => !excluded.has(slot.item)),
  );
  if (fits.length === 0) throw new Error(`Travel Suitcase has no list of ${String(plan.listSize)} items left to ask`);
  const fresh = fits.filter((l) => l.id !== previousKey);
  const pool = fresh.length > 0 ? fresh : fits;
  const list = pool[randIndex(pool.length, rng)];
  const request = listRequestSpec(content, list.id, plan.spare === true);
  const listItems = new Set(list.slots.map((slot) => slot.item));
  const targetCells = list.slots.map((slot, i) => {
    const item = itemById(content, slot.item);
    return slot.count ? pileChoices(item, request.groups[i].length) : [uncoloredChoice(item)];
  });
  const fillers = shuffle(
    floorItems.filter((i) => !listItems.has(i.id)),
    rng,
  )
    .slice(0, Math.max(0, plan.choiceCount - targetCells.length))
    .map((i) => [uncoloredChoice(i)]);
  return { choices: cellsToChoices(shuffle([...targetCells, ...fillers], rng)), request };
}

function coloredChoice(item: SuitcaseItem, variant: SuitcaseColorVariant): SuitcaseChoice {
  return { id: `${item.id}-${variant.color}`, itemId: item.id, color: variant.color };
}

/** The request spec of one curated set in one wording (also enumerated by the voice catalogue). */
export function setRequestSpec(
  content: TravelSuitcaseContent,
  setId: string,
  mode: 'attribute' | 'negation',
): BuiltRequestSpec {
  const set = content.sets.find((x) => x.id === setId);
  if (!set) throw new Error(`Unknown travel-suitcase set: ${setId}`);
  const slots = set[mode];
  const groups: string[][] = slots.map((slot) => {
    const item = content.items.find((i) => i.id === slot.item)!;
    if (slot.color) return [`${item.id}-${slot.color}`];
    if (slot.notColor) return item.colors!.filter((v) => v.color !== slot.notColor).map((v) => `${item.id}-${v.color}`);
    return [item.id];
  });
  const negated = slots.find((slot) => slot.notColor !== undefined);
  const suffix = mode === 'attribute' ? 'attr' : 'not';
  return {
    kind: 'set',
    key: `${set.id}-${suffix}`,
    itemId: `set:${set.id}-${suffix}`,
    targets: groups.flat(),
    groups,
    needed: groups.length,
    targetItemIds: slots.map((slot) => slot.item),
    ...(negated ? { excludedColor: negated.notColor } : {}),
    setId: set.id,
    setMode: mode,
  };
}

function buildSetRequest(
  content: TravelSuitcaseContent,
  plan: SuitcasePlan,
  previousKey: string | null,
  rng: () => number,
  excluded: ReadonlySet<string>,
  floorItems: readonly SuitcaseItem[],
): { choices: SuitcaseChoice[]; request: BuiltRequestSpec } {
  const mode = plan.request as 'attribute' | 'negation';
  const suffix = mode === 'attribute' ? 'attr' : 'not';
  const fits = content.sets.filter(
    (set) => set[mode].length === plan.setSize && set[mode].every((slot) => !excluded.has(slot.item)),
  );
  if (fits.length === 0) throw new Error(`Travel Suitcase has no ${mode} set of ${plan.setSize} items left to ask`);
  const fresh = fits.filter((set) => `${set.id}-${suffix}` !== previousKey);
  const pool = fresh.length > 0 ? fresh : fits;
  const set = pool[randIndex(pool.length, rng)];
  const request = setRequestSpec(content, set.id, mode);

  const byId = new Map(content.items.map((i) => [i.id, i]));
  const shelf: SuitcaseChoice[] = [];
  const near: SuitcaseChoice[] = [];
  for (const slot of set[mode]) {
    const item = byId.get(slot.item)!;
    if (slot.color) {
      const variant = item.colors!.find((v) => v.color === slot.color)!;
      shelf.push(coloredChoice(item, variant));
      for (const other of item.colors!) {
        if (other.color !== slot.color) near.push(coloredChoice(item, other));
      }
    } else if (slot.notColor) {
      // All three colours go on the shelf: two are right, the excluded one is a wrong choice.
      for (const v of item.colors!) shelf.push(coloredChoice(item, v));
    } else {
      shelf.push(uncoloredChoice(item));
    }
  }

  const room = plan.choiceCount - shelf.length;
  const nearTaken = mode === 'attribute' ? shuffle(near, rng).slice(0, Math.min(2, Math.max(0, room))) : [];
  shelf.push(...nearTaken);

  const setItems = new Set(set[mode].map((slot) => slot.item));
  const fillers = shuffle(
    floorItems.filter((i) => !setItems.has(i.id)),
    rng,
  );
  for (const filler of fillers) {
    if (shelf.length >= plan.choiceCount) break;
    shelf.push(uncoloredChoice(filler));
  }
  return { choices: shuffle(shelf, rng), request };
}

/**
 * Builds one request with `choices` laid out for the floor, never repeating `previousKey`.
 * `excludeItemIds` keeps items already packed inside the open suitcase off the floor.
 */
export function buildRequest(
  content: TravelSuitcaseContent,
  plan: SuitcasePlan,
  previousKey: string | null = null,
  rng: () => number = Math.random,
  excludeItemIds: readonly string[] = [],
  lang: Lang = 'en',
): BuiltRequest {
  const excluded = new Set(excludeItemIds);
  const floorItems = content.items.filter((i) => !excluded.has(i.id));

  let choices: SuitcaseChoice[];
  let request: BuiltRequestSpec;

  if (plan.request === 'count') {
    const built = buildCountRequest(content, plan, previousKey, rng, floorItems);
    choices = built.choices;
    request = built.request;
  } else if (plan.request === 'list') {
    const built = buildListRequest(content, plan, previousKey, rng, excluded, floorItems);
    choices = built.choices;
    request = built.request;
  } else if ((plan.request === 'attribute' || plan.request === 'negation') && plan.setSize > 1) {
    const built = buildSetRequest(content, plan, previousKey, rng, excluded, floorItems);
    choices = built.choices;
    request = built.request;
  } else if (plan.request === 'noun') {
    const pool = floorItems.length >= plan.choiceCount ? floorItems : content.items;
    const eligible = previousKey && pool.length > 1 ? pool.filter((i) => i.id !== previousKey) : pool;
    const targetPool = eligible.length > 0 ? eligible : pool;
    const target = targetPool[randIndex(targetPool.length, rng)];
    const distractors = shuffle(
      pool.filter((i) => i.id !== target.id),
      rng,
    ).slice(0, plan.choiceCount - 1);
    choices = shuffle([target, ...distractors], rng).map(uncoloredChoice);
    request = {
      kind: 'noun',
      key: target.id,
      itemId: target.id,
      targets: [target.id],
      groups: [[target.id]],
      needed: 1,
      targetItemIds: [target.id],
    };
  } else if (plan.request === 'two') {
    const pool = floorItems.length >= plan.choiceCount ? floorItems : content.items;
    const ordered = shuffle(pool, rng);
    let pair: [SuitcaseItem, SuitcaseItem] = [ordered[0], ordered[1]];
    if (previousKey && pool.length >= 3) {
      const candidates: Array<[SuitcaseItem, SuitcaseItem]> = [];
      for (let i = 0; i < ordered.length; i++) {
        for (let j = i + 1; j < ordered.length; j++) {
          const a = ordered[i];
          const b = ordered[j];
          const key = `${a.id}-${b.id}`;
          const rev = `${b.id}-${a.id}`;
          if (key !== previousKey && rev !== previousKey) {
            candidates.push([a, b]);
          }
        }
      }
      if (candidates.length > 0) {
        pair = candidates[randIndex(candidates.length, rng)];
      }
    }
    const [a, b] = pair;
    const distractors = shuffle(
      pool.filter((i) => i.id !== a.id && i.id !== b.id),
      rng,
    ).slice(0, plan.choiceCount - 2);
    choices = shuffle([a, b, ...distractors], rng).map(uncoloredChoice);
    const key = `${a.id}-${b.id}`;
    const itemId = [a.id, b.id].sort().join('+');
    request = {
      kind: 'two',
      key,
      itemId,
      targets: [a.id, b.id],
      groups: [[a.id], [b.id]],
      needed: 2,
      targetItemIds: [a.id, b.id],
    };
  } else {
    const coloredFloor = floorItems.filter((i) => i.colors && i.colors.length === 3);
    const coloredAll = content.items.filter((i) => i.colors && i.colors.length === 3);
    const coloredPool = coloredFloor.length > 0 ? coloredFloor : coloredAll;
    if (coloredPool.length === 0) {
      throw new Error(`Travel Suitcase ${plan.request} level requires coloured items`);
    }

    const prevItemId = previousKey ? previousKey.split('-')[0] : null;
    const diffItem = prevItemId && coloredPool.length > 1 ? coloredPool.filter((i) => i.id !== prevItemId) : coloredPool;
    const itemPool = diffItem.length > 0 ? diffItem : coloredPool;

    const pairs: Array<{ item: SuitcaseItem; variant: SuitcaseColorVariant; key: string }> = [];
    for (const item of itemPool) {
      for (const variant of item.colors!) {
        const key = `${item.id}-${variant.color}`;
        if (key !== previousKey) pairs.push({ item, variant, key });
      }
    }
    const chosen =
      pairs.length > 0
        ? pairs[randIndex(pairs.length, rng)]
        : { item: itemPool[0], variant: itemPool[0].colors![0], key: `${itemPool[0].id}-${itemPool[0].colors![0].color}` };

    const otherCandidates = floorItems.filter((i) => i.id !== chosen.item.id);
    const otherPool =
      otherCandidates.length > 0 ? otherCandidates : content.items.filter((i) => i.id !== chosen.item.id);
    const other = otherPool[randIndex(otherPool.length, rng)];

    choices = shuffle(
      [...chosen.item.colors!.map((v) => coloredChoice(chosen.item, v)), uncoloredChoice(other)],
      rng,
    );

    if (plan.request === 'attribute') {
      request = {
        kind: 'attribute',
        key: chosen.key,
        itemId: chosen.key,
        targets: [chosen.key],
        groups: [[chosen.key]],
        needed: 1,
        targetItemIds: [chosen.item.id],
      };
    } else {
      const rightTargets = chosen.item.colors!
        .filter((v) => v.color !== chosen.variant.color)
        .map((v) => `${chosen.item.id}-${v.color}`);
      request = {
        kind: 'negation',
        key: chosen.key,
        itemId: `${chosen.item.id}-not-${chosen.variant.color}`,
        targets: rightTargets,
        groups: [rightTargets],
        needed: 1,
        targetItemIds: [chosen.item.id],
        excludedColor: chosen.variant.color,
      };
    }
  }

  return {
    choices,
    request,
    lineText: requestLine(content, request, lang).text,
  };
}

/**
 * Builds a complete multi-request case where packed items stay off the floor for subsequent
 * requests and consecutive requests never repeat `previousKey`.
 */
export function buildCase(
  content: TravelSuitcaseContent,
  plan: SuitcasePlan,
  previousKey: string | null = null,
  rng: () => number = Math.random,
  lang: Lang = 'en',
): BuiltCase {
  const requests: BuiltRequest[] = [];
  const usedItemIds: string[] = [];
  let prev = previousKey;

  for (let i = 0; i < plan.requestsPerCase; i++) {
    const built = buildRequest(content, plan, prev, rng, usedItemIds, lang);
    requests.push(built);
    prev = built.request.key;
    for (const id of built.request.targetItemIds) usedItemIds.push(id);
  }

  return { requests, requestsPerCase: plan.requestsPerCase };
}
