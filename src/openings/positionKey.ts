import { toFen } from '../chess/fen';
import type { GameState } from '../chess/types';

/** Where the pieces stand and whose turn it is — the same for every move order that leads there. */
export function positionKey(state: GameState): string {
  return toFen(state).split(' ', 2).join(' ');
}
