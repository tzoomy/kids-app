// Pure state machine for Travel Suitcase (docs/specs/travel-suitcase.md).
// No Phaser, no DOM, no mutation of inputs. Never enters a failure phase.

export type SuitcasePhase = 'asking' | 'closing';
export const SUITCASE_PHASES: readonly SuitcasePhase[] = ['asking', 'closing'];

export type SuitcaseRequestKind = 'noun' | 'two' | 'attribute' | 'negation' | 'set' | 'count' | 'list';

/** Separator of a pile copy id: `<itemId>~<k>` (k from 1), e.g. `towel~3`. */
export const COPY_SEP = '~';

/** The item id behind a choice id: strips a pile copy suffix (`towel~3` -> `towel`). */
export function baseChoiceId(choiceId: string): string {
  const at = choiceId.indexOf(COPY_SEP);
  return at < 0 ? choiceId : choiceId.slice(0, at);
}

export interface SuitcaseChoice {
  readonly id: string;
  readonly itemId: string;
  readonly color: string | null;
}

export interface SuitcaseRequest {
  readonly kind: SuitcaseRequestKind;
  readonly targets: readonly string[];
  /**
   * One entry per slot of the request. A slot is filled by packing any one of its choice ids
   * (a negation slot lists every acceptable colour). A counted slot (`count`, `list`) lists the
   * copies of one pile and is filled by packing `counts[i]` of them.
   */
  readonly groups: readonly (readonly string[])[];
  /** Copies to pack per group (1 for every non-quantity slot). `needed` is their sum. */
  readonly counts: readonly number[];
  readonly needed: number;
  readonly packedForRequest: readonly string[];
}

export interface SuitcaseState {
  readonly phase: SuitcasePhase;
  readonly choices: readonly SuitcaseChoice[];
  readonly request: SuitcaseRequest;
  readonly packed: readonly string[];
  readonly requestIndex: number;
  readonly requestsPerCase: number;
  readonly tries: number;
}

export type SuitcaseEvent =
  | {
      readonly kind: 'packed';
      readonly choiceId: string;
      readonly requestDone: boolean;
      readonly caseDone: boolean;
      /** The slot this pick filled (or counted towards). */
      readonly groupIndex: number;
      /** How many copies of that slot are packed now (1 for a plain slot): drives the spoken number. */
      readonly nth: number;
      /** True when this pick completed the slot (`nth === counts[groupIndex]`). */
      readonly groupDone: boolean;
    }
  | { readonly kind: 'other'; readonly choiceId: string }
  /** A copy of a counted slot that is already full: it stays out, the try is counted, nothing is lost. */
  | { readonly kind: 'enough'; readonly choiceId: string }
  | { readonly kind: 'busy' };

export interface SuitcaseRequestInput {
  readonly kind: SuitcaseRequestKind;
  readonly targets: readonly string[];
  readonly needed?: number;
  /** Required for kinds `'set'`, `'count'` and `'list'`: one slot per item. */
  readonly groups?: readonly (readonly string[])[];
  /** Kinds `'count'` / `'list'`: copies to pack per group (default 1). */
  readonly counts?: readonly number[];
}

export interface CreateCaseOptions {
  readonly choices: readonly SuitcaseChoice[];
  readonly request: SuitcaseRequestInput;
  readonly requestsPerCase: number;
}

export interface NextRequestOptions {
  readonly choices: readonly SuitcaseChoice[];
  readonly request: SuitcaseRequestInput;
}

function validateChoices(choices: readonly SuitcaseChoice[], alreadyPacked: ReadonlySet<string>): SuitcaseChoice[] {
  if (choices.length < 2) {
    throw new Error('Suitcase request requires at least 2 choices');
  }
  const seen = new Set<string>();
  return choices.map((c) => {
    if (!c.id || !c.itemId) {
      throw new Error(`Invalid suitcase choice: ${JSON.stringify(c)}`);
    }
    if (seen.has(c.id)) {
      throw new Error(`Duplicate suitcase choice id: ${c.id}`);
    }
    if (alreadyPacked.has(c.id)) {
      throw new Error(`Suitcase choice "${c.id}" is already packed in this case`);
    }
    seen.add(c.id);
    return { id: c.id, itemId: c.itemId, color: c.color };
  });
}

function validateRequest(request: SuitcaseRequestInput, choiceIds: ReadonlySet<string>): SuitcaseRequest {
  const checkId = (id: string, seen: Set<string>): string => {
    if (!choiceIds.has(id)) {
      throw new Error(`Suitcase target "${String(id)}" is not in choices`);
    }
    if (seen.has(id)) {
      throw new Error(`Duplicate suitcase target "${id}"`);
    }
    seen.add(id);
    return id;
  };

  if (request.kind === 'set') {
    const rawGroups = request.groups;
    if (!rawGroups || rawGroups.length < 2 || rawGroups.some((g) => g.length < 1)) {
      throw new Error('Set suitcase request requires at least 2 non-empty groups');
    }
    const seen = new Set<string>();
    const groups = rawGroups.map((g) => g.map((id) => checkId(id, seen)));
    const needed = request.needed ?? groups.length;
    if (needed !== groups.length) {
      throw new Error('Set suitcase request needed must equal the number of groups');
    }
    return {
      kind: 'set',
      targets: groups.flat(),
      groups,
      counts: groups.map(() => 1),
      needed,
      packedForRequest: [],
    };
  }

  if (request.kind === 'count' || request.kind === 'list') {
    const rawGroups = request.groups;
    const minGroups = request.kind === 'count' ? 1 : 2;
    if (!rawGroups || rawGroups.length < minGroups || rawGroups.some((g) => g.length < 1)) {
      throw new Error(`${request.kind} suitcase request requires at least ${minGroups} non-empty group(s)`);
    }
    if (request.kind === 'count' && rawGroups.length !== 1) {
      throw new Error('Count suitcase request requires exactly 1 group');
    }
    const seen = new Set<string>();
    const groups = rawGroups.map((g) => g.map((id) => checkId(id, seen)));
    const counts = groups.map((g, i) => {
      const n = request.counts?.[i] ?? 1;
      if (!Number.isInteger(n) || n < 1 || n > g.length) {
        throw new Error(`Invalid suitcase count ${String(n)} for a group of ${g.length}`);
      }
      return n;
    });
    if (request.kind === 'count' && counts[0] < 2) {
      throw new Error('Count suitcase request asks for at least 2 copies');
    }
    const needed = counts.reduce((a, b) => a + b, 0);
    if (request.needed !== undefined && request.needed !== needed) {
      throw new Error('Quantity suitcase request needed must equal the sum of counts');
    }
    return { kind: request.kind, targets: groups.flat(), groups, counts, needed, packedForRequest: [] };
  }

  const needed = request.needed ?? (request.kind === 'two' ? 2 : 1);
  if (!Number.isInteger(needed) || needed < 1) {
    throw new Error(`Invalid suitcase needed count: ${String(needed)}`);
  }
  const seenTargets = new Set<string>();
  const targets = request.targets.map((id) => checkId(id, seenTargets));

  if (request.kind === 'two') {
    if (needed !== 2 || targets.length !== 2) {
      throw new Error('Two-item suitcase request requires exactly 2 targets and needed = 2');
    }
  } else if (request.kind === 'negation') {
    if (needed !== 1 || targets.length !== 2) {
      throw new Error('Negation suitcase request requires 2 right colour targets and needed = 1');
    }
  } else if (needed !== 1 || targets.length !== 1) {
    throw new Error(`${request.kind} suitcase request requires 1 target and needed = 1`);
  }

  const groups: string[][] = request.kind === 'two' ? targets.map((t) => [t]) : [targets];
  return {
    kind: request.kind,
    targets,
    groups,
    counts: groups.map(() => 1),
    needed,
    packedForRequest: [],
  };
}

function packedInGroup(request: SuitcaseRequest, groupIndex: number): number {
  const packed = new Set(request.packedForRequest);
  return request.groups[groupIndex].filter((id) => packed.has(id)).length;
}

/**
 * Right choice ids still worth tapping: the unpacked ids of slots that still need copies
 * (a filled slot's sibling colours and a full pile's spare copy are not offered).
 */
export function remainingTargets(state: SuitcaseState): string[] {
  const packed = new Set(state.request.packedForRequest);
  return state.request.groups
    .filter((_, i) => packedInGroup(state.request, i) < state.request.counts[i])
    .flatMap((g) => g.filter((id) => !packed.has(id)));
}

/** Creates an initial open-suitcase case in `'asking'` phase. Never enters a failure phase. */
export function createCase(opts: CreateCaseOptions): SuitcaseState {
  if (!Number.isInteger(opts.requestsPerCase) || opts.requestsPerCase < 1) {
    throw new Error(`Invalid requestsPerCase: ${String(opts.requestsPerCase)}`);
  }
  const choices = validateChoices(opts.choices, new Set());
  const choiceIds = new Set(choices.map((c) => c.id));
  const request = validateRequest(opts.request, choiceIds);

  return {
    phase: 'asking',
    choices,
    request,
    packed: [],
    requestIndex: 0,
    requestsPerCase: opts.requestsPerCase,
    tries: 0,
  };
}

/** Starts the next request inside the same open suitcase without mutating `state`. */
export function nextRequest(state: SuitcaseState, next: NextRequestOptions): SuitcaseState {
  if (state.phase === 'closing' || state.requestIndex + 1 >= state.requestsPerCase) {
    throw new Error('Cannot start nextRequest: suitcase is already complete');
  }
  if (state.request.packedForRequest.length < state.request.needed) {
    throw new Error('Cannot start nextRequest before current request is complete');
  }
  const packedSet = new Set(state.packed);
  const choices = validateChoices(next.choices, packedSet);
  const choiceIds = new Set(choices.map((c) => c.id));
  const request = validateRequest(next.request, choiceIds);

  return {
    phase: 'asking',
    choices,
    request,
    packed: [...state.packed],
    requestIndex: state.requestIndex + 1,
    requestsPerCase: state.requestsPerCase,
    tries: 0,
  };
}

/** Handles tapping or dropping a choice onto the suitcase without mutating `state`. */
export function pick(state: SuitcaseState, choiceId: string): { state: SuitcaseState; event: SuitcaseEvent } {
  const knownOnFloor = state.choices.some((c) => c.id === choiceId);
  const alreadyPacked = state.packed.includes(choiceId);
  if (!knownOnFloor && !alreadyPacked) {
    throw new Error(`Unknown suitcase choice id: ${String(choiceId)}`);
  }

  if (
    state.phase !== 'asking' ||
    alreadyPacked ||
    state.request.packedForRequest.length >= state.request.needed
  ) {
    return { state, event: { kind: 'busy' } };
  }

  if (!state.request.targets.includes(choiceId)) {
    return {
      state: { ...state, tries: state.tries + 1 },
      event: { kind: 'other', choiceId },
    };
  }

  const groupIndex = state.request.groups.findIndex((g) => g.includes(choiceId));
  // A slot that is already filled accepts no second pick: a sibling colour is `busy`,
  // one more copy of a full pile is `enough` (counted as a try, nothing packed).
  if (!remainingTargets(state).includes(choiceId)) {
    if (state.request.counts[groupIndex] > 1) {
      return { state: { ...state, tries: state.tries + 1 }, event: { kind: 'enough', choiceId } };
    }
    return { state, event: { kind: 'busy' } };
  }

  const nth = packedInGroup(state.request, groupIndex) + 1;
  const packedForRequest = [...state.request.packedForRequest, choiceId];
  const packed = [...state.packed, choiceId];
  const requestDone = packedForRequest.length >= state.request.needed;
  const caseDone = requestDone && state.requestIndex + 1 >= state.requestsPerCase;

  return {
    state: {
      ...state,
      phase: caseDone ? 'closing' : 'asking',
      request: {
        ...state.request,
        packedForRequest,
      },
      packed,
      tries: state.tries,
    },
    event: {
      kind: 'packed',
      choiceId,
      requestDone,
      caseDone,
      groupIndex,
      nth,
      groupDone: nth >= state.request.counts[groupIndex],
    },
  };
}
