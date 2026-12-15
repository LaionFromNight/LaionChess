// Replays one course line through the application's own chess engine
// (src/chess), exactly the way the trainer does: from the initial position,
// SAN resolved per ply, executed move by move. A line stops at its first
// broken ply; the report names file, line id and half-move.

import { createInitialState, executeMove, getLegalMoves } from '../../src/chess/logic';
import { resolveSan } from '../../src/chess/san';
import type { GameState, Position } from '../../src/chess/types';
import type { NormalizedPly, Problem } from './types';

export interface ReplayCheck {
  problems: Problem[];
  warnings: Problem[];
  pliesReplayed: number;
}

function squareName(pos: Position): string {
  return String.fromCharCode(97 + pos.col) + String(8 - pos.row);
}

function isLegal(state: GameState, from: Position, to: Position): boolean {
  const targets = getLegalMoves(
    state.board,
    from,
    state.enPassantTarget,
    state.whiteCanCastleKingside,
    state.whiteCanCastleQueenside,
    state.blackCanCastleKingside,
    state.blackCanCastleQueenside
  );
  return targets.some(t => t.row === to.row && t.col === to.col);
}

export function replayLine(
  file: string,
  lineId: string,
  plies: NormalizedPly[]
): ReplayCheck {
  const problems: Problem[] = [];
  const warnings: Problem[] = [];
  let state = createInitialState();
  let pliesReplayed = 0;

  for (let i = 0; i < plies.length; i++) {
    const ply = plies[i];
    const resolved = resolveSan(state, ply.san);
    if (!resolved) {
      problems.push({ file, lineId, ply: i + 1, message: `illegal or ambiguous SAN "${ply.san}"` });
      break;
    }
    // resolveSan answers castling from the SAN alone; confirm the move is
    // actually legal (rights present, path clear, king not in check).
    if (!isLegal(state, resolved.from, resolved.to)) {
      problems.push({ file, lineId, ply: i + 1, message: `"${ply.san}" is not a legal move here` });
      break;
    }
    if (ply.from && ply.to) {
      const wantFrom = squareName(resolved.from);
      const wantTo = squareName(resolved.to);
      if (ply.from !== wantFrom || ply.to !== wantTo) {
        warnings.push({ file, lineId, ply: i + 1, message: `from/to hints (${ply.from}→${ply.to}) differ from the resolved move (${wantFrom}→${wantTo})` });
      }
    }
    state = executeMove(state, resolved.from, resolved.to, resolved.promotionPiece);
    pliesReplayed += 1;
  }

  return { problems, warnings, pliesReplayed };
}