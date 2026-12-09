// Marker band, attempt counter, parent switch reader and the headless level controller (docs/specs/workshop-free-placement.md).
import { describe, expect, it } from 'vitest';
import { createAttemptCounter, markerBandForLevel, markersVisible } from '../../src/games/mysteryEgg/workshop/freePlacement/markers';
import { createLevelMarkers } from '../../src/games/mysteryEgg/workshop/freePlacement/levelMarkers';
import { alwaysShowMarkers } from '../../src/games/mysteryEgg/workshop/freePlacement/markerSetting';
import { DEFAULT_SETTINGS, STORAGE_KEY, defaultAppState, normalizeSettings, type LeisureSettings } from '../../src/core/storage/schema';
import { loadAppState, type StorageDriver } from '../../src/core/storage/store';
import { LEVELS } from '../../src/games/mysteryEgg/workshop/levels';

const ramp = (x: number, y: number, state = 'down-right') => ({ id: 'ramp', x, y, state });

describe('marker band', () => {
  it('[AC-06] the authoring default: L1-L12 are early, L13-L30 advanced', () => {
    for (let n = 1; n <= 12; n++) expect(markerBandForLevel(n), `L${n}`).toBe('early');
    for (let n = 13; n <= 30; n++) expect(markerBandForLevel(n), `L${n}`).toBe('advanced');
  });

  it('[AC-06] a `sockets` level never hides its markers: a part can only rest on a socket, so hidden sockets leave a child nothing to find and every drop springs back (L13 bug, 2026-12-09)', () => {
    for (const def of Object.values(LEVELS)) {
      if (def.placement.mode === 'sockets') expect(def.markerBand, `L${def.id} is sockets mode, so its markers must show from the first frame`).toBe('early');
    }
  });

  it('[AC-06] the default throws for out-of-range or non-integer level numbers', () => {
    for (const bad of [0, -1, 31, 3.5, Number.NaN]) expect(() => markerBandForLevel(bad), String(bad)).toThrow();
  });

  it('[AC-06] markersVisible follows the config band: early always, advanced only from the 2nd failed attempt, the parent switch shows them everywhere', () => {
    expect(markersVisible({ band: 'early', failed: 0, alwaysShow: false })).toBe(true);
    expect(markersVisible({ band: 'early', failed: 3, alwaysShow: false })).toBe(true);
    expect(markersVisible({ band: 'advanced', failed: 0, alwaysShow: false })).toBe(false);
    expect(markersVisible({ band: 'advanced', failed: 1, alwaysShow: false })).toBe(false);
    expect(markersVisible({ band: 'advanced', failed: 2, alwaysShow: false })).toBe(true);
    expect(markersVisible({ band: 'advanced', failed: 5, alwaysShow: false })).toBe(true);
    expect(markersVisible({ band: 'advanced', failed: 0, alwaysShow: true })).toBe(true);
    expect(markersVisible({ band: 'early', failed: 0, alwaysShow: true })).toBe(true);
  });
});

describe('attempt counter', () => {
  it('[AC-07] a Play that ends without the goal with a kid part on the board is an attempt', () => {
    const c = createAttemptCounter();
    expect(c.failed).toBe(0);
    expect(c.recordPlay({ goal: false, partsOnBoard: 1, layout: [ramp(400, 400)] })).toBe(true);
    expect(c.failed).toBe(1);
  });

  it('[AC-07] an empty board, a cancel within 2 s and an exact repeat do not count', () => {
    const c = createAttemptCounter();
    expect(c.recordPlay({ goal: false, partsOnBoard: 0, layout: [] })).toBe(false);
    expect(c.recordPlay({ goal: false, partsOnBoard: 1, layout: [ramp(400, 400)], cancelledWithinMs: 1999 })).toBe(false);
    expect(c.failed).toBe(0);
    expect(c.recordPlay({ goal: false, partsOnBoard: 1, layout: [ramp(400, 400)] })).toBe(true);
    // the same layout again, and a nudge of 8 px: a repeat
    expect(c.recordPlay({ goal: false, partsOnBoard: 1, layout: [ramp(400, 400)] })).toBe(false);
    expect(c.recordPlay({ goal: false, partsOnBoard: 1, layout: [ramp(405, 406)] })).toBe(false);
    expect(c.failed).toBe(1);
  });

  it('[AC-07] a cancel at 2 s or later still counts; a cancelled Play never becomes the repeat reference', () => {
    const c = createAttemptCounter();
    expect(c.recordPlay({ goal: false, partsOnBoard: 1, layout: [ramp(400, 400)], cancelledWithinMs: 2000 })).toBe(true);
    const d = createAttemptCounter();
    d.recordPlay({ goal: false, partsOnBoard: 1, layout: [ramp(400, 400)] });
    d.recordPlay({ goal: false, partsOnBoard: 1, layout: [ramp(600, 400)], cancelledWithinMs: 100 });
    expect(d.recordPlay({ goal: false, partsOnBoard: 1, layout: [ramp(600, 400)] })).toBe(true);
    expect(d.failed).toBe(2);
  });

  it('[AC-07] a move of more than 8 board px, a different state, or another set of parts is a new attempt', () => {
    const c = createAttemptCounter();
    c.recordPlay({ goal: false, partsOnBoard: 1, layout: [ramp(400, 400)] });
    expect(c.recordPlay({ goal: false, partsOnBoard: 1, layout: [ramp(409, 400)] })).toBe(true); // 9 px
    expect(c.recordPlay({ goal: false, partsOnBoard: 1, layout: [ramp(409, 400, 'down-left')] })).toBe(true); // another state
    expect(c.recordPlay({ goal: false, partsOnBoard: 2, layout: [ramp(409, 400, 'down-left'), { id: 'domino', x: 600, y: 500, state: 'up' }] })).toBe(true);
    expect(c.failed).toBe(4);
  });

  it('[AC-07] the repeat is measured against the previous FAILED attempt, not a drifting chain', () => {
    const c = createAttemptCounter();
    c.recordPlay({ goal: false, partsOnBoard: 1, layout: [ramp(400, 400)] });
    expect(c.recordPlay({ goal: false, partsOnBoard: 1, layout: [ramp(407, 400)] })).toBe(false);
    expect(c.recordPlay({ goal: false, partsOnBoard: 1, layout: [ramp(414, 400)] })).toBe(true); // 14 px from the counted one
  });

  it('[AC-07] a win resets the counter; leaving the level resets it too', () => {
    const c = createAttemptCounter();
    c.recordPlay({ goal: false, partsOnBoard: 1, layout: [ramp(400, 400)] });
    c.recordPlay({ goal: false, partsOnBoard: 1, layout: [ramp(500, 400)] });
    expect(c.failed).toBe(2);
    c.recordPlay({ goal: true, partsOnBoard: 1, layout: [ramp(440, 440)] });
    expect(c.failed).toBe(0);
    c.recordPlay({ goal: false, partsOnBoard: 1, layout: [ramp(500, 400)] });
    expect(c.failed).toBe(1); // the old reference is gone: the same layout counts again
    c.leaveLevel();
    expect(c.failed).toBe(0);
    c.recordPlay({ goal: false, partsOnBoard: 1, layout: [ramp(500, 400)] });
    expect(c.failed).toBe(1);
  });
});

describe('parent switch: the setting', () => {
  const memory = (initial: Record<string, string> = {}): StorageDriver => {
    const m = new Map(Object.entries(initial));
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
  };
  const blob = (settings: Record<string, unknown>) =>
    JSON.stringify({
      schemaVersion: 2,
      settings: { learnMinutes: 10, leisureMinutes: 5, dailyEarnCapMinutes: 30, idleSeconds: 20, languages: 'both', ...settings },
      profiles: [{ id: 'a', name: 'x', avatar: 'bunny', ageTrack: 'age2' }],
      data: {},
    });
  const now = new Date('2026-11-29T10:00:00');

  it('[AC-09] it defaults to off', () => {
    expect(DEFAULT_SETTINGS.alwaysShowMarkers).toBe(false);
    expect(defaultAppState().settings.alwaysShowMarkers).toBe(false);
    expect(alwaysShowMarkers(defaultAppState().settings)).toBe(false);
    expect(alwaysShowMarkers(undefined)).toBe(false);
  });

  it('[AC-09] an old blob without the field loads as off, true persists, bad values coerce to off', () => {
    expect(loadAppState(now, memory({ [STORAGE_KEY]: blob({}) })).settings.alwaysShowMarkers).toBe(false);
    expect(loadAppState(now, memory({ [STORAGE_KEY]: blob({ alwaysShowMarkers: true }) })).settings.alwaysShowMarkers).toBe(true);
    for (const bad of ['yes', 1, null, {}, [], 'true']) {
      expect(loadAppState(now, memory({ [STORAGE_KEY]: blob({ alwaysShowMarkers: bad }) })).settings.alwaysShowMarkers, JSON.stringify(bad)).toBe(false);
    }
  });

  it('[AC-09] normalizeSettings keeps the other settings and always yields a boolean', () => {
    const s = normalizeSettings({ ...DEFAULT_SETTINGS, alwaysShowMarkers: 'x' as unknown as boolean } as LeisureSettings);
    expect(s.alwaysShowMarkers).toBe(false);
    expect(s.learnMinutes).toBe(DEFAULT_SETTINGS.learnMinutes);
    expect(alwaysShowMarkers({ ...DEFAULT_SETTINGS, alwaysShowMarkers: true })).toBe(true);
    expect(alwaysShowMarkers({ ...DEFAULT_SETTINGS, alwaysShowMarkers: 'true' as unknown as boolean })).toBe(false);
  });
});

describe('level controller (advanced-band readiness)', () => {
  const fail = (x: number) => ({ goal: false, partsOnBoard: 1, layout: [ramp(x, 400)] });

  it('[AC-13] in an advanced-band level the markers are hidden at first and appear on the 2nd failed attempt', () => {
    const level = createLevelMarkers({ band: 'advanced', alwaysShow: false });
    expect(level.band).toBe('advanced');
    expect(level.visible(), 'first frame').toBe(false);
    level.recordPlay(fail(300));
    expect(level.failed).toBe(1);
    expect(level.visible(), 'after 1').toBe(false);
    level.recordPlay(fail(500));
    expect(level.failed).toBe(2);
    expect(level.visible(), 'after 2').toBe(true);
  });

  it('[AC-13] an exact repeat or an empty Play does not reveal them', () => {
    const level = createLevelMarkers({ band: 'advanced', alwaysShow: false });
    level.recordPlay(fail(300));
    level.recordPlay(fail(300));
    level.recordPlay({ goal: false, partsOnBoard: 0, layout: [] });
    expect(level.visible()).toBe(false);
  });

  it('[AC-13] once revealed the markers stay for the visit, even after a win; leaving the level hides them again', () => {
    const level = createLevelMarkers({ band: 'advanced', alwaysShow: false });
    level.recordPlay(fail(300));
    level.recordPlay(fail(500));
    expect(level.visible()).toBe(true);
    level.recordPlay({ goal: true, partsOnBoard: 1, layout: [ramp(440, 440)] });
    expect(level.failed).toBe(0);
    expect(level.visible()).toBe(true);
    level.leaveLevel();
    expect(level.failed).toBe(0);
    expect(level.visible()).toBe(false);
  });

  it('[AC-13] early-band levels always show them; the parent switch shows them in either band from the first frame', () => {
    expect(createLevelMarkers({ band: 'early', alwaysShow: false }).visible()).toBe(true);
    for (const band of ['early', 'advanced'] as const) expect(createLevelMarkers({ band, alwaysShow: true }).visible(), band).toBe(true);
  });

  it('[AC-13] the switch can change between visits: a new controller reads the new value', () => {
    expect(createLevelMarkers({ band: 'advanced', alwaysShow: false }).visible()).toBe(false);
    expect(createLevelMarkers({ band: 'advanced', alwaysShow: true }).visible()).toBe(true);
  });
});
