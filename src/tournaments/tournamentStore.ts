import { loadPlayerName } from '../leaderboard';
import { createRoundRobinTournament } from './tournamentEngine';
import { playBotGame, botLevelFor, stockfishMoveSource } from './botGames';
import type { BotGameRecord, MatchResult, Tournament, TournamentMatch } from './types';

const STORAGE_KEY = 'laionchess_tournament_v1';

// ── change notification ──────────────────────────────────────────────────────
// Bot games resolve in the background (Stockfish needs real time), so the view
// subscribes and re-reads whenever the tournament changes.
let listeners: Array<() => void> = [];
let resolving = false;

export function subscribeTournament(fn: () => void): () => void {
  listeners.push(fn);
  return () => { listeners = listeners.filter(l => l !== fn); };
}

function notify(): void {
  for (const l of [...listeners]) l();
}

/** True while bot-vs-bot games are being played for the current round. */
export function isBotResolutionActive(): boolean {
  return resolving;
}

const isBotMatch = (m: TournamentMatch): boolean => m.whiteId !== 'human' && m.blackId !== 'human';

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
  notify();
}

export function resetTournament(): Tournament {
  const fresh = createRoundRobinTournament('LaionChess Weekend Cup', loadPlayerName());
  saveTournament(fresh);
  return fresh;
}

/**
 * Record the human's match result, then resolve the round's bot-vs-bot matches as
 * Stockfish games in the background. The round advances once every match is settled.
 */
export function recordTournamentMatchResult(
  matchId: string,
  result: Exclude<MatchResult, 'pending'>
): Tournament {
  const tournament = loadTournament();
  const rounds = tournament.rounds.map((round, rIdx) => {
    if (rIdx !== tournament.currentRound) return round;
    return round.map((m) => (m.id === matchId ? { ...m, result } : m));
  });
  const updated: Tournament = { ...tournament, rounds };
  saveTournament(updated);
  void resolveBotMatches();
  return updated;
}

/**
 * Play the current round's remaining bot-vs-bot matches one at a time, recording
 * each result and game. Advances the round when it is complete. Guarded so only
 * one resolution runs at a time and a reset mid-game discards the in-flight game.
 */
async function resolveBotMatches(): Promise<void> {
  if (resolving) return;
  resolving = true;
  notify();
  try {
    for (;;) {
      const tournament = loadTournament();
      const tournamentId = tournament.id;
      const round = tournament.rounds[tournament.currentRound];
      if (!round) break;

      const pending = round.find((m) => isBotMatch(m) && m.result === 'pending');
      if (!pending) {
        if (round.every((m) => m.result !== 'pending')) {
          saveTournament({ ...tournament, currentRound: tournament.currentRound + 1 });
        }
        break;
      }

      const settled = await playBotMatch(tournament, pending);
      const current = loadTournament();
      if (current.id !== tournamentId) break; // tournament was reset while the game played
      saveTournament(applySettlement(current, pending.id, settled));
    }
  } finally {
    resolving = false;
    notify();
  }
}

/** Play one bot-vs-bot match. An engine failure settles as a draw with no record. */
async function playBotMatch(
  tournament: Tournament,
  match: TournamentMatch,
): Promise<{ result: MatchResult; game?: BotGameRecord }> {
  const white = tournament.players.find((p) => p.id === match.whiteId);
  const black = tournament.players.find((p) => p.id === match.blackId);
  const { record } = await playBotGame(
    { id: match.whiteId, level: botLevelFor(white?.rating ?? 1200) },
    { id: match.blackId, level: botLevelFor(black?.rating ?? 1200) },
    stockfishMoveSource,
  );
  if (record.reason === 'engine-error') {
    console.warn(`[tournaments] bot game ${match.id}: engine failed, settling as draw`);
    return { result: '1/2-1/2' };
  }
  return { result: record.result, game: record };
}

function applySettlement(
  tournament: Tournament,
  matchId: string,
  settled: { result: MatchResult; game?: BotGameRecord },
): Tournament {
  return {
    ...tournament,
    rounds: tournament.rounds.map((round, rIdx) =>
      rIdx !== tournament.currentRound
        ? round
        : round.map((m) => (m.id === matchId ? { ...m, result: settled.result, game: settled.game } : m)),
    ),
  };
}
