export interface LeaderboardEntry {
  id: string;
  name: string;
  rating: number;
  puzzlesSolved: number;
  badges: number;
  isCurrentUser?: boolean;
}

export type LeaderboardSort = 'rating' | 'puzzles' | 'badges';
