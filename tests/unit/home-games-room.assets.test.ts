// Home-screen media (media/home-games-room): the Workshop door to the games room and the games-room backdrop.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { HOME_GAMES_ROOM_ASSET_IDS, allAssetsManifest, anchorOf, homeGamesRoomManifest, isOneXArt } from '../../src/games/mysteryEgg/assets';

const publicDir = path.resolve(__dirname, '..', '..', 'public');

describe('home games-room media', () => {
  it('holds exactly the three home-screen ids and the two Workshop picker card frames, and merges into allAssetsManifest', () => {
    expect(Object.keys(homeGamesRoomManifest()).sort()).toEqual([...HOME_GAMES_ROOM_ASSET_IDS].sort());
    for (const id of HOME_GAMES_ROOM_ASSET_IDS) expect(allAssetsManifest()[id]).toBeDefined();
  });

  it('both door states share 220x320 board px and a bottom-centre anchor', () => {
    const m = homeGamesRoomManifest();
    for (const id of ['prop-door-games', 'prop-door-games-open']) {
      expect([m[id].w, m[id].h]).toEqual([220, 320]);
      const [ax, ay] = anchorOf(m[id]);
      expect(ax).toBe(110);
      expect(ay).toBeGreaterThan(310);
      expect(fs.existsSync(path.join(publicDir, m[id].path))).toBe(true);
    }
  });

  it('[AC-26] the two Workshop picker card frames are 256x320 display px (512x640 files, 2x), delivered, at most 60 KB, centre anchored', () => {
    const m = homeGamesRoomManifest();
    for (const id of ['ws-picker-card', 'ws-picker-card-next']) {
      expect([m[id].w, m[id].h], id).toEqual([256, 320]);
      expect(anchorOf(m[id]), id).toEqual([128, 160]);
      expect(isOneXArt(id), id).toBe(false);
      const file = path.join(publicDir, m[id].path);
      expect(fs.existsSync(file), id).toBe(true);
      expect(fs.statSync(file).size, id).toBeLessThanOrEqual(60 * 1024);
    }
  });

  it('bg-games-room is a 1280x800 1x background', () => {
    const e = homeGamesRoomManifest()['bg-games-room'];
    expect([e.w, e.h]).toEqual([1280, 800]);
    expect(isOneXArt('bg-games-room')).toBe(true);
    expect(isOneXArt('prop-door-games')).toBe(false);
  });
});
