// Free placement media (docs/specs/workshop-free-placement.md, Pass 2): the manifest keys, sizes (2x files), the strip, and the sound.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { FREE_PLACEMENT_ASSET_IDS, freePlacementManifest, mysteryEggManifest, workshopManifest } from '../../src/games/mysteryEgg/assets';

const publicDir = path.resolve(__dirname, '..', '..', 'public');

describe('workshop free placement media manifest', () => {
  it('[AC-04] holds exactly the 4 agreed keys, none duplicated from the other manifests', () => {
    expect(Object.keys(freePlacementManifest()).sort()).toEqual([...FREE_PLACEMENT_ASSET_IDS].sort());
    for (const id of FREE_PLACEMENT_ASSET_IDS) {
      expect(id in mysteryEggManifest(), id).toBe(false);
      expect(id in workshopManifest(), id).toBe(false);
    }
  });

  it('[AC-04] display sizes in board px, and the puff is a 3-frame strip at 6 fps', () => {
    const m = freePlacementManifest();
    expect([m['shadow-ramp-float'].w, m['shadow-ramp-float'].h]).toEqual([200, 40]);
    expect([m['fx-reject-halo'].w, m['fx-reject-halo'].h]).toEqual([260, 160]);
    expect(m['fx-reject-puff']).toMatchObject({ kind: 'sprite', w: 96, h: 96, frames: 3, fps: 6 });
    expect(m['sfx-ws-nope'].kind).toBe('sfx');
  });

  it('[AC-04] the files exist and the sound is a short, small Ogg Opus (0.3 to 0.45 s, 12 KB or less)', () => {
    for (const id of FREE_PLACEMENT_ASSET_IDS) expect(fs.existsSync(path.join(publicDir, freePlacementManifest()[id].path)), id).toBe(true);
    const ogg = fs.readFileSync(path.join(publicDir, freePlacementManifest()['sfx-ws-nope'].path));
    expect(ogg.length).toBeLessThanOrEqual(12 * 1024);
    expect(ogg.toString('ascii', 0, 4)).toBe('OggS');
    expect(ogg.includes(Buffer.from('OpusHead'))).toBe(true);
    // Duration from the last Ogg page's granule position (48 kHz) minus the Opus pre-skip.
    const last = ogg.lastIndexOf('OggS');
    const granule = Number(ogg.readBigUInt64LE(last + 6));
    const head = ogg.indexOf('OpusHead');
    const preSkip = ogg.readUInt16LE(head + 10);
    const seconds = (granule - preSkip) / 48000;
    expect(seconds).toBeGreaterThanOrEqual(0.3);
    expect(seconds).toBeLessThanOrEqual(0.45);
  });
});
