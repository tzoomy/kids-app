import { describe, expect, it } from 'vitest';
import { LearningSession } from '@/core/leisure';
import { defaultProfileState, type LeisureSettings, type ProfileState } from '@/core/storage/schema';
import type { AppScreen } from '@/pwa/updatePolicy';
import { WorkshopLearningClock, isLearningTimeScreen } from '@/game/learningTime';

function settings(enabled: boolean): LeisureSettings {
  return {
    learnMinutes: 10,
    leisureMinutes: 5,
    dailyEarnCapMinutes: 30,
    idleSeconds: 20,
    languages: 'both',
    timeEarning: { enabled },
  };
}

function rig(enabled: boolean, screen: AppScreen, hasProfile = true) {
  let profileId: string | null = hasProfile ? 'a' : null;
  let now = Date.UTC(2026, 11, 1, 10, 0, 0);
  const state: ProfileState = defaultProfileState('2026-12-01');
  let active: ProfileState = state;
  const rigObj = {
    state,
    screen,
    created: 0,
    persisted: 0,
    advance(ms: number) { now += ms; },
    setProfile(id: string | null, st?: ProfileState) { profileId = id; if (st) active = st; },
  };
  const clock = new WorkshopLearningClock({
    screen: () => rigObj.screen,
    createSession: () => {
      rigObj.created += 1;
      return new LearningSession(active, settings(enabled), () => now);
    },
    persist: () => { rigObj.persisted += 1; },
    profileId: () => profileId,
  });
  /** One second passes, then the clock fires. */
  const second = () => { rigObj.advance(1000); clock.second(); };
  return { ...rigObj, r: rigObj, clock, second };
}

describe('[AC-09] workshop learning-time screens', () => {
  it('[AC-09] mystery-egg and mystery-egg-build are learning-time screens, nothing else is', () => {
    expect(isLearningTimeScreen('mystery-egg')).toBe(true);
    expect(isLearningTimeScreen('mystery-egg-build')).toBe(true);
    for (const s of ['map', 'profile', 'parent', 'loading', 'colouring', 'stickers', 'wardrobe'] as AppScreen[]) {
      expect(isLearningTimeScreen(s)).toBe(false);
    }
  });
});

describe('[AC-09] workshop play accrues through the shared engine', () => {
  it('[AC-09] 60 qualifying seconds with time earning on: activeSec 60, balance at the unchanged ratio', () => {
    const t = rig(true, 'mystery-egg-build');
    for (let i = 1; i <= 60; i++) {
      if (i % 5 === 0) t.clock.interaction();
      t.second();
    }
    expect(t.state.activeSec).toBe(60);
    expect(t.state.balanceSec).toBe(Math.floor((60 * 5) / 10));
    expect(t.r.persisted).toBe(60);
  });

  it('[AC-09] time earning off: nothing accrues', () => {
    const t = rig(false, 'mystery-egg-build');
    for (let i = 1; i <= 60; i++) {
      if (i % 5 === 0) t.clock.interaction();
      t.second();
    }
    expect(t.state.activeSec).toBe(0);
    expect(t.state.balanceSec).toBe(0);
  });

  it('[AC-09] idle beyond idleSeconds stops accrual', () => {
    const t = rig(true, 'mystery-egg');
    t.clock.interaction();
    for (let i = 0; i < 60; i++) t.second();
    expect(t.state.activeSec).toBeGreaterThan(0);
    expect(t.state.activeSec).toBeLessThan(25);
  });

  it('[AC-09] hidden: no accrual, and the flag carries to the next session', () => {
    const t = rig(true, 'mystery-egg');
    t.clock.setHidden(true);
    for (let i = 0; i < 10; i++) { t.clock.interaction(); t.second(); }
    expect(t.state.activeSec).toBe(0);
    t.r.screen = 'map';
    t.second();
    t.r.screen = 'mystery-egg';
    t.second();
    expect(t.state.activeSec).toBe(0);
    t.clock.setHidden(false);
    t.clock.interaction();
    t.second();
    expect(t.state.activeSec).toBe(1);
  });

  it('[AC-09] other screens: no accrual and no session created', () => {
    const t = rig(true, 'map');
    for (let i = 0; i < 30; i++) { t.clock.interaction(); t.second(); }
    expect(t.state.activeSec).toBe(0);
    expect(t.r.created).toBe(0);
    expect(t.r.persisted).toBe(0);
  });

  it('[AC-09] no profile selected: no session, no accrual', () => {
    const t = rig(true, 'mystery-egg', false);
    for (let i = 0; i < 5; i++) t.second();
    expect(t.r.created).toBe(0);
    expect(t.state.activeSec).toBe(0);
  });

  it('[AC-09] leaving and re-entering creates a new session; one session per continuous visit', () => {
    const t = rig(true, 'mystery-egg');
    t.second(); t.second();
    expect(t.r.created).toBe(1);
    t.r.screen = 'mystery-egg-build';
    t.second();
    expect(t.r.created).toBe(1);
    t.r.screen = 'map';
    t.second();
    t.r.screen = 'mystery-egg';
    t.second();
    expect(t.r.created).toBe(2);
  });
});

describe('[AC-09] the clock never accrues across profiles', () => {
  it('[AC-09] a profile switch while the screen stays a learning screen ends the old session and accrues to the new profile only', () => {
    const t = rig(true, 'mystery-egg-build');
    const stateB: ProfileState = defaultProfileState('2026-12-01');
    for (let i = 0; i < 10; i++) t.second();
    expect(t.state.activeSec).toBe(10);
    expect(t.r.created).toBe(1);
    t.r.setProfile('b', stateB);
    for (let i = 0; i < 7; i++) t.second();
    expect(t.r.created).toBe(2);
    expect(t.state.activeSec).toBe(10);
    expect(stateB.activeSec).toBe(7);
  });
});
