import { getLegalMoves } from './logic';
import type { GameState, PieceColor, Position } from './types';

/** Does this move bring a pawn to the last rank? */
export function isPromotion(state: GameState, from: Position, to: Position): boolean {
  return state.board[from.row][from.col]?.type === 'pawn' && (to.row === 0 || to.row === 7);
}

/** Where the queen or rook that `side` promoted last stands now; null when there is none or it was taken. */
function promotedPiece(state: GameState, side: PieceColor): Position | null {
  let at: Position | null = null;
  for (const move of state.moveHistory) {
    const moved = at && move.from.row === at.row && move.from.col === at.col;
    const taken = at && move.to.row === at.row && move.to.col === at.col;
    if (move.piece.color === side && (move.promotion === 'queen' || move.promotion === 'rook')) at = move.to;
    else if (moved) at = move.to;
    else if (taken) at = null;
  }
  return at;
}

/** True when `side` has promoted to a queen or rook and the other side cannot take that piece at once. */
export function promotionHolds(state: GameState, side: PieceColor): boolean {
  const at = promotedPiece(state, side);
  if (!at) return false;
  if (state.currentTurn === side) return true;
  return !state.board.some((rank, row) => rank.some((piece, col) =>
    piece?.color === state.currentTurn
    && getLegalMoves(state.board, { row, col }, state.enPassantTarget, state.whiteCanCastleKingside, state.whiteCanCastleQueenside, state.blackCanCastleKingside, state.blackCanCastleQueenside)
      .some((to) => to.row === at.row && to.col === at.col)));
}
