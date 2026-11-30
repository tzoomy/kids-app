// Workshop features AC-16: a hash launch during the first boot's preload must end on the requested scene, not on the map
// (docs/specs/workshop-features.md). The pure parts: the scene list a launch stops and the preload gate.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LAUNCH_STOP_SCENES } from '../../src/game/launchScenes';
import { createPreloadGate } from '../../src/anim/preloadGate';

afterEach(() => vi.useRealTimers());

describe('the scenes a launch stops', () => {
  it('[AC-16] include PreloadScene (its pending goNext must not start the map), the map, the wardrobe, the orchestra and the Workshop scenes, each once', () => {
    for (const key of ['PreloadScene', 'MapScene', 'WardrobeScene', 'OrchestraScene', 'MysteryEggScene', 'MysteryEggBuildScene', 'WorkshopL20Scene', 'RestaurantScene']) {
      expect(LAUNCH_STOP_SCENES, key).toContain(key);
    }
    expect(new Set(LAUNCH_STOP_SCENES).size).toBe(LAUNCH_STOP_SCENES.length);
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
