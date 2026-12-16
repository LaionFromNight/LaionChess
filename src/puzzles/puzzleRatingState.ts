// localStorage persistence for the personal puzzle rating + progression. It
// mirrors the storm/daily state modules: one key, guarded read/write, and a
// tolerant load that survives corrupt or partial data.

import { DEFAULT_RATING, MAX_HISTORY, type PuzzleRatingState, type RatingPoint } from './puzzleRating';

const KEY = 'laionchess-puzzle-rating';

function sanitizeHistory(raw: unknown): RatingPoint[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p): p is RatingPoint =>
      !!p && typeof p === 'object'
      && typeof (p as RatingPoint).rating === 'number'
      && typeof (p as RatingPoint).puzzleRating === 'number'
      && typeof (p as RatingPoint).solved === 'boolean')
    .slice(-MAX_HISTORY);
}

export function loadPuzzleRating(): PuzzleRatingState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { rating: DEFAULT_RATING, history: [], solvedCount: 0, attemptedCount: 0 };
    const parsed = JSON.parse(raw) as Partial<PuzzleRatingState>;
    return {
      rating: typeof parsed.rating === 'number' ? parsed.rating : DEFAULT_RATING,
      history: sanitizeHistory(parsed.history),
      solvedCount: typeof parsed.solvedCount === 'number' ? parsed.solvedCount : 0,
      attemptedCount: typeof parsed.attemptedCount === 'number' ? parsed.attemptedCount : 0,
    };
  } catch {
    return { rating: DEFAULT_RATING, history: [], solvedCount: 0, attemptedCount: 0 };
  }
}

/** Persist the rating state; a blocked/full storage simply means it won't survive a reload. */
export function savePuzzleRating(state: PuzzleRatingState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch { /* storage full or blocked — the rating just won't persist */ }
}