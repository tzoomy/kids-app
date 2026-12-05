// French-first task instructions (Maor, 2026-12-05): every age track, including age-2, hears the
// primary task ask in the round's learning language. Production profiles are French only (English is
// dropped). `track` is kept so callers still compile.
export type TaskTrack = 'age2' | 'age5';
export type TaskLang = 'he' | 'en' | 'fr';

/** Primary task-instruction language: both age tracks follow the round language (no more age-2 Hebrew ask). */
export function taskInstructionLang(_track: TaskTrack, roundLang: 'en' | 'fr'): TaskLang {
  return roundLang;
}
