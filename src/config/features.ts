/**
 * Build-time feature flags.
 *
 * TIME_ECONOMY_ENABLED: the earned-leisure-time economy (earning minutes from learning,
 * balances, timers, lockouts, and the parent time settings). It is paused: set this to
 * `true` to bring the whole economy back. All economy code stays in place behind this flag.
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
