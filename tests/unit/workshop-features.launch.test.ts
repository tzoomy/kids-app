// Workshop features AC-16: a hash launch during the first boot's preload must end on the requested scene, not on the map
// (docs/specs/workshop-features.md). The pure parts: the scene list a launch stops and the preload gate.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LAUNCH_STOP_SCENES, launchPlan } from '../../src/game/launchScenes';
import { createPreloadGate } from '../../src/anim/preloadGate';

afterEach(() => vi.useRealTimers());

describe('the scenes a launch stops', () => {
  it('[AC-16] include the map, the wardrobe, the orchestra and the Workshop scenes, each once; PreloadScene is NOT stopped (cutting its art load short leaves most textures unloaded)', () => {
    for (const key of ['MapScene', 'WardrobeScene', 'OrchestraScene', 'MysteryEggScene', 'WorkshopL1Scene', 'WorkshopL4Scene', 'WorkshopFinishedScene', 'RestaurantScene']) {
      expect(LAUNCH_STOP_SCENES, key).toContain(key);
    }
    expect(LAUNCH_STOP_SCENES).not.toContain('PreloadScene');
    expect(new Set(LAUNCH_STOP_SCENES).size).toBe(LAUNCH_STOP_SCENES.length);
  });
});

describe('what a launch does about the first boot\'s preload', () => {
  it('[AC-16] while the preload has not finished (not yet booted, or loading) the launch is handed to it; once it finished (or there is none) the scene is started directly', () => {
    expect(launchPlan('idle')).toBe('redirect-preload');
    expect(launchPlan('armed')).toBe('redirect-preload');
    expect(launchPlan('started')).toBe('start-scene');
    expect(launchPlan('cancelled')).toBe('start-scene');
    expect(launchPlan(null)).toBe('start-scene');
  });
});

describe('the preload gate', () => {
  it('[AC-16] go runs once, however many times it is asked', () => {
    const go = vi.fn();
    const gate = createPreloadGate(go);
    gate.go();
    gate.go();
    expect(go).toHaveBeenCalledTimes(1);
  });

  it('[AC-16] the safety timer starts the next scene once when nothing else did', () => {
    vi.useFakeTimers();
    const go = vi.fn();
    const gate = createPreloadGate(go);
    gate.arm(12000);
    vi.advanceTimersByTime(11999);
    expect(go).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2);
    expect(go).toHaveBeenCalledTimes(1);
    gate.go();
    expect(go).toHaveBeenCalledTimes(1);
  });

  it('[AC-16] a cancelled gate (the scene was stopped by a launch) never starts anything: not by go(), not by the safety timer', () => {
    vi.useFakeTimers();
    const go = vi.fn();
    const gate = createPreloadGate(go);
    gate.arm(12000);
    gate.cancel();
    gate.go();
    vi.advanceTimersByTime(60000);
    expect(go).not.toHaveBeenCalled();
  });

  it('[AC-16] a finished go clears the safety timer (no second start later)', () => {
    vi.useFakeTimers();
    const go = vi.fn();
    const gate = createPreloadGate(go);
    gate.arm(12000);
    gate.go();
    vi.advanceTimersByTime(60000);
    expect(go).toHaveBeenCalledTimes(1);
  });
});

describe('the preload gate reports its state (read by the e2e hook)', () => {
  it('[AC-16] idle -> armed -> started, and cancelled wins for good', () => {
    vi.useFakeTimers();
    const a = createPreloadGate(() => undefined);
    expect(a.state).toBe('idle');
    a.arm(12000);
    expect(a.state).toBe('armed');
    a.go();
    expect(a.state).toBe('started');
    const b = createPreloadGate(() => undefined);
    b.arm(12000);
    b.cancel();
    expect(b.state).toBe('cancelled');
    b.go();
    expect(b.state).toBe('cancelled');
    const c = createPreloadGate(() => undefined);
    c.cancel();
    expect(c.state).toBe('cancelled');
    // The scene's own start() shuts it down right after the gate started the next scene: that cancel changes nothing.
    const d = createPreloadGate(() => undefined);
    d.go();
    d.cancel();
    expect(d.state).toBe('started');
  });
});
