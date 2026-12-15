// Personal best for Puzzle Storm: the most puzzles solved in a single run and
// the longest correct streak reached in it. One localStorage record, refreshed
// when a run ends — a better score or streak replaces the old best.

export interface StormBest {
  bestScore: number;
  bestStreak: number;
}

const KEY = 'laionchess-storm-best';
const EMPTY: StormBest = { bestScore: 0, bestStreak: 0 };

export function loadStormBest(): StormBest {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
    const parsed = JSON.parse(raw) as Partial<StormBest>;
    return {
      bestScore: typeof parsed?.bestScore === 'number' ? parsed.bestScore : 0,
      bestStreak: typeof parsed?.bestStreak === 'number' ? parsed.bestStreak : 0,
    };
  } catch {
    return { ...EMPTY };
  }
}

/** Persist the run's score/streak when they beat the stored best; returns the best. */
export function saveStormBest(score: number, streak: number): StormBest {
  const prev = loadStormBest();
  const next: StormBest = {
    bestScore: Math.max(prev.bestScore, score),
    bestStreak: Math.max(prev.bestStreak, streak),
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch { /* storage full or blocked — the best just won't persist */ }
  return next;
}