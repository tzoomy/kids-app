// Home H1 navigation (docs/specs/home-workshop.md): the workshop is home, the map is the games room.
import { afterEach, describe, expect, it } from 'vitest';
import { GAMES_ROOM_SCENE, HOME_SCENE, bootScene, parentReturnScene } from '../../src/game/homeRoutes';
import { decidePwaUpdate, isSafeToApplyUpdate } from '../../src/pwa/updatePolicy';
import { bootTarget, parsePreviewRoute } from '../../src/game/previewRoute';
import { LEISURE_PENDING_RETURN, pendingReturnForLaunch, setPendingWorldReturn, takePendingWorldReturn } from '../../src/worlds/pendingWorldReturn';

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

  it('[AC-10] deep links still mean a Workshop level (L20 is gone: it boots normally); a plain start URL still boots the profile select', () => {
    expect(parsePreviewRoute('?level=2', '')?.scene).toBe('WorkshopL2Scene');
    expect(parsePreviewRoute('', '#/workshop/2')?.scene).toBe('WorkshopL2Scene');
    expect(parsePreviewRoute('?level=20', '')).toBeNull();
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
