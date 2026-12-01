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

/** E2E-only: `?e2e=1&timeEconomy=1` turns the economy on for a test run; anything else is a no-op. */
export function applyE2eTimeEconomyOverride(search: string): void {
  const params = new URLSearchParams(search);
  if (params.get('e2e') === '1' && params.get('timeEconomy') === '1') setTimeEconomyOverride(true);
}
