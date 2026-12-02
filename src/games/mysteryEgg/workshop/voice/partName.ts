// Workshop part names on pickup (docs/specs/workshop-features.md AC-21). Pure TS, no Phaser. When the child picks a part up, its name
// plays from the manifest's existing `vo-<lang>-part-<kind>` clips (no new lines): in the profile's language setting, through the
// scene's queued speaker (the single AudioManager queue: it never cuts or overlaps a line), with a debounce on repeated pickups.
import type { LanguageSetting } from '../../../../core/storage/schema';
import { allAssetsManifest, type AssetManifest } from '../../assets';

export type PartNameLang = 'he' | 'fr' | 'en';

/** A repeated pickup of the same part within this window says nothing (a child often lifts the same part several times). */
export const PART_NAME_DEBOUNCE_MS = 2500;

/**
 * The languages to try, in order, for the `nth` spoken name (0-based): the setting's language first (`both` alternates en / fr), the
 * other learning language next, Hebrew (the app's home language) last. The setting has no Hebrew value, so Hebrew is only a fallback.
 */
export function partNameLangs(setting: LanguageSetting, nth: number): PartNameLang[] {
  const first: PartNameLang = setting === 'en' ? 'en' : setting === 'fr' ? 'fr' : nth % 2 === 0 ? 'en' : 'fr';
  return [first, first === 'en' ? 'fr' : 'en', 'he'];
}

/** The first `vo-<lang>-part-<kind>` voice clip the manifest has, in `langs` order; null when the part has no recorded name. */
export function partNameClip(kind: string, langs: readonly PartNameLang[], manifest: AssetManifest = allAssetsManifest()): string | null {
  for (const lang of langs) {
    const id = `vo-${lang}-part-${kind}`;
    const entry = manifest[id];
    if (entry && entry.kind === 'vo' && entry.lang === lang) return id;
  }
  return null;
}

export interface PartNameVoiceDeps {
  /** The profile's language setting, read at each pickup (a parent change applies at the next one). */
  setting: () => LanguageSetting;
  now: () => number;
  /**
   * Plays a manifest voice id after the current clip (AudioManager.playQueued); settles when it ended or was dropped.
   * `shouldStart` is checked at the moment the clip would start: return false to drop it without playing (Play, win, shutdown).
   */
  speakQueued: (assetId: string, shouldStart?: () => boolean) => Promise<unknown>;
  manifest?: AssetManifest;
}

export interface PartNameVoice {
  /** A child picked `partId` (of `kind`) up: requests its name and returns the id, or null when nothing is said. */
  onPickup(partId: string, kind: string): string | null;
  /**
   * Drops a queued name so it will not start (Play, a win, or leaving the scene). A name that already started is left to the
   * caller's `stopAll` / `voice.cancel()`. The next pickup can speak again.
   */
  drop(): void;
}

export function createPartNameVoice(deps: PartNameVoiceDeps): PartNameVoice {
  const lastSaid = new Map<string, number>();
  let spoken = 0;
  let pending = false;
  let generation = 0;
  return {
    onPickup(partId, kind) {
      // One name at a time: names never pile up in the queue behind a long line.
      if (pending) return null;
      const now = deps.now();
      const last = lastSaid.get(partId);
      if (last !== undefined && now - last < PART_NAME_DEBOUNCE_MS) return null;
      const id = partNameClip(kind, partNameLangs(deps.setting(), spoken), deps.manifest);
      if (!id) return null;
      spoken++;
      lastSaid.set(partId, now);
      pending = true;
      const token = generation;
      void deps
        .speakQueued(id, () => token === generation)
        .catch(() => undefined)
        .then(() => {
          if (token === generation) pending = false;
        });
      return id;
    },
    drop() {
      generation++;
      pending = false;
    },
  };
}
