// Who speaks a Workshop voice line, for the speaker animation (docs/specs/game-shell.md AC-31). Pure TS, no Phaser.
// The VO registry names the character of every keyed line; two lines it marks as a guess are fixed by what is on screen, and the ids the
// registry does not hold (part names, the French robot lines) are told apart by their id. A scene maps the result to a drawn character
// (or to nothing: a narrator and an unknown speaker play without animation).
import { VO_LINES } from './voRegistry';

export type Speaker = 'bip' | 'narrator' | 'moustache' | 'bruno' | 'plume' | 'coco' | 'pom' | 'pip' | 'grandpere' | 'capybara' | 'cat' | 'everyone' | 'unknown';

/** Lines whose registry character is a recorded guess ('narrator'), resolved by who is on screen. */
const OVERRIDES: Readonly<Record<string, Speaker>> = {
  // L1: the cheer of the waking cat (Monsieur Moustache's cat), not the story teller.
  'vo-fr-cat-croissants': 'cat',
  // L20: the win greeting is one layered chorus of every friend in the town.
  'vo-fr-ws-l20-bonjour': 'everyone',
};

const BY_ASSET = new Map<string, Speaker>();
for (const line of VO_LINES) {
  for (const slot of Object.values(line.slots)) if (slot && 'assetId' in slot) BY_ASSET.set(slot.assetId, line.character);
}

export function speakerOfLine(assetId: string): Speaker {
  const fixed = OVERRIDES[assetId];
  if (fixed) return fixed;
  const keyed = BY_ASSET.get(assetId);
  if (keyed) return keyed;
  // Not in the registry: the manifest's robot lines and every other Hebrew line (Bip's hints for the later levels) are Bip's. Part names
  // (`vo-<lang>-part-<kind>`) and the slides' voice-over (`vo-shell-*`, inside the story pictures) have no character on screen.
  if (/^vo-(he|fr|en)-robot-/.test(assetId)) return 'bip';
  if (/^vo-he-(?!part-)/.test(assetId)) return 'bip';
  return 'unknown';
}
