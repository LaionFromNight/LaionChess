import type { TerminalReason } from '../chess/terminal';

export type MatchResult = '1-0' | '0-1' | '1/2-1/2' | 'pending';

export interface TournamentPlayer {
  id: string;
  name: string;
  rating: number;
  isHuman?: boolean;
}

/**
 * A recorded bot-vs-bot Stockfish game. The move list alone lets the result be
 * reproduced: replaying `moves` through the app engine re-derives `result`.
 */
export interface BotGameRecord {
  /** UCI moves from the initial position (e.g. "e2e4", "e7e8q"). */
  moves: string[];
  /** Settled result of the game. */
  result: MatchResult;
  /** How the game ended. */
  reason: TerminalReason | 'move-cap' | 'engine-error';
  /** Stockfish skill level each side played at (provenance). */
  whiteSkill: number;
  blackSkill: number;
  playedAt: string;
}

export interface TournamentMatch {
  id: string;
  whiteId: string;
  blackId: string;
  result: MatchResult;
  /** Recorded Stockfish game for a bot-vs-bot match (absent for human matches). */
  game?: BotGameRecord;
}

export interface Tournament {
  id: string;
  name: string;
  players: TournamentPlayer[];
  rounds: TournamentMatch[][];
  currentRound: number;
  createdAt: string;
}

export interface TournamentStanding {
  player: TournamentPlayer;
  points: number;
  played: number;
}
