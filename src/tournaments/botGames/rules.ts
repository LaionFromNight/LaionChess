// Pure game rules shared by the self-play loop and the replay verifier, so both
// interpret engine moves and settle results identically. No engine, no state.
import type { GameState, PieceType, Position } from '../../chess/types';
import { getLegalMoves } from '../../chess/logic';
import type { TerminalOutcome } from '../../chess/terminal';
import type { MatchResult } from '../types';

const PROMO: Record<string, PieceType> = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' };

export interface ParsedMove {
  from: Position;
  to: Position;
  promo?: PieceType;
}

function square(name: string): Position {
  return { col: name.charCodeAt(0) - 97, row: 8 - Number(name[1]) };
}

/** Parse a UCI move ("e2e4", "e7e8q") into from/to/promotion, or null if malformed. */
export function parseUciMove(uci: string): ParsedMove | null {
  if (!/^[a-h][1-8][a-h][1-8](qbnd)?$/.test(uci)) return null;
  return {
    from: square(uci.slice(0, 2)),
    to: square(uci.slice(2, 4)),
    promo: uci.length > 4 ? PROMO[uci[4]] : undefined,
  };
}

/** True when `move` is a legal move for the side to move in `state`. */
export function isLegalMove(state: GameState, move: ParsedMove): boolean {
  const legal = getLegalMoves(
    state.board, move.from, state.enPassantTarget,
    state.whiteCanCastleKingside, state.whiteCanCastleQueenside,
    state.blackCanCastleKingside, state.blackCanCastleQueenside,
  );
  return legal.some(t => t.row === move.to.row && t.col === move.to.col);
}

/**
 * Settle a finished game into a result. A checkmate wins for the non-loser side;
 * every draw reason (stalemate, insufficient material, repetition, fifty-move)
 * and a non-terminal ending (null: move cap or engine error) is a draw.
 */
export function resultFromTerminal(terminal: TerminalOutcome | null): MatchResult {
  if (!terminal) return '1/2-1/2';
  if (terminal.reason === 'mate') return terminal.loser === 'white' ? '0-1' : '1-0';
  return '1/2-1/2';
}
