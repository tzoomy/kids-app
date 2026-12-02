// hud-help while an in-game line plays: the help clip waits for that line to END (no cut, no overlap); when nothing plays it starts at once.
// The shared path is homeGameHintRequest (marks the request `afterCurrent`) + AudioManager.play (hands it to playQueued).
import { describe, expect, it } from 'vitest';
import { AudioManager } from '../../src/core/audio';
import type { AudioProvider, SpeechRequest } from '../../src/core/audio/types';
import { homeGameHintLang, homeGameHintRequest } from '../../src/games/homeGameHint';

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

/** Clips last until finish() (natural end) or stop() (a cut); counts clips playing at once. */
function controlled() {
  const log: string[] = [];
  let active = 0;
  let maxActive = 0;
  let current: { id: string; settle: (played: boolean) => void } | null = null;
  const provider: AudioProvider = {
    id: 'fake',
    isAvailable: () => true,
    warmup: () => undefined,
    play(request) {
      active++;
      maxActive = Math.max(maxActive, active);
      log.push(`start ${request.lineId}`);
      return new Promise<boolean>((resolve) => {
        current = {
          id: request.lineId,
          settle: (played) => {
            active--;
            resolve(played);
          },
        };
      });
    },
    stop() {
      const c = current;
      current = null;
      if (c) {
        log.push(`cut ${c.id}`);
        c.settle(true);
      }
    },
  };
  return {
    manager: new AudioManager([provider]),
    log,
    get maxActive() {
      return maxActive;
    },
    finish() {
      const c = current;
      current = null;
      if (c) {
        log.push(`end ${c.id}`);
        c.settle(true);
      }
    },
  };
}

const intro: SpeechRequest = { lineId: 'shadow.intro', lang: 'en', text: 'intro' };
const shadowFallback: SpeechRequest = { lineId: 'he.shadow.help', lang: 'he', text: 'help' };

describe('homeGameHintRequest marks hud-help as afterCurrent', () => {
  it('marks the Puck hint and the fallback help line, and leaves the rest of the request alone', () => {
    const hint = homeGameHintRequest('shadow-match', 'he', shadowFallback);
    expect(hint.lineId).toBe('vo-he-game-shadow-match-hint');
    expect(hint.afterCurrent).toBe(true);
    const fallback = homeGameHintRequest('shadow-match', homeGameHintLang('fr'), shadowFallback);
    expect(fallback).toEqual({ ...shadowFallback, afterCurrent: true });
  });
});

describe('AudioManager: hud-help during in-game VO', () => {
  it('generic (the Shadow hint line; Shadow itself now uses tap-Bip help): help while the intro plays waits for the intro to end, then plays the hint; never two clips at once', async () => {
    const t = controlled();
    void t.manager.play(intro);
    await flush();
    const help = t.manager.play(homeGameHintRequest('shadow-match', 'he', shadowFallback));
    await flush();
    expect(t.log).toEqual(['start shadow.intro']); // the hint is queued, the intro is not cut
    t.finish();
    await flush();
    expect(t.log).toEqual(['start shadow.intro', 'end shadow.intro', 'start vo-he-game-shadow-match-hint']);
    t.finish();
    await expect(help).resolves.toBe(true);
    expect(t.maxActive).toBe(1);
  });

  it('generic: help with nothing playing starts immediately', async () => {
    const t = controlled();
    void t.manager.play(homeGameHintRequest('balloon', 'he', { lineId: 'he.balloon.help', lang: 'he', text: 'x' }));
    await flush();
    expect(t.log).toEqual(['start vo-he-game-balloon-hint']);
  });

  it('generic: the fallback help line queues the same way, and two queued help taps still never play at once', async () => {
    const t = controlled();
    void t.manager.play(intro);
    await flush();
    const fallbackHelp = homeGameHintRequest('shadow-match', 'en', shadowFallback);
    void t.manager.play(fallbackHelp);
    void t.manager.play(fallbackHelp);
    await flush();
    expect(t.log).toEqual(['start shadow.intro']);
    t.finish();
    await flush();
    t.finish();
    await flush();
    t.finish();
    await flush();
    expect(t.maxActive).toBe(1);
    expect(t.log.filter((l) => l === 'start he.shadow.help').length).toBeGreaterThanOrEqual(1);
  });

  it('closing the card (stopAll) drops a help clip that is still waiting, and it never starts after the interrupted line would have ended', async () => {
    const t = controlled();
    void t.manager.play(intro);
    await flush();
    const help = t.manager.play(homeGameHintRequest('shadow-match', 'he', shadowFallback));
    t.manager.stopAll();
    await flush();
    await expect(help).resolves.toBe(false);
    t.finish();
    await flush();
    expect(t.log).not.toContain('start vo-he-game-shadow-match-hint');
  });

  it('closing the card (stopAll) while the help line is already playing cuts it', async () => {
    const t = controlled();
    const help = t.manager.play(homeGameHintRequest('balloon', 'he', { lineId: 'he.balloon.help', lang: 'he', text: 'x' }));
    await flush();
    expect(t.log).toEqual(['start vo-he-game-balloon-hint']);
    t.manager.stopAll();
    await flush();
    await expect(help).resolves.toBe(true);
    expect(t.log).toEqual(['start vo-he-game-balloon-hint', 'cut vo-he-game-balloon-hint']);
  });
});

describe('AudioManager: shouldStart and afterCurrent compose on the same playQueued path', () => {
  const name: SpeechRequest = { lineId: 'vo-fr-part-plank', lang: 'fr', text: 'plank' };
  const helpOf = () => homeGameHintRequest('balloon', 'he', { lineId: 'he.balloon.help', lang: 'he', text: 'x' });

  it('a dropped part-name (shouldStart false) does not start when the current line ends, and a later afterCurrent help still plays', async () => {
    const t = controlled();
    let allowName = true;
    void t.manager.play(intro);
    await flush();
    const nameDone = t.manager.playQueued(name, undefined, () => allowName);
    const helpDone = t.manager.play(helpOf());
    await flush();
    expect(t.log).toEqual(['start shadow.intro']);
    allowName = false; // partName.drop(): the name must not start; help is a later playQueued with no shouldStart
    t.finish();
    await flush();
    await expect(nameDone).resolves.toBe(false);
    expect(t.log).toEqual(['start shadow.intro', 'end shadow.intro', 'start vo-he-game-balloon-hint']);
    t.finish();
    await expect(helpDone).resolves.toBe(true);
    expect(t.maxActive).toBe(1);
    expect(t.log).not.toContain('start vo-fr-part-plank');
  });

  it('an earlier afterCurrent help still plays after the current line, and a later shouldStart-false part-name never starts', async () => {
    const t = controlled();
    void t.manager.play(intro);
    await flush();
    const helpDone = t.manager.play(helpOf());
    const nameDone = t.manager.playQueued(name, undefined, () => false);
    await flush();
    t.finish();
    await flush();
    expect(t.log).toEqual(['start shadow.intro', 'end shadow.intro', 'start vo-he-game-balloon-hint']);
    t.finish();
    await flush();
    await expect(helpDone).resolves.toBe(true);
    await expect(nameDone).resolves.toBe(false);
    expect(t.log).not.toContain('start vo-fr-part-plank');
    expect(t.maxActive).toBe(1);
  });
});
