import type { PieceColor } from '../chess/types';

export type BlunderSeverity = 'inaccuracy' | 'mistake' | 'blunder';

export interface BlunderEvent {
  id: string;
  /** The game the move was played in. */
  gameId: string;
  /** Score-sheet number, such as `8…`. */
  moveNumber: string;
  moveSan: string;
  bestMoveSan?: string;
  evalDropCp: number;
  severity: BlunderSeverity;
  /** The position before the move. */
  fen: string;
  /** The side the user played. */
  player: PieceColor;
  createdAt: string;
}

export interface BlunderStats {
  total: number;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
  avgDropCp: number;
}
