// Home H1 navigation (docs/specs/home-workshop.md): the workshop is home, the map is the games room.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GAMES_ROOM_SCENE, HOME_SCENE, bootScene, parentReturnScene } from '../../src/game/homeRoutes';
import { decidePwaUpdate, isSafeToApplyUpdate } from '../../src/pwa/updatePolicy';
import { bootTarget, parsePreviewRoute } from '../../src/game/previewRoute';
import { LEISURE_PENDING_RETURN, pendingReturnForLaunch, setPendingWorldReturn, takePendingWorldReturn } from '../../src/worlds/pendingWorldReturn';
import { BACK_POOL_SIZE, BACK_REFILL_EVENTS, BackSlots, ROOT_BACK, bindSceneBack, installBackNav } from '../../src/game/backNav';
import { launchNavigation, resolveLaunchUrl } from '../../src/game/previewRoute';
vi.mock('../../src/pwa', () => ({ applyPwaUpdate: vi.fn(), pwaNeedsRefresh: () => false, setAppScreen: vi.fn() }));
import { AppShell } from '../../src/ui/shell';
import type { AppState } from '../../src/core/storage/schema';

describe('home-workshop routes', () => {
  it('[AC-01] the home scene is the workshop hub and the games room is the map', () => {
    expect(HOME_SCENE).toBe('MysteryEggScene');
    expect(GAMES_ROOM_SCENE).toBe('MapScene');
  });

  it('[AC-01] a profile pick (no launch scene) boots into the workshop, a launch scene is kept', () => {
    expect(bootScene()).toBe('MysteryEggScene');
    expect(bootScene(null)).toBe('MysteryEggScene');
    expect(bootScene('')).toBe('MysteryEggScene');
    expect(bootScene('WorkshopL2Scene')).toBe('WorkshopL2Scene');
  });

  it('[AC-08] closing the parent area returns to the games room only when it was open, else to the workshop', () => {
    expect(parentReturnScene(['MapScene'])).toBe('MapScene');
    expect(parentReturnScene(['MysteryEggScene'])).toBe('MysteryEggScene');
    expect(parentReturnScene([])).toBe('MysteryEggScene');
  });

  it('[AC-10] a waiting update applies on the profile select, the games room and the workshop home; defers elsewhere', () => {
    for (const s of ['profile', 'map', 'mystery-egg'] as const) expect(isSafeToApplyUpdate(s), s).toBe(true);
    for (const s of ['mystery-egg-build', 'parent', 'loading', 'shadow', 'restaurant'] as const) expect(isSafeToApplyUpdate(s), s).toBe(false);
    expect(decidePwaUpdate({ updateAvailable: true, screen: 'mystery-egg', startupGuardActive: false, applyInFlight: false })).toBe('apply');
    expect(decidePwaUpdate({ updateAvailable: true, screen: 'mystery-egg-build', startupGuardActive: false, applyInFlight: false })).toBe('defer');
  });

  it('[AC-10] deep links still mean a Workshop level (a level past the last one boots normally); a plain start URL still boots the profile select', () => {
    expect(parsePreviewRoute('?level=2', '')?.scene).toBe('WorkshopL2Scene');
    expect(parsePreviewRoute('', '#/workshop/2')?.scene).toBe('WorkshopL2Scene');
    expect(parsePreviewRoute('?level=31', '')).toBeNull();
    expect(bootTarget('', '')).toBe('profile-select');
  });
});

// Back from a game returns to the games room; a game opened from a house trail or the leisure picker reopens that
// overlay there (one-shot). Direct worlds, the Wardrobe and the egg button leave the bare games room.
describe('home-workshop: back to the games room reopens the launching overlay', () => {
  afterEach(() => {
    takePendingWorldReturn();
  });

  it('[AC-07] a trail launch leaves its world pending, a leisure launch leaves "leisure"', () => {
    setPendingWorldReturn(pendingReturnForLaunch('trail', 'nature-lab'));
    expect(takePendingWorldReturn()).toBe('nature-lab');
    setPendingWorldReturn(pendingReturnForLaunch('leisure'));
    expect(takePendingWorldReturn()).toBe(LEISURE_PENDING_RETURN);
  });

  it('[AC-07] direct worlds, the Wardrobe and the egg button leave the bare games room', () => {
    for (const source of ['direct', 'wardrobe', 'egg'] as const) {
      setPendingWorldReturn(pendingReturnForLaunch(source, 'memory-world'));
      expect(takePendingWorldReturn(), source).toBeNull();
    }
  });

  it('[AC-07] the pending return is one-shot: a second games room visit shows the bare room', () => {
    setPendingWorldReturn(pendingReturnForLaunch('trail', 'nature-lab'));
    expect(takePendingWorldReturn()).toBe('nature-lab');
    expect(takePendingWorldReturn()).toBeNull();
  });
});

/** A fake `History` (same-document entries only) and `Window` whose listeners the test fires by hand. */
function fakeBrowser(initialState: unknown = null, active = true) {
  const entries: unknown[] = [initialState];
  let index = 0;
  const listeners = new Map<string, { fn: (e: never) => void; capture: boolean }[]>();
  const history = {
    get state() {
      return entries[index];
    },
    pushState: vi.fn((state: unknown, _title: string, url?: string) => {
      expect(url).toBeUndefined();
      entries.splice(index + 1);
      entries.push(state);
      index = entries.length - 1;
    }),
    replaceState: vi.fn((state: unknown, _title: string, url?: string) => {
      expect(url).toBeUndefined();
      entries[index] = state;
    }),
  };
  const win = {
    addEventListener: vi.fn((type: string, fn: (e: never) => void, opts?: { capture?: boolean }) => {
      const list = listeners.get(type) ?? [];
      list.push({ fn, capture: !!opts?.capture });
      listeners.set(type, list);
    }),
    removeEventListener: vi.fn((type: string, fn: (e: never) => void) => {
      listeners.set(type, (listeners.get(type) ?? []).filter((l) => l.fn !== fn));
    }),
  };
  const nav = { userActivation: { isActive: active } };
  const fire = (type: string, event: object): void => {
    for (const l of listeners.get(type) ?? []) l.fn(event as never);
  };
  return {
    history,
    win,
    nav,
    listeners,
    entries,
    /** A tap: a trusted activation-triggering event. */
    tap: (type = 'pointerup', isTrusted = true) => fire(type, { type, isTrusted }),
    /** The system Back: one entry down, then `popstate` with that entry's state. */
    back: () => {
      index -= 1;
      fire('popstate', { state: entries[index] });
    },
    forward: () => {
      index += 1;
      fire('popstate', { state: entries[index] });
    },
    popWith: (state: unknown) => fire('popstate', { state }),
    get index() {
      return index;
    },
  };
}

describe('system back pool', () => {
  it('[AC-17] boot stamps the base entry with replaceState and pushes nothing before a trusted activation', () => {
    const b = fakeBrowser();
    const nav = installBackNav({ win: b.win, history: b.history, nav: b.nav, slots: new BackSlots() });
    expect(b.history.replaceState).toHaveBeenCalledTimes(1);
    expect(b.history.state).toEqual({ kidsBack: 1, slot: 0 });
    expect(b.history.pushState).not.toHaveBeenCalled();
    b.tap('pointerup', false); // untrusted (synthetic) event
    expect(b.history.pushState).not.toHaveBeenCalled();
    expect(nav.info()).toEqual({ slot: 0, floor: 0, top: null });
  });

  it('[AC-17] a trusted pointerup, click or keydown refills to floor + K; the refill listener is on window capture', () => {
    expect(BACK_POOL_SIZE).toBe(12);
    for (const type of BACK_REFILL_EVENTS) {
      const b = fakeBrowser();
      installBackNav({ win: b.win, history: b.history, nav: b.nav, slots: new BackSlots() });
      expect(b.listeners.get(type)?.[0]?.capture, type).toBe(true);
      b.tap(type);
      expect(b.history.pushState, type).toHaveBeenCalledTimes(BACK_POOL_SIZE);
      expect(b.history.state).toEqual({ kidsBack: 1, slot: BACK_POOL_SIZE });
      b.tap(type); // already full: nothing more
      expect(b.history.pushState, type).toHaveBeenCalledTimes(BACK_POOL_SIZE);
    }
    expect(BACK_REFILL_EVENTS).not.toContain('pointerdown');
  });

  it('[AC-17] no push without an active user activation, and none from popstate, fullscreenchange or timers', () => {
    const b = fakeBrowser(null, false);
    installBackNav({ win: b.win, history: b.history, nav: b.nav, slots: new BackSlots() });
    b.tap('keydown'); // e.g. Escape: trusted, but not an activation
    expect(b.history.pushState).not.toHaveBeenCalled();
    b.nav.userActivation.isActive = true;
    b.tap();
    b.history.pushState.mockClear();
    b.back();
    b.popWith(null);
    expect(b.history.pushState).not.toHaveBeenCalled();
    const types = b.win.addEventListener.mock.calls.map((c) => c[0]);
    expect(types).not.toContain('fullscreenchange');
    expect(types).not.toContain('visibilitychange');
    expect(types).not.toContain('hashchange');
  });

  it('[AC-17] a boot with our state (a reload) sets floor = slot and refills above it', () => {
    const b = fakeBrowser({ kidsBack: 1, slot: 7 });
    const nav = installBackNav({ win: b.win, history: b.history, nav: b.nav, slots: new BackSlots() });
    expect(nav.info()).toMatchObject({ slot: 7, floor: 7 });
    b.tap();
    expect(b.history.pushState).toHaveBeenCalledTimes(BACK_POOL_SIZE);
    expect(b.history.state).toEqual({ kidsBack: 1, slot: 7 + BACK_POOL_SIZE });
  });

  it('[AC-18] a popstate to a lower slot runs exactly one action; forward and null / foreign states run none', () => {
    const b = fakeBrowser();
    const slots = new BackSlots();
    const run = vi.fn();
    slots.set('scene', { id: 'games-room', run });
    installBackNav({ win: b.win, history: b.history, nav: b.nav, slots });
    b.tap();
    b.back();
    expect(run).toHaveBeenCalledTimes(1);
    b.forward();
    expect(run).toHaveBeenCalledTimes(1);
    b.popWith(null);
    b.popWith({ other: 1 });
    expect(run).toHaveBeenCalledTimes(1);
    b.popWith({ kidsBack: 1, slot: 2 }); // a jump of several entries: still one action
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('[AC-18] resolution order is overlay > help > picker > scene; ROOT and an empty registry are no-ops', () => {
    const slots = new BackSlots();
    expect(slots.runTop()).toBeNull();
    const calls: string[] = [];
    slots.set('scene', { id: 'scene', run: () => calls.push('scene') });
    slots.set('picker', { id: 'picker', run: () => calls.push('picker') });
    slots.set('help', { id: 'help', run: () => calls.push('help') });
    slots.set('overlay', { id: 'overlay', run: () => calls.push('overlay') });
    for (const layer of ['overlay', 'help', 'picker', 'scene'] as const) {
      expect(slots.runTop()).toBe(layer);
      slots.clear(layer);
    }
    expect(calls).toEqual(['overlay', 'help', 'picker', 'scene']);
    slots.set('overlay', ROOT_BACK);
    expect(slots.runTop()).toBe('root');
  });

  it('[AC-18] bindSceneBack clears only its own entry on SHUTDOWN', () => {
    const slots = new BackSlots();
    const onShutdown: Array<() => void> = [];
    const sceneA = { events: { once: (event: string, fn: () => void) => { expect(event).toBe('shutdown'); onShutdown.push(fn); } } };
    bindSceneBack(sceneA, slots, 'workshop-home', vi.fn());
    expect(slots.top()?.id).toBe('workshop-home');
    onShutdown[0]!();
    expect(slots.top()).toBeNull();
    bindSceneBack(sceneA, slots, 'workshop-home', vi.fn());
    slots.set('scene', { id: 'games-room', run: vi.fn() }); // the next screen registered before the old scene shut down
    onShutdown[1]!();
    expect(slots.top()?.id).toBe('games-room');
  });
});

const SHELL_STATE = {
  version: 1,
  profiles: [{ id: 'a', name: 'A', avatar: 'bunny', ageTrack: 'age5' }],
  settings: { ratio: 1, dailyCapSec: 1800, idleSeconds: 30, timeEarningEnabled: false },
  data: {},
} as unknown as AppState;

describe('system back registrations in the shell', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  const mkShell = (): AppShell => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    return new AppShell(root);
  };

  it('[AC-18] profile select is the root, the gate cancels, credits go back; clearing the overlay clears its entry', () => {
    const shell = mkShell();
    shell.showProfileSelect([], vi.fn(), vi.fn());
    expect(shell.back.runTop()).toBe('root');
    const onCancel = vi.fn();
    shell.showParentGate(vi.fn(), onCancel);
    expect(shell.back.runTop()).toBe('parent-gate');
    expect(onCancel).toHaveBeenCalledTimes(1);
    const onBack = vi.fn();
    shell.showCredits([], onBack);
    expect(shell.back.runTop()).toBe('credits');
    expect(onBack).toHaveBeenCalledTimes(1);
    shell.clearOverlay();
    expect(shell.back.top()).toBeNull();
  });

  it('[AC-20] settings main page: Back saves the draft then closes (the save callback); a child page goes back to the main page', () => {
    const shell = mkShell();
    const onSave = vi.fn();
    const onExit = vi.fn();
    const onProfileChange = vi.fn();
    shell.showParentSettings(SHELL_STATE, {
      onSave,
      onExit,
      onProfileChange,
      onResetBalance: vi.fn(),
      onPlusFive: vi.fn(),
      onResetProgress: vi.fn(),
      onOpenCredits: vi.fn(),
    }, { openProfileId: 'a' });
    expect(document.querySelector('[data-testid="parent-profile-page-a"]')).not.toBeNull();
    expect(shell.back.runTop()).toBe('parent-profile');
    expect(onProfileChange).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-testid="parent-save-btn"]')).not.toBeNull();
    expect(shell.back.runTop()).toBe('parent-settings');
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]![1]).toEqual([expect.objectContaining({ id: 'a', name: 'A' })]);
    expect(onExit).not.toHaveBeenCalled();
  });

  it('[AC-18] help card > picker > games room; the help close and the picker hide clear their entries', () => {
    const shell = mkShell();
    const canvas = document.createElement('canvas');
    document.body.appendChild(canvas);
    const onEgg = vi.fn();
    shell.setMapChrome({ title: 'map', balanceSec: 0, onParent: vi.fn(), onMysteryEgg: onEgg, pins: [], canvas, gameWidth: 1280, gameHeight: 800 });
    const onClose = vi.fn(() => shell.hideGamePicker());
    shell.showGamePicker({ games: [], title: 't', onPick: vi.fn(), onClose });
    const onHelpClose = vi.fn();
    shell.showHelp('help', onHelpClose);
    expect(shell.back.runTop()).toBe('help-card');
    expect(onHelpClose).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-testid="help-card"]')).toBeNull();
    expect(shell.back.runTop()).toBe('game-picker');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(shell.back.runTop()).toBe('games-room');
    expect(onEgg).toHaveBeenCalledTimes(1);
    shell.clearChrome();
    expect(shell.back.top()).toBeNull();
  });

  it('[AC-18] a HUD with its back button registers it; a kit HUD (backButton: false) keeps the kit scene\'s entry and drops a stale one', () => {
    const shell = mkShell();
    const onBack = vi.fn();
    const hud = { starCount: 0, balanceSec: 0, earnedTodaySec: 0, dailyCapSec: 0, onBack, onHelp: vi.fn() };
    shell.setRestaurantChrome(hud);
    expect(shell.back.runTop()).toBe('hud-back');
    expect(onBack).toHaveBeenCalledTimes(1);
    shell.setRestaurantChrome({ ...hud, backButton: false }); // the previous screen's shell entry is stale here
    expect(shell.back.top()).toBeNull();
    shell.back.set('scene', { id: 'kit-back', run: vi.fn(), owner: {} });
    shell.setRestaurantChrome({ ...hud, backButton: false });
    expect(shell.back.top()?.id).toBe('kit-back');
  });
});

describe('launch paths add no history entry', () => {
  const HERE = 'https://example.test/kids-app/';

  it('[AC-22] a hash-only target is routed in place; another level URL replaces the page', () => {
    const hashUrl = resolveLaunchUrl('#/workshop/2', HERE);
    expect(hashUrl).toBe(`${HERE}#/workshop/2`);
    expect(launchNavigation(hashUrl!, HERE)).toEqual({ kind: 'hash' });
    expect(launchNavigation(`${HERE}#/workshop/3`, `${HERE}#/workshop/2`)).toEqual({ kind: 'hash' });
    const levelUrl = resolveLaunchUrl('?level=2', HERE);
    expect(launchNavigation(levelUrl!, HERE)).toEqual({ kind: 'load' });
    expect(launchNavigation(`${HERE}?level=3`, `${HERE}?level=2#/workshop/2`)).toEqual({ kind: 'load' });
  });

  it('[AC-22] same URL, another origin and garbage resolve to nothing (no navigation)', () => {
    expect(resolveLaunchUrl(HERE, HERE)).toBeNull();
    expect(resolveLaunchUrl('https://other.test/?level=2', HERE)).toBeNull();
    expect(resolveLaunchUrl('   ', HERE)).toBeNull();
    expect(resolveLaunchUrl(undefined, HERE)).toBeNull();
  });
});
