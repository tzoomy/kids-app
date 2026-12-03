// Parent-area diagnostic for the Workshop entry/win path (in memory, this page session only; nothing is stored or sent).
// Shows which level the hub last opened and from which resume point, the last win and whether it moved the resume level, and the
// page URL: a `?level=N` / `#/workshop/N` boot is a preview that never saves (home-workshop AC-16), so a child looping on a level
// while the saved resume level is higher is told apart from a real entry-path bug. Pure TS, no Phaser.

export interface WorkshopEntryTrace {
  scene: string;
  resume: number;
}

export interface WorkshopWinTrace {
  level: number;
  resumeBefore: number;
  resumeAfter: number;
}

let entry: WorkshopEntryTrace | null = null;
let win: WorkshopWinTrace | null = null;

export function recordWorkshopEntry(trace: WorkshopEntryTrace): void {
  entry = trace;
}

export function recordWorkshopWin(trace: WorkshopWinTrace): void {
  win = trace;
}

export function lastWorkshopEntry(): WorkshopEntryTrace | null {
  return entry;
}

export function lastWorkshopWin(): WorkshopWinTrace | null {
  return win;
}

/** Test helper: forget the trace between cases. */
export function resetEntryTrace(): void {
  entry = null;
  win = null;
}

/** One-line parent debug: the hub's last Workshop entry, the last win and the page URL's query + hash. */
export function formatEntryDebug(search: string, hash: string): string {
  const e = entry ? `${entry.scene}(resume ${String(entry.resume)})` : '—';
  const w = win ? `L${String(win.level)}(resume ${String(win.resumeBefore)}→${String(win.resumeAfter)})` : '—';
  return `hub-entry=${e} · last-win=${w} · url=${`${search}${hash}` || '-'}`;
}
