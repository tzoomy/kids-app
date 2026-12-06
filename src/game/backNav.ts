/**
 * Android system Back (docs/specs/home-workshop.md AC-17..AC-23, docs/ARCHITECTURE.md "System Back").
 *
 * History does not mirror screens. After each trusted user tap the app keeps a pool of `BACK_POOL_SIZE` identical same-document
 * entries above a base entry (no URL change). Each system Back pops one entry; the `popstate` handler then runs the in-app back
 * action of the topmost layer on screen, read from an in-memory registry (`BackSlots`), so system Back runs the same callback as the
 * visible back button. On-screen buttons never touch history.
 *
 * The pool is refilled ONLY inside a trusted user activation: never at boot, in `popstate`, on `fullscreenchange`, from timers or
 * scene changes. Chrome marks every same-document entry skippable when a document adds one without activation, and Android Back
 * then closes the app. Known limit (owner-accepted): Back can still exit before the first tap after a cold launch, or after more
 * than `BACK_POOL_SIZE` Backs in a row with no tap. Pure: `History`, `Window` and `Navigator` are injected; no Phaser.
 */

export type BackLayer = 'overlay' | 'help' | 'picker' | 'scene';

/** Resolution order on `popstate`: the first filled layer wins. */
const LAYER_ORDER: readonly BackLayer[] = ['overlay', 'help', 'picker', 'scene'];

export interface BackEntry {
  id: string;
  run: () => void;
  /** A Phaser scene that registered the entry; its SHUTDOWN clears the slot only while it still owns it. */
  owner?: unknown;
}

/** The profile select: Back does nothing (the history entry is consumed). */
export const ROOT_BACK: BackEntry = { id: 'root', run: () => {} };

/** K: spare history entries kept above the base entry after a tap (owner decision Q5). */
export const BACK_POOL_SIZE = 12;

/** One entry per layer; owned by `AppShell` (`shell.back`). */
export class BackSlots {
  private readonly slots = new Map<BackLayer, BackEntry>();

  set(layer: BackLayer, entry: BackEntry | null): void {
    if (entry) this.slots.set(layer, entry);
    else this.slots.delete(layer);
  }

  /** With `owner`: clears only if that owner still holds the slot (a scene's SHUTDOWN after the next scene registered). */
  clear(layer: BackLayer, owner?: unknown): void {
    if (owner !== undefined && this.slots.get(layer)?.owner !== owner) return;
    this.slots.delete(layer);
  }

  get(layer: BackLayer): BackEntry | null {
    return this.slots.get(layer) ?? null;
  }

  top(): BackEntry | null {
    for (const layer of LAYER_ORDER) {
      const entry = this.slots.get(layer);
      if (entry) return entry;
    }
    return null;
  }

  /** Runs the topmost entry once; returns its id, or null when nothing is registered. */
  runTop(): string | null {
    const entry = this.top();
    if (!entry) return null;
    entry.run();
    return entry.id;
  }
}

/** The minimal Phaser scene surface `bindSceneBack` needs (kept structural so this module never imports Phaser). */
export interface BackSceneLike {
  events: { once(event: string, fn: () => void): unknown };
}

/** Phaser `Scenes.Events.SHUTDOWN`. */
const SCENE_SHUTDOWN = 'shutdown';

/** The scene slot runs `run` while the scene lives; its SHUTDOWN clears the slot only if the scene still owns it. */
export function bindSceneBack(scene: BackSceneLike, slots: BackSlots, id: string, run: () => void): void {
  slots.set('scene', { id, run, owner: scene });
  scene.events.once(SCENE_SHUTDOWN, () => slots.clear('scene', scene));
}

/** Our `history.state`: nothing else, and never a URL change. */
export interface BackState {
  kidsBack: 1;
  slot: number;
}

export function isBackState(state: unknown): state is BackState {
  if (typeof state !== 'object' || state === null) return false;
  const s = state as Partial<BackState>;
  return s.kidsBack === 1 && typeof s.slot === 'number' && Number.isInteger(s.slot) && s.slot >= 0;
}

interface BackWindow {
  addEventListener(type: string, listener: (event: Event) => void, options?: { capture?: boolean }): void;
  removeEventListener(type: string, listener: (event: Event) => void, options?: { capture?: boolean }): void;
}
type BackHistory = Pick<History, 'state' | 'pushState' | 'replaceState'>;
type BackNavigator = { userActivation?: { isActive: boolean } };

export interface BackNavDeps {
  win: BackWindow;
  history: BackHistory;
  nav: BackNavigator;
  slots: BackSlots;
  poolSize?: number;
}

export interface BackNavHandle {
  info(): { slot: number; floor: number; top: string | null };
  uninstall(): void;
}

/** The activation-triggering events the pool refills on (`pointerup`, not `pointerdown`: touch activates on `pointerup`). */
export const BACK_REFILL_EVENTS = ['pointerup', 'click', 'keydown'] as const;

/**
 * Stamps the base entry (`replaceState`, no URL argument, no new entry), refills the pool on trusted taps (a `window` capture
 * listener, so it runs before any `document` listener that could consume the activation, e.g. a fullscreen request) and runs
 * exactly one in-app back action per backward `popstate`.
 */
export function installBackNav(deps: BackNavDeps): BackNavHandle {
  const { win, history, nav, slots } = deps;
  const poolSize = deps.poolSize ?? BACK_POOL_SIZE;
  const initial: unknown = history.state;
  // A reload keeps the current entry and its state: entries below it belong to the discarded document.
  const floor = isBackState(initial) ? initial.slot : 0;
  let slot = floor;
  history.replaceState({ kidsBack: 1, slot } satisfies BackState, '');

  const topUp = (event: Event): void => {
    if (!event.isTrusted) return;
    if (nav.userActivation && !nav.userActivation.isActive) return;
    // Pushing from a lower slot truncates the forward entries, so the stack stays bounded at floor + K + 1.
    while (slot < floor + poolSize) {
      slot += 1;
      history.pushState({ kidsBack: 1, slot } satisfies BackState, '');
    }
  };

  const onPopState = (event: Event): void => {
    const state: unknown = (event as PopStateEvent).state;
    // A fragment navigation or a foreign / null state: not ours, ignore.
    if (!isBackState(state)) return;
    const backward = state.slot < slot;
    slot = state.slot;
    // One action even for a jump of more than one entry: running several could skip a parent gate. Forward runs none.
    if (backward) slots.runTop();
  };

  for (const type of BACK_REFILL_EVENTS) win.addEventListener(type, topUp, { capture: true });
  win.addEventListener('popstate', onPopState);

  return {
    info: () => ({ slot, floor, top: slots.top()?.id ?? null }),
    uninstall: () => {
      for (const type of BACK_REFILL_EVENTS) win.removeEventListener(type, topUp, { capture: true });
      win.removeEventListener('popstate', onPopState);
    },
  };
}
