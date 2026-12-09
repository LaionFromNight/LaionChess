export type AchievementCategory = 'puzzles' | 'openings' | 'mastery' | 'streak';

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  icon: string;
  category: AchievementCategory;
  target: number;
}

export interface AchievementProgressState {
  puzzlesSolved: number;
  solvedPuzzleIds: string[];
  solvedThemes: string[];
  coursesViewed: number;
  viewedCourseIds: string[];
  unlockedAt: Record<string, string>;
}
