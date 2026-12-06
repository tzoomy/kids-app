import { describe, expect, it } from 'vitest';
import { gameVoiceCatalog } from '../../src/content/voiceCatalog';

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

const byId = new Map(gameVoiceCatalog().map((l) => [l.id, l]));
import { loadTravelSuitcase } from '../../src/content/loadContent';
import { PICNIC_LINE_TEXT } from '../../src/games/picnic/picnicVoice';
import { createCase, pick, remainingTargets } from '../../src/games/travelSuitcase/suitcaseMachine';
import {
  buildCase,
  closedLine,
  enoughLine,
  introLine as suitcaseIntro,
  nameLine,
  otherLine,
  packedLines,
  planForLevel as suitcasePlan,
  requestLine,
} from '../../src/games/travelSuitcase/suitcaseRound';

describe('travel-suitcase voice catalogue', () => {
  it('[AC-19] [AC-22] every line Travel Suitcase can emit is catalogued (all levels, both languages, quantity lines, many seeded cases)', () => {
    const content = loadTravelSuitcase();
    const emitted = new Set<string>();
    const numbers = new Map<string, string>();
    emitted.add(enoughLine(content).lineId);
    emitted.add(suitcaseIntro(content).lineId);
    emitted.add(closedLine(content).lineId);
    for (const level of content.adaptive.levels) {
      const plan = suitcasePlan(level);
      for (const lang of ['en', 'fr'] as const) {
        for (let seed = 1; seed <= 40; seed++) {
          const built = buildCase(content, plan, null, lcg(seed * 7919), lang);
          for (const req of built.requests) {
            emitted.add(requestLine(content, req.request, lang).lineId);
            for (const c of req.choices) {
              emitted.add(nameLine(content, c.id, lang).lineId);
              emitted.add(otherLine(content, c.id, lang).lineId);
            }
            // Quantity requests: every line said while packing (numbers per copy, done lines).
            if (req.request.counts) {
              let state = createCase({ choices: req.choices, request: req.request, requestsPerCase: 1 });
              while (state.phase === 'asking') {
                const res = pick(state, remainingTargets(state)[0]);
                state = res.state;
                if (res.event.kind === 'packed') {
                  for (const l of packedLines(content, req.request, res.event, lang)) {
                    if (l.lineId.startsWith('picnic.number.')) numbers.set(l.lineId, l.text);
                    else emitted.add(l.lineId);
                  }
                }
              }
            }
          }
        }
      }
    }
    expect(emitted.size).toBeGreaterThan(100);
    for (const id of emitted) expect(byId.has(id), id).toBe(true);
    for (const prefix of ['suitcase.req.count.', 'suitcase.req.list.', 'suitcase.count.']) {
      expect([...emitted].some((id) => id.startsWith(prefix)), prefix).toBe(true);
    }
    expect(emitted.has('suitcase.num.une.fr')).toBe(true);
    // Numbers reuse the shared Picnic Train lines (recorded clips), with the same text.
    expect(numbers.size).toBeGreaterThanOrEqual(4);
    for (const [id, text] of numbers) expect(PICNIC_LINE_TEXT[id], id).toBe(text);
  });
});
