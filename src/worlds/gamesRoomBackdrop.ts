import manifest from '../content/homeGamesRoomAssets.json';

/** The games-room backdrop (docs/specs/home-workshop.md): one 1280x800 picture behind the map. */
export const GAMES_ROOM_BG = { id: 'bg-games-room', w: 1280, h: 800 } as const;

/** Public URL of the backdrop file (path comes from the home games-room manifest). */
export function gamesRoomBgUrl(): string {
  return import.meta.env.BASE_URL + manifest['bg-games-room'].path;
}

/** Cover-fit of the source picture into a view: scaled to fill, centred; `visible` is the shown part in source px. */
export function coverRect(
  viewW: number,
  viewH: number,
  srcW: number = GAMES_ROOM_BG.w,
  srcH: number = GAMES_ROOM_BG.h,
): { x: number; y: number; scale: number; visible: { x0: number; x1: number; y0: number; y1: number } } {
  const scale = Math.max(viewW / srcW, viewH / srcH);
  const x = (viewW - srcW * scale) / 2;
  const y = (viewH - srcH * scale) / 2;
  return {
    x,
    y,
    scale,
    visible: { x0: 0 - x / scale + 0, x1: (viewW - x) / scale, y0: 0 - y / scale + 0, y1: (viewH - y) / scale },
  };
}
