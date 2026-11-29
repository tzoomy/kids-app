// Mystery Egg voice provider: plays public/audio/mystery-egg/<id>.ogg for the `vo-*` ids of the asset manifest.
// A missing or unplayable file is NOT an error: the provider marks it missing, plays a short chime instead, and reports
// the line as handled, so the AudioManager does not fall through to device TTS (media come from the Gemini PR).
// The speech spy still sees every request (lineId + lang) because AudioManager notifies its observer first.
import type { AudioProvider, SpeechRequest } from '../../core/audio/types';
import { AssetAvailability, allVoiceIds, assetUrl } from './assets';
import { synthChime } from './placeholderSfx';

export interface VoiceAudio {
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
  play(): Promise<void>;
  pause(): void;
  /** Optional on fakes; real audio elements have all three. */
  playbackRate?: number;
  preservesPitch?: boolean;
  muted?: boolean;
  /** Seconds at 1.0x; NaN until the metadata is known. */
  duration?: number;
}

export interface VoiceProviderOptions {
  createAudio?: (url: string) => VoiceAudio;
  chime?: () => void;
  availability?: AssetAvailability;
  /** Longest a clip may take before it counts as finished; also the timeout until the clip's duration is known. */
  timeoutMs?: number;
  /** Added to `duration / playbackRate` once the duration is known (default 1.5 s). */
  timeoutMarginMs?: number;
}

/** Longest a clip may take before it counts as finished (the longest slide clip is 6.91 s at 1.0x). */
export const VOICE_CLIP_TIMEOUT_MS = 15_000;

/** Slack after `duration / playbackRate` before a clip that never fired `ended` counts as stalled. */
export const VOICE_CLIP_MARGIN_MS = 1_500;

/** Shared with the scenes, so a voice file that failed once is not asked for again in this page session. */
export const eggAvailability = new AssetAvailability();

export class MysteryEggVoiceProvider implements AudioProvider {
  readonly id = 'mystery-egg-voice';
  private readonly voiceIds = new Set(allVoiceIds());
  private readonly createAudio: (url: string) => VoiceAudio;
  private readonly chime: () => void;
  private readonly availability: AssetAvailability;
  private readonly timeoutMs: number;
  private readonly marginMs: number;
  private current: VoiceAudio | null = null;
  private settleCurrent: (() => void) | null = null;
  private lastSource: 'clip' | 'chime' = 'clip';

  constructor(
    private readonly baseUrl: string,
    opts: VoiceProviderOptions = {},
  ) {
    this.createAudio = opts.createAudio ?? ((url) => new Audio(url));
    this.chime = opts.chime ?? synthChime;
    this.availability = opts.availability ?? eggAvailability;
    this.timeoutMs = opts.timeoutMs ?? VOICE_CLIP_TIMEOUT_MS;
    this.marginMs = opts.timeoutMarginMs ?? VOICE_CLIP_MARGIN_MS;
  }

  isAvailable(): boolean {
    return true;
  }

  warmup(): void {
    // Nothing to warm: clips are tiny and created on demand.
  }

  /** What the last `play()` produced: the recorded file or the missing-file chime (the speech spy logs it). */
  playedSource(): 'clip' | 'chime' {
    return this.lastSource;
  }

  stop(): void {
    const settle = this.settleCurrent;
    // Mute as well as pause: a pause that lands late on a device must never be heard under the next line.
    if (this.current) this.current.muted = true;
    this.current?.pause();
    this.current = null;
    this.settleCurrent = null;
    settle?.();
  }

  play(request: SpeechRequest): Promise<boolean> {
    if (!this.voiceIds.has(request.lineId)) return Promise.resolve(false);
    this.stop();
    this.lastSource = 'clip';
    if (this.availability.isMissing(request.lineId)) {
      this.lastSource = 'chime';
      this.chime();
      return Promise.resolve(true);
    }
    return new Promise<boolean>((resolve) => {
      let settled = false;
      let audio: VoiceAudio | null = null;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const cleanup = (): void => {
        if (timer !== undefined) clearTimeout(timer);
        audio?.removeEventListener('ended', onEnded);
        audio?.removeEventListener('error', onError);
        audio?.removeEventListener('loadedmetadata', onMetadata);
        if (this.current === audio) {
          this.current = null;
          this.settleCurrent = null;
        }
      };
      const finish = (): void => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(true);
      };
      const missing = (): void => {
        if (settled) return;
        this.availability.markMissing(request.lineId);
        this.lastSource = 'chime';
        this.chime();
        finish();
      };
      const onEnded = (): void => finish();
      // A stalled clip must never be heard under the next line: silence it before the line settles.
      const onStalled = (): void => {
        if (audio) {
          audio.muted = true;
          audio.pause();
        }
        finish();
      };
      // Once the duration is known the timer becomes duration / rate + margin (never above the fallback cap).
      const armTimer = (): void => {
        if (settled) return;
        const duration = audio?.duration;
        const rate = audio?.playbackRate && audio.playbackRate > 0 ? audio.playbackRate : 1;
        const known = typeof duration === 'number' && Number.isFinite(duration) && duration > 0;
        if (timer !== undefined) clearTimeout(timer);
        const ms = known ? Math.min(this.timeoutMs, (duration / rate) * 1000 + this.marginMs) : this.timeoutMs;
        timer = setTimeout(onStalled, ms);
      };
      const onMetadata = (): void => armTimer();
      const onError = (): void => missing();
      try {
        audio = this.createAudio(assetUrl(request.lineId, this.baseUrl));
      } catch {
        missing();
        return;
      }
      this.current = audio;
      this.settleCurrent = finish;
      // The request's rate (in-game lines 1.2, slides 1.0) with natural pitch (set explicitly, not left to the default).
      audio.playbackRate = request.rate && request.rate > 0 ? request.rate : 1;
      audio.preservesPitch = true;
      audio.addEventListener('ended', onEnded);
      audio.addEventListener('error', onError);
      audio.addEventListener('loadedmetadata', onMetadata);
      armTimer();
      audio.play().catch(() => missing());
    });
  }
}
