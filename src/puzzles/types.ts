import type { PieceColor } from '../chess/types';

export interface Puzzle {
  id: string;
  fen: string;
  /** The user makes the first and the last move; the opponent answers in between. */
  solution: string[];
  theme: string;
  rating: number;
  /** Number of moves the user makes; a forced mate only when the solution ends in mate. */
  mateIn: number;
  description: string;
  color: PieceColor;
}
