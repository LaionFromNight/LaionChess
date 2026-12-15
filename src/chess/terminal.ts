// Draw / mate detection for a sequence of positions. Shared by the sparring
// opponent and the tournament bot-vs-bot self-play so both settle a game by the
// same rules. Pure: reads the GameState flags (set by executeMove / parseFen)
// and the position history for repetition counting.
import type { GameState, PieceColor, PieceType } from './types';
import { toFen } from './fen';

export type TerminalReason = 'mate' | 'stalemate' | 'insufficient' | 'repetition' | 'fifty';

export interface TerminalOutcome {
  reason: TerminalReason;
  /** Side that was checkmated (set only when reason === 'mate'). */
  loser?: PieceColor;
}

/** FEN key used for repetition counting: placement, turn, castling, en passant. */
export function positionKey(s: GameState): string {
  return toFen(s).split(' ').slice(0, 4).join(' ');
}

function nonKingPieces(s: GameState): Record<PieceColor, PieceType[]> {
  const out: Record<PieceColor, PieceType[]> = { white: [], black: [] };
  for (const row of s.board) for (const p of row) if (p && p.type !== 'king') out[p.color].push(p.type);
  return out;
}

/** True when neither side has enough material to force a mate (K vs K, K+minor vs K, …). */
export function insufficientMaterial(s: GameState): boolean {
  const m = nonKingPieces(s);
  const weak = (l: PieceType[]) => l.length === 0 || (l.length === 1 && (l[0] === 'knight' || l[0] === 'bishop'));
  return weak(m.white) && weak(m.black);
}

/** The game-ending condition for the position sequence, or null while the game continues. */
export function detectTerminal(states: GameState[]): TerminalOutcome | null {
  const s = states[states.length - 1];
  if (!s) return null;
  if (s.isCheckmate) return { reason: 'mate', loser: s.currentTurn };
  if (s.isStalemate) return { reason: 'stalemate' };
  if (insufficientMaterial(s)) return { reason: 'insufficient' };
  if (s.halfmoveClock >= 100) return { reason: 'fifty' };
  const k = positionKey(s);
  if (states.filter(x => positionKey(x) === k).length >= 3) return { reason: 'repetition' };
  return null;
}
