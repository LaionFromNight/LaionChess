// Per-theme puzzle performance: record results, rank themes by success rate,
// and pick the weakest themes for spaced-repetition review. Pure logic — no UI
// or storage — so it is testable without a browser. The player's per-theme stats
// are persisted separately (themeStatsState.ts). This complements Analytics,
// which shows the puzzle pool's composition rather than the player's own results.

export interface ThemeStat {
  solved: number;
  attempted: number;
}

export type ThemeStatsMap = Record<string, ThemeStat>;

/** Record one puzzle result under its theme; returns a new map (input not mutated). */
export function recordResult(stats: ThemeStatsMap, theme: string, solved: boolean): ThemeStatsMap {
  const cur = stats[theme] ?? { solved: 0, attempted: 0 };
  return {
    ...stats,
    [theme]: { solved: cur.solved + (solved ? 1 : 0), attempted: cur.attempted + 1 },
  };
}

/** Success rate (0..1) for a theme; 0 when nothing was attempted. */
export function successRate(stat: ThemeStat | undefined): number {
  if (!stat || stat.attempted === 0) return 0;
  return stat.solved / stat.attempted;
}

export interface ThemePerformance {
  theme: string;
  solved: number;
  attempted: number;
  rate: number;
}

/** Every theme's performance, weakest first (by rate, then by most attempts for signal). */
export function performanceByTheme(stats: ThemeStatsMap): ThemePerformance[] {
  return Object.entries(stats)
    .map(([theme, s]) => ({ theme, solved: s.solved, attempted: s.attempted, rate: successRate(s) }))
    .sort((a, b) => a.rate - b.rate || b.attempted - a.attempted);
}

/**
 * Themes worth reviewing, weakest first: at least `minAttempts` attempts (enough
 * signal) and a success rate below `maxRate`. A theme drops off this list once it
 * is practiced up past `maxRate` — re-selecting after every result is the
 * spaced-repetition loop (keep reviewing a weakness until it improves).
 */
export function weakestThemes(stats: ThemeStatsMap, minAttempts = 3, maxRate = 0.7): string[] {
  return performanceByTheme(stats)
    .filter((p) => p.attempted >= minAttempts && p.rate < maxRate)
    .map((p) => p.theme);
}