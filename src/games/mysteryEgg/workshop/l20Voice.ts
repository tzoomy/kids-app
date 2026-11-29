// Workshop L20 voice chain. Pure TS, no Phaser, no timers. Spec: docs/specs/workshop-l20.md (AC-09).
// Each line is requested the moment the previous clip's promise settles (the voice provider settles on the clip's 'ended' event, or
// when a newer request / stopAll cuts it). There is no fixed gap between lines.

/**
 * Plays `ids` one after another through `speak`. `stillCurrent` is checked before every line (and so right after each clip settles):
 * once it is false (a new Play, the intro cut, leaving the scene) the chain stops and requests nothing more.
 */
export async function playChain(ids: readonly string[], speak: (id: string) => Promise<unknown>, stillCurrent: () => boolean): Promise<void> {
  for (const id of ids) {
    if (!stillCurrent()) return;
    await speak(id).catch(() => undefined);
  }
}
