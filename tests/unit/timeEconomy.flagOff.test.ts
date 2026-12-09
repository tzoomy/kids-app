// Time-economy build flag OFF: every gate stays closed even with the parent setting `timeEarning.enabled = true`
// (the flag is ANDed into isTimeEarningEnabled). Characterization tests, one per gate.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeEconomyOverride } from '@/config/features';
import { LearningSession, LeisureSession, earnParticipation } from '@/core/leisure';
import { defaultProfileState, isTimeEarningEnabled, type LeisureSettings } from '@/core/storage/schema';
import { Store, type StorageDriver } from '@/core/storage/store';
import { AppContext } from '@/game/appContext';
import { WorkshopLearningClock } from '@/game/learningTime';
import { renderProfileSelect } from '@/ui/profileSelect';
import { stickerLeisureMode } from '@/games/stickers/leisure';
import type { AppScreen } from '@/pwa/updatePolicy';

const ROOT = path.resolve(__dirname, '../..');

// The parent setting is ON everywhere: only the build flag can be what keeps the economy closed.
const settings: LeisureSettings = {
  learnMinutes: 10,
  leisureMinutes: 5,
  dailyEarnCapMinutes: 30,
  idleSeconds: 20,
  languages: 'both',
  timeEarning: { enabled: true },
};

class MemoryStorage implements StorageDriver {
  private data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.has(key) ? this.data.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

function stubShell(): never {
  return new Proxy({}, { get: () => vi.fn() }) as never;
}

function makeContext() {
  const driver = new MemoryStorage();
  const store = new Store(driver);
  store.getState().settings.timeEarning = { enabled: true };
  const context = new AppContext(store, {} as never, {} as never, {} as never, stubShell(), () => Date.now(), driver);
  return { context, store };
}

function makeClock(startMs: number) {
  let now = startMs;
  return { now: () => now, advance: (ms: number) => (now += ms) };
}

beforeEach(() => setTimeEconomyOverride(false));

describe('time economy build flag off', () => {
  it('the parent setting alone no longer enables time earning', () => {
    expect(isTimeEarningEnabled(settings)).toBe(false);
    setTimeEconomyOverride(true);
    expect(isTimeEarningEnabled(settings)).toBe(true);
  });

  it('earnParticipation accrues nothing', () => {
    const state = defaultProfileState('2026-12-01');
    earnParticipation(state, settings, '2026-12-01', 600);
    expect(state.balanceSec).toBe(0);
    expect(state.activeSec).toBe(0);
    expect(state.earnedTodaySec).toBe(0);
    expect(state.carry).toBe(0);
  });

  it('LearningSession ticks and complete() accrue nothing', () => {
    const state = defaultProfileState('2026-12-01');
    const clock = makeClock(0);
    const session = new LearningSession(state, settings, clock.now);
    session.start();
    for (let i = 0; i < 10; i++) {
      clock.advance(1000);
      session.reportInteraction();
      session.tick(1);
    }
    session.complete();
    clock.advance(1000);
    session.tick(1);
    expect(state.activeSec).toBe(0);
    expect(state.balanceSec).toBe(0);
    expect(state.earnedTodaySec).toBe(0);
  });

  it('AppContext.isTimeEarningEnabled() is false with the parent setting on', () => {
    const { context, store } = makeContext();
    expect(store.getState().settings.timeEarning.enabled).toBe(true);
    expect(context.isTimeEarningEnabled()).toBe(false);
  });

  it('AppContext.createLeisureSession() at balance 0 never ends or enters grace over 30 s', () => {
    const { context } = makeContext();
    context.currentProfileId = 'p1';
    const session = context.createLeisureSession();
    expect(session.balanceSec).toBe(0);
    for (let i = 0; i < 30; i++) {
      const r = session.tick(1);
      expect(r.endedNow).toBe(false);
      expect(r.inGrace).toBe(false);
    }
    expect(session.isInGrace).toBe(false);
  });

  it('AppContext.createLeisureSession() with a small balance neither spends it nor ends over 30 s', () => {
    const { context, store } = makeContext();
    context.currentProfileId = 'p1';
    store.getProfileState('p1', new Date(context.nowMs())).balanceSec = 3;
    const session = context.createLeisureSession();
    for (let i = 0; i < 30; i++) {
      const r = session.tick(1);
      expect(r.endedNow).toBe(false);
      expect(r.inGrace).toBe(false);
    }
    expect(session.balanceSec).toBe(3);
  });

  it('a spending LeisureSession is only created with spending enabled (sanity: the gate is the flag)', () => {
    const state = defaultProfileState('2026-12-01');
    const session = new LeisureSession(state, 5, isTimeEarningEnabled(settings));
    let ended = false;
    for (let i = 0; i < 30; i++) ended = session.tick(1).endedNow || ended;
    expect(ended).toBe(false);
  });

  it('profile-select entries built as main.ts builds them render no hourglass chip', () => {
    const { store } = makeContext();
    store.getProfileState('p1', new Date()).balanceSec = 125;
    const state = store.getState();
    const entries = [{ profile: { id: 'p1', name: 'Noa', avatar: 'bunny', ageTrack: 'age2' as const }, state: store.getProfileState('p1', new Date()), showTime: isTimeEarningEnabled(state.settings) }];
    const root = document.createElement('div');
    renderProfileSelect(root, entries, vi.fn(), vi.fn());
    expect(root.querySelector('[data-testid="profile-p1"]')).not.toBeNull();
    expect(root.textContent).not.toContain('⏳');
    expect(root.querySelector('img[src*="hud-time"]')).toBeNull();
    // main.ts must keep deriving showTime from the gate.
    expect(fs.readFileSync(path.join(ROOT, 'src/main.ts'), 'utf8')).toContain('showTime: isTimeEarningEnabled(state.settings)');
  });

  it('WorkshopLearningClock over several ticks changes no balance', () => {
    const state = defaultProfileState('2026-12-01');
    let now = Date.UTC(2026, 11, 1, 10, 0, 0);
    const clock = new WorkshopLearningClock({
      screen: () => 'mystery-egg' as AppScreen,
      createSession: () => new LearningSession(state, settings, () => now),
      persist: () => undefined,
      profileId: () => 'a',
    });
    for (let i = 0; i < 20; i++) {
      now += 1000;
      clock.interaction();
      clock.second();
    }
    expect(state.balanceSec).toBe(0);
    expect(state.activeSec).toBe(0);
    expect(state.earnedTodaySec).toBe(0);
  });

  it("stickerLeisureMode(true, false) is not 'earn' (and the scene feeds it the gate)", () => {
    expect(stickerLeisureMode(true, false)).not.toBe('earn');
    expect(fs.readFileSync(path.join(ROOT, 'src/games/stickers/StickerBoardScene.ts'), 'utf8')).toContain(
      'stickerLeisureMode(content.earnsLeisure, this.context.isTimeEarningEnabled())',
    );
  });

  it.each(['src/games/colouring/ColouringScene.ts', 'src/games/bubbles/BubblesScene.ts'])(
    'the low-balance warning in %s is driven by isTimeEarningEnabled',
    (rel) => {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      expect(src).toMatch(/private isLow\(\): boolean \{\s*return this\.context\.isTimeEarningEnabled\(\) && this\.session\.balanceSec <= LOW_BALANCE_WARNING_SEC;/);
    },
  );
});
