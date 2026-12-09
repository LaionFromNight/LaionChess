import { loadPlayerName } from '../leaderboard';
import { createRoundRobinTournament } from './tournamentEngine';
import type { Tournament } from './types';

const STORAGE_KEY = 'laionchess_tournament_v1';

export function loadTournament(): Tournament {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Tournament;
      if (parsed && Array.isArray(parsed.rounds) && Array.isArray(parsed.players)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to new tournament
  }
  const fresh = createRoundRobinTournament('LaionChess Weekend Cup', loadPlayerName());
  saveTournament(fresh);
  return fresh;
}

export function saveTournament(tournament: Tournament): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tournament));
  } catch {
    // Ignore storage errors
  }
}

export function resetTournament(): Tournament {
  const fresh = createRoundRobinTournament('LaionChess Weekend Cup', loadPlayerName());
  saveTournament(fresh);
  return fresh;
}
