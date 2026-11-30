// @vitest-environment jsdom
// Workshop features AC-02 / AC-05: the parent switches `snapMagnet` and `gameSpeed` (docs/specs/workshop-features.md).
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/pwa', () => ({ applyPwaUpdate: vi.fn(), pwaNeedsRefresh: () => false }));
import { renderParentSettings, type ParentSettingsCallbacks } from '../../src/ui/parent';
import { DEFAULT_SETTINGS, STORAGE_KEY, defaultAppState, isSnapMagnet, normalizeSettings, type LeisureSettings } from '../../src/core/storage/schema';
import { loadAppState, type StorageDriver } from '../../src/core/storage/store';
import { migrateLegacyState } from '../../src/core/storage/legacyMigration';
import { DEFAULT_GAME_SPEED, GAME_SPEEDS, gameSpeedOf, isGameSpeed } from '../../src/core/storage/schema';
import he from '../../src/content/i18n/he.json';

function render(patch: Partial<LeisureSettings> = {}): { root: HTMLElement; onSave: ReturnType<typeof vi.fn> } {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  const state = defaultAppState();
  Object.assign(state.settings, patch);
  const onSave = vi.fn();
  const callbacks: ParentSettingsCallbacks = {
    onSave,
    onProfileChange: () => {},
    onExit: () => {},
    onResetBalance: () => {},
    onPlusFive: () => {},
    onResetProgress: () => {},
    onOpenCredits: () => {},
  };
  renderParentSettings(root, state, callbacks);
  return { root, onSave };
}
const q = <T extends HTMLElement>(root: HTMLElement, id: string): T => root.querySelector(`[data-testid="${id}"]`) as T;
const memory = (initial: Record<string, string> = {}): StorageDriver => {
  const m = new Map(Object.entries(initial));
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
};
const blob = (settings: Record<string, unknown>): string =>
  JSON.stringify({
    schemaVersion: 2,
    settings: { learnMinutes: 10, leisureMinutes: 5, dailyEarnCapMinutes: 30, idleSeconds: 20, languages: 'both', ...settings },
    profiles: [{ id: 'a', name: 'x', avatar: 'bunny', ageTrack: 'age2' }],
    data: {},
  });
const now = new Date('2026-11-30T10:00:00');

describe('settings.snapMagnet (default ON)', () => {
  it('[AC-02] defaults to true; only an explicit false turns it off; malformed values read as on', () => {
    expect(DEFAULT_SETTINGS.snapMagnet).toBe(true);
    expect(defaultAppState().settings.snapMagnet).toBe(true);
    expect(isSnapMagnet(undefined)).toBe(true);
    expect(isSnapMagnet({ snapMagnet: undefined })).toBe(true);
    expect(isSnapMagnet({ snapMagnet: false })).toBe(false);
    for (const bad of ['false', 0, null, 'x', {}, []]) expect(isSnapMagnet({ snapMagnet: bad as unknown as boolean }), JSON.stringify(bad)).toBe(true);
    expect(normalizeSettings({ ...DEFAULT_SETTINGS, snapMagnet: 'x' as unknown as boolean }).snapMagnet).toBe(true);
    expect(normalizeSettings({ ...DEFAULT_SETTINGS, snapMagnet: false }).snapMagnet).toBe(false);
  });

  it('[AC-02] persists through load: false stays false, a missing or bad value loads as true', () => {
    expect(loadAppState(now, memory({ [STORAGE_KEY]: blob({ snapMagnet: false }) })).settings.snapMagnet).toBe(false);
    expect(loadAppState(now, memory({ [STORAGE_KEY]: blob({ snapMagnet: true }) })).settings.snapMagnet).toBe(true);
    const old = JSON.parse(blob({})) as { settings: Record<string, unknown> };
    delete old.settings.snapMagnet;
    expect(loadAppState(now, memory({ [STORAGE_KEY]: JSON.stringify(old) })).settings.snapMagnet).toBe(true);
    expect(loadAppState(now, memory({ [STORAGE_KEY]: blob({ snapMagnet: 'nope' }) })).settings.snapMagnet).toBe(true);
  });

  it('[AC-02] legacy migration starts with the magnet on', () => {
    const legacy = JSON.stringify({ profiles: [{ id: 'a', name: 'x', avatar: 'bunny', mode: 'little' }], data: {}, settings: {} });
    const state = migrateLegacyState(legacy, now);
    expect(state?.settings.snapMagnet).toBe(true);
    expect(state?.settings.gameSpeed).toBe('normal');
  });

  it('[AC-02] the parent area has the toggle (checked by default, parent-addressed Hebrew label) and save carries the choice', () => {
    const { root, onSave } = render();
    const box = q<HTMLInputElement>(root, 'parent-snap-magnet');
    expect(box).not.toBeNull();
    expect(box.type).toBe('checkbox');
    expect(box.checked).toBe(true);
    expect(he.parent.snapMagnetLabel.length).toBeGreaterThan(5);
    expect(root.textContent).toContain(he.parent.snapMagnetLabel);
    box.checked = false;
    q<HTMLButtonElement>(root, 'parent-save-btn').click();
    expect(onSave.mock.calls[0][0].snapMagnet).toBe(false);
    const again = render({ snapMagnet: false });
    expect(q<HTMLInputElement>(again.root, 'parent-snap-magnet').checked).toBe(false);
  });
});

describe('settings.gameSpeed (default normal)', () => {
  it('[AC-05] three choices, default normal, a malformed value reads as normal', () => {
    expect([...GAME_SPEEDS]).toEqual(['slow', 'normal', 'fast']);
    expect(DEFAULT_GAME_SPEED).toBe('normal');
    expect(DEFAULT_SETTINGS.gameSpeed).toBe('normal');
    expect(isGameSpeed('fast')).toBe(true);
    for (const bad of ['Fast', 1.5, null, undefined, {}, 'turbo']) expect(isGameSpeed(bad), JSON.stringify(bad)).toBe(false);
    expect(gameSpeedOf(undefined)).toBe('normal');
    expect(gameSpeedOf({ gameSpeed: 'turbo' })).toBe('normal');
    expect(gameSpeedOf({ gameSpeed: 'slow' })).toBe('slow');
    expect(normalizeSettings({ ...DEFAULT_SETTINGS, gameSpeed: 'x' as never }).gameSpeed).toBe('normal');
  });

  it('[AC-05] persists through load, and a missing value loads as normal', () => {
    expect(loadAppState(now, memory({ [STORAGE_KEY]: blob({ gameSpeed: 'fast' }) })).settings.gameSpeed).toBe('fast');
    expect(loadAppState(now, memory({ [STORAGE_KEY]: blob({ gameSpeed: 'bad' }) })).settings.gameSpeed).toBe('normal');
    const old = JSON.parse(blob({})) as { settings: Record<string, unknown> };
    delete old.settings.gameSpeed;
    expect(loadAppState(now, memory({ [STORAGE_KEY]: JSON.stringify(old) })).settings.gameSpeed).toBe('normal');
  });

  it('[AC-05] the parent area has a labelled three-way choice with one checked option, and save carries it', () => {
    const { root, onSave } = render();
    const group = q<HTMLElement>(root, 'parent-game-speed');
    expect(group).not.toBeNull();
    expect(group.getAttribute('role')).toBe('radiogroup');
    expect(he.parent.gameSpeedLabel.length).toBeGreaterThan(3);
    expect(group.textContent).toContain(he.parent.gameSpeedLabel);
    const radios = GAME_SPEEDS.map((s) => q<HTMLInputElement>(root, `parent-game-speed-${s}`));
    expect(radios.every((r) => r && r.type === 'radio')).toBe(true);
    expect(radios.filter((r) => r.checked).map((r) => r.value)).toEqual(['normal']);
    expect(new Set(radios.map((r) => r.name)).size).toBe(1);
    for (const s of GAME_SPEEDS) expect(group.textContent).toContain(he.parent[`gameSpeed_${s}` as 'gameSpeed_slow']);
    radios[2].checked = true;
    radios[2].dispatchEvent(new Event('change'));
    q<HTMLButtonElement>(root, 'parent-save-btn').click();
    expect(onSave.mock.calls[0][0].gameSpeed).toBe('fast');
    const again = render({ gameSpeed: 'slow' });
    expect(q<HTMLInputElement>(again.root, 'parent-game-speed-slow').checked).toBe(true);
  });
});

describe('the parent-area icons (Gemini art by path, emoji fallback)', () => {
  const ICONS: Array<[string, string, string, number]> = [
    ['parent-speed-icon-slow', 'art/ui/speed-slow.webp', '🐢', 96],
    ['parent-speed-icon-normal', 'art/ui/speed-normal.webp', '🚶', 96],
    ['parent-speed-icon-fast', 'art/ui/speed-fast.webp', '🐇', 96],
    ['parent-snap-magnet-icon', 'art/ui/magnet.webp', '🧲', 64],
  ];

  it('[AC-05] each icon is an <img> of the delivered file at its CSS display size (the 192 px files shown at half size stay crisp)', () => {
    const { root } = render();
    for (const [id, path, , size] of ICONS) {
      const img = q<HTMLImageElement>(root, id);
      expect(img, id).not.toBeNull();
      expect(img.tagName).toBe('IMG');
      expect(img.getAttribute('src'), id).toMatch(new RegExp(`${path.replace('.', '\\.')}$`));
      expect(img.getAttribute('width'), id).toBe(String(size));
      expect(img.getAttribute('height'), id).toBe(String(size));
      expect(img.getAttribute('alt'), 'decorative: the option text names it').toBe('');
    }
  });

  it('[AC-05] an icon that fails to load is replaced by its emoji placeholder, in place, and the option stays usable', () => {
    const { root } = render();
    for (const [id, , emoji] of ICONS) {
      const img = q<HTMLImageElement>(root, id);
      const parent = img.parentElement!;
      img.dispatchEvent(new Event('error'));
      expect(root.querySelector(`img[data-testid="${id}"]`), id).toBeNull();
      const fallback = q<HTMLElement>(root, id);
      expect(fallback.textContent, id).toBe(emoji);
      expect(fallback.parentElement).toBe(parent);
    }
    // the radios still work after the fallback
    const fast = q<HTMLInputElement>(root, 'parent-game-speed-fast');
    fast.checked = true;
    q<HTMLButtonElement>(root, 'parent-save-btn').click();
  });
});
