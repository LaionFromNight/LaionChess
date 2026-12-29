import { useState, type ReactNode } from 'react';
import type { GameState, PieceType, Position } from '../chess/types';
import { isPromotion } from '../chess/promotion';
import PromotionPicker from '../components/PromotionPicker';

interface Options {
  state: GameState;
  /** The player may move now; the question closes when this ends (for example on time). */
  active: boolean;
  boardSize: number;
  flipped: boolean;
  onChoose: (from: Position, to: Position, piece: PieceType) => void;
}

/** Asks which piece a pawn becomes before the move is played. */
export function usePromotionChoice({ state, active, boardSize, flipped, onChoose }: Options): {
  /** Returns true when the move is a promotion: the picker is open and plays the move later. */
  ask: (from: Position, to: Position) => boolean;
  picker: ReactNode;
} {
  const [pending, setPending] = useState<{ state: GameState; from: Position; to: Position } | null>(null);
  // A question belongs to one position: after a takeback or a restart it is gone.
  const open = active && pending?.state === state ? pending : null;

  const ask = (from: Position, to: Position) => {
    if (!isPromotion(state, from, to)) return false;
    setPending({ state, from, to });
    return true;
  };

  const picker = open ? (
    <PromotionPicker
      color={state.currentTurn}
      col={flipped ? 7 - open.to.col : open.to.col}
      isWhitePromotion={(state.currentTurn === 'white') !== flipped}
      squarePx={boardSize / 8}
      onSelect={(piece) => { setPending(null); onChoose(open.from, open.to, piece); }}
      onCancel={() => setPending(null)}
    />
  ) : undefined;

  return { ask, picker };
}
