// French-first task instructions (Maor, 2026-12-05): every age track hears the primary task ask in French.
// English is dropped. Miss / wrong / help lines are routed by the game lanes; Bip help is FR, FR, then Hebrew.
export type TaskTrack = 'age2' | 'age5';
export type TaskLang = 'he' | 'en' | 'fr';

/** Primary task-instruction language: French for every age track. `track` and `roundLang` are kept so callers still compile. */
export function taskInstructionLang(_track: TaskTrack, _roundLang: 'en' | 'fr'): TaskLang {
  return 'fr';
}
