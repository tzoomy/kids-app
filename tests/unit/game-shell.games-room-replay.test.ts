// Games-room request bubble is gone (Maor 2026-12-03): each of the eight games has a replay control whose face is a
// Gemini WebP art slot (docs/specs/game-shell.md AC-34). Phaser scenes cannot be built under jsdom, so this guards the
// source, the slots, the state helper, and that every scene wires the control. Missing WebP files are allowed (plain
// disc fallback); a present file must stay at most 60 KB.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { REPLAY_ART_FILE_PX, REPLAY_ART_MAX_BYTES, REPLAY_ART_SHIPPED, REPLAY_ART_SLOTS, REPLAY_ART_TO_QUEUE, replayArtKey, replayArtPath } from '@/ui/gameReplayArt';
import { listShippedReplayArt } from '../../build/buildDefines';
import {
  GAME_INK,
  REPLAY_GAME_IDS,
  REPLAY_STYLES,
  REPLAY_TOP_GAP_CSS,
  canReplay,
  fitReplaySpot,
  topBarBottomCss,
  replaySpot,
  type ReplayGameId,
  type ReplayGameState,
} from '@/ui/gameReplayStyle';
import { baseSizeFor } from '@/game/baseSize';

const ROOT = path.resolve(__dirname, '../..');
const SRC = path.join(ROOT, 'src');
const PUBLIC = path.join(ROOT, 'public');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? sources(full) : /\.(ts|css)$/.test(name) ? [full] : [];
  });
}

const SCENE_FILES: Record<ReplayGameId, string> = {
  restaurant: 'games/restaurant/RestaurantScene.ts',
  hiding: 'games/hiding/HidingScene.ts',
  shadow: 'games/hiding/ShadowScene.ts',
  balloon: 'games/balloon/BalloonScene.ts',
  picnic: 'games/picnic/PicnicScene.ts',
  sorting: 'games/sorting/SortingScene.ts',
  habitat: 'games/habitat/HabitatScene.ts',
  orchestra: 'games/orchestra/OrchestraScene.ts',
};

describe('games-room replay control', () => {
  it('[AC-34] no prompt bubble is created: the shell API and the DOM bubble are gone', () => {
    const hud = readFileSync(path.join(SRC, 'ui/hud.ts'), 'utf8');
    expect(hud).not.toMatch(/\brenderPromptBubble\b|\bclearPromptBubble\b|prompt-bubble|shell-prompt-bubble/);
    const shell = readFileSync(path.join(SRC, 'ui/shell.ts'), 'utf8');
    expect(shell).not.toMatch(/\bsetPromptBubble\b|\bclearPromptBubble\b|\brenderPromptBubble\b/);
    const css = readFileSync(path.join(SRC, 'styles/shell.css'), 'utf8');
    expect(css).not.toMatch(/shell-prompt-bubble/);
    const offenders = sources(SRC).filter((f) =>
      /\b(setPromptBubble|clearPromptBubble|renderPromptBubble|showsPromptBubble)\b/.test(readFileSync(f, 'utf8')),
    );
    expect(offenders.map((f) => path.relative(SRC, f))).toEqual([]);
  });

  it('[AC-34] each of the eight games has a WebP art slot and wires the shared button; the button never draws an icon', () => {
    expect([...REPLAY_GAME_IDS]).toEqual(['restaurant', 'hiding', 'shadow', 'balloon', 'picnic', 'sorting', 'habitat', 'orchestra']);
    expect(REPLAY_ART_SLOTS.map((s) => s.game)).toEqual([...REPLAY_GAME_IDS]);
    const buttonSrc = readFileSync(path.join(SRC, 'ui/gameReplayButton.ts'), 'utf8');
    expect(buttonSrc).toMatch(/textures\.exists/);
    expect(buttonSrc).toMatch(/fillCircle/);
    expect(buttonSrc).not.toMatch(/speakerIcon|fillTriangle|fillRect\(/);
    expect(readFileSync(path.join(SRC, 'anim/PreloadScene.ts'), 'utf8')).toMatch(/queueReplayArt/);
    expect(readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf8')).toMatch(/art\/ui\/\*\.webp/);
    for (const id of REPLAY_GAME_IDS) {
      expect(replayArtKey(id)).toBe(`ui-replay-${id}`);
      expect(replayArtPath(id)).toBe(`art/ui/replay-${id}.webp`);
      expect(REPLAY_STYLES[id].body, id).not.toBe(GAME_INK);
      const src = readFileSync(path.join(SRC, SCENE_FILES[id]), 'utf8');
      expect(src, id).toMatch(new RegExp(`createReplayButton\\([\\s\\S]*game:\\s*'${id}'`));
    }
  });

  it('[AC-34] a present replay WebP stays at most 60 KB; a missing file is allowed (plain fallback) and is not queued', () => {
    expect(REPLAY_ART_FILE_PX).toBe(192);
    expect(REPLAY_ART_MAX_BYTES).toBe(60 * 1024);
    expect([...REPLAY_ART_SHIPPED].sort()).toEqual(listShippedReplayArt());
    expect(REPLAY_ART_TO_QUEUE.map((s) => s.game).slice().sort()).toEqual([...REPLAY_ART_SHIPPED].sort());
    for (const slot of REPLAY_ART_SLOTS) {
      const file = path.join(PUBLIC, slot.path);
      if (!existsSync(file)) {
        expect(REPLAY_ART_SHIPPED).not.toContain(slot.game);
        continue;
      }
      const bytes = statSync(file).size;
      expect(bytes, `${slot.path} is ${bytes} bytes`).toBeGreaterThan(0);
      expect(bytes, `${slot.path} is ${bytes} bytes, cap ${REPLAY_ART_MAX_BYTES}`).toBeLessThanOrEqual(REPLAY_ART_MAX_BYTES);
      expect(readFileSync(file).subarray(0, 4).toString('ascii')).toBe('RIFF');
    }
  });

  it('[AC-34] the replay control respects game state: only a live, ready round, never while help is open', () => {
    const live: ReplayGameState = { hasRound: true, done: false, ready: true, helpOpen: false };
    expect(canReplay(live)).toBe(true);
    expect(canReplay({ ...live, hasRound: false })).toBe(false);
    expect(canReplay({ ...live, done: true })).toBe(false);
    expect(canReplay({ ...live, ready: false })).toBe(false);
    expect(canReplay({ ...live, helpOpen: true })).toBe(false);
  });

  it('sits in the top-right sky band in both base sizes', () => {
    const portrait = replaySpot(800, 1280);
    const landscape = replaySpot(1280, 800);
    expect(portrait.x).toBe(800 - 72);
    expect(portrait.y).toBe(Math.round(1280 * 0.155));
    expect(portrait.radius).toBe(44);
    expect(landscape.x).toBe(1280 - 72);
    expect(landscape.y).toBe(Math.round(800 * 0.155));
    expect(landscape.radius).toBe(44);
  });
  it('[AC-34] the fitted spot keeps a 64 CSS px disc clear of the top bar on Fold scales', () => {
    for (const k of [1, 0.65, 0.8, 0.515]) {
      const u = 1 / k;
      const barBottom = 76 * u;
      const s = fitReplaySpot(replaySpot(1280, 800), 1280, u, barBottom);
      expect(2 * s.radius * k, `k=${k} diameter`).toBeGreaterThanOrEqual(64 - 0.01);
      expect(s.y - s.radius, `k=${k} top`).toBeGreaterThanOrEqual(barBottom + REPLAY_TOP_GAP_CSS * u - 1e-6);
      expect(s.x + s.radius, `k=${k} right`).toBeLessThanOrEqual(1280);
    }
  });

  // Speaker gap under Back / the top bar (toddler mis-tap): at least 12 CSS px on every supported size, canvas centred (FIT).
  it('[AC-34] the speaker is at least 12 CSS px below Back / the top bar on every supported size', () => {
    expect(REPLAY_TOP_GAP_CSS).toBe(12);
    const sizes: Array<[number, number]> = [
      [832, 750],
      [1024, 923],
      [915, 412],
      [1280, 800],
      [1180, 820],
    ];
    for (const [w, h] of sizes) {
      const game = baseSizeFor(w, h);
      const k = Math.min(w / game.width, h / game.height);
      const canvasTop = (h - game.height * k) / 2;
      const u = 1 / k;
      const barBottom = topBarBottomCss(w, h);
      const s = fitReplaySpot(replaySpot(game.width, game.height), game.width, u, (barBottom - canvasTop) * u);
      const speakerTopCss = canvasTop + (s.y - s.radius) * k;
      expect(speakerTopCss - barBottom, `${w}x${h} gap`).toBeGreaterThanOrEqual(12 - 1e-6);
      expect(2 * s.radius * k, `${w}x${h} diameter`).toBeGreaterThanOrEqual(64 - 0.01);
    }
  });

  it('the top bar bottom follows shell.css: max(1.5vmin, safe-area-inset-top) + 64', () => {
    expect(topBarBottomCss(1280, 800)).toBeCloseTo(76, 6);
    expect(topBarBottomCss(915, 412)).toBeCloseTo(64 + 6.18, 6);
    expect(topBarBottomCss(915, 412, 24)).toBeCloseTo(88, 6);
  });
});
