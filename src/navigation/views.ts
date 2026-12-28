/** Every view the app can show. The name doubles as its address: `#/openings`. */
export const VIEWS = [
  'home', 'analysis', 'openings', 'course-tree', 'trainer', 'reviews', 'create', 'master', 'vision',
  'endgames', 'sparring', 'daily-puzzle', 'achievements', 'analytics', 'blunders', 'leaderboard',
  'tournament', 'engine-game', 'learning-path', 'pgn-review', 'quiz', 'lessons', 'videos', 'masters',
  'explorer',
] as const;

export type ActiveView = (typeof VIEWS)[number];

export function isView(name: string): name is ActiveView {
  return (VIEWS as readonly string[]).includes(name);
}
