// Spaced-repetition review selection over the puzzle pool, driven by per-theme
// stats. Pure logic — no UI, no storage — so it is testable without a browser.
// A review session targets the player's weakest themes first; when there are none
// yet (cold start, or every theme practised above the bar) it falls back to the
// whole pool so a session is never empty.
import type { ThemeStatsMap } from './themeStats';
import { weakestThemes } from './themeStats';
import type { FilterablePuzzle } from './puzzleFilters';

export interface ReviewDraw {
  puzzle: FilterablePuzzle | null;
  /** 'weak' when drawn from a weakest theme; 'all' on the cold-start fallback. */
  mode: 'weak' | 'all';
  /** The weakest themes targeted for this draw (empty on the fallback). */
  weakThemes: string[];
}

function pickRandom<T extends FilterablePuzzle>(candidates: T[], excludeId?: string): T | null {
  let pool = candidates;
  if (excludeId && pool.length > 1) {
    const without = pool.filter((p) => p.id !== excludeId);
    if (without.length) pool = without;
  }
  if (!pool.length) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Draw the next review puzzle. Themes flagged weak by `weakestThemes` (enough
 * attempts, success rate under the bar) are prioritised; the whole-pool fallback
 * keeps the session going when there is nothing weak yet. `excludeId` avoids
 * repeating the puzzle just shown when more than one candidate remains.
 */
export function selectReviewPuzzle<T extends FilterablePuzzle>(
  pool: T[],
  stats: ThemeStatsMap,
  excludeId?: string,
): ReviewDraw {
  const weak = weakestThemes(stats);
  if (weak.length) {
    const weakSet = new Set(weak);
    const drawn = pickRandom(pool.filter((p) => weakSet.has(p.theme)), excludeId);
    if (drawn) return { puzzle: drawn, mode: 'weak', weakThemes: weak };
  }
  return { puzzle: pickRandom(pool, excludeId), mode: 'all', weakThemes: [] };
}