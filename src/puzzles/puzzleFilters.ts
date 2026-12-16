// Pure filtering over the puzzle pool for the themed trainer. It depends only
// on a minimal structural contract (FilterablePuzzle), so the logic stays
// testable without a browser and free of UI imports; the app's Puzzle type
// satisfies that contract. Filter options (themes, mate-in values, rating
// bounds) are derived from the data, never hard-coded.

export interface FilterablePuzzle {
  id: string;
  theme: string;
  mateIn: number;
  rating: number;
}

export interface PuzzleFilter {
  /** Exact theme, or null for any. */
  theme: string | null;
  /** Exact mate-in-N, or null for any. */
  mateIn: number | null;
  /** Lower rating bound (inclusive), or null for none. */
  minRating: number | null;
  /** Upper rating bound (inclusive), or null for none. */
  maxRating: number | null;
}

/** The identity filter: matches every puzzle. */
export const NO_FILTER: PuzzleFilter = { theme: null, mateIn: null, minRating: null, maxRating: null };

/** Keep only puzzles matching every non-null criterion of the filter. */
export function filterPuzzles<T extends FilterablePuzzle>(puzzles: T[], filter: PuzzleFilter): T[] {
  return puzzles.filter((p) =>
    (filter.theme == null || p.theme === filter.theme) &&
    (filter.mateIn == null || p.mateIn === filter.mateIn) &&
    (filter.minRating == null || p.rating >= filter.minRating) &&
    (filter.maxRating == null || p.rating <= filter.maxRating),
  );
}

/** Distinct themes present in the data, sorted — the theme dropdown's options. */
export function deriveThemes(puzzles: FilterablePuzzle[]): string[] {
  return [...new Set(puzzles.map((p) => p.theme))].sort();
}

/** Distinct mate-in-N values present, sorted ascending — the mate-in dropdown. */
export function deriveMateIns(puzzles: FilterablePuzzle[]): number[] {
  return [...new Set(puzzles.map((p) => p.mateIn))].sort((a, b) => a - b);
}

/** Rating bounds of the data, for the min/max rating inputs. */
export function deriveRatingBounds(puzzles: FilterablePuzzle[]): { min: number; max: number } {
  if (!puzzles.length) return { min: 0, max: 0 };
  let min = Infinity;
  let max = -Infinity;
  for (const p of puzzles) {
    if (p.rating < min) min = p.rating;
    if (p.rating > max) max = p.rating;
  }
  return { min, max };
}

/**
 * Random puzzle from the filtered pool. When `excludeId` is given and more than
 * one puzzle matches, that puzzle is skipped so consecutive draws differ.
 */
export function drawPuzzle<T extends FilterablePuzzle>(puzzles: T[], filter: PuzzleFilter, excludeId?: string): T | null {
  const pool = filterPuzzles(puzzles, filter);
  if (!pool.length) return null;
  const candidates = excludeId && pool.length > 1 ? pool.filter((p) => p.id !== excludeId) : pool;
  return candidates[Math.floor(Math.random() * candidates.length)];
}