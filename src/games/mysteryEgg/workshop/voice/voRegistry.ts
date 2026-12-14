// Shared Workshop VO registry (design §9.1-§9.2). A logical key maps to a manifest id per language, plus the character and role.
// The manifest stays the single source of each file (path, transcript, lang); the registry copies none of it. Pure TS, no Phaser.
// Spec: docs/specs/workshop-engine.md (AC-07). Voice swaps never touch code: re-record the same id, or point a slot at another id.
import { z } from 'zod';
import { allAssetsManifest, type AssetManifest } from '../../assets';

export const voLang = z.enum(['he', 'fr', 'en']);
export type VoLang = z.infer<typeof voLang>;

export const voSlot = z.union([
  z.object({ assetId: z.string().regex(/^vo-(he|fr|en)-[a-z0-9-]+$/) }), // delivered: must exist in the merged manifest
  z.object({ status: z.literal('requested') }), // EN placeholder until Gemini delivers
]);
export type VoSlot = z.infer<typeof voSlot>;

export const voLine = z
  .object({
    key: z.string().regex(/^[a-z0-9-]+$/), // 'l20-story', 'hint-breathe'
    character: z.enum(['bip', 'narrator', 'moustache', 'bruno', 'plume', 'coco', 'pom', 'pip', 'grandpere', 'capybara']),
    role: z.enum(['intro', 'hint', 'ear', 'fail', 'win', 'reaction', 'part-name']),
    lang: z.enum(['he', 'fr']), // the language this line plays in today (FR everywhere; HE only Bip's 3rd-tap help)
    slots: z.object({ he: voSlot.optional(), fr: voSlot.optional(), en: voSlot.optional() }),
    durationSec: z.number().positive().optional(), // optional: the provider already probes duration
    /** Optional marker for a line spoken by a placeholder voice; nothing requires it and engine code never branches on it. */
    temp: z.boolean().optional(),
  });
export type VoLine = z.infer<typeof voLine>;

export interface VoRegistry {
  readonly lines: ReadonlyMap<string, VoLine>;
}

/**
 * Validates the lines and indexes them by key. Throws on: a schema violation, a duplicate key, a line whose own-language slot is not
 * delivered, a delivered slot whose asset is missing from the manifest, is not `kind: 'vo'`, or has another lang than the slot's language.
 * An `en` slot may be `{ status: 'requested' }`; an `en` slot naming a missing asset fails like any other.
 */
export function createVoRegistry(lines: readonly unknown[], manifest: AssetManifest = allAssetsManifest()): VoRegistry {
  const out = new Map<string, VoLine>();
  for (const raw of lines) {
    const line = voLine.parse(raw);
    if (out.has(line.key)) throw new Error(`VoRegistry: duplicate key "${line.key}"`);
    const own = line.slots[line.lang];
    if (!own || !('assetId' in own)) throw new Error(`VoRegistry: "${line.key}" has no delivered ${line.lang} slot`);
    for (const lang of voLang.options) {
      const slot = line.slots[lang];
      if (!slot || !('assetId' in slot)) continue;
      const entry = manifest[slot.assetId];
      if (!entry) throw new Error(`VoRegistry: "${line.key}".${lang} names "${slot.assetId}", which is not in the manifest`);
      if (entry.kind !== 'vo') throw new Error(`VoRegistry: "${line.key}".${lang} names "${slot.assetId}", which is kind ${entry.kind}, not vo`);
      if (entry.lang !== lang) throw new Error(`VoRegistry: "${line.key}".${lang} names "${slot.assetId}", whose lang is ${String(entry.lang)}`);
    }
    out.set(line.key, line);
  }
  return { lines: out };
}

/** The logical keys of a registry: `parseLevelDef`'s `deps.voKeys`. */
export function voKeys(registry: VoRegistry): ReadonlySet<string> {
  return new Set(registry.lines.keys());
}

const requested = { status: 'requested' } as const;
const he = (assetId: string, en = requested): Pick<VoLine, 'slots'> => ({ slots: { he: { assetId }, en } });
const fr = (assetId: string, en = requested): Pick<VoLine, 'slots'> => ({ slots: { fr: { assetId }, en } });

/**
 * The shared catalogue (design §9.2). Ids and transcripts are the manifest's, unchanged. No part-name lines: the copy is not approved.
 * Characters: Bip is the robot (hints, ear, reactions); the narrator tells the story, the greeting and the success; the one-bell
 * grumble is Monsieur Moustache's. Character voices are final (Maor, 2026-12-01), so `temp` is optional and nothing requires it.
 */
export const VO_LINES: readonly VoLine[] = [
  { key: 'l1-goal', character: 'bip', role: 'ear', lang: 'he', ...he('vo-he-robot-help-1') },
  { key: 'hint-goal', character: 'bip', role: 'ear', lang: 'he', ...he('vo-he-robot-help-1') },
  { key: 'hint-glow-slot', character: 'bip', role: 'hint', lang: 'he', ...he('vo-he-robot-help-2') },
  { key: 'hint-breathe', character: 'bip', role: 'fail', lang: 'he', ...he('vo-he-robot-breathe') },
  { key: 'hint-look', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-robot-regarde') },
  { key: 'hint-bip-helps', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-robot-aide') },
  // The manifest names no speaker for 'Presque !'; the scene cues it at the bunny, so narrator (a guess).
  { key: 'fail-almost', character: 'narrator', role: 'fail', lang: 'fr', ...fr('vo-fr-presque') },
  // L1 (mission 1.1): the French story and request (IntroVoice), the cat's cheer and the success line. Narrator is a guess, as for 'fail-almost'.
  { key: 'l1-story', character: 'narrator', role: 'intro', lang: 'fr', ...fr('vo-fr-story') },
  { key: 'l1-request', character: 'narrator', role: 'intro', lang: 'fr', ...fr('vo-fr-instruction') },
  { key: 'l1-cat', character: 'narrator', role: 'win', lang: 'fr', ...fr('vo-fr-cat-croissants') },
  { key: 'l1-success', character: 'narrator', role: 'win', lang: 'fr', ...fr('vo-fr-success') },
  { key: 'l20-story', character: 'narrator', role: 'intro', lang: 'fr', ...fr('vo-fr-ws-l20-story') },
  { key: 'l20-goal', character: 'bip', role: 'ear', lang: 'he', ...he('vo-he-ws-l20-goal') },
  { key: 'l20-one-bell', character: 'moustache', role: 'fail', lang: 'fr', temp: true, ...fr('vo-fr-ws-l20-one-bell') },
  { key: 'l20-bonjour', character: 'narrator', role: 'win', lang: 'fr', ...fr('vo-fr-ws-l20-bonjour') },
  { key: 'l20-success', character: 'narrator', role: 'win', lang: 'fr', ...fr('vo-fr-ws-l20-success') },
  { key: 'egg-piece', character: 'bip', role: 'reaction', lang: 'he', ...he('vo-he-ws-egg-piece') },
  // Pack L2-L4 (docs/specs/workshop-l2-l4.md): Bip's level hints, the sleepers' reaction lines, the shared look / bravo lines (EN stays requested: never played today).
  { key: 'l2-hint', character: 'bip', role: 'ear', lang: 'he', ...he('vo-he-ws-l02-hint') },
  { key: 'l3-hint', character: 'bip', role: 'ear', lang: 'he', ...he('vo-he-ws-l03-hint') },
  { key: 'l4-hint', character: 'bip', role: 'ear', lang: 'he', ...he('vo-he-ws-l04-hint') },
  { key: 'l2-farine', character: 'moustache', role: 'win', lang: 'fr', ...fr('vo-fr-ws-l02-farine') },
  { key: 'l3-debout', character: 'moustache', role: 'win', lang: 'fr', ...fr('vo-fr-ws-l03-debout') },
  { key: 'l4-colis', character: 'bruno', role: 'win', lang: 'fr', ...fr('vo-fr-ws-l04-colis') },
  // French-first (Maor, 2026-12-05): the shared bravo and the level help rungs are French. A tap on Bip plays `help[0]`, `help[1]` (FR), then `ear` (the Hebrew line above).
  { key: 'win-bravo', character: 'bip', role: 'win', lang: 'fr', ...fr('vo-fr-win-bravo') },
  { key: 'l1-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-robot-help-goal') },
  { key: 'help-slot', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-robot-help-slot') },
  { key: 'l2-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l02-hint') },
  { key: 'l3-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l03-hint') },
  { key: 'l3-help-2', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l03-hint2') },
  { key: 'l4-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l04-hint') },
  { key: 'l10-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l10-hint') },
  { key: 'l4-help-2', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l04-hint2') },
  // Workshop L14-L30 dedicated help rungs (French only for now): help[0], help[1], help[2]. A later HE/EN voice adds a slot under the same key.
  { key: 'l14-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l14-hint') },
  { key: 'l14-help-2', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l14-hint2') },
  { key: 'l14-help-3', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l14-hint3') },
  { key: 'l15-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l15-hint') },
  { key: 'l15-help-2', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l15-hint2') },
  { key: 'l15-help-3', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l15-hint3') },
  { key: 'l16-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l16-hint') },
  { key: 'l16-help-2', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l16-hint2') },
  { key: 'l16-help-3', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l16-hint3') },
  { key: 'l17-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l17-hint') },
  { key: 'l17-help-2', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l17-hint2') },
  { key: 'l17-help-3', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l17-hint3') },
  { key: 'l18-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l18-hint') },
  { key: 'l18-help-2', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l18-hint2') },
  { key: 'l18-help-3', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l18-hint3') },
  { key: 'l19-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l19-hint') },
  { key: 'l19-help-2', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l19-hint2') },
  { key: 'l19-help-3', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l19-hint3') },
  { key: 'l20-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l20-hint') },
  { key: 'l20-help-2', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l20-hint2') },
  { key: 'l20-help-3', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l20-hint3') },
  { key: 'l21-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l21-hint') },
  { key: 'l21-help-2', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l21-hint2') },
  { key: 'l21-help-3', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l21-hint3') },
  { key: 'l22-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l22-hint') },
  { key: 'l22-help-2', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l22-hint2') },
  { key: 'l22-help-3', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l22-hint3') },
  { key: 'l23-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l23-hint') },
  { key: 'l23-help-2', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l23-hint2') },
  { key: 'l23-help-3', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l23-hint3') },
  { key: 'l24-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l24-hint') },
  { key: 'l24-help-2', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l24-hint2') },
  { key: 'l24-help-3', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l24-hint3') },
  { key: 'l25-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l25-hint') },
  { key: 'l25-help-2', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l25-hint2') },
  { key: 'l25-help-3', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l25-hint3') },
  { key: 'l26-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l26-hint') },
  { key: 'l26-help-2', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l26-hint2') },
  { key: 'l26-help-3', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l26-hint3') },
  { key: 'l27-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l27-hint') },
  { key: 'l27-help-2', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l27-hint2') },
  { key: 'l27-help-3', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l27-hint3') },
  { key: 'l28-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l28-hint') },
  { key: 'l28-help-2', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l28-hint2') },
  { key: 'l28-help-3', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l28-hint3') },
  { key: 'l29-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l29-hint') },
  { key: 'l29-help-2', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l29-hint2') },
  { key: 'l29-help-3', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l29-hint3') },
  { key: 'l30-help', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l30-hint') },
  { key: 'l30-help-2', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l30-hint2') },
  { key: 'l30-help-3', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-l30-hint3') },
  // Rotate handle first appears (L14): one French Bip line. Trigger is wired by the engine lane, not here.
  { key: 'rotate-handle-intro', character: 'bip', role: 'hint', lang: 'fr', ...fr('vo-fr-ws-rotate-handle') },
  { key: 'dominoes-gap', character: 'bip', role: 'hint', lang: 'he', ...he('vo-he-ws-dominoes-gap') },
  { key: 'scissors-which', character: 'bip', role: 'hint', lang: 'he', ...he('vo-he-ws-scissors-which') },
];

export const VO_REGISTRY: VoRegistry = createVoRegistry(VO_LINES);
