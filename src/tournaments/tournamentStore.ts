import { loadPlayerName } from '../leaderboard';
import { createRoundRobinTournament, simulateBotResult } from './tournamentEngine';
import type { MatchResult, Tournament } from './types';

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

export function recordTournamentMatchResult(
  matchId: string,
  result: Exclude<MatchResult, 'pending'>
): Tournament {
  const tournament = loadTournament();
  const nextRounds = tournament.rounds.map((round, rIdx) => {
    if (rIdx !== tournament.currentRound) return round;
    return round.map((m) => {
      if (m.id === matchId) return { ...m, result };
      if (m.result === 'pending') return { ...m, result: simulateBotResult() };
      return m;
    });
  });

  const allDone = nextRounds[tournament.currentRound]?.every((m) => m.result !== 'pending');
  const updated: Tournament = {
    ...tournament,
    rounds: nextRounds,
    currentRound: allDone ? tournament.currentRound + 1 : tournament.currentRound,
  };
  saveTournament(updated);
  return updated;
}
