// Personal puzzle rating (Elo-style, like the lichess / Chess.com puzzle rating)
// plus adaptive puzzle selection and progression tracking. This is pure logic:
// it depends on no UI and no storage, so it is testable without a browser. The
// player's rating and history are persisted separately (puzzleRatingState.ts).

/** One completed puzzle's effect on the rating — a point on the progression chart. */
export interface RatingPoint {
  /** Epoch millis when the puzzle was completed. */
  t: number;
  /** Rating after this puzzle. */
  rating: number;
  /** The puzzle's own rating. */
  puzzleRating: number;
  /** Whether the puzzle was solved correctly. */
  solved: boolean;
  /** Whether a hint was used — a hinted solve is recorded but does not move the rating. */
  hinted?: boolean;
}

export interface PuzzleRatingState {
  /** Current personal puzzle rating. */
  rating: number;
  /** Recent rating points, oldest first (capped at MAX_HISTORY). */
  history: RatingPoint[];
  /** Puzzles solved correctly. */
  solvedCount: number;
  /** Puzzles attempted (solved or failed). */
  attemptedCount: number;
}

/** Starting rating for a new player. */
export const DEFAULT_RATING = 1200;
/** Elo K-factor — how far one puzzle moves the rating. */
export const K_FACTOR = 24;
/** The rating never drops below this floor. */
export const MIN_RATING = 100;
/** How many history points the progression chart keeps. */
export const MAX_HISTORY = 60;
/** Puzzles within this many rating points of the player count as "near" (adaptive). */
export const ADAPTIVE_WINDOW = 150;

export function freshRatingState(): PuzzleRatingState {
  return { rating: DEFAULT_RATING, history: [], solvedCount: 0, attemptedCount: 0 };
}

/** Elo expected score: the chance of solving a `puzzleRating` puzzle at `playerRating`. */
export function expectedScore(playerRating: number, puzzleRating: number): number {
  return 1 / (1 + Math.pow(10, (puzzleRating - playerRating) / 400));
}

/** Rating change for one puzzle: positive when solved, negative when failed, scaled by difficulty. */
export function ratingDelta(playerRating: number, puzzleRating: number, solved: boolean, k: number = K_FACTOR): number {
  const score = solved ? 1 : 0;
  return Math.round(k * (score - expectedScore(playerRating, puzzleRating)));
}

/**
 * Apply one puzzle result and return the next state (the input is not mutated).
 * A hinted solve is recorded for transparency but leaves the rating unchanged,
 * so leaning on hints cannot inflate it.
 */
export function applyResult(state: PuzzleRatingState, puzzleRating: number, solved: boolean, hinted = false): PuzzleRatingState {
  const delta = solved && hinted ? 0 : ratingDelta(state.rating, puzzleRating, solved);
  const rating = Math.max(MIN_RATING, state.rating + delta);
  const point: RatingPoint = { t: Date.now(), rating, puzzleRating, solved, hinted };
  const history = [...state.history, point].slice(-MAX_HISTORY);
  return {
    rating,
    history,
    solvedCount: state.solvedCount + (solved ? 1 : 0),
    attemptedCount: state.attemptedCount + 1,
  };
}

/** The minimal shape adaptive selection needs from a puzzle. */
export interface RatedPuzzle {
  id: string;
  rating: number;
}

/**
 * Pick a puzzle near the player's rating (adaptive difficulty): at random from
 * the "near" pool, or the closest puzzle when nothing is near. `excludeId`
 * avoids an immediate repeat.
 */
export function selectAdaptivePuzzle<T extends RatedPuzzle>(puzzles: T[], playerRating: number, excludeId?: string): T | null {
  let pool = puzzles;
  if (excludeId && pool.length > 1) {
    const without = pool.filter((p) => p.id !== excludeId);
    if (without.length) pool = without;
  }
  if (!pool.length) return null;
  const near = pool.filter((p) => Math.abs(p.rating - playerRating) <= ADAPTIVE_WINDOW);
  if (near.length) return near[Math.floor(Math.random() * near.length)];
  return pool.reduce((best, p) =>
    Math.abs(p.rating - playerRating) < Math.abs(best.rating - playerRating) ? p : best);
}