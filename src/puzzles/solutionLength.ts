import type { Puzzle } from './types';

export interface LengthMessages { mateInBadge: string; movesBadge: string; oneMoveBadge: string }

/** "2-move mate" only when the solution really ends in mate, otherwise the number of moves to find. */
export function lengthLabel(puzzle: Puzzle, msgs: LengthMessages): string {
  const mates = puzzle.solution[puzzle.solution.length - 1]?.endsWith('#') ?? false;
  const text = mates ? msgs.mateInBadge : puzzle.mateIn === 1 ? msgs.oneMoveBadge : msgs.movesBadge;
  return text.replace('{n}', String(puzzle.mateIn));
}
