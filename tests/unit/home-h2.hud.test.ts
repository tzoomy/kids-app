// PR-H2 hud.ts wrapping (docs/specs/home-h2.md AC-06).
import { describe, expect, test } from 'vitest';
import { RestaurantHud } from '../../src/ui/hud';
import { kitHudOptions } from '../../src/ui/chromeKit';

const values = { starCount: 3, balanceSec: 120, earnedTodaySec: 60, dailyCapSec: 600 };
const ids = (root: HTMLElement): string[] => [...root.querySelectorAll<HTMLElement>('[data-testid]')].map((n) => n.dataset.testid!);

describe('[AC-06] kit HUD', () => {
  test('[AC-06] an unmigrated game HUD (default options) still has back, help, stars and the chip', () => {
    const root = document.createElement('div');
    new RestaurantHud(root, { ...values, showTime: true, onBack: () => {}, onHelp: () => {} });
    expect(ids(root)).toEqual(expect.arrayContaining(['hud-back', 'hud-help', 'star-count', 'leisure-balance']));
  });

  test('[AC-06] kit HUD: no back, no help, no parent pill; stars only while time earning is off', () => {
    const root = document.createElement('div');
    new RestaurantHud(root, kitHudOptions({ ...values, timeEarningEnabled: false }));
    const got = ids(root);
    expect(got).toContain('star-count');
    for (const gone of ['hud-back', 'hud-help', 'parent-gate-btn', 'leisure-balance']) expect(got).not.toContain(gone);
  });

  test('[AC-06] kit HUD shows the balance chip only when time earning is enabled', () => {
    const root = document.createElement('div');
    new RestaurantHud(root, kitHudOptions({ ...values, timeEarningEnabled: true }));
    expect(ids(root)).toContain('leisure-balance');
    expect(ids(root)).not.toContain('hud-help');
  });
});
