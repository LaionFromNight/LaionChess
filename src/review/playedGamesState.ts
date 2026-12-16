// Archive of games played in the app (LC-75): engine-game results stored as PGN
// under one key, newest first, capped. Mirrors the themeStatsState pattern: one
// key, guarded read/write, tolerant load that survives corrupt or partial data.

const KEY = 'laionchess-played-games';
const LIMIT = 20;

export interface SavedGame {
  pgn: string;
  date: string;
  result: string;
}

export function loadPlayedGames(): SavedGame[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((g): g is SavedGame => !!g && typeof g.pgn === 'string' && typeof g.date === 'string' && typeof g.result === 'string')
      .slice(0, LIMIT);
  } catch {
    return [];
  }
}

export function savePlayedGame(game: SavedGame): void {
  try {
    const list = loadPlayedGames().filter((g) => g.pgn !== game.pgn);
    localStorage.setItem(KEY, JSON.stringify([game, ...list].slice(0, LIMIT)));
  } catch { /* storage full or blocked */ }
}