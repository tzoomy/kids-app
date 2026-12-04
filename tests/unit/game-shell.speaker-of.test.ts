// Who speaks a Workshop voice line (docs/specs/game-shell.md AC-31): the speaker the registry names for the line, with the few lines
// the registry marks as a guess resolved by what is on screen. Lines with no on-screen speaker resolve to a narrator / unknown.
import { describe, expect, it } from 'vitest';
import { speakerOfLine } from '../../src/games/mysteryEgg/workshop/voice/speakerOf';
import { VO_LINES } from '../../src/games/mysteryEgg/workshop/voice/voRegistry';

describe('speakerOfLine', () => {
  it('[AC-31] Bip speaks the Hebrew robot lines, the hints and the shared bravo', () => {
    for (const id of ['vo-he-robot-help-1', 'vo-he-robot-help-2', 'vo-he-robot-breathe', 'vo-fr-robot-regarde', 'vo-fr-robot-aide', 'vo-he-ws-l02-hint', 'vo-he-win-bravo', 'vo-he-ws-egg-piece', 'vo-he-ws-l05-hint']) {
      expect(speakerOfLine(id), id).toBe('bip');
    }
  });

  it('[AC-31] the sleepers speak their own reaction lines; the L1 cat speaks its cheer; the L20 greeting is everyone', () => {
    expect(speakerOfLine('vo-fr-ws-l02-farine')).toBe('moustache');
    expect(speakerOfLine('vo-fr-ws-l04-colis')).toBe('bruno');
    expect(speakerOfLine('vo-fr-ws-l20-one-bell')).toBe('moustache');
    expect(speakerOfLine('vo-fr-cat-croissants')).toBe('cat');
    expect(speakerOfLine('vo-fr-ws-l20-bonjour')).toBe('everyone');
  });

  it('[AC-31] story, request and success lines are the narrator; part names and slide lines have no on-screen speaker', () => {
    for (const id of ['vo-fr-story', 'vo-fr-instruction', 'vo-fr-success', 'vo-fr-presque', 'vo-fr-ws-l20-story']) expect(speakerOfLine(id), id).toBe('narrator');
    for (const id of ['vo-fr-part-plank', 'vo-en-part-ball', 'vo-shell-intro-1-hero', 'vo-shell-ws-2-robot', 'not-a-line']) expect(speakerOfLine(id), id).toBe('unknown');
  });

  it('[AC-31] every registered line resolves to a speaker (no registry line is left to the fallback by accident)', () => {
    for (const line of VO_LINES) {
      for (const slot of Object.values(line.slots)) {
        if (slot && 'assetId' in slot) expect(speakerOfLine(slot.assetId), slot.assetId).not.toBe('unknown');
      }
    }
  });
});
