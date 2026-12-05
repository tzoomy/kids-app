// Workshop voice chain. Pure TS, no Phaser, no timers. Promoted from the former l20Voice.ts (deleted in Task 14; spec:
// docs/specs/workshop-l20.md AC-09,
// docs/specs/workshop-engine.md AC-07). Each line is requested the moment the previous clip's promise settles (the voice provider
// settles on the clip's 'ended' event, or when a newer request / stopAll cuts it). There is no fixed gap between lines.
// The stall timeout (min(15 s, duration / rate + 1.5 s)) stays in the voice provider, unchanged.
import type { VoRegistry } from './voRegistry';

/**
 * Plays `ids` one after another through `speak`. `stillCurrent` is checked before every line (and so right after each clip settles):
 * once it is false (a new Play, the intro cut, leaving the scene) the chain stops and requests nothing more.
 */
export async function playChain(ids: readonly string[], speak: (id: string) => Promise<unknown>, stillCurrent: () => boolean): Promise<void> {
  for (const id of ids) {
    if (!stillCurrent()) return;
    await speak(id).catch(() => undefined);
  }
}

/**
 * The finale queue (docs/specs/workshop-l20.md AC-25): waits `leadInMs` (the finale's sounds), then plays `ids` one at a time, each
 * `gapMs` after the previous clip settled, so two lines never overlap. `stillCurrent` is checked after every wait: once it is false
 * (Continue, a restart, leaving the scene) nothing more is requested. A failing clip does not stop the queue.
 */
export async function playFinaleQueue(
  ids: readonly string[],
  opts: { leadInMs: number; gapMs: number },
  speak: (id: string) => Promise<unknown>,
  wait: (ms: number) => Promise<void>,
  stillCurrent: () => boolean,
): Promise<void> {
  if (opts.leadInMs > 0) await wait(opts.leadInMs);
  for (let i = 0; i < ids.length; i++) {
    if (i > 0 && opts.gapMs > 0) await wait(opts.gapMs);
    if (!stillCurrent()) return;
    await speak(ids[i]).catch(() => undefined);
  }
}

/**
 * The VO key a tap on Bip plays (French-first, Maor 2026-12-05): tap 1 and 2 play the level's French help rungs (`vo.help`), tap 3 and every
 * later one the Hebrew `vo.ear` line. `taps` counts the taps before this one (0 for the first). A level with no `help` plays `ear` at once.
 */
export function helpKeyFor(vo: { help: readonly string[]; ear: string }, taps: number): string {
  return taps < vo.help.length ? vo.help[taps] : vo.ear;
}

/**
 * A counter that cancels voice chains. A chain captures it when it starts; `bump()` (a tap on Bip, the old ear button) makes every earlier capture stale,
 * so a chain whose clip was just cut asks for nothing more. It is separate from the scene's run token, which Play flows and the
 * feedback timer use.
 */
export class VoiceEpoch {
  private n = 0;

  bump(): void {
    this.n++;
  }

  /** Returns a predicate that is true until the next `bump()`. */
  capture(): () => boolean {
    const at = this.n;
    return () => at === this.n;
  }
}

// How the scene must use the player:
// - `cancel()` at every new Play and on scene shutdown; `cancel()` (or `onEar`) is also the epoch bump that cuts the intro.
// - The win flow's `await speak(...)` and the fail-plan hook's output are manifest ids, not logical keys: they go through the exported
//   id-based `playChain` + `VoiceEpoch`, not through `play()`.
// - `play()` rejects on an unknown key (keys are cross-checked against the registry in tests/unit/workshop-engine.schema.test.ts, not at runtime), so callers must catch.
export interface VoiceChainPlayer {
  /** Resolves logical keys to clips and chains them. An unknown key rejects before anything is spoken; a key whose slot is not delivered is skipped. */
  play(keys: readonly string[]): Promise<void>;
  /** A tap on Bip (formerly the ear button): bump the epoch, cut the current clip, then play only the ear (goal hint) line. */
  onEar(earKey: string): Promise<void>;
  /** A new Play or leaving the scene: bump the epoch and cut the current clip. */
  cancel(): void;
}

export interface VoiceChainDeps {
  registry: VoRegistry;
  /** Speaks one clip and resolves when it ends (or is cut). `rate` is the playback rate for this request. */
  speak: (assetId: string, rate: number) => Promise<unknown>;
  stopAll(): void;
  /** The in-game voice rate now (the scene passes `() => gameSpeechRate(speed)`). The player has no rate table of its own. */
  rate(): number;
}

/** The asset id a key plays: the delivered slot of the line's own language, or null while that slot is only requested. Throws on an unknown key. */
function clipFor(registry: VoRegistry, key: string): string | null {
  const line = registry.lines.get(key);
  if (!line) throw new Error(`VO key "${key}" is not in the VoRegistry`);
  const slot = line.slots[line.lang];
  return slot && 'assetId' in slot ? slot.assetId : null;
}

export function createVoiceChainPlayer(deps: VoiceChainDeps): VoiceChainPlayer {
  const epoch = new VoiceEpoch();

  const run = async (keys: readonly string[]): Promise<void> => {
    // Resolve every key first: a typo rejects up front instead of half-playing the chain.
    const ids = keys.map((k) => clipFor(deps.registry, k)).filter((id): id is string => id !== null);
    await playChain(ids, (id) => deps.speak(id, deps.rate()), epoch.capture());
  };

  return {
    play: (keys) => run(keys),
    onEar: (earKey) => {
      epoch.bump();
      deps.stopAll();
      return run([earKey]);
    },
    cancel: () => {
      epoch.bump();
      deps.stopAll();
    },
  };
}
