// Learner progress for the guided lessons (LC-80): which lesson ids are done.
// localStorage with tolerant reads/writes — the same pattern as the other
// state adapters (playedGamesState, themeStatsState).

const KEY = 'laionchess-lessons-done';

export interface LessonProgress {
  done: string[];
}

export function loadLessonProgress(): LessonProgress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { done: [] };
    const parsed = JSON.parse(raw) as { done?: unknown };
    if (!parsed || !Array.isArray(parsed.done)) return { done: [] };
    return { done: parsed.done.filter((x): x is string => typeof x === 'string') };
  } catch {
    return { done: [] };
  }
}

/** Mark a lesson done; returns the fresh progress. Storage failures are best-effort. */
export function markLessonDone(id: string): LessonProgress {
  const p = loadLessonProgress();
  if (!p.done.includes(id)) p.done = [...p.done, id];
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch { /* storage full or blocked — progress is best-effort */ }
  return p;
}