// Archive of games played in the app (LC-75): engine-game results stored as PGN
// under one key, newest first, capped. Mirrors the themeStatsState pattern: one
// key, guarded read/write, tolerant load that survives corrupt or partial data.

import type { PieceColor } from '../chess/types';

const KEY = 'laionchess-played-games';
const LIMIT = 20;

export interface SavedGame {
  pgn: string;
  date: string;
  result: string;
  /** The side the user played; games saved by older versions do not have it. */
  player?: PieceColor;
}

/** A saved game that says which moves were the user's. */
export type PlayedGame = SavedGame & { player: PieceColor };

export const isPlayedGame = (g: SavedGame): g is PlayedGame => g.player === 'white' || g.player === 'black';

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