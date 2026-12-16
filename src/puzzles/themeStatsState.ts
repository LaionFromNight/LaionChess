// localStorage persistence for per-theme puzzle stats (themeStats.ts). Mirrors
// the storm/daily state modules: one key, guarded read/write, and a tolerant load
// that survives corrupt or partial data. The player's per-theme solved/attempted
// counts live under a single JSON object keyed by theme.
import type { ThemeStatsMap, ThemeStat } from './themeStats';

const KEY = 'laionchess-theme-stats';

function sanitize(raw: unknown): ThemeStatsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: ThemeStatsMap = {};
  for (const [theme, stat] of Object.entries(raw as Record<string, unknown>)) {
    const s = stat as ThemeStat;
    if (s && typeof s.solved === 'number' && typeof s.attempted === 'number') {
      out[theme] = { solved: s.solved, attempted: s.attempted };
    }
  }
  return out;
}

export function loadThemeStats(): ThemeStatsMap {
  try {
    return sanitize(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return {};
  }
}

/** Persist the per-theme stats; a blocked/full storage simply means they won't survive a reload. */
export function saveThemeStats(stats: ThemeStatsMap): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(stats));
  } catch { /* storage full or blocked */ }
}