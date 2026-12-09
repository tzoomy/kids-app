// Pure Colouring Time layout in canvas (game) units; equals CSS px at the 1280x800 / 800x1280 base sizes.
import type { ColouringGeometry } from '../../ui/colouringChrome';

const TAP_CSS = 64;
const GAP_CSS = 8;
const TOOL_GAP_CSS = 12;
const EDGE = 24;
const TOP_UNITS = 88;

/**
 * `cssScale` is CSS px per game unit (canvas CSS width / game width). The chrome never draws a button smaller than
 * 64 CSS px, so on a scaled-down landscape canvas the game-unit spacing must already be at least 64 CSS px; otherwise the
 * buttons grow into their neighbours. At cssScale >= 1 every value equals the old unit constants. Portrait is unchanged.
 */
export function computeColouringLayout(width: number, height: number, swatchCount: number, cssScale = 1, topInsetCss = 0): ColouringGeometry {
  const k = cssScale > 0 ? cssScale : 1;
  const landscape = width >= height;
  const swatches: ColouringGeometry['swatches'] = [];
  if (landscape) {
    const TAP = Math.max(TAP_CSS, TAP_CSS / k);
    const GAP = Math.max(GAP_CSS, GAP_CSS / k);
    const TOOL_GAP = Math.max(TOOL_GAP_CSS, TOOL_GAP_CSS / k);
    // The palette and tool columns start below the top-bar buttons (measured CSS px, 0 = unknown); never above the old 88 units.
    const TOP = Math.max(TOP_UNITS, (topInsetCss + GAP_CSS) / k);
    // Palette column on the RTL start (right) side; 1 column up to 8 swatches, 2 columns of 8 beyond.
    const cols = swatchCount > 8 ? 2 : 1;
    const palW = cols * TAP + (cols - 1) * GAP;
    const palX = width - EDGE - palW;
    for (let i = 0; i < swatchCount; i++) {
      const col = Math.floor(i / 8);
      const row = i % 8;
      swatches.push({ x: palX + palW - TAP - col * (TAP + GAP), y: TOP + row * (TAP + GAP), width: TAP, height: TAP });
    }
    const rows = Math.min(8, swatchCount);
    const palette = { x: palX, y: TOP, width: palW, height: rows * TAP + (rows - 1) * GAP };
    const toolX = EDGE;
    const tool = (i: number) => ({ x: toolX, y: TOP + i * (TAP + TOOL_GAP), width: TAP, height: TAP });
    // Largest square that fits below the top bar and between the tool column and the palette column.
    const left = toolX + TAP;
    const side = Math.max(0, Math.min(height - TOP - 8, palX - left - 2 * GAP));
    const page = { x: Math.round((left + palX) / 2 - side / 2), y: TOP, width: side, height: side };
    return { page, tools: { undo: tool(0), clear: tool(1), prev: tool(2), next: tool(3) }, palette, swatches };
  }
  // Portrait is unchanged: the phone and tablet-portrait paths re-pack the chrome from CSS px (colouringChrome.ts).
  const TAP = TAP_CSS;
  const GAP = GAP_CSS;
  const TOP = TOP_UNITS;
  const side = Math.min(720, width - 2 * EDGE);
  const page = { x: Math.round((width - side) / 2), y: TOP, width: side, height: side };
  const rows = swatchCount > 8 ? 2 : 1;
  const perRow = Math.ceil(swatchCount / rows);
  const palW = perRow * TAP + (perRow - 1) * GAP;
  const palH = rows * TAP + (rows - 1) * GAP;
  const palX = Math.round((width - palW) / 2);
  const palY = height - 40 - palH;
  for (let i = 0; i < swatchCount; i++) {
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    swatches.push({ x: palX + palW - TAP - col * (TAP + GAP), y: palY + row * (TAP + GAP), width: TAP, height: TAP });
  }
  const toolsW = 4 * TAP + 3 * 16;
  const pageBottom = page.y + page.height;
  const toolY = Math.round(pageBottom + (palY - pageBottom - TAP) / 2);
  const tool = (i: number) => ({ x: Math.round((width - toolsW) / 2) + toolsW - TAP - i * (TAP + 16), y: toolY, width: TAP, height: TAP });
  return {
    page,
    tools: { undo: tool(0), clear: tool(1), prev: tool(2), next: tool(3) },
    palette: { x: palX, y: palY, width: palW, height: palH },
    swatches,
  };
}
