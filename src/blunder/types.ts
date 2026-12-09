export type BlunderSeverity = 'inaccuracy' | 'mistake' | 'blunder';

export interface BlunderEvent {
  id: string;
  moveSan: string;
  bestMoveSan?: string;
  evalDropCp: number;
  severity: BlunderSeverity;
  fen: string;
  source: 'sparring' | 'analysis' | 'trainer';
  createdAt: string;
}

export interface BlunderStats {
  total: number;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
  avgDropCp: number;
}
