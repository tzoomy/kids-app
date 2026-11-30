// Free placement: where a part goes when its drop is rejected, decided at DROP time (the model state is committed synchronously;
// the shake and the slide that follow are cosmetic). Pure TS, no Phaser. Spec: docs/specs/workshop-free-placement.md (AC-15).

/** The legal spot a ramp was lifted from (art centre in board px); `slotId` is set when it sat in a slot. */
export interface RampOrigin {
  x: number;
  y: number;
  slotId: string | null;
}

/**
 * The ramp's last legal spot (a copy), or null for the tray: a ramp lifted from the tray, and the decoy parts (ball, bell), have
 * no board spot to go back to.
 */
export function restoreAfterRejection(kind: string, origin: RampOrigin | null): RampOrigin | null {
  return kind === 'ramp' && origin ? { ...origin } : null;
}
