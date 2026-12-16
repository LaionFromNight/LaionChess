// Staged puzzle hints (piece → move → solution), shared by the puzzle views so
// they all hint the same way. Pure logic: stage progression plus the expected
// user move resolved to squares. It depends only on the chess SAN resolver, so
// it is testable without a browser. Each view owns the hint *state* (which stage
// it is on, whether a hint was used) and renders the returned squares.
import { resolveSan } from '../chess/san';
import type { GameState, Position } from '../chess/types';

/** The progressive hint stages. `solution` is terminal (no stage after it). */
export type HintStage = 'none' | 'piece' | 'move' | 'solution';

/** Advance one stage: none → piece → move → solution (stays at solution). */
export function nextHintStage(stage: HintStage): HintStage {
  if (stage === 'none') return 'piece';
  if (stage === 'piece') return 'move';
  return 'solution';
}

export interface PuzzleHint {
  from: Position;
  to: Position;
  san: string;
}

/**
 * The user's expected move at the current progress, resolved to from/to squares.
 * The user plays the even-index solution moves (their colour moves first), so the
 * expected move is `solution[userMovesDone * 2]`. Returns null when the puzzle is
 * already solved (no expected move left) or the SAN cannot be resolved.
 */
export function computePuzzleHint(state: GameState, solution: string[], userMovesDone: number): PuzzleHint | null {
  const idx = userMovesDone * 2;
  if (idx >= solution.length) return null;
  const resolved = resolveSan(state, solution[idx]);
  if (!resolved) return null;
  return { from: resolved.from, to: resolved.to, san: solution[idx] };
}