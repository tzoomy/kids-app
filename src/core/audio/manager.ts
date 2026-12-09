import type { AudioProvider, SpeechRequest } from './types';
import type { SpeechObserver } from './speechLog';

/**
 * Hears when a line is the one being played: `onLineStart` when its clip is requested (a queued line: when it takes its turn, not while it
 * waits), `onLineEnd` when it settled, was interrupted by another line, or stopAll() cut it. Always paired, once per started line.
 * Used to animate the speaker; it only watches and never changes playback.
 */
export interface LineListener {
  onLineStart(request: SpeechRequest): void;
  onLineEnd(request: SpeechRequest): void;
}

/**
 * Tries providers in priority order (static files first, device TTS fallback) and
 * stops at the first one that actually plays.
 *
 * Single-voice guarantee: every play() stops whatever is playing on all providers,
 * and a line that was superseded while one provider was still trying does not fall
 * through to the next provider (so a late static-file failure can never make device
 * TTS speak over a newer line).
 *
 * play() interrupts (the new line takes the floor). A request with `afterCurrent` (hud-help) is handed to playQueued instead.
 * playQueued() waits for the current clip, and for the clips queued before it, to END and then plays; any interrupting
 * play() or stopAll() drops the queued lines (they resolve false). `shouldStart`, when provided, is checked at that
 * moment: a false result drops the line without starting it (a queued part-name after Play). The two compose: a dropped
 * shouldStart line does not start, and does not prevent a later afterCurrent help on the same queue from starting.
 * Either way at most one clip plays at a time.
 */
export class AudioManager {
  private generation = 0;
  /** Bumped by every interrupt (play, stopAll): queued lines of an older epoch are dropped. */
  private epoch = 0;
  /** Settles when the latest started or queued line is done. */
  private tail: Promise<unknown> = Promise.resolve();
  private observer: SpeechObserver | null = null;
  private readonly lineListeners = new Set<LineListener>();
  /** The line that is playing right now (its end has not been announced yet). */
  private activeLine: SpeechRequest | null = null;

  constructor(private readonly providers: AudioProvider[]) {}

  /** Attaches a passive observer (e2e speech spy). It only watches; it never changes playback. */
  setObserver(observer: SpeechObserver | null): void {
    this.observer = observer;
  }

  /** Subscribes to line start / end (see LineListener). Returns the unsubscribe. */
  addLineListener(listener: LineListener): () => void {
    this.lineListeners.add(listener);
    return () => {
      this.lineListeners.delete(listener);
    };
  }

  private endActiveLine(): void {
    const line = this.activeLine;
    if (!line) return;
    this.activeLine = null;
    for (const l of [...this.lineListeners]) l.onLineEnd(line);
  }

  /** True when a recorded clip exists for the line, so it plays for its real length (device TTS speaks at an unknown pace). */
  hasClip(lineId: string): boolean {
    return this.providers.some((p) => p.has?.(lineId) === true);
  }

  warmup(): void {
    for (const p of this.providers) p.warmup();
  }

  stopAll(): void {
    this.epoch++;
    this.halt();
  }

  /** Silences every provider and supersedes a line that is still trying (does not touch the queue). */
  private halt(): void {
    this.endActiveLine();
    this.generation++;
    for (const p of this.providers) p.stop();
  }

  /** Interrupts whatever plays (and drops queued lines), then plays this line. A request with `afterCurrent` queues instead (see playQueued). */
  play(request: SpeechRequest): Promise<boolean> {
    if (request.afterCurrent) return this.playQueued(request);
    this.epoch++;
    return this.track(this.run(request));
  }

  /**
   * Plays after the current clip and any lines queued before it have ended; dropped (false) if an interrupt comes first.
   * `onStart` runs at the moment the clip is actually requested (e.g. to show its speech cue then, not while it waits).
   */
  playQueued(request: SpeechRequest, onStart?: () => void, shouldStart?: () => boolean): Promise<boolean> {
    const epoch = this.epoch;
    return this.track(
      this.tail.then(() => (epoch === this.epoch && (shouldStart?.() ?? true) ? this.run(request, onStart) : false)),
    );
  }

  private track(result: Promise<boolean>): Promise<boolean> {
    this.tail = result.catch(() => false);
    return result;
  }

  private async run(request: SpeechRequest, onStart?: () => void): Promise<boolean> {
    this.halt();
    this.observer?.onRequest(request);
    onStart?.();
    const gen = this.generation;
    this.activeLine = request;
    for (const l of [...this.lineListeners]) l.onLineStart(request);
    try {
      for (const provider of this.providers) {
        if (gen !== this.generation) return false;
        if (!provider.isAvailable()) continue;
        this.observer?.onAttempt(request, provider.id);
        const played = await provider.play(request);
        if (played) {
          const source = provider.playedSource?.();
          if (source) this.observer?.onOutcome?.(request, provider.id, source);
          return true;
        }
      }
      return false;
    } finally {
      // A line that was superseded already announced its end (halt); only the line that is still the active one ends here.
      if (this.activeLine === request) this.endActiveLine();
    }
  }
}

/**
 * What a scene awaits after audio.play(): a recorded clip is awaited until it ENDS (a cap would let the next line cut it mid-sentence),
 * and `cap()` (the scene's timed wait) only bounds the device-TTS fallback, whose length is unknown.
 */
export function lineSettled(audio: AudioManager, request: SpeechRequest, played: Promise<boolean>, cap: () => Promise<void>): Promise<void> {
  const ended = played.then(() => undefined);
  return audio.hasClip(request.lineId) ? ended : Promise.race([ended, cap()]);
}
