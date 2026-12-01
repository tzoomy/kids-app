// Home H1 navigation (docs/specs/home-workshop.md): the workshop is home, the map is the games room.
import { describe, expect, it } from 'vitest';
import { GAMES_ROOM_SCENE, HOME_SCENE, bootScene, parentReturnScene } from '../../src/game/homeRoutes';
import { decidePwaUpdate, isSafeToApplyUpdate } from '../../src/pwa/updatePolicy';
import { bootTarget, parsePreviewRoute } from '../../src/game/previewRoute';

describe('home-workshop routes', () => {
  it('[AC-01] the home scene is the workshop hub and the games room is the map', () => {
    expect(HOME_SCENE).toBe('MysteryEggScene');
    expect(GAMES_ROOM_SCENE).toBe('MapScene');
  });

  it('[AC-01] a profile pick (no launch scene) boots into the workshop, a launch scene is kept', () => {
    expect(bootScene()).toBe('MysteryEggScene');
    expect(bootScene(null)).toBe('MysteryEggScene');
    expect(bootScene('')).toBe('MysteryEggScene');
    expect(bootScene('WorkshopL20Scene')).toBe('WorkshopL20Scene');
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

  it('[AC-10] deep links still mean Workshop L20; a plain start URL still boots the profile select', () => {
    expect(parsePreviewRoute('?level=20', '')?.scene).toBe('WorkshopL20Scene');
    expect(parsePreviewRoute('', '#/workshop/20')?.scene).toBe('WorkshopL20Scene');
    expect(bootTarget('', '')).toBe('profile-select');
  });
});
