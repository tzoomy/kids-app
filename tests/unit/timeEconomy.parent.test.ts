// @vitest-environment jsdom
// Time-economy feature flag: the parent area hides the time economy while the flag is off.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/pwa', () => ({ applyPwaUpdate: vi.fn(), pwaNeedsRefresh: () => false }));
import { renderParentSettings, type ParentSettingsCallbacks } from '../../src/ui/parent';
import { defaultAppState, defaultProfileState, type AppState } from '../../src/core/storage/schema';
import { setTimeEconomyOverride } from '../../src/config/features';
import he from '../../src/content/i18n/he.json';

const t = he.parent;

function render(openProfileId?: string, storedBit = true): { root: HTMLElement; state: AppState; onSave: ReturnType<typeof vi.fn> } {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  const state = defaultAppState();
  state.settings.timeEarning = { enabled: storedBit };
  state.settings.learnMinutes = 7;
  state.settings.leisureMinutes = 9;
  state.settings.dailyEarnCapMinutes = 33;
  state.settings.idleSeconds = 21;
  for (const p of state.profiles) state.data[p.id] = { ...defaultProfileState('2026-12-01'), balanceSec: 300, stars: 4 };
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
  renderParentSettings(root, state, callbacks, openProfileId ? { openProfileId } : {});
  return { root, state, onSave };
}
const byId = (root: HTMLElement, id: string): HTMLElement | null => root.querySelector(`[data-testid="${id}"]`);

describe('parent area with the time economy paused (flag off)', () => {
  beforeEach(() => setTimeEconomyOverride(false));

  it('the main screen has no time number fields and no balance note, but keeps the workshop settings', () => {
    const { root } = render();
    expect(root.querySelectorAll('input[type=number]')).toHaveLength(0);
    for (const label of [t.learnMinutesLabel, t.leisureMinutesLabel, t.dailyCapLabel, t.idleSecondsLabel]) {
      expect(root.textContent).not.toContain(label);
    }
    expect(root.textContent).not.toContain(t.balance);
    expect(byId(root, 'parent-always-markers')).not.toBeNull();
    expect(byId(root, 'parent-snap-magnet')).not.toBeNull();
    expect(byId(root, 'parent-game-speed')).not.toBeNull();
    expect(byId(root, 'parent-build-info')).not.toBeNull();
    expect(byId(root, 'parent-save-btn')).not.toBeNull();
  });

  it('the profile page has no readout, no reset-balance and no +5, but keeps stars, edits and reset progress', () => {
    const { state } = render();
    const page = render(state.profiles[0].id).root;
    expect(page.textContent).not.toContain(t.participationTotal);
    expect(page.textContent).not.toContain(t.balance);
    expect(page.textContent).not.toContain(t.earnedToday);
    expect(byId(page, 'parent-profile-reset-balance')).toBeNull();
    expect(page.querySelector('[data-testid^="plus-five-"]')).toBeNull();
    expect(page.textContent).toContain('⭐');
    expect(byId(page, 'parent-profile-name')).not.toBeNull();
    expect(byId(page, 'parent-profile-reset-progress')).not.toBeNull();
  });

  it('no leftover time-economy text: the defaults note is hidden and the reset-progress hint does not mention a time balance', () => {
    const { root, state } = render();
    expect(root.textContent).not.toContain(t.placeholderNote);
    const page = render(state.profiles[0].id).root;
    expect(page.textContent).not.toContain('יתרת זמן');
    expect(page.textContent).toContain(t.resetProgressHintNoTime.replace('{name}', state.profiles[0].name));
  });

  it('saving keeps the stored time values and the parent\'s stored timeEarning choice', () => {
    const { root, onSave } = render();
    (byId(root, 'parent-save-btn') as HTMLButtonElement).click();
    const saved = onSave.mock.calls[0][0] as AppState['settings'];
    expect(saved.learnMinutes).toBe(7);
    expect(saved.leisureMinutes).toBe(9);
    expect(saved.dailyEarnCapMinutes).toBe(33);
    expect(saved.idleSeconds).toBe(21);
    expect(saved.timeEarning).toEqual({ enabled: true });
  });
});

describe('parent area with the time economy on (flag on)', () => {
  beforeEach(() => setTimeEconomyOverride(true));

  it('the main screen shows the four time fields and the balance note', () => {
    const { root } = render();
    expect(root.querySelectorAll('input[type=number]')).toHaveLength(4);
    expect(root.textContent).toContain(t.learnMinutesLabel);
    expect(root.textContent).toContain(t.balance);
    expect(byId(root, 'parent-always-markers')).not.toBeNull();
    expect(root.textContent).toContain(t.placeholderNote);
  });

  it('the profile page shows the readout, reset-balance and +5', () => {
    const { state } = render();
    const page = render(state.profiles[0].id).root;
    expect(page.textContent).toContain(t.participationTotal);
    expect(page.textContent).toContain(t.earnedToday);
    expect(byId(page, 'parent-profile-reset-balance')).not.toBeNull();
    expect(page.querySelector('[data-testid^="plus-five-"]')).not.toBeNull();
  });

  it('saving captures edited time values', () => {
    const { root, onSave } = render();
    const [learn] = Array.from(root.querySelectorAll<HTMLInputElement>('input[type=number]'));
    learn.value = '12';
    (byId(root, 'parent-save-btn') as HTMLButtonElement).click();
    expect(onSave.mock.calls[0][0].learnMinutes).toBe(12);
  });
});

describe('parent area with the flag on but the stored parent setting off (one predicate)', () => {
  beforeEach(() => setTimeEconomyOverride(true));

  it('the profile card and the profile page both hide the balance, readout, reset-balance and +5', () => {
    const { root, state } = render(undefined, false);
    expect(root.textContent).not.toContain(t.balance);
    const page = render(state.profiles[0].id, false).root;
    expect(page.textContent).not.toContain(t.participationTotal);
    expect(page.textContent).not.toContain(t.balance);
    expect(page.textContent).not.toContain(t.earnedToday);
    expect(byId(page, 'parent-profile-reset-balance')).toBeNull();
    expect(page.querySelector('[data-testid^="plus-five-"]')).toBeNull();
    expect(page.textContent).toContain('⭐');
  });

  it('the reset-progress hint follows the same predicate: no time-balance wording when the parent setting is off, the full hint when it is on', () => {
    const off = render(undefined, false).state;
    const offPage = render(off.profiles[0].id, false).root;
    expect(offPage.textContent).toContain(t.resetProgressHintNoTime.replace('{name}', off.profiles[0].name));
    expect(offPage.textContent).not.toContain(t.resetProgressHint.replace('{name}', off.profiles[0].name));

    const on = render(undefined, true).state;
    const onPage = render(on.profiles[0].id, true).root;
    expect(onPage.textContent).toContain(t.resetProgressHint.replace('{name}', on.profiles[0].name));
  });
});
