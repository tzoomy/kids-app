// Shared VO registry and the promoted voice-chain player (design §9). Spec: docs/specs/workshop-engine.md (AC-07).
import { describe, expect, it } from 'vitest';
import { allAssetsManifest, type AssetManifest } from '../../src/games/mysteryEgg/assets';
import { gameSpeechRate } from '../../src/games/mysteryEgg/speech';
import { createVoiceChainPlayer } from '../../src/games/mysteryEgg/workshop/voice/voiceChain';
import {
  createVoRegistry,
  voKeys,
  voLine,
  VO_LINES,
  VO_REGISTRY,
  type VoLine,
  type VoRegistry,
} from '../../src/games/mysteryEgg/workshop/voice/voRegistry';
import { l20Def } from './fixtures/workshop-l20/l20';

async function microtasks(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

const line = (over: Partial<VoLine> & { key: string }): unknown => ({
  character: 'bip',
  role: 'hint',
  lang: 'he',
  slots: { he: { assetId: 'vo-he-robot-help-1' } },
  ...over,
});

/** A fixture registry of two clips under one key, for the swap test and the player tests. */
function fixtureRegistry(assetId: string): VoRegistry {
  return createVoRegistry([
    line({ key: 'a', slots: { he: { assetId } } }),
    line({ key: 'b', slots: { he: { assetId: 'vo-he-robot-help-2' } } }),
  ]);
}

/** A speak that records requests and settles each clip on demand. */
function manualSpeak() {
  const requested: Array<{ id: string; rate: number }> = [];
  const resolvers: Array<() => void> = [];
  const speak = (id: string, rate: number): Promise<boolean> => {
    requested.push({ id, rate });
    return new Promise<boolean>((resolve) => resolvers.push(() => resolve(true)));
  };
  return { requested, speak, endClip: (): void => resolvers.shift()?.() };
}

describe('[AC-07] VO registry', () => {
  it('[AC-07] every delivered slot of the shipped registry resolves to a vo manifest entry of the same lang', () => {
    const manifest = allAssetsManifest();
    let delivered = 0;
    for (const l of VO_LINES) {
      for (const [lang, slot] of Object.entries(l.slots)) {
        if (!slot || !('assetId' in slot)) continue;
        delivered++;
        const entry = manifest[slot.assetId];
        expect(entry, `${l.key}.${lang} -> ${slot.assetId}`).toBeDefined();
        expect(entry.kind).toBe('vo');
        expect(entry.lang).toBe(lang);
      }
      const own = l.slots[l.lang];
      expect(own && 'assetId' in own, `${l.key} delivers its own lang`).toBe(true);
    }
    expect(delivered).toBeGreaterThanOrEqual(VO_LINES.length);
    // The catalogue is the design's section 9.2 (no part-name lines: the copy is not approved yet).
    const keys = [...voKeys(VO_REGISTRY)].sort();
    expect(keys).toEqual(
      [
        'l1-goal', 'hint-goal', 'hint-glow-slot', 'hint-breathe', 'hint-look', 'hint-bip-helps', 'fail-almost',
        'l1-story', 'l1-request', 'l1-cat', 'l1-success',
        'l20-story', 'l20-goal', 'l20-one-bell', 'l20-bonjour', 'l20-success', 'egg-piece', 'dominoes-gap', 'scissors-which',
        // Pack L2-L4 (docs/specs/workshop-l2-l4.md)
        'l2-hint', 'l3-hint', 'l4-hint', 'l2-farine', 'l3-debout', 'l4-colis', 'win-bravo',
        // Workshop L14-L30 dedicated help rungs (French only for now)
        'l14-help', 'l14-help-2', 'l14-help-3', 'l15-help', 'l15-help-2', 'l15-help-3',
        'l16-help', 'l16-help-2', 'l16-help-3', 'l17-help', 'l17-help-2', 'l17-help-3',
        'l18-help', 'l18-help-2', 'l18-help-3', 'l19-help', 'l19-help-2', 'l19-help-3',
        'l20-help', 'l20-help-2', 'l20-help-3', 'l21-help', 'l21-help-2', 'l21-help-3',
        'l22-help', 'l22-help-2', 'l22-help-3', 'l23-help', 'l23-help-2', 'l23-help-3',
        'l24-help', 'l24-help-2', 'l24-help-3', 'l25-help', 'l25-help-2', 'l25-help-3',
        'l26-help', 'l26-help-2', 'l26-help-3', 'l27-help', 'l27-help-2', 'l27-help-3',
        'l28-help', 'l28-help-2', 'l28-help-3', 'l29-help', 'l29-help-2', 'l29-help-3',
        'l30-help', 'l30-help-2', 'l30-help-3',
        'rotate-handle-intro',
        // French-first help rungs (a tap on Bip: help[0], help[1], then the Hebrew ear line)
        'help-slot', 'l1-help', 'l2-help', 'l3-help', 'l3-help-2', 'l4-help', 'l4-help-2', 'l10-help',
      ].sort(),
    );
    expect(keys.some((k) => k.startsWith('part-'))).toBe(false);
  });

  it('[AC-07] the shipped registry maps every key to the expected manifest id', () => {
    const table: Record<string, Record<string, string>> = {
      'l1-goal': { he: 'vo-he-robot-help-1' },
      'hint-goal': { he: 'vo-he-robot-help-1' },
      'hint-glow-slot': { he: 'vo-he-robot-help-2' },
      'hint-breathe': { he: 'vo-he-robot-breathe' },
      'hint-look': { fr: 'vo-fr-robot-regarde' },
      'hint-bip-helps': { fr: 'vo-fr-robot-aide' },
      'fail-almost': { fr: 'vo-fr-presque' },
      'l1-story': { fr: 'vo-fr-story' },
      'l1-request': { fr: 'vo-fr-instruction' },
      'l1-cat': { fr: 'vo-fr-cat-croissants' },
      'l1-success': { fr: 'vo-fr-success' },
      'l20-story': { fr: 'vo-fr-ws-l20-story' },
      'l20-goal': { he: 'vo-he-ws-l20-goal' },
      'l20-one-bell': { fr: 'vo-fr-ws-l20-one-bell' },
      'l20-bonjour': { fr: 'vo-fr-ws-l20-bonjour' },
      'l20-success': { fr: 'vo-fr-ws-l20-success' },
      'egg-piece': { he: 'vo-he-ws-egg-piece' },
      'dominoes-gap': { he: 'vo-he-ws-dominoes-gap' },
      'scissors-which': { he: 'vo-he-ws-scissors-which' },
      'l2-hint': { he: 'vo-he-ws-l02-hint' },
      'l3-hint': { he: 'vo-he-ws-l03-hint' },
      'l4-hint': { he: 'vo-he-ws-l04-hint' },
      'l2-farine': { fr: 'vo-fr-ws-l02-farine' },
      'l3-debout': { fr: 'vo-fr-ws-l03-debout' },
      'l4-colis': { fr: 'vo-fr-ws-l04-colis' },
      'win-bravo': { fr: 'vo-fr-win-bravo' },
      'l14-help': { fr: 'vo-fr-ws-l14-hint' },
      'l14-help-2': { fr: 'vo-fr-ws-l14-hint2' },
      'l14-help-3': { fr: 'vo-fr-ws-l14-hint3' },
      'l15-help': { fr: 'vo-fr-ws-l15-hint' },
      'l15-help-2': { fr: 'vo-fr-ws-l15-hint2' },
      'l15-help-3': { fr: 'vo-fr-ws-l15-hint3' },
      'l16-help': { fr: 'vo-fr-ws-l16-hint' },
      'l16-help-2': { fr: 'vo-fr-ws-l16-hint2' },
      'l16-help-3': { fr: 'vo-fr-ws-l16-hint3' },
      'l17-help': { fr: 'vo-fr-ws-l17-hint' },
      'l17-help-2': { fr: 'vo-fr-ws-l17-hint2' },
      'l17-help-3': { fr: 'vo-fr-ws-l17-hint3' },
      'l18-help': { fr: 'vo-fr-ws-l18-hint' },
      'l18-help-2': { fr: 'vo-fr-ws-l18-hint2' },
      'l18-help-3': { fr: 'vo-fr-ws-l18-hint3' },
      'l19-help': { fr: 'vo-fr-ws-l19-hint' },
      'l19-help-2': { fr: 'vo-fr-ws-l19-hint2' },
      'l19-help-3': { fr: 'vo-fr-ws-l19-hint3' },
      'l20-help': { fr: 'vo-fr-ws-l20-hint' },
      'l20-help-2': { fr: 'vo-fr-ws-l20-hint2' },
      'l20-help-3': { fr: 'vo-fr-ws-l20-hint3' },
      'l21-help': { fr: 'vo-fr-ws-l21-hint' },
      'l21-help-2': { fr: 'vo-fr-ws-l21-hint2' },
      'l21-help-3': { fr: 'vo-fr-ws-l21-hint3' },
      'l22-help': { fr: 'vo-fr-ws-l22-hint' },
      'l22-help-2': { fr: 'vo-fr-ws-l22-hint2' },
      'l22-help-3': { fr: 'vo-fr-ws-l22-hint3' },
      'l23-help': { fr: 'vo-fr-ws-l23-hint' },
      'l23-help-2': { fr: 'vo-fr-ws-l23-hint2' },
      'l23-help-3': { fr: 'vo-fr-ws-l23-hint3' },
      'l24-help': { fr: 'vo-fr-ws-l24-hint' },
      'l24-help-2': { fr: 'vo-fr-ws-l24-hint2' },
      'l24-help-3': { fr: 'vo-fr-ws-l24-hint3' },
      'l25-help': { fr: 'vo-fr-ws-l25-hint' },
      'l25-help-2': { fr: 'vo-fr-ws-l25-hint2' },
      'l25-help-3': { fr: 'vo-fr-ws-l25-hint3' },
      'l26-help': { fr: 'vo-fr-ws-l26-hint' },
      'l26-help-2': { fr: 'vo-fr-ws-l26-hint2' },
      'l26-help-3': { fr: 'vo-fr-ws-l26-hint3' },
      'l27-help': { fr: 'vo-fr-ws-l27-hint' },
      'l27-help-2': { fr: 'vo-fr-ws-l27-hint2' },
      'l27-help-3': { fr: 'vo-fr-ws-l27-hint3' },
      'l28-help': { fr: 'vo-fr-ws-l28-hint' },
      'l28-help-2': { fr: 'vo-fr-ws-l28-hint2' },
      'l28-help-3': { fr: 'vo-fr-ws-l28-hint3' },
      'l29-help': { fr: 'vo-fr-ws-l29-hint' },
      'l29-help-2': { fr: 'vo-fr-ws-l29-hint2' },
      'l29-help-3': { fr: 'vo-fr-ws-l29-hint3' },
      'l30-help': { fr: 'vo-fr-ws-l30-hint' },
      'l30-help-2': { fr: 'vo-fr-ws-l30-hint2' },
      'l30-help-3': { fr: 'vo-fr-ws-l30-hint3' },
      'rotate-handle-intro': { fr: 'vo-fr-ws-rotate-handle' },
      'help-slot': { fr: 'vo-fr-robot-help-slot' },
      'l1-help': { fr: 'vo-fr-robot-help-goal' },
      'l2-help': { fr: 'vo-fr-ws-l02-hint' },
      'l3-help': { fr: 'vo-fr-ws-l03-hint' },
      'l3-help-2': { fr: 'vo-fr-ws-l03-hint2' },
      'l4-help': { fr: 'vo-fr-ws-l04-hint' },
      'l4-help-2': { fr: 'vo-fr-ws-l04-hint2' },
      'l10-help': { fr: 'vo-fr-ws-l10-hint' },
    };
    expect(VO_LINES.map((l) => l.key).sort()).toEqual(Object.keys(table).sort());
    for (const l of VO_LINES) {
      const delivered: Record<string, string> = {};
      for (const [lang, slot] of Object.entries(l.slots)) if (slot && 'assetId' in slot) delivered[lang] = slot.assetId;
      expect(delivered, l.key).toEqual(table[l.key]);
    }
  });

  it('[AC-07] every shipped line has an EN slot that is still requested', () => {
    for (const l of VO_LINES) expect(l.slots.en, l.key).toEqual({ status: 'requested' });
  });

  it('[AC-07] an en slot {status: requested} passes; an en slot naming a missing asset throws; so does a wrong-lang or non-vo asset', () => {
    expect(() => createVoRegistry([line({ key: 'x', slots: { he: { assetId: 'vo-he-robot-help-1' }, en: { status: 'requested' } } })])).not.toThrow();
    expect(() => createVoRegistry([line({ key: 'x', slots: { he: { assetId: 'vo-he-robot-help-1' }, en: { assetId: 'vo-en-missing' } } })])).toThrow(/vo-en-missing/);
    // vo-fr-presque exists but is French: not valid in the he slot.
    expect(() => createVoRegistry([line({ key: 'x', slots: { he: { assetId: 'vo-fr-presque' } } })])).toThrow();
    // A delivered en slot resolves against a manifest entry whose lang is en.
    const manifest: AssetManifest = {
      ...allAssetsManifest(),
      'vo-en-hello': { path: 'audio/mystery-egg/vo-en-hello.ogg', kind: 'vo', transcript: 'Hello', lang: 'en' },
    };
    expect(() => createVoRegistry([line({ key: 'x', slots: { he: { assetId: 'vo-he-robot-help-1' }, en: { assetId: 'vo-en-hello' } } })], manifest)).not.toThrow();
    // The line's own language must be delivered, and keys are unique.
    expect(() => createVoRegistry([line({ key: 'x', slots: { he: { status: 'requested' } } })])).toThrow();
    expect(() => createVoRegistry([line({ key: 'dup' }), line({ key: 'dup' })])).toThrow(/dup/);
    // A manifest entry that is not a vo line is rejected.
    expect(() => createVoRegistry([line({ key: 'x', slots: { he: { assetId: 'vo-he-ws-l20-goal' } } })], { ...allAssetsManifest(), 'vo-he-ws-l20-goal': { path: 'art/mystery-egg/x.webp', kind: 'webp', w: 1, h: 1 } })).toThrow(/vo/);
  });

  it('[AC-07] temp is optional: a moustache, bruno or grandpere line is accepted with or without it', () => {
    for (const character of ['moustache', 'bruno', 'grandpere'] as const) {
      expect(voLine.safeParse(line({ key: 'x', character })).success, `${character} without temp`).toBe(true);
      expect(voLine.safeParse(line({ key: 'x', character, temp: false })).success, `${character} temp false`).toBe(true);
      expect(voLine.safeParse(line({ key: 'x', character, temp: true })).success, `${character} with temp`).toBe(true);
    }
    expect(voLine.safeParse(line({ key: 'x', character: 'bip' })).success).toBe(true);
    // The shipped one-bell line is Monsieur Moustache's; its existing temp flag is allowed to stay.
    const oneBell = VO_LINES.find((l) => l.key === 'l20-one-bell');
    expect(oneBell?.character).toBe('moustache');
  });

  it('[AC-07] the L20 def\'s vo keys all exist in the shipped registry', () => {
    const known = voKeys(VO_REGISTRY);
    for (const key of [...l20Def.vo.intro, l20Def.vo.ear, ...l20Def.vo.win, ...Object.values(l20Def.vo.failByReason).flat()]) {
      expect(known.has(key), key).toBe(true);
    }
    // Failure lines are decided by the l20-fail-plan hook, not by the def.
    expect(l20Def.vo.failByReason).toEqual({});
  });
});

describe('[AC-07] voice-chain player', () => {
  it('[AC-07] swapping one slot assetId plays the other clip with no code change', async () => {
    for (const [assetId, expected] of [['vo-he-robot-help-1', 'vo-he-robot-help-1'], ['vo-he-robot-breathe', 'vo-he-robot-breathe']] as const) {
      const spoken: string[] = [];
      const player = createVoiceChainPlayer({ registry: fixtureRegistry(assetId), speak: async (id) => { spoken.push(id); }, stopAll: () => {}, rate: () => 1 });
      await player.play(['a', 'b']);
      expect(spoken).toEqual([expected, 'vo-he-robot-help-2']);
    }
  });

  it('[AC-07] play(l20-story, l20-goal) speaks the two clips in order at the speed rate (normal 1.2, slow 1.0)', async () => {
    for (const [speed, want] of [['normal', 1.2], ['slow', 1.0], ['fast', 1.2]] as const) {
      const m = manualSpeak();
      const player = createVoiceChainPlayer({ registry: VO_REGISTRY, speak: m.speak, stopAll: () => {}, rate: () => gameSpeechRate(speed) });
      const done = player.play(['l20-story', 'l20-goal']);
      await microtasks();
      expect(m.requested).toEqual([{ id: 'vo-fr-ws-l20-story', rate: want }]);
      m.endClip();
      await microtasks();
      expect(m.requested).toEqual([
        { id: 'vo-fr-ws-l20-story', rate: want },
        { id: 'vo-he-ws-l20-goal', rate: want },
      ]);
      m.endClip();
      await done;
    }
    expect(gameSpeechRate('normal')).toBe(1.2);
    expect(gameSpeechRate('slow')).toBe(1.0);
  });

  it('[AC-07] an unknown key throws before anything is spoken; a slot that is not delivered is skipped', async () => {
    const m = manualSpeak();
    const player = createVoiceChainPlayer({ registry: VO_REGISTRY, speak: m.speak, stopAll: () => {}, rate: () => 1 });
    await expect(player.play(['l20-story', 'no-such-line'])).rejects.toThrow(/no-such-line/);
    expect(m.requested).toEqual([]);
    const hollow: VoRegistry = {
      lines: new Map([
        ['gap', { key: 'gap', character: 'bip', role: 'hint', lang: 'he', slots: { he: { status: 'requested' } } }],
        ['ok', { key: 'ok', character: 'bip', role: 'hint', lang: 'he', slots: { he: { assetId: 'vo-he-robot-help-1' } } }],
      ]),
    };
    const spoken: string[] = [];
    const p2 = createVoiceChainPlayer({ registry: hollow, speak: async (id) => { spoken.push(id); }, stopAll: () => {}, rate: () => 1 });
    await p2.play(['gap', 'ok']);
    expect(spoken).toEqual(['vo-he-robot-help-1']);
  });

  it('[AC-07] onEar after the first clip ends requests only the ear line, calls stopAll, and stops the earlier chain', async () => {
    const m = manualSpeak();
    let stops = 0;
    const player = createVoiceChainPlayer({ registry: VO_REGISTRY, speak: m.speak, stopAll: () => { stops++; }, rate: () => 1.2 });
    const chain = player.play(['l20-story', 'l20-goal', 'l20-bonjour']);
    await microtasks();
    expect(m.requested.map((r) => r.id)).toEqual(['vo-fr-ws-l20-story']);
    // The ear button: bump + stopAll + the ear line; the old clip's promise then settles (the provider cut it).
    const ear = player.onEar('l20-goal');
    expect(stops).toBe(1);
    await microtasks();
    expect(m.requested.map((r) => r.id)).toEqual(['vo-fr-ws-l20-story', 'vo-he-ws-l20-goal']);
    m.endClip(); // the cut story clip settles: the stale chain must request nothing
    await microtasks();
    expect(m.requested.map((r) => r.id)).toEqual(['vo-fr-ws-l20-story', 'vo-he-ws-l20-goal']);
    await chain;
    m.endClip(); // the ear clip ends
    await ear;
    expect(m.requested.map((r) => r.id)).toEqual(['vo-fr-ws-l20-story', 'vo-he-ws-l20-goal']);
    expect(m.requested[1].rate).toBe(1.2);
  });

  it('[AC-07] cancel bumps the epoch and calls stopAll, so the chain requests nothing more', async () => {
    const m = manualSpeak();
    let stops = 0;
    const player = createVoiceChainPlayer({ registry: VO_REGISTRY, speak: m.speak, stopAll: () => { stops++; }, rate: () => 1.2 });
    const chain = player.play(['l20-story', 'l20-goal']);
    await microtasks();
    player.cancel();
    expect(stops).toBe(1);
    m.endClip();
    await chain;
    expect(m.requested.map((r) => r.id)).toEqual(['vo-fr-ws-l20-story']);
    // A fresh play after a cancel works.
    const again = player.play(['l20-goal']);
    await microtasks();
    expect(m.requested.map((r) => r.id)).toEqual(['vo-fr-ws-l20-story', 'vo-he-ws-l20-goal']);
    m.endClip();
    await again;
  });
});
