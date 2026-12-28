import type { GameState } from './types';

/** Number of the move played from this position, as in a score sheet: `8.` for White, `8…` for Black. */
export function moveNumberLabel(before: GameState): string {
  return `${before.fullmoveNumber}${before.currentTurn === 'white' ? '.' : '…'}`;
}
