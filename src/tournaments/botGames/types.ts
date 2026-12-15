// Internal types for the tournament bot-vs-bot self-play module.
import type { BotGameRecord, MatchResult } from '../types';
import type { GameState } from '../../chess/types';

/** Stockfish strength for one side: skill level (0–20) plus a per-move time budget. */
export interface BotLevel {
  skill: number;
  movetime: number;
}

/** One side of a bot game. */
export interface BotPlayer {
  id: string;
  level: BotLevel;
}

/**
 * Supplies the next move for a position. The production implementation drives a
 * Stockfish worker; tests inject a scripted source. Returns a UCI move or null
 * when no move is available (engine failure / abandonment).
 */
export type MoveSource = (fen: string, level: BotLevel) => Promise<string | null>;

/** Outcome of playing one full bot game. */
export interface SelfPlayResult {
  record: BotGameRecord;
  /** Every position from the start through the final one (for inspection/tests). */
  states: GameState[];
}

/** Result of replaying a recorded game to verify its settled result. */
export interface ReplayOutcome {
  result: MatchResult;
  /** True when the replayed result matches the recorded one. */
  matches: boolean;
  error?: string;
}
