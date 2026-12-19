// The wordless Workshop level picker, pure model (no Phaser): which levels show on which page, where every card, arrow and the home
// button sit (board px, 1280x800), and which existing art each card shows. Spec: docs/specs/home-workshop.md AC-25..AC-28. The view is
// levelPickerView.ts. A card = the art bot's frame (`ws-picker-card`, `ws-picker-card-next` for the level to play next) holding the level's
// key part and its sleeper (awake = won, asleep = the next level). No text, no numbers.
import { WORKSHOP_GROUP_SIZE, workshopGroupOf } from '../workshopLevels';
import type { LevelDef } from './engine/levelDef';
import { hudHomePlacement } from './hud';
import { levelSceneConfig, partViewArtIds, trayViewsOf } from './levelScene';

/** The card frames (art bot, style A pastel): 512x640 canvases, registered in `homeGamesRoomAssets.json`. */
export const PICKER_CARD_ART = 'ws-picker-card';
export const PICKER_CARD_NEXT_ART = 'ws-picker-card-next';
export const PICKER_ART_IDS: readonly string[] = [PICKER_CARD_ART, PICKER_CARD_NEXT_ART];

/** The frame canvas in file px and its opaque card body inside it (the glow and shadow margins are outside the body). */
export const FRAME_FILE = { w: 512, h: 640 } as const;
export const FRAME_BODY_FILE = { x0: 64, y0: 51, x1: 448, y1: 591 } as const;

export interface Rect {
  /** Centre, board px. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Cards per page: 3 columns x 2 rows (one group of 6 levels). */
export const PICKER_COLUMNS = 3;
export const PICKER_PAGE_SIZE = WORKSHOP_GROUP_SIZE;

/**
 * The card body on the 1280x800 board: 235x330 (the frame's 385x541 aspect). At the smallest device (915x412, 0.515 CSS px per board
 * px) that is 121x170 CSS px. Column pitch 275, row pitch 374: the soft shadow and the golden glow of a card (about 21 px outside the
 * body at this size) never reach its neighbour's body.
 */
export const CARD_BODY = { w: 235, h: 330 } as const;
const COLUMN_PITCH = 275;
const ROW_PITCH = 374;
const GRID_CENTER = { x: 640, y: 400 } as const;

/** Inner padding between the card body's edge and its picture boxes. */
const PAD = 22;
const PART_BOX_TOP = 24;
const PART_BOX_H = 124;
const SLEEPER_BOX_TOP = 166;
const SLEEPER_BOX_H = 140;
/** A picture never grows past this multiple of its art's display size. */
export const MAX_FACE_SCALE = 1.5;

/** The arrows' visible size in CSS px (never below ARROW_MIN_BOARD board px). */
const ARROW_CSS = 64;
const ARROW_MIN_BOARD = 88;
const ARROW_EDGE = 28;

/** Page of a level (0-based): its group. */
export function pickerPageOf(level: number): number {
  return workshopGroupOf(level) - 1;
}

/** Number of pages for the shown levels (at least 1). */
export function pickerPageCount(levels: readonly number[]): number {
  return Math.max(1, ...levels.map((l) => pickerPageOf(l) + 1));
}

/** The shown levels of one page (0-based), ascending. */
export function pickerPageLevels(levels: readonly number[], page: number): number[] {
  return levels.filter((l) => pickerPageOf(l) === page);
}

/** The page the picker opens on: the resume level's page; with no level to play next (finished) the first page. */
export function pickerStartPage(resume: number | null): number {
  return resume === null ? 0 : pickerPageOf(resume);
}

/**
 * Centre and size of the card body of slot 0..5 (3 columns, 2 rows, left to right then down). A page with at most one row of cards
 * (`count` <= 3) puts that row on the board's vertical centre instead of the top row, so the cards do not hug the top edge.
 */
export function cardSlotRect(slot: number, count: number = PICKER_PAGE_SIZE): Rect {
  const col = slot % PICKER_COLUMNS;
  const row = count <= PICKER_COLUMNS ? 0.5 : Math.floor(slot / PICKER_COLUMNS);
  return {
    x: GRID_CENTER.x + (col - (PICKER_COLUMNS - 1) / 2) * COLUMN_PITCH,
    y: GRID_CENTER.y + (row - 0.5) * ROW_PITCH,
    w: CARD_BODY.w,
    h: CARD_BODY.h,
  };
}

/** Board px per frame file px when the frame's body is drawn at `body` size. */
function frameScale(body: { w: number; h: number }): number {
  return body.h / (FRAME_BODY_FILE.y1 - FRAME_BODY_FILE.y0);
}

/** Where and how big the frame image is drawn so its opaque body lands exactly on `body` (the glow and shadow margins extend outside it). */
export function frameRectFor(body: Rect): Rect {
  const s = frameScale(body);
  const bodyCx = (FRAME_BODY_FILE.x0 + FRAME_BODY_FILE.x1) / 2;
  const bodyCy = (FRAME_BODY_FILE.y0 + FRAME_BODY_FILE.y1) / 2;
  return { x: body.x - (bodyCx - FRAME_FILE.w / 2) * s, y: body.y - (bodyCy - FRAME_FILE.h / 2) * s, w: FRAME_FILE.w * s, h: FRAME_FILE.h * s };
}

/** The two picture boxes inside a card body: the key part on top, the sleeper below. */
export function cardPictureBoxes(body: Rect): { part: Rect; sleeper: Rect } {
  const top = body.y - body.h / 2;
  const w = body.w - PAD * 2;
  return {
    part: { x: body.x, y: top + PART_BOX_TOP + PART_BOX_H / 2, w, h: PART_BOX_H },
    sleeper: { x: body.x, y: top + SLEEPER_BOX_TOP + SLEEPER_BOX_H / 2, w, h: SLEEPER_BOX_H },
  };
}

/** Display size of art of `w` x `h` (its manifest size) fitted inside `box`, aspect kept, never above `MAX_FACE_SCALE` of its own size. */
export function fitInBox(w: number, h: number, box: { w: number; h: number }): { w: number; h: number } {
  const s = Math.min(box.w / w, box.h / h, MAX_FACE_SCALE);
  return { w: w * s, h: h * s };
}

/** The level's key part art: its first mechanism's `ws-<kind>` art, else its first tray part's art (ramp, plank, spring). */
export function pickerFaceArt(def: LevelDef): string {
  return partViewArtIds(def)[0] ?? trayViewsOf(def)[0].art;
}

/** The level's sleeper art: awake once won, asleep for the level to play next. */
export function pickerSleeperArt(def: LevelDef, next: boolean): string {
  return `char-${levelSceneConfig(def).sleeper.who}-${next ? 'asleep' : 'awake'}`;
}

/** Every art id the picker draws for these levels (loaded on demand by the view, all in the merged manifest). */
export function pickerArtIds(defs: readonly LevelDef[]): string[] {
  const ids = new Set<string>(PICKER_ART_IDS);
  for (const def of defs) {
    ids.add(pickerFaceArt(def));
    ids.add(pickerSleeperArt(def, true));
    ids.add(pickerSleeperArt(def, false));
  }
  return [...ids];
}

export interface PickerCardModel {
  level: number;
  /** Card body (the hit area). */
  body: Rect;
  /** The frame image. */
  frame: Rect;
  next: boolean;
  frameArt: string;
}

/** The cards of one page: shown levels of that page in slots 0.., the level to play next (`resume`) on the glowing frame. */
export function pickerCards(levels: readonly number[], page: number, resume: number | null): PickerCardModel[] {
  const shown = pickerPageLevels(levels, page).slice(0, PICKER_PAGE_SIZE);
  return shown.map((level, slot) => {
    const body = cardSlotRect(slot, shown.length);
    const next = level === resume;
    return { level, body, frame: frameRectFor(body), next, frameArt: next ? PICKER_CARD_NEXT_ART : PICKER_CARD_ART };
  });
}

/** Arrow disc size in board px at a board scale (CSS px per board px): 64 CSS px, at least 88 board px. */
export function arrowSize(cssPerBoard: number): number {
  const s = Number.isFinite(cssPerBoard) && cssPerBoard > 0 ? cssPerBoard : 1;
  return Math.max(ARROW_MIN_BOARD, ARROW_CSS / s);
}

export interface PickerLayout {
  prev: Rect;
  next: Rect;
  home: Rect;
}

/** Arrows at the left / right board edges (vertically centred), the home disc at the Workshop HUD spot (top right). */
export function pickerLayout(cssPerBoard: number): PickerLayout {
  const size = arrowSize(cssPerBoard);
  const home = hudHomePlacement(cssPerBoard);
  return {
    prev: { x: ARROW_EDGE + size / 2, y: 400, w: size, h: size },
    next: { x: 1280 - ARROW_EDGE - size / 2, y: 400, w: size, h: size },
    home: { x: home.x, y: home.y, w: home.hit, h: home.hit },
  };
}
