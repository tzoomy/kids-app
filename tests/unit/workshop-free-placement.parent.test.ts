// @vitest-environment jsdom
// AC-09: the parent switch "always show markers" in the parent settings (docs/specs/workshop-free-placement.md).
import { describe, expect, it, vi } from 'vitest';

// parent.ts reads the PWA state; the virtual PWA module does not exist under vitest.
vi.mock('../../src/pwa', () => ({ applyPwaUpdate: vi.fn(), pwaNeedsRefresh: () => false }));
import { renderParentSettings, type ParentSettingsCallbacks } from '../../src/ui/parent';
import { defaultAppState } from '../../src/core/storage/schema';
import he from '../../src/content/i18n/he.json';

function render(alwaysShowMarkers?: boolean): { root: HTMLElement; onSave: ReturnType<typeof vi.fn> } {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  const state = defaultAppState();
  if (alwaysShowMarkers !== undefined) state.settings.alwaysShowMarkers = alwaysShowMarkers;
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
const toggle = (root: HTMLElement): HTMLInputElement => root.querySelector('[data-testid="parent-always-markers"]') as HTMLInputElement;
const saveBtn = (root: HTMLElement): HTMLButtonElement => root.querySelector('[data-testid="parent-save-btn"]') as HTMLButtonElement;

describe('parent switch: always show markers', () => {
  it('[AC-09] the parent settings have a checkbox with the neutral Hebrew label, off by default', () => {
    const { root } = render();
    expect(toggle(root)).not.toBeNull();
    expect(toggle(root).type).toBe('checkbox');
    expect(toggle(root).checked).toBe(false);
    expect(he.parent.alwaysShowMarkersLabel).toBe('תמיד להציג סימונים לחלקים');
    expect(root.textContent).toContain(he.parent.alwaysShowMarkersLabel);
  });

  it('[AC-09] it shows the stored value, and Save hands the new value to the settings callback', () => {
    expect(toggle(render(true).root).checked).toBe(true);
    const { root, onSave } = render(false);
    toggle(root).checked = true;
    toggle(root).dispatchEvent(new Event('change'));
    saveBtn(root).click();
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].alwaysShowMarkers).toBe(true);
    const off = render(true);
    toggle(off.root).checked = false;
    saveBtn(off.root).click();
    expect(off.onSave.mock.calls[0][0].alwaysShowMarkers).toBe(false);
  });

  it('[AC-09] saving without touching it keeps the stored value, and the other settings are unchanged', () => {
    const { root, onSave } = render(true);
    saveBtn(root).click();
    const saved = onSave.mock.calls[0][0];
    expect(saved.alwaysShowMarkers).toBe(true);
    expect(saved.learnMinutes).toBe(defaultAppState().settings.learnMinutes);
    expect(saved.timeEarning).toEqual({ enabled: false });
  });
});
