/**
 * Build-time feature flags.
 *
 * TIME_ECONOMY_ENABLED: the earned-leisure-time economy (earning minutes from learning,
 * balances, timers, lockouts, and the parent time settings). It is paused. This is the
 * build-time master switch only: `isTimeEarningEnabled` (src/core/storage/schema.ts) ANDs it
 * with the stored parent setting `settings.timeEarning.enabled`, which defaults to false and
 * has no parent control today (the parent screen only copies the stored value). Setting this
 * to `true` therefore restores the parent time fields and every gate, but the child-facing
 * economy (accrual, chips, lockouts) stays off until that stored bit is true. To re-enable the
 * economy for real, flip this const AND add or restore a parent toggle for that setting
 * (or an explicit decision on its default). All economy code stays in place behind this flag.
 */
export const TIME_ECONOMY_ENABLED = false;

/** Runtime override (tests and the e2e-only URL hook). `null` means use the build const. */
let override: boolean | null = null;

export function timeEconomyEnabled(): boolean {
  return override ?? TIME_ECONOMY_ENABLED;
}

export function setTimeEconomyOverride(v: boolean | null): void {
  override = v;
}

/**
 * E2E-only (ignored unless `e2e=1` is present): `?e2e=1&timeEconomy=1` forces the economy on and
 * `?e2e=1&timeEconomy=0` forces it off, so the flag-off e2e stays meaningful if the build const is flipped to `true`.
 * Anything else is a no-op.
 */
export function applyE2eTimeEconomyOverride(search: string): void {
  const params = new URLSearchParams(search);
  if (params.get('e2e') !== '1') return;
  const v = params.get('timeEconomy');
  if (v === '1') setTimeEconomyOverride(true);
  else if (v === '0') setTimeEconomyOverride(false);
}
