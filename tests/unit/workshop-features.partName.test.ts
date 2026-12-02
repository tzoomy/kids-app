// Workshop part names on pickup (docs/specs/workshop-features.md AC-21; lead scope add 2026-12-02 after #141): picking a part up says its
// name in the profile's language setting (en / fr; 'both' alternates en and fr; a missing clip falls back to the other learning language,
// then Hebrew), through the single AudioManager queue (it never cuts or overlaps a line), with a debounce on repeated pickups.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioManager } from '../../src/core/audio';
import type { AudioProvider, SpeechRequest } from '../../src/core/audio/types';
import type { LanguageSetting } from '../../src/core/storage/schema';
import type { AssetManifest } from '../../src/games/mysteryEgg/assets';
import { allAssetsManifest } from '../../src/games/mysteryEgg/assets';
import { createPartNameVoice, PART_NAME_DEBOUNCE_MS, partNameClip, partNameLangs } from '../../src/games/mysteryEgg/workshop/voice/partName';

/** A provider whose every clip lasts `ms` (fake timers); records start and end per line and the most clips at once. */
function timedProvider(ms: (lineId: string) => number) {
  const log: Array<{ id: string; start: number; end: number | null }> = [];
  let active = 0;
  let maxActive = 0;
  let cut: (() => void) | null = null;
  const provider: AudioProvider = {
    id: 'fake',
    isAvailable: () => true,
    warmup: () => undefined,
    play(request: SpeechRequest) {
      active++;
      maxActive = Math.max(maxActive, active);
      const rec = { id: request.lineId, start: Date.now(), end: null as number | null };
      log.push(rec);
      return new Promise<boolean>((done) => {
        const finish = (): void => {
          if (rec.end !== null) return;
          rec.end = Date.now();
          active--;
          cut = null;
          done(true);
        };
        cut = finish;
        setTimeout(finish, ms(request.lineId));
      });
    },
    stop() {
      cut?.();
    },
  };
  return { provider, log, maxActive: () => maxActive };
}

const req = (lineId: string): SpeechRequest => ({ lineId, lang: lineId.slice(3, 5) as SpeechRequest['lang'], text: lineId });

function setup(setting: LanguageSetting, manifest?: AssetManifest) {
  const t = timedProvider((id) => (id.startsWith('vo-he-hint') ? 3000 : 900));
  const audio = new AudioManager([t.provider]);
  let lang = setting;
  const voice = createPartNameVoice({
    setting: () => lang,
    now: () => Date.now(),
    speakQueued: (id, shouldStart) => audio.playQueued(req(id), undefined, shouldStart),
    manifest,
  });
  return { ...t, audio, voice, setLang: (l: LanguageSetting) => (lang = l) };
}

describe('workshop-features part names on pickup', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('[AC-21] the language order follows the profile setting: en, fr, and both alternating en / fr per spoken pickup; Hebrew is the last fallback', () => {
    expect(partNameLangs('en', 0)).toEqual(['en', 'fr', 'he']);
    expect(partNameLangs('fr', 0)).toEqual(['fr', 'en', 'he']);
    expect(partNameLangs('both', 0)).toEqual(['en', 'fr', 'he']);
    expect(partNameLangs('both', 1)).toEqual(['fr', 'en', 'he']);
    expect(partNameLangs('both', 2)).toEqual(['en', 'fr', 'he']);
  });

  it('[AC-21] the clip is the manifest\'s vo-<lang>-part-<kind> (#141 ids, no new lines); a missing language falls back; no clip at all = silence', () => {
    const real = allAssetsManifest();
    for (const kind of ['ramp', 'domino', 'scissors', 'plank']) {
      expect(partNameClip(kind, ['en', 'fr', 'he'], real)).toBe(`vo-en-part-${kind}`);
      expect(partNameClip(kind, ['fr', 'en', 'he'], real)).toBe(`vo-fr-part-${kind}`);
      for (const lang of ['he', 'fr', 'en']) expect(real[`vo-${lang}-part-${kind}`]).toMatchObject({ kind: 'vo', lang });
    }
    const onlyHe = { 'vo-he-part-ramp': { path: 'audio/mystery-egg/vo-he-part-ramp.ogg', kind: 'vo', lang: 'he', transcript: 'x' } } as unknown as AssetManifest;
    expect(partNameClip('ramp', ['en', 'fr', 'he'], onlyHe)).toBe('vo-he-part-ramp');
    const onlyFr = { 'vo-fr-part-ramp': { path: 'audio/mystery-egg/vo-fr-part-ramp.ogg', kind: 'vo', lang: 'fr', transcript: 'x' } } as unknown as AssetManifest;
    expect(partNameClip('ramp', ['en', 'fr', 'he'], onlyFr)).toBe('vo-fr-part-ramp');
    expect(partNameClip('ball', ['en', 'fr', 'he'], real)).toBeNull();
    expect(partNameClip('bell', ['fr', 'en', 'he'], real)).toBeNull();
  });

  it('[AC-21] a pickup requests the right id per language setting', async () => {
    vi.useFakeTimers();
    const en = setup('en');
    expect(en.voice.onPickup('ramp', 'ramp')).toBe('vo-en-part-ramp');
    const fr = setup('fr');
    expect(fr.voice.onPickup('domino1', 'domino')).toBe('vo-fr-part-domino');
    const both = setup('both');
    expect(both.voice.onPickup('ramp', 'ramp')).toBe('vo-en-part-ramp');
    await vi.advanceTimersByTimeAsync(PART_NAME_DEBOUNCE_MS + 1000);
    expect(both.voice.onPickup('scissors', 'scissors')).toBe('vo-fr-part-scissors');
    // A part with no recorded name says nothing.
    expect(both.voice.onPickup('ball', 'ball')).toBeNull();
  });

  it('[AC-21] it goes through the single queue: a line already playing is never cut or overlapped; the name follows it', async () => {
    vi.useFakeTimers();
    const s = setup('en');
    void s.audio.play(req('vo-he-hint-look-long'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(s.voice.onPickup('ramp', 'ramp')).toBe('vo-en-part-ramp');
    await vi.runAllTimersAsync();
    expect(s.log.map((l) => l.id)).toEqual(['vo-he-hint-look-long', 'vo-en-part-ramp']);
    expect(s.log[0].end).toBe(3000 + s.log[0].start);
    expect(s.log[1].start).toBeGreaterThanOrEqual(s.log[0].end!);
    expect(s.maxActive()).toBe(1);
  });

  it('[AC-21] debounce: picking the same part up again within the window says nothing; another part waits until the pending name is done', async () => {
    vi.useFakeTimers();
    const s = setup('fr');
    expect(s.voice.onPickup('ramp', 'ramp')).toBe('vo-fr-part-ramp');
    await vi.advanceTimersByTimeAsync(300);
    expect(s.voice.onPickup('ramp', 'ramp')).toBeNull();
    // Another part while the first name still plays: skipped (names never pile up in the queue).
    expect(s.voice.onPickup('domino1', 'domino')).toBeNull();
    await vi.advanceTimersByTimeAsync(1000);
    // The first name has ended: another part speaks at once, the same part still waits for its window.
    expect(s.voice.onPickup('ramp', 'ramp')).toBeNull();
    expect(s.voice.onPickup('domino1', 'domino')).toBe('vo-fr-part-domino');
    await vi.advanceTimersByTimeAsync(PART_NAME_DEBOUNCE_MS);
    expect(s.voice.onPickup('ramp', 'ramp')).toBe('vo-fr-part-ramp');
    await vi.runAllTimersAsync();
    expect(s.log.map((l) => l.id)).toEqual(['vo-fr-part-ramp', 'vo-fr-part-domino', 'vo-fr-part-ramp']);
    expect(s.maxActive()).toBe(1);
    expect(PART_NAME_DEBOUNCE_MS).toBeGreaterThanOrEqual(1500);
    expect(PART_NAME_DEBOUNCE_MS).toBeLessThanOrEqual(4000);
  });

  it('[AC-21] the setting is read at each pickup (a parent change applies at the next pickup)', async () => {
    vi.useFakeTimers();
    const s = setup('en');
    expect(s.voice.onPickup('ramp', 'ramp')).toBe('vo-en-part-ramp');
    await vi.advanceTimersByTimeAsync(PART_NAME_DEBOUNCE_MS + 1000);
    s.setLang('fr');
    expect(s.voice.onPickup('ramp', 'ramp')).toBe('vo-fr-part-ramp');
  });

  it('[AC-21] every child pickup path calls it (the generic scene\'s onPartDown and L1\'s startDrag), with the scene\'s queued speaker', () => {
    const base = readFileSync(resolve(__dirname, '../../src/games/mysteryEgg/workshop/WorkshopScene.ts'), 'utf8');
    const onPartDown = base.slice(base.indexOf('private onPartDown('), base.indexOf('private onPartDown(') + 900);
    expect(onPartDown).toMatch(/this\.partNames\.onPickup\(part\.def\.id, part\.def\.kind\)/);
    expect(base).toMatch(/createPartNameVoice\(/);
    expect(base).toMatch(/playQueued\(/);
    const l1 = readFileSync(resolve(__dirname, '../../src/games/mysteryEgg/MysteryEggBuildScene.ts'), 'utf8');
    const startDrag = l1.slice(l1.indexOf('private startDrag('), l1.indexOf('private startDrag(') + 900);
    expect(startDrag).toMatch(/this\.partNames\.onPickup\(part\.def\.id, part\.def\.kind\)/);
  });

  it('[AC-21] drop() on Play prevents a queued name from starting after the current line ends (the name is not played, then cut)', async () => {
    vi.useFakeTimers();
    const s = setup('fr');
    void s.audio.play(req('vo-he-hint-look-long'));
    await vi.advanceTimersByTimeAsync(400);
    expect(s.voice.onPickup('plank', 'plank')).toBe('vo-fr-part-plank');
    // Play arrives while the hint is still going: the queued name must be dropped, not started.
    s.voice.drop();
    s.audio.stopAll();
    await vi.runAllTimersAsync();
    expect(s.log.map((l) => l.id)).toEqual(['vo-he-hint-look-long']);
    expect(s.log.some((l) => l.id.includes('part-'))).toBe(false);
    // A later pickup can speak again.
    expect(s.voice.onPickup('plank', 'plank')).toBe('vo-fr-part-plank');
    await vi.runAllTimersAsync();
    expect(s.log.map((l) => l.id)).toEqual(['vo-he-hint-look-long', 'vo-fr-part-plank']);
  });

  it('[AC-21] the scene drops the part-name queue on Play, on a win, and on shutdown', () => {
    const base = readFileSync(resolve(__dirname, '../../src/games/mysteryEgg/workshop/WorkshopScene.ts'), 'utf8');
    const onPlay = base.slice(base.indexOf('private onPlay('), base.indexOf('private onPlay(') + 800);
    expect(onPlay).toMatch(/this\.partNames\.drop\(\)/);
    expect(onPlay.indexOf('this.partNames.drop()')).toBeLessThan(onPlay.indexOf('this.voice.cancel()'));
    expect(base).toMatch(/protected onWin\(\): void \{[\s\S]*?this\.partNames\.drop\(\)/);
    expect(base).toMatch(/this\.partNames\?\.drop\(\)[\s\S]*?voice\.cancel\(\)/);
    // L1 overrides onWin (it never calls super.onWin), so it drops the queue itself, first.
    const l1 = readFileSync(resolve(__dirname, '../../src/games/mysteryEgg/MysteryEggBuildScene.ts'), 'utf8');
    const l1Win = l1.slice(l1.indexOf('protected onWin(): void'), l1.indexOf('protected onWin(): void') + 400);
    expect(l1Win).toMatch(/this\.partNames\.drop\(\)/);
    expect(l1Win).toMatch(/this\.cancelVoice\(\)/);
    expect(l1Win.indexOf('this.partNames.drop()')).toBeLessThan(l1Win.indexOf('this.cancelVoice()'));
    expect(l1Win.indexOf('this.cancelVoice()')).toBeLessThan(l1Win.indexOf('this.recordAttempt(true)'));
  });
});
