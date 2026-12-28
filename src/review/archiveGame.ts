import { exportPgn, gameStateToPgnGame, type PgnResult } from '../chess/pgn';
import type { GameState, PieceColor } from '../chess/types';
import { savePlayedGame } from './playedGamesState';

export type Outcome = 'win' | 'lose' | 'draw';

export interface FinishedGame {
  /** The final position with the whole move history. */
  last: GameState;
  /** The side the user played. */
  player: PieceColor;
  /** Result for the user; the position alone does not show a resignation or a lost clock. */
  outcome: Outcome;
  opponent: string;
}

function resultOf(player: PieceColor, outcome: Outcome): PgnResult {
  if (outcome === 'draw') return '1/2-1/2';
  return (outcome === 'win') === (player === 'white') ? '1-0' : '0-1';
}

/** Save a finished game for the review. False when there is nothing to save. */
export function archiveGame({ last, player, outcome, opponent }: FinishedGame, now: Date = new Date()): boolean {
  if (last.moveHistory.length === 0) return false;
  const result = resultOf(player, outcome);
  const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('.');
  const game = gameStateToPgnGame(last, {
    Date: date,
    White: player === 'white' ? 'You' : opponent,
    Black: player === 'white' ? opponent : 'You',
    Result: result,
  });
  savePlayedGame({ pgn: exportPgn({ ...game, result }), date: now.toISOString(), result, player });
  return true;
}
